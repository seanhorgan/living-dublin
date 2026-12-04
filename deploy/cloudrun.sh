#!/usr/bin/env bash
# Deploy Living Dublin publicly to Google Cloud Run with:
# - Baked County Dublin 3D tiles (~75 MB) mounted read-only from Cloud Storage (GCS)
# - The project's least-privilege runtime service account (Vertex AI + GCS bucket viewer + optional Secret Manager)
# - Public-safe ODbL aircraft feed (AIRCRAFT_PROVIDER=adsb.lol)
# - Free-tier-friendly scale-to-zero default (or set SCALE_TO_ZERO=false for 24/7 warm history)
#
# Usage:
#   PROJECT_ID=my-gcp-project ./deploy/cloudrun.sh
#
# Optional env vars:
#   REGION=europe-west1                  # EU region closest to Ireland
#   SERVICE=living-dublin
#   CITY_BUCKET=living-dublin-city-${PROJECT_ID}
#   SCALE_TO_ZERO=true                   # true: min-instances=0 (~$0-5/mo); false: min-instances=1 always-warm (~$26/mo)
#   CPU=1                                # default 1 for scale-to-zero, or 0.5 when SCALE_TO_ZERO=false
#   MEMORY=1Gi                           # default 1Gi for scale-to-zero, or 512Mi when SCALE_TO_ZERO=false
#   GEMINI_MODEL=gemini-3.8-flash          # $0.75/$3.75 per 1M in/out (intro) vs 3.5 Flash's $1.50/$9.00
#   GEMINI_MODEL_FALLBACKS=gemini-3.7-flash,gemini-3.5-flash-lite   # tried if the primary is retired/unavailable
#   GEMINI_LOCATION=global               # Vertex endpoint; every Gemini 3.x model 404s on europe-west1 here
#   GEMINI_BRIEFING_INTERVAL_MS=1800000  # 30 min default (~$1.20/mo if always on)
#   USE_VERTEXAI=true                    # true: Vertex AI ADC (no API key); false: use GEMINI_SECRET
#   GEMINI_SECRET=gemini-api-key         # Secret Manager secret name when USE_VERTEXAI=false
#   MAPS_SECRET=google-maps-api-key      # Optional Secret Manager secret for Google Maps Platform adapters
#   TFI_SECRET=tfi-gtfsr-api-key         # Optional Secret Manager secret for TFI GTFS-R buses
#   PUBLIC_URL=https://dublin.horgan.net  # Canonical URL used in OpenGraph previews
set -euo pipefail

cd "$(dirname "$0")/.."

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${REGION:-europe-west1}"
SERVICE="${SERVICE:-living-dublin}"
REPO="${REPO:-living-dublin}"
CITY_BUCKET="${CITY_BUCKET:-living-dublin-city-${PROJECT_ID}}"
SCALE_TO_ZERO="${SCALE_TO_ZERO:-true}"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.8-flash}"
GEMINI_MODEL_FALLBACKS="${GEMINI_MODEL_FALLBACKS:-gemini-3.7-flash,gemini-3.5-flash-lite}"
GEMINI_BRIEFING_INTERVAL_MS="${GEMINI_BRIEFING_INTERVAL_MS:-1800000}"
USE_VERTEXAI="${USE_VERTEXAI:-true}"
SA_NAME="${SA_NAME:-living-tralee-sa}"   # shared least-privilege runtime SA in the project
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

if [ -z "$PROJECT_ID" ]; then
  echo "error: set PROJECT_ID or run 'gcloud config set project <PROJECT_ID>'" >&2
  exit 1
fi

if [ ! -f web/public/city/meta.json ]; then
  echo "==> Fetching pre-baked Dublin & Dublin 3D tiles via tools/get-city.sh"
  sh tools/get-city.sh
fi

echo "==> Enabling required Google Cloud APIs in ${PROJECT_ID}"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  storage.googleapis.com \
  aiplatform.googleapis.com \
  secretmanager.googleapis.com \
  iam.googleapis.com \
  --project "$PROJECT_ID"

echo "==> Ensuring dedicated least-privilege runtime service account ${SA_EMAIL}"
gcloud iam service-accounts describe "$SA_EMAIL" --project "$PROJECT_ID" >/dev/null 2>&1 \
  || gcloud iam service-accounts create "$SA_NAME" \
       --display-name="Living Dublin Cloud Run runtime" \
       --project "$PROJECT_ID"

if [ "$USE_VERTEXAI" = "true" ]; then
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="roles/aiplatform.user" \
    --condition=None >/dev/null
fi

echo "==> Ensuring Artifact Registry repo ${REPO} (${REGION})"
gcloud artifacts repositories describe "$REPO" --location="$REGION" --project="$PROJECT_ID" >/dev/null 2>&1 \
  || gcloud artifacts repositories create "$REPO" --repository-format=docker --location="$REGION" --project="$PROJECT_ID"

echo "==> Ensuring Cloud Storage bucket gs://${CITY_BUCKET} and syncing baked 3D Dublin tiles"
gcloud storage buckets describe "gs://${CITY_BUCKET}" --project="$PROJECT_ID" >/dev/null 2>&1 \
  || gcloud storage buckets create "gs://${CITY_BUCKET}" --location="$REGION" --uniform-bucket-level-access --project="$PROJECT_ID"

gcloud storage buckets add-iam-policy-binding "gs://${CITY_BUCKET}" \
  --member="serviceAccount:${SA_EMAIL}" \
  --role="roles/storage.objectViewer" >/dev/null

gcloud storage rsync --recursive --delete-unmatched-destination-objects web/public/city "gs://${CITY_BUCKET}"

IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:$(date +%Y%m%d-%H%M%S)"
echo "==> Building container image ${IMAGE} via Cloud Build"
gcloud builds submit --tag "$IMAGE" --project "$PROJECT_ID" .

ENV_VARS="TRUST_PROXY=cloudflare,DATA_DIR=/tmp/living-dublin-data,AIRCRAFT_PROVIDER=adsb.lol,GEMINI_MODEL=${GEMINI_MODEL},GEMINI_MODEL_FALLBACKS=${GEMINI_MODEL_FALLBACKS},GEMINI_BRIEFING_INTERVAL_MS=${GEMINI_BRIEFING_INTERVAL_MS},GOOGLE_ROUTES_INTERVAL_MIN=60,ASK_DAILY_LIMIT=${ASK_DAILY_LIMIT:-100}"
if [ "$USE_VERTEXAI" = "true" ]; then
  ENV_VARS="${ENV_VARS},GOOGLE_GENAI_USE_VERTEXAI=true,GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_CLOUD_LOCATION=${GEMINI_LOCATION:-global}"
fi
PUBLIC_URL="${PUBLIC_URL:-https://dublin.horgan.net}"
if [ -n "$PUBLIC_URL" ]; then
  ENV_VARS="${ENV_VARS},PUBLIC_URL=${PUBLIC_URL}"
fi

SECRET_FLAGS=()
SECRETS=""
bind_secret() {
  local env_name="$1" secret_name="$2"
  gcloud secrets add-iam-policy-binding "$secret_name" \
    --project "$PROJECT_ID" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="roles/secretmanager.secretAccessor" >/dev/null
  SECRETS="${SECRETS:+${SECRETS},}${env_name}=${secret_name}:latest"
}
if [ "$USE_VERTEXAI" != "true" ] && [ -n "${GEMINI_SECRET:-}" ]; then
  bind_secret "GEMINI_API_KEY" "$GEMINI_SECRET"
fi
if [ -n "${MAPS_SECRET:-}" ]; then
  bind_secret "GOOGLE_MAPS_API_KEY" "$MAPS_SECRET"
fi
if [ -n "${TFI_SECRET:-}" ]; then
  bind_secret "TFI_GTFSR_API_KEY" "$TFI_SECRET"
fi
if [ -n "$SECRETS" ]; then
  SECRET_FLAGS+=(--set-secrets "$SECRETS")
fi

if [ "$SCALE_TO_ZERO" = "true" ]; then
  MIN_INSTANCES=0
  CPU="${CPU:-1}"
  MEMORY="${MEMORY:-1Gi}"
  CPU_FLAGS=(--cpu-throttling)
else
  MIN_INSTANCES=1
  CPU="${CPU:-0.5}"
  MEMORY="${MEMORY:-512Mi}"
  CPU_FLAGS=(--no-cpu-throttling)
fi

echo "==> Deploying ${SERVICE} to Cloud Run (${REGION}, min-instances=${MIN_INSTANCES}, cpu=${CPU}, memory=${MEMORY})"
gcloud run deploy "$SERVICE" \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --image "$IMAGE" \
  --service-account "$SA_EMAIL" \
  --platform managed \
  --allow-unauthenticated \
  --port 8787 \
  --cpu "$CPU" \
  --memory "$MEMORY" \
  --min-instances "$MIN_INSTANCES" \
  --max-instances 2 \
  --timeout 3600 \
  --session-affinity \
  "${CPU_FLAGS[@]}" \
  --set-env-vars "$ENV_VARS" \
  --add-volume "name=city-tiles,type=cloud-storage,bucket=${CITY_BUCKET},readonly=true" \
  --add-volume-mount "volume=city-tiles,mount-path=/app/web/public/city" \
  "${SECRET_FLAGS[@]}"

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --project "$PROJECT_ID" --format='value(status.url)')"
echo ""
echo "Living Dublin deployed: ${URL}"
echo "Health check: curl -fsS ${URL}/api/health"

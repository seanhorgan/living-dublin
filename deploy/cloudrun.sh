#!/usr/bin/env bash
# Deploy Living Tralee to Google Cloud Run with baked 3D tiles mounted from Cloud Storage (GCS)
# and Gemini powered by Vertex AI (Application Default Credentials) or Secret Manager.
#
# Usage:
#   PROJECT_ID=my-gcp-project ./deploy/cloudrun.sh
#
# Optional env vars:
#   REGION=europe-west1              # EU region close to Ireland
#   SERVICE=living-tralee
#   CITY_BUCKET=living-tralee-city-${PROJECT_ID}
#   GEMINI_MODEL=gemini-2.5-flash
#   USE_VERTEXAI=true                # set false to use Secret Manager GEMINI_API_KEY instead
#   GEMINI_SECRET=gemini-api-key     # Secret Manager secret name if USE_VERTEXAI=false
#   MAPS_SECRET=google-maps-api-key  # Optional Secret Manager secret for Google Maps Platform adapters
set -euo pipefail

cd "$(dirname "$0")/.."

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${REGION:-europe-west1}"
SERVICE="${SERVICE:-living-tralee}"
REPO="${REPO:-living-tralee}"
CITY_BUCKET="${CITY_BUCKET:-living-tralee-city-${PROJECT_ID}}"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-2.5-flash}"
USE_VERTEXAI="${USE_VERTEXAI:-true}"

if [ -z "$PROJECT_ID" ]; then
  echo "error: set PROJECT_ID or run 'gcloud config set project <PROJECT_ID>'" >&2
  exit 1
fi

if [ ! -f web/public/city/meta.json ]; then
  echo "error: web/public/city/meta.json not found. Run 'npm run bake' first." >&2
  exit 1
fi

echo "==> Enabling required Google Cloud APIs in ${PROJECT_ID}"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  storage.googleapis.com \
  aiplatform.googleapis.com \
  secretmanager.googleapis.com \
  --project "$PROJECT_ID"

echo "==> Ensuring Artifact Registry repo ${REPO} (${REGION})"
gcloud artifacts repositories describe "$REPO" --location="$REGION" --project="$PROJECT_ID" >/dev/null 2>&1 \
  || gcloud artifacts repositories create "$REPO" --repository-format=docker --location="$REGION" --project="$PROJECT_ID"

echo "==> Ensuring Cloud Storage bucket gs://${CITY_BUCKET} and syncing baked 3D Kerry tiles (~67 MB)"
gcloud storage buckets describe "gs://${CITY_BUCKET}" --project="$PROJECT_ID" >/dev/null 2>&1 \
  || gcloud storage buckets create "gs://${CITY_BUCKET}" --location="$REGION" --uniform-bucket-level-access --project="$PROJECT_ID"

gcloud storage rsync --recursive --delete-unmatched-destination-objects web/public/city "gs://${CITY_BUCKET}"

IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${SERVICE}:$(date +%Y%m%d-%H%M%S)"
echo "==> Building container image ${IMAGE} via Cloud Build"
gcloud builds submit --tag "$IMAGE" --project "$PROJECT_ID" .

ENV_VARS="TRUST_PROXY=proxy,DATA_DIR=/tmp/living-tralee-data,GEMINI_MODEL=${GEMINI_MODEL}"
if [ "$USE_VERTEXAI" = "true" ]; then
  ENV_VARS="${ENV_VARS},GOOGLE_GENAI_USE_VERTEXAI=true,GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_CLOUD_LOCATION=${REGION}"
fi

SECRET_FLAGS=()
SECRETS=""
if [ "$USE_VERTEXAI" != "true" ] && [ -n "${GEMINI_SECRET:-}" ]; then
  SECRETS="GEMINI_API_KEY=${GEMINI_SECRET}:latest"
fi
if [ -n "${MAPS_SECRET:-}" ]; then
  SECRETS="${SECRETS:+${SECRETS},}GOOGLE_MAPS_API_KEY=${MAPS_SECRET}:latest"
fi
if [ -n "$SECRETS" ]; then
  SECRET_FLAGS+=(--set-secrets "$SECRETS")
fi

echo "==> Deploying ${SERVICE} to Cloud Run (${REGION})"
gcloud run deploy "$SERVICE" \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --image "$IMAGE" \
  --platform managed \
  --allow-unauthenticated \
  --port 8787 \
  --cpu 1 \
  --memory 1Gi \
  --min-instances 1 \
  --max-instances 4 \
  --timeout 3600 \
  --session-affinity \
  --set-env-vars "$ENV_VARS" \
  --add-volume "name=city-tiles,type=cloud-storage,bucket=${CITY_BUCKET},readonly=true" \
  --add-volume-mount "volume=city-tiles,mount-path=/app/web/public/city" \
  "${SECRET_FLAGS[@]}"

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --project "$PROJECT_ID" --format='value(status.url)')"
echo ""
echo "Living Tralee deployed: ${URL}"
echo "Health check: curl -fsS ${URL}/api/health"

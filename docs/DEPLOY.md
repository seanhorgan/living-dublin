# Deploying Living Tralee

Living Tralee can run on **Google Cloud Run** (recommended, with Vertex AI + Cloud Storage tile mounting) or on any Docker host.

## Option 1: Google Cloud Run + Cloud Storage (Recommended)

`deploy/cloudrun.sh` builds the container via Cloud Build, syncs the baked ~67 MB 3D Kerry tile directory (`web/public/city`) to a Cloud Storage bucket, mounts it read-only into Cloud Run at `/app/web/public/city`, and enables **Vertex AI** (`GOOGLE_GENAI_USE_VERTEXAI=true`) in `europe-west1` (Ireland-adjacent EU region) with zero static Gemini API keys required.

### Prerequisites

1. Bake the 3D Kerry tiles locally first: `npm run bake`
2. Authenticate with Google Cloud: `gcloud auth login` and set your project (`gcloud config set project YOUR_PROJECT_ID`).
3. Ensure the Cloud Run runtime service account has:
   - `roles/aiplatform.user` (for Gemini on Vertex AI)
   - `roles/storage.objectViewer` on the tiles bucket
   - `roles/secretmanager.secretAccessor` (only if mounting optional secrets like `GOOGLE_MAPS_API_KEY` or `TFI_GTFSR_API_KEY`)

### Deploy

```sh
PROJECT_ID=your-gcp-project ./deploy/cloudrun.sh
```

To also mount an optional Google Maps Platform API key from Secret Manager (never bake keys into the image):

```sh
# Store key once in Secret Manager:
printf '%s' 'YOUR_RESTRICTED_MAPS_KEY' | gcloud secrets create google-maps-api-key --data-file=-

# Deploy with MAPS_SECRET attached:
PROJECT_ID=your-gcp-project MAPS_SECRET=google-maps-api-key ./deploy/cloudrun.sh
```

Or use a Gemini Developer API key from Secret Manager instead of Vertex AI:

```sh
printf '%s' 'YOUR_GEMINI_KEY' | gcloud secrets create gemini-api-key --data-file=-
PROJECT_ID=your-gcp-project USE_VERTEXAI=false GEMINI_SECRET=gemini-api-key ./deploy/cloudrun.sh
```

### Why these Cloud Run flags matter

- `--min-instances 1`: keeps live polling adapters and the rolling SQLite history warm continuously.
- `--timeout 3600` and `--session-affinity`: supports long-lived `/api/stream` Server-Sent Events connections cleanly.
- `TRUST_PROXY=proxy`: trusts Google Cloud Load Balancer `X-Forwarded-For` headers for per-visitor rate limiting.
- `DATA_DIR=/tmp/living-tralee-data`: keeps SQLite history in Cloud Run's writable in-memory filesystem.

### Continuous deployment via Cloud Build

`cloudbuild.yaml` runs `docker build`, pushes to Artifact Registry, and deploys to Cloud Run:

```sh
gcloud builds submit --config cloudbuild.yaml \
  --substitutions=_REGION=europe-west1,_SERVICE=living-tralee,_CITY_BUCKET=living-tralee-city-YOUR_PROJECT_ID
```

## Option 2: Docker Compose (Local or VPS)

```sh
cp .env.example .env
docker compose up -d --build
# Open http://localhost:8787
```

Health check:

```sh
curl -fsS http://localhost:8787/api/health
```

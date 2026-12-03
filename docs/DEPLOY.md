# Deploying Living Tralee

Living Tralee runs on **Google Cloud Run** (recommended, with Vertex AI Gemini 2.5 Flash + Cloud Storage tile mounting) or on any Docker host.

## Option 1: Google Cloud Run + Cloud Storage (Recommended)

`deploy/cloudrun.sh` handles the full GCP setup in `europe-west1` (closest EU region to Ireland):
- Fetches the pre-baked 53 MB 3D Kerry tile archive via `tools/get-city.sh` if `web/public/city` is not present locally.
- Creates a dedicated least-privilege runtime service account (`living-tralee-sa`) granted only `roles/aiplatform.user`, bucket-scoped `roles/storage.objectViewer`, and secret-scoped `roles/secretmanager.secretAccessor` for any attached secrets.
- Syncs `web/public/city` to Cloud Storage and mounts it read-only at `/app/web/public/city`.
- Sets `AIRCRAFT_PROVIDER=adsb.lol` (ODbL license for public deployments) and `GOOGLE_ROUTES_INTERVAL_MIN=60` (stays inside the 5,000/month Routes Pro free allowance).
- Defaults to `SCALE_TO_ZERO=true` (`--min-instances 0`, ~$0 to $5/month for hobby/demo traffic); pass `SCALE_TO_ZERO=false` for 24/7 always-warm polling and 48-hour SQLite replay (`--min-instances 1 --no-cpu-throttling --cpu 0.5 --memory 512Mi`, ~$26/month).

### Quick start in Google Cloud Shell

1. Open https://shell.cloud.google.com signed into your GCP account and create/select your project (with a monthly Billing Budget alert configured).
2. Run:
   ```sh
   export PROJECT_ID=your-gcp-project
   gcloud config set project "$PROJECT_ID"
   git clone https://github.com/seanhorgan/living-tralee.git && cd living-tralee
   sh tools/get-city.sh
   PROJECT_ID="$PROJECT_ID" ./deploy/cloudrun.sh
   ```

### Optional: enable Google Maps Platform layers

Enable `routes.googleapis.com`, `airquality.googleapis.com`, `weather.googleapis.com`, and `places.googleapis.com`, create an API key restricted to only those four APIs, store it in Secret Manager, and pass `MAPS_SECRET`:

```sh
printf '%s' 'YOUR_RESTRICTED_MAPS_KEY' | gcloud secrets create google-maps-api-key --data-file=-
PROJECT_ID="$PROJECT_ID" MAPS_SECRET=google-maps-api-key ./deploy/cloudrun.sh
```

### Optional: always-warm 24/7 instance or Gemini Developer API key

```sh
# 24/7 always-warm with 48h playback (~$26/mo):
PROJECT_ID="$PROJECT_ID" SCALE_TO_ZERO=false ./deploy/cloudrun.sh

# Use a Gemini Developer API key from Secret Manager instead of Vertex AI:
printf '%s' 'YOUR_GEMINI_KEY' | gcloud secrets create gemini-api-key --data-file=-
PROJECT_ID="$PROJECT_ID" USE_VERTEXAI=false GEMINI_SECRET=gemini-api-key ./deploy/cloudrun.sh
```

### Continuous deployment via Cloud Build

`cloudbuild.yaml` builds the image, pushes to Artifact Registry, and deploys to Cloud Run:

```sh
gcloud builds submit --config cloudbuild.yaml \
  --substitutions=_REGION=europe-west1,_SERVICE=living-tralee,_CITY_BUCKET=living-tralee-city-YOUR_PROJECT_ID
```

## Option 2: Docker Compose (Local or VPS)

```sh
cp .env.example .env
sh tools/get-city.sh
docker compose up -d --build
# Open http://localhost:8787
```

Health check:

```sh
curl -fsS http://localhost:8787/api/health
```

# CSA Studio FFmpeg Render Worker

Private background worker for CSA Studio's existing render-job API. It claims queued jobs, downloads project assets through the API's private runner endpoints, renders an MP4 with FFmpeg, uploads the output to the API, and completes or fails the job.

## Runtime configuration

- CSA_STUDIO_API: private Studio API base URL.
- RENDER_RUNNER_TOKEN: 32+ character shared secret matching the API Worker secret binding.
- RENDER_WORKER_ID: stable worker identifier used for claim ownership.
- POLL_SECONDS: queue polling interval (default 5 seconds).

## Image build and deployment

Build and push this Dockerfile to the Cloudflare-managed container registry, pin the resulting image by digest, then create a Cloudflare Containers scheduler-backed application. Keep the application at zero instances until the account owner approves the ongoing render-compute budget; increase to one instance for a live staging test.

## Initial render coverage

- MP4 H.264 output at 1080p and 4K, plus vertical and square presets.
- Multiple video/image layers, clip timing, speed, opacity, basic position/scale/rotation, fade transitions, title overlays, and audio mixing.
- Authenticated media downloads and private R2 output upload through the API's existing internal runner endpoints.

Advanced effects/keyframe interpolation, GPU acceleration, and autoscaling are not included in this first iteration. Browser-based local export remains independently available.

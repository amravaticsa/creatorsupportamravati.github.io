# CSA Studio Professional Editor — Development

## Deployed route and Pages output
- CSA Global Pages project build output directory is `global-platform`.
- Therefore the browser app is published from `global-platform/studio/`, not repository-root `studio/`.
- User route: `/studio/` redirects to `/studio/professional/`.
- Frontend source of truth: `studio/professional/` and `studio/engine/timeline-core.js`; matching static assets are copied under `global-platform/studio/professional/` for Pages output.
- Existing CSA Global portal entry is `/studio/`; login and portal paths are `/login.html` and `/portal.html`.

## Current interactive editor foundation
- Versioned project schema v2 and timeline core: multiple tracks, media references, clips, split, trim, move, duplicate, remove, undo/redo, snapping, effect metadata and keyframe metadata.
- Professional dark editor UI with local media import, clip placement, drag move, edge trim, timeline zoom, playhead, source clip preview, inspector, track creation, keyboard shortcuts, local draft and project JSON download.
- Cloud project list/create/open/save via authenticated Studio API.
- Explicit multipart media upload to private staging R2 with per-part integrity checks.
- Local browser compositor/export pipeline: combines video, image and text/title clips across timeline layers, basic audio mixing from embedded video audio and separate audio tracks, simple filters, transform/opacity keyframes, and records MP4 when browser support exists or WebM otherwise; 4K UHD canvas target is hardware-dependent.
- Export currently has no audio mixdown, titles, transition engine, full effect parity, or deterministic frame-accurate render; cloud FFmpeg render remains pending.
- Existing CSA Global sessionStorage contract: `csa_global_token` and `csa_global_user`; roles client/editor/admin/staff.

## Isolated staging resources provisioned
- API Worker: `csa-studio-api-isolated-staging`
- API URL: `https://csa-studio-api-isolated-staging.creatorsupportamravati.workers.dev`
- D1: `csa-global-platform-isolated-staging` (existing users table plus additive Studio schema).
- R2: `csa-video-editing-isolated-staging` (existing isolated staging bucket).
- D1 tables added: `studio_projects`, `studio_media`, `studio_upload_sessions`, `studio_upload_parts`, `studio_render_jobs`.
- API verifies Google ID token signature/claims, resolves the existing CSA Global user by auth subject/email, requires active account status and checks project ownership on each route.
- Limits: 200 projects/account, 3 concurrent uploads/account, 100 GB staging storage/account, 500 assets/project and 20 GB/file.
- Cloud API routes: `GET /v1/studio/me`, `GET/POST /v1/studio/projects`, `GET/PATCH/DELETE /v1/studio/projects/:id`, multipart upload initiate/part/complete/abort and private media retrieval.
- Render-job creation intentionally returns 503 until a real render worker/queue is deployed.

## Current release boundary
This is a functional development editor, not a completed Premiere/DaVinci replacement. The browser exporter composites local video/image layers, supports basic separate audio-track mixdown through Web Audio, and records a real-time canvas stream using the browser's available MediaRecorder codec. Embedded audio inside video clips is not mixed in this first export pass. MP4 is only produced when the browser reports MP4 support; otherwise the export is WebM. The 4K canvas target is hardware-dependent and may fail on low-memory devices. Embedded video audio, titles, transitions, advanced effect controls, cloud range/streaming proxy delivery, queued FFmpeg MP4 rendering, AI processing, and desktop OAuth/packaging are still pending. Keyframe interpolation is currently limited to transform/opacity properties during local rendering. Cloud assets can now be fetched through authenticated private API requests and rendered locally, but this currently downloads the full file into browser memory rather than using range-based streaming. Browser session checks are only UI gating; API authorization is server-side.

## Architecture
- Browser editor: shared timeline model, local canvas compositor, browser MediaRecorder export, with local file playback; GPU-accelerated preview/render path can be added behind the same renderer interface.
- Desktop: Tauri 2 shell sharing the same web editor; native file access, local FFmpeg and desktop OAuth still pending.
- Control plane: isolated CSA Global API-compatible authentication using the existing staging D1 users table.
- Storage: private R2 multipart uploads.
- Rendering: separate FFmpeg container/VM worker pool behind a queue; do not transcode 4K inside a normal Cloudflare Worker request.
- AI: queued transcription, scene detection, silence analysis, captions and smart reframing.
- Security: private R2, short-lived media access, project ownership, user quotas, upload limits, render concurrency and retention policies.


## Deploy the complete staging Pages snapshot
The `csa-global-staging` Pages project is Direct Upload. The repository now includes `.github/workflows/deploy-csa-studio-staging.yml`, which deploys the complete `global-platform/` snapshot as a Pages preview named `csa-studio-professional`.

One repository secret is required before the workflow can succeed:
- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with **Cloudflare Pages: Edit** permission for this account.

Add it in GitHub → repository Settings → Secrets and variables → Actions → New repository secret. Do not paste the token into chat or commit it to the repository. Then run the workflow manually from Actions, or push a later change to this feature branch. The staging workflow has successfully deployed preview `https://csa-studio-professional.csa-global-staging.pages.dev/studio/professional/` (deployment ID `9665aea3-ee91-4191-a733-7ece9a4e08bc`, GitHub Actions run `46260522292`). This is a preview environment, not production.

The Cloudflare API connector can retrieve the short-lived Pages upload JWT, but its available request interface cannot pass the required Authorization header to the Pages asset endpoints. The GitHub Actions Wrangler workflow is the supported deployment path instead.

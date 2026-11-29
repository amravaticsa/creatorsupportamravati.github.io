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
- Project aspect ratio choices and 4K UHD export target preset.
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

## Not yet production-ready
This is an interactive professional timeline foundation, not a completed Premiere/DaVinci replacement. Multi-layer compositing, GPU effect rendering, animated keyframe playback, audio mixing, transitions, proxy generation, final MP4 encoding, AI processing, cloud proxy playback and desktop OAuth/packaging remain to be implemented. The 4K option is a target preset, not an active encoder. Browser-side session checks are only UI gating; API authorization is server-side.

## Architecture
- Browser editor: timeline decision model + WebCodecs/WebGL/WebGPU preview with feature detection and CPU fallback.
- Desktop: Tauri 2 shell sharing the same web editor; native file access, local FFmpeg and desktop OAuth still pending.
- Control plane: isolated CSA Global API-compatible authentication using the existing staging D1 users table.
- Storage: private R2 multipart uploads.
- Rendering: separate FFmpeg container/VM worker pool behind a queue; do not transcode 4K inside a normal Cloudflare Worker request.
- AI: queued transcription, scene detection, silence analysis, captions and smart reframing.
- Security: private R2, short-lived media access, project ownership, user quotas, upload limits, render concurrency and retention policies.

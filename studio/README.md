# CSA Studio — MVP Development Preview

## Route
- Public path: `/studio/`
- Entry file: `studio/index.html`
- Existing authentication: CSA Global `sessionStorage` keys `csa_global_token` and `csa_global_user`.
- Allowed UI roles: `client`, `editor`, `admin`.
- Unauthenticated visitors are directed to the existing CSA Global login page.

## Current preview features
- Responsive Studio shell.
- Local video/audio/image import and preview.
- Playback, seek and trim-range planning.
- Aspect-ratio selection.
- Text overlay preview.
- Caption text scratchpad.
- Local project settings save and JSON download.
- Draft AI edit-plan generator (not an AI model call).

## Important security / integration status
The current page is a frontend development preview. A browser-side session check is only a navigation convenience, not an authorization boundary. Do not enable production use until every Studio API route verifies the existing CSA Global bearer token server-side and checks the user role and account status.

No media upload, cloud save, AI transcription, multi-track compositing or final encoded export is implemented in this preview. The UI deliberately says so.

## Existing CSA infrastructure discovered
- Static site repository: `amravaticsa/creatorsupportamravati.github.io`
- Existing global API: `csa-global-api`
- Isolated staging API: `csa-global-api-isolated-staging`
- Existing staging D1: `csa-global-platform-isolated-staging`
- Existing staging media bucket: `csa-global-media-isolated-staging`
- Existing global API validates Google-issued JWTs and resolves CSA user roles. The next backend change should extend the isolated staging API, not bypass its authentication.
- Existing API already supports authenticated multipart media upload patterns for large project files.

## Backend contract to implement next
All routes must use the existing `user(req, env, allowedRoles)` authentication helper inside the global API and must verify ownership in SQL on every request.

Suggested routes:
- `GET /v1/studio/projects` — list only the caller's projects.
- `POST /v1/studio/projects` — create a project owned by caller.
- `GET /v1/studio/projects/:id` — read project after owner/role check.
- `PATCH /v1/studio/projects/:id` — update edit decision JSON after owner/role check.
- `POST /v1/studio/projects/:id/media/initiate` — create private R2 multipart upload.
- `POST /v1/studio/uploads/:id/complete` and `PUT /v1/studio/uploads/:id/parts/:part` — validate upload ownership and finalize parts.
- `POST /v1/studio/projects/:id/render-jobs` — enqueue a render request; do not run FFmpeg inside a normal Worker request.
- `GET /v1/studio/render-jobs/:id` — return status only to project owner or authorized CSA staff.
- `GET /v1/studio/media/:id` — issue short-lived access or stream private R2 object after authorization.

## Suggested data model
- `studio_projects(id, owner_user_id, title, aspect_ratio, edit_state_json, created_at, updated_at)`
- `studio_media(id, project_id, owner_user_id, object_key, filename, mime_type, size_bytes, upload_status, created_at)`
- `studio_render_jobs(id, project_id, owner_user_id, status, preset, output_key, error_code, created_at, updated_at)`

## Rendering design
- Browser: lightweight proxy preview and interactive edit decisions.
- Cloud: queued FFmpeg render worker/container for final H.264/AAC MP4 exports.
- Workers should authenticate, authorize, create upload intents and enqueue jobs; they should not attempt long-running full-resolution video transcoding in request handlers.
- R2 objects remain private. Use short-lived signed access or authenticated streaming; never expose raw bucket credentials.
- Per-user quotas, maximum upload size, retention policy, job concurrency and storage billing must be set before opening this to all registered users.

## Deployment
This branch is a reviewable frontend-only preview. Do not merge or attach a production route until the API and render worker are implemented and tested in isolated staging.

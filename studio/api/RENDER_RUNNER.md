# CSA Studio render runner contract

This Worker implements a durable D1-backed render queue. FFmpeg runs in a private Cloudflare Container managed by the `CsaStudioRenderContainer` Durable Object; it does **not** execute FFmpeg inside the Workers isolate. When an authenticated render job is queued, the Worker starts the named `single-render-worker` Durable Object instance. The Container receives the isolated API URL and `RENDER_RUNNER_TOKEN`, then polls the authenticated internal API.

## Isolated staging deployment

- Worker: `csa-studio-api-isolated-staging`
- Durable Object Container application: `csa-studio-render-do-staging`
- Container class: `CsaStudioRenderContainer`
- Named image: `base`, digest `sha256:300730e126dadb7a453d922ba9a341162826162f042103e7ba2c524dbf93b93b`
- D1: `csa-global-platform-isolated-staging`
- R2: `csa-video-editing-isolated-staging`

The isolated Worker has a high-entropy `RENDER_RUNNER_TOKEN` secret. Do not put this token in Pages, browser JavaScript, Git, or client storage. The Container receives it only through the Durable Object startup environment. The staging Worker needs additive migrations `0002_render_orchestration.sql` and `0003_render_lease_recovery.sql` applied to the isolated D1 database. The Container starts on demand; zero active instances while no render is queued is expected.

## Runner protocol

All requests use `Authorization: Bearer <secret>`. The claim request also sends `X-Render-Worker: <stable-worker-id>`.

1. `POST /internal/render-jobs/claim` — atomically claims one queued job; returns `job:null` when empty. The manifest includes project settings, timeline state and the required media IDs.
2. Download each input using `GET /internal/render-jobs/{jobId}/input?mediaId={mediaId}`. Response is a private media stream. Use the manifest's mediaIds only.
3. Report progress using `POST /internal/render-jobs/{jobId}/progress` with JSON `{"progress": 1..99}`.
4. Upload final MP4 or WebM bytes using `PUT /internal/render-jobs/{jobId}/output`, with `Content-Type` and exact `Content-Length`. Current staging limit: 2 GB.
5. Finalize using `POST /internal/render-jobs/{jobId}/complete`. The API registers the output as private project media and marks the job completed.
6. On error, call `POST /internal/render-jobs/{jobId}/fail` with `{"code":"...","message":"..."}`.

The Container image uses a real FFmpeg build and runs as an unprivileged `csa-render` user. It must enforce per-job CPU/memory/time limits, validate media codecs and dimensions, clean temporary files, and never log bearer tokens. The D1 queue now uses a three-minute processing lease. The runner refreshes `updated_at` on each authenticated heartbeat; a later claim can reclaim a stale job and increment `attempt_count`. After three attempts, a stale job is marked failed with `RENDER_LEASE_EXHAUSTED`. This is bounded crash recovery, not resumable FFmpeg checkpointing: a reclaimed job restarts from its beginning. Resumable/range input remains outstanding. Do not expose this queue publicly.

The latest isolated staging image passed the FFmpeg integration tests and Cloudflare image preparation, and Worker version 18 is deployed at 100% isolated staging traffic with bounded lease recovery. GitHub Actions run `46363696065` passed JavaScript syntax, Python syntax, FFmpeg render tests, and isolated Docker image build. The isolated D1 database has `attempt_count` and the `studio_0003_render_lease_recovery` migration marker. This confirms deployment/configuration, not an end-to-end authenticated render: no verified MP4 output has yet been produced. End-to-end acceptance still requires a real approved editor account, an owned project with uploaded media, and a successful render job.

## Client API

- `POST /v1/studio/projects/{projectId}/render-jobs` with `{"preset":"1080p|4k|vertical|square","editState":{...}}` queues a render only when all referenced assets are uploaded and ready.
- `GET /v1/studio/render-jobs/{jobId}` returns owner-scoped status and output media ID.
- `DELETE /v1/studio/render-jobs/{jobId}` cancels a queued job.

A queue is not a working render service until a private FFmpeg runner is deployed and exercised end-to-end. No production resources are configured by this change.

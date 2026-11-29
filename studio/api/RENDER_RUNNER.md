# CSA Studio render runner contract

This worker implements a durable D1-backed render queue. It does **not** execute FFmpeg inside Cloudflare Workers. A separate FFmpeg-capable runner must poll the authenticated internal API.

## Staging configuration

Set a high-entropy secret (at least 32 characters) on the isolated Worker only:

```sh
cd studio/api
npx wrangler secret put RENDER_RUNNER_TOKEN
```

Do not put this token in Pages, browser JavaScript, Git, or client storage. Configure the same value in the private runner's secret manager. The staging Worker needs the additive migration `0002_render_orchestration.sql` applied to `csa-global-platform-isolated-staging`.

## Runner protocol

All requests use `Authorization: Bearer <secret>`. The claim request also sends `X-Render-Worker: <stable-worker-id>`.

1. `POST /internal/render-jobs/claim` — atomically claims one queued job; returns `job:null` when empty. The manifest includes project settings, timeline state and the required media IDs.
2. Download each input using `GET /internal/render-jobs/{jobId}/input?mediaId={mediaId}`. Response is a private media stream. Use the manifest's mediaIds only.
3. Report progress using `POST /internal/render-jobs/{jobId}/progress` with JSON `{"progress": 1..99}`.
4. Upload final MP4 or WebM bytes using `PUT /internal/render-jobs/{jobId}/output`, with `Content-Type` and exact `Content-Length`. Current staging limit: 2 GB.
5. Finalize using `POST /internal/render-jobs/{jobId}/complete`. The API registers the output as private project media and marks the job completed.
6. On error, call `POST /internal/render-jobs/{jobId}/fail` with `{"code":"...","message":"..."}`.

The runner must use a real FFmpeg build, enforce per-job CPU/memory/time limits, validate media codecs and dimensions, clean temporary files, and never log bearer tokens. Claim leases/retries and resumable range input are not yet implemented; a runner crash can leave a job in processing and requires operator recovery. Do not expose this queue publicly.

## Client API

- `POST /v1/studio/projects/{projectId}/render-jobs` with `{"preset":"1080p|4k|vertical|square","editState":{...}}` queues a render only when all referenced assets are uploaded and ready.
- `GET /v1/studio/render-jobs/{jobId}` returns owner-scoped status and output media ID.
- `DELETE /v1/studio/render-jobs/{jobId}` cancels a queued job.

A queue is not a working render service until a private FFmpeg runner is deployed and exercised end-to-end. No production resources are configured by this change.

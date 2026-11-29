# CSA Studio Professional Editor — Development

## Entry
- User route: `/studio/` redirects to `/studio/professional/`.
- Professional editor files: `studio/professional/index.html`, `app.css`, `app.js`.
- Timeline core: `studio/engine/timeline-core.js`.
- Authentication UI gate reuses CSA Global sessionStorage `csa_global_token` and `csa_global_user`; roles client/editor/admin.

## Delivered in this development branch
- Timeline core v2: versioned project schema, media records, multiple tracks, clips, split, trim, move, duplicate, remove, undo/redo, snapping, effect metadata and keyframe metadata.
- Professional dark editor UI with local media import, clip placement, drag move, edge trim, timeline zoom, playhead, source clip preview, inspector, track creation, keyboard shortcuts, local draft and JSON project export.
- Project aspect ratio choices and 4K UHD target preset.
- Existing CSA Global portal entry is retained in the parent branch.

## Not yet production-ready
This is an interactive editor foundation, not a completed Premiere/DaVinci-class product. Multi-layer compositing, effect rendering, animated keyframe playback, audio mixing, transitions, proxy generation, final MP4 encoding, cloud project persistence, AI processing and desktop packaging remain to be implemented. The render button remains disabled until the render service exists. Browser-side session checks are not authorization; all server routes must verify tokens, roles, ownership and quotas.

## Architecture
- Browser editor: timeline decision model + WebCodecs/WebGL/WebGPU preview with feature detection and CPU fallback.
- Desktop: Tauri shell sharing the same web editor; native file access and optional local FFmpeg.
- Control plane: existing CSA isolated Global API + staging D1/R2.
- Rendering: separate FFmpeg container/VM workers behind a queue; do not transcode 4K inside a normal Cloudflare Worker request.
- AI: queued transcription, scene detection, silence analysis, captions and smart reframing.
- Security: private R2, short-lived media access, project ownership, user quotas, upload limits, render concurrency and retention policies.

# CSA Studio AI services

The isolated staging API binds Cloudflare Workers AI as `AI`. These endpoints require a valid CSA Global Google sign-in token and the same active account/role checks as project APIs.

## Speech transcription and captions

`POST /v1/studio/ai/transcribe` accepts multipart form data:
- `audio`: audio file, maximum 25 MB
- `language`: `auto`, `hi`, `mr`, or `en`
- `task`: `transcribe` or `translate` (translation target is English)

The API sends base64 audio to `@cf/openai/whisper-large-v3-turbo` and returns transcript text, timed segments, detected language and WebVTT. The editor can add timed segments as title clips. AI inference is usage-based and may incur Cloudflare charges.

## AI editing assistant

`POST /v1/studio/ai/assistant` accepts JSON with:
- `prompt`: editing request, up to 2,000 characters
- `project`: timeline summary with up to 500 clips

The API uses `@cf/zai-org/glm-4.7-flash` to propose structured edits. The Worker filters all clip IDs against the submitted timeline and clamps supported effect, speed, scale, opacity and fade values before returning a plan. The browser asks the user to review and explicitly apply the plan; the model cannot directly execute code or modify the project database.

## Security and current limits

- Both routes require authenticated CSA Global accounts with an allowed role.
- Audio payloads are limited to 25 MB.
- Editing requests are limited to 2,000 characters and 500 timeline clips.
- AI outputs are suggestions; review before applying.
- This staging implementation does not yet include per-user AI usage quotas or an admin usage dashboard. Monitor Workers AI usage and set account-side spending/usage controls before opening access broadly.

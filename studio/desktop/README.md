# CSA Studio Windows Desktop Shell (Tauri 2)

This is the initial Windows desktop wrapper scaffold for the shared CSA Studio Professional web editor.

## Build prerequisites
- Windows 10/11 x64
- Node.js LTS + npm
- Rust stable toolchain
- Microsoft C++ Build Tools / WebView2 runtime as required by Tauri
- Tauri CLI dependencies

## Local build
From this directory:
1. `npm install`
2. `npm run tauri dev`
3. `npm run tauri build`

The Vite frontend root points to the shared `../professional` editor so browser and desktop builds use the same UI and timeline code.

## Current limits
This is a shell scaffold, not a tested signed installer. Native filesystem access, local FFmpeg integration, GPU capability detection, crash recovery and updater are not enabled. Keep the permission model narrow; add filesystem permissions only when implementing a specific user-approved import/export workflow. The cloud API must enforce the same authentication and project ownership checks as the browser app.

The 4K export target is not yet an encoder. It will be enabled only after the separate cloud render worker and job API are deployed and tested.

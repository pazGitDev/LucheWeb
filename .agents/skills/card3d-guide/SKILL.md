---
name: card3d-guide
description: >-
  Project context, architecture, build workflow, and modification guide for the
  card3d interactive 3D lock-and-card web application. Use this skill whenever
  asked to explain, customize, debug, build, or extend card3d.
---

# card3d Project Guide

**card3d** is a static single-page 3D web experience built with **Gleam** (targeting JavaScript) and **Three.js**, bundled with **esbuild** into `docs/bundle.js` for **GitHub Pages**.

## Architecture & File Map

- `src/card3d.gleam` — Application logic & editable content:
  - `secret` (`"250825"`), `max_digits` (`6`)
  - `pc_tutorial`, `mobile_tutorial` (initial black tutorial overlay copy)
  - `left_note`, `right_note` (texts for the two side-wall notes)
  - `add_digit`, `remove_digit`, `is_correct`, `next_angle` (`current +. pi`)
  - `main()` calls `show_intro(...)` -> `show_lock(...)` -> `start(image_url, back_text, next_angle)`
- `src/fx_ffi.mjs` — Shared UI, audio, snow, and canvas helpers:
  - `show_intro(pcText, mobileText, onStart)`: Fullscreen black tutorial screen with a 3D animated device preview (`WebGLRenderTarget` mini 3-wall room where every element shares the exact same uniform flat fill `#101016` and is differentiated solely by `#e8e4f3` outlines) above a compact bottom instruction text: desktop monitor with cursor sweeping left-to-right at random heights (PC) or tilting smartphone without cursor (mobile). Clicking/tapping unlocks Web Audio API, preloads WAVs, requests iOS motion permission, fades the tutorial to black with a brief loading spinner, disposes the tutorial WebGL context, mounts the room behind the curtain, and smoothly fades into the room.
  - `playSound(name)`: Low-latency Web Audio API playback for `docs/sounds/{tecla,aceptar,error}.wav`.
  - `startLoop(name, opts)` / `stopLoop(name, opts)`: Smooth fade-in/fade-out looping audio for `docs/sounds/{sala,tarjeta}.wav` (gracefully silent if files are absent).
  - `makePolygonGeometry(points, depth, bevel)` / `makeQuadGeometry(points)`: Shared extruded/planar irregular polygon geometry builders with normalized `[0, 1]` UVs.
  - `createSnow(scene, opts)`: Shared soft-flake `THREE.Points` snowfall particle system.
  - `toTexture` / `wrapText`: Shared canvas helpers.
- `src/lock_ffi.mjs` — Screen 1 (Dark neutral room lit from below camera by a rotating "lava lamp" rig in purple, magenta, and pinkish-cyan, handwritten `Caveat` paper notes with crimson tape and subtle emissive readability, irregular orchid-plum & pastel-lavender 3D keypad with separated top display, 3 rose-gold connecting brackets, 4 protruding corner screws, 12 asymmetric polygon keys, snow, looping `sala.wav`):
  - Mouse horizontal + slight vertical movement (PC) and `deviceorientation` gyroscope (mobile) rotate camera yaw (`MAX_YAW` 60°), subtle vertical pitch (`MAX_PITCH` 7° on PC), and subtle lateral roll (`MAX_ROLL` 3.2° via `YXZ` rotation order); `lavaRig.rotation.y` follows `yaw`.
  - Plays `tecla.wav` on key press, `aceptar.wav` on valid code, `error.wav` on invalid code.
  - Supports 3D raycasted clicks/taps and physical keyboard (`0-9`, `Backspace`, `Enter`).
  - Auto-submits on 6 *incorrect* digits (3 red blinks + horizontal shake + clear). Correct code requires pressing `Enter` (`↵`), turns green, fades out `sala.wav` and visuals, calls `cleanup()`, and invokes `onUnlock()`.
  - Append `?debug` to the URL to show a live sensor telemetry overlay (`isSecureContext`, `sensorEvents`, `alpha/beta/gamma`, `yaw`, `roll`).
- `src/card_ffi.mjs` — Screen 2 (Christmas-themed floating 2:3 3D card with falling snow and looping `tarjeta.wav`):
  - Renders front image (`docs/imagen.jpg` or URL) cropped like CSS `cover` inside a warm ivory/gold frame, and centered wrapped `back_text` on the back.
  - Clicking the card calls Gleam's `next_angle` (+180° / `π` rad) for smooth rotation.
- `index.js` — esbuild entry point importing `main` from `./build/dev/javascript/card3d/card3d.mjs`.
- `docs/` — **GitHub Pages publish directory** (`index.html` loading Google Font `Caveat`, `imagen.jpg`, `sounds/` for `tecla.wav`, `aceptar.wav`, `error.wav`, `sala.wav`, `tarjeta.wav`, and generated `bundle.js`). **Do not rename `docs/`** unless also switching GitHub Pages from branch-based `/docs` deployment to a custom GitHub Actions workflow.

## Build, Serve & Deploy Commands

Run from the repository root (`card3d/`):

- `npm run build`: Runs `gleam build && esbuild index.js --bundle --minify --outfile=docs/bundle.js`.
- `npm run serve`: Serves `docs/` via `npx -y serve docs`.
- `npm run dev`: Runs `build` then `serve`.

**Important rules when making changes:**
1. Changes in `src/` require re-running `npm run build` before testing or pushing.
2. `docs/index.html` must keep `<script src="bundle.js"></script>` inside `<body>`.
3. `node_modules/` is gitignored; `docs/bundle.js` and image assets in `docs/` **must** be committed for GitHub Pages.
4. If changing `secret` length, update both `max_digits` in `src/card3d.gleam` and `MAX_DIGITS` in `src/lock_ffi.mjs`.
5. Keep the FFI function names, parameter counts, and parameter types synchronized between `@external(javascript, ...)` in `src/card3d.gleam` and exports in `src/lock_ffi.mjs` / `src/card_ffi.mjs`.

## Known Gotchas & Constraints

- **Mobile gyroscope requires HTTPS (or `localhost`)**: Testing over `http://192.168.x.x:3000` blocks `deviceorientation` silently in Chrome/Safari. Use GitHub Pages, a Cloudflare tunnel (`cloudflared tunnel --url http://localhost:3000`), or Chrome flags/USB port forwarding to test over a secure context.
- **iOS permission**: `DeviceOrientationEvent.requestPermission()` is triggered on `pointerup` (first tap).
- **Security model**: Static client-side app; `secret` is embedded in `docs/bundle.js` and images in `docs/` are publicly fetchable.
- **Windows PowerShell**: If `npm` fails with a script execution policy error, `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` or CMD resolves it.

# VANGUARD: TACTICAL OPS — Pure HTML5, CSS3 & JavaScript 3D FPS

A complete, playable 3D first-person tactical shooter built purely with **HTML5, CSS3, ES6+ JavaScript, Three.js (CDN), WebGL, Pointer Lock API, Web Audio API, and LocalStorage** — **zero build tools or Node.js required**.

## Quick Start

Open with any static web server (VS Code **Live Server**, **GitHub Pages**, or Python):

```bash
python3 -m http.server 5173
```

Then open **http://localhost:5173** in your browser.

## Project Structure

- `index.html` — Main HTML5 entry point with Three.js ES module importmap
- `styles/main.css` — Complete dark tactical FPS UI & HUD styling
- `main.js` — Application bootstrap
- `src/core/` — 3D GameEngine, Procedural PBR Textures, ParticleSystem, LocalStorage persistence
- `src/player/` — First-person Pointer Lock controller
- `src/physics/` — AABB collision detection & raycasting
- `src/weapons/` — 18 original 3D weapons & grenades with skins and animations
- `src/enemies/` — Articulated full-body 3D Counter-Terrorist & Terrorist characters
- `src/ai/` — Tactical AI bots (4 difficulties, patrol, strafe, bomb plant/defuse)
- `src/maps/` — 5 playable 3D maps (Desert Strike, Urban Warfare, Industrial Zone, Military Base, Snow Operations) with Day/Night lighting
- `src/gameModes/` — 8 game modes & 6 progression stages
- `src/audio/` — Procedural Web Audio API sound synthesizer
- `src/ui/` — Interactive Main Menu, HUD, Minimap, Buy Menu, Scoreboard, Settings & Profile

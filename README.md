# THE ROOM (`《房间》`)

> **English** | [简体中文](./README_ZH.md)

*What machines did for you, your hands must do again.*

**THE ROOM** is a compact, atmospheric 2D top-down pixel narrative puzzle game built entirely with **vanilla HTML5 Canvas 2D, zero-dependency JavaScript, and procedural WebAudio** — no game engines, no bundlers, and no external image or audio assets.

Living alone in a hyper-automated 12th-floor smart apartment, you wake up on the fourth day of a citywide power, network, and cloud outage. With every automated convenience gone silent, you must walk through your darkened apartment, relearn ordinary physical actions by hand, make a quiet choice when your elderly neighbor knocks from across the balcony, and descend twelve dark concrete floors to find what waits outside.

---

## Screenshots

### Title Screen & Bilingual Switcher
![Title Screen](docs/main-panel.png)

### Act I · Managed Morning (CloudNest AI Routine)
![Act I Bedroom](docs/start-room.png)

### Act II · Outage Day 4 (Flashlight Lighting & Field-Note Inspection)
![Act II Living & Kitchen with Inspection Sidebar](docs/mid-room.png)

---

## Features

- **Zero-Asset Procedural Pixel Art**:
  - `480×270` logical world scaled `3×` nearest-neighbor to a `1440×810` crisp Canvas with high-DPI typography.
  - 38-color warm-wood / teal-shadow palette, pre-baked static room layers, ordered 4×4 Bayer shading, `20×32` 4-direction×4-frame character SpriteSheet, and pooled pixel particles (dust motes, steam, sparks, embers).
  - Real-time 6-Pass Render Pipeline featuring `destination-out` offscreen lighting, mouse-aimed flashlight cone, half-resolution selective Bloom, and on-demand `getImageData/putImageData` blackout Glitch effects.
- **Tactile Everyday Micro-Interactions**:
  - Drag the bedroom curtains open by hand to let moonlight pour across the floor.
  - Slide open a dead vacuum robot to scavenge its battery, then manually tune an analog shortwave radio (`96.4 MHz`).
  - Rotate a manual can opener around a tin lid and strike a match to cook your last two hot meals.
  - Pry open a dead cloud smart-lock's emergency cover (with tactile difference between a neighbor's screwdriver and a scavenged coin), insert a brass spare key, and turn the deadbolt `90°`.
- **Dual-Channel Narrative & Quiet Choice**:
  - In-world floating thought bubbles + a *Disco Elysium*-inspired right-side inspection sidebar with four distinct inner voices (`STILLNESS`, `HABIT`, `MEMORY`, `BODY`) and state-aware observations.
  - Sharing a meal with your elderly neighbor across the balcony changes both your Day 5 morning tool and your descent down the 12-story concrete stairwell (solitary cold flashlight vs. warm lantern companion with breadcrumb-trail delayed following).
- **100% Procedural WebAudio Soundscape & Felt-Piano BGM**:
  - Synthesized ambient layers, concrete stairwell echo footsteps, real-time radio static/signal mixing, morning birdsong, and sparse felt-piano BGM (silenced automatically on the balcony and stairwell).
- **Interactive Dev Studio (`✦ DEV STUDIO`)**:
  - Accessible from the bottom-right of the title screen — a walkable 4-zone in-game exhibition hall where you can live-toggle render passes, inspect the `lightCanvas` mask, watch real-time SpriteSheet slicing, visualize the breadcrumb trail follower, and audition procedural WebAudio synths.
- **Full Bilingual Support (English / 简体中文)**:
  - Instant live toggle on the title screen (or launch directly with `?lang=en` / `?lang=zh`).

---

## Quick Start

No build step or installation required:

1. **Open directly**: Double-click `demo/index.html` in Chrome, Edge, or Firefox (`file://` fully supported).
2. **Or run a local server**:
   ```bash
   cd demo
   python3 -m http.server 8125
   ```
   Then open `http://localhost:8125/` (or `http://localhost:8125/?lang=en`).

### Controls

| Input | Action |
|---|---|
| `WASD` / Arrow Keys | Move character |
| Mouse Move | Aim flashlight & inspect objects |
| Left Click / Drag | Interact, drag curtains, operate workbench modals, advance dialogue |
| Hold `Tab` | Pulse-highlight all interactive & unread objects |
| `M` | Toggle audio mute |
| `Space` / Click | Advance black-screen transitions |

---

## Project Structure

```text
Room/
├─ README.md                 # English documentation
├─ README_ZH.md              # Chinese documentation
├─ docs/                     # Gameplay screenshots
└─ demo/
   ├─ index.html             # Single-Canvas entry point
   ├─ css/style.css          # Strict 16:9 responsive viewport styling
   └─ js/
      ├─ 01_core/            # Engine, GameState, EventBus, Camera, InputManager, I18N
      ├─ 02_render/          # 6-Pass RenderPipeline, SpriteCache, LightSystem, Particles, PostFX
      ├─ 03_audio/           # Procedural WebAudio SFX, Ambience & Felt-Piano BGM
      ├─ 04_gameplay/        # RoomScene base, Player, MicroInteraction base, Hunger, Thought, Monologue
      ├─ 05_interactions/    # Curtain drag, Radio tuning, Can opener & match cooking, Smart lock
      ├─ 06_scenes/          # Cover, Bedroom, Living-Kitchen, Balcony, Entryway, Stairwell, Ending, DevLab & Lore (ZH/EN)
      ├─ 07_ui/              # High-DPI HUD, Overlays, Monologue Sidebar, UI Primitives
      └─ main.js             # Application bootstrapper
```

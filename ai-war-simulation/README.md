# Two Minds at War — AI War Simulation

An interactive 3D simulation of a **fictional** war between two nations on an invented planet, **Terra Nova**. Each nation's military is run by its own AI:

| | **AEGIS** (Aurelion Federation) | **HYDRA** (Kharvos Dominion) |
|---|---|---|
| Design | Central brain + regional edge nodes | Distributed swarm, peer-to-peer mesh |
| Autonomy | Human-on-the-loop for every lethal order | Units act on local AI consensus |
| Strength | Explainable, rejects spoofed data | Very fast, no single point of failure |
| Weakness | Slower kill-chain, core is a target | Fooled by decoys, launch-on-warning risk |

## What you see
- A procedurally generated globe with two continents, the contested **Shard Archipelago** and the **Meridian Sea**. No real countries or places appear.
- 140+ assets across command, space, sensors, air defence (dome interceptors, medium-range and long-range SAMs, BMD), the air force, navy, army, strike forces, nuclear forces and cyber units.
- Live network links (direct, satellite, peer mesh, jammed, VLF), data pulses travelling up the network and order pulses travelling down.
- 7 phases: Watch → Cyber & EW → Air & Missile → Naval → Archipelago land battle → Nuclear threshold → Ceasefire, followed by a debrief.
- Tap any asset to open its inspector:
  - **Overview**
  - **Network:** the live chain to its node, AI core and human command
  - **Decision:** objective weights, parameters and the last decision's inputs and score
  - **Comms:** a live message log
  - **Orders:** the orders it has received
  - **Pros/Cons**

## Controls
Drag to rotate · scroll or pinch to zoom · 🎥 toggles the auto camera director · 1×/2×/4× sets the speed · ◫ shows the map layers · ? opens the legend.

## Tech
Plain HTML/CSS/ES modules, with **Three.js r170** (OrbitControls, UnrealBloom) and **Bootstrap 5.3** vendored in `lib/`. There is no build step. Serve the folder statically; opening it via `file://` won't work, because ES modules need a server.

```
ai-war-simulation/
├── index.html        loader (real download progress + ETA), intro panel, HUD
├── css/style.css
├── js/terrain.js     procedural planet (noise, continents, land mask)
├── js/world.js       globe textures, atmosphere, clouds, stars, labels
├── js/data.js        factions, equipment catalog, order of battle, phases
├── js/units.js       procedural 3D models, icons, coverage domes, jammers
├── js/fx.js          particles, explosions, shockwaves, nuclear effects, trails
├── js/sim.js         AI engines, comms network, engagements, scripted beats
├── js/ui.js          HUD, inspector tabs, alerts, debrief
├── js/main.js        renderer, camera director, picking, loop
└── lib/              three.js + bootstrap (MIT)
```

*All names, stats and events are illustrative and simplified for education.*

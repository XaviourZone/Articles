# AI at War — Real-World Defence AI Simulation

An interactive 3D globe showing how national military AI networks would **sense, decide and fight** across four real flashpoints. It uses public, approximate data:

| Theatre | Sides | Status (Dec 2026) |
|---|---|---|
| Russia – Ukraine | Ukraine vs Russia | Active war |
| Iran war | Israel + United States vs Iran + Houthis | Active since 28 Feb 2026; ceasefire since April, Hormuz incidents continue |
| India – Pakistan (LoC) | India vs Pakistan | Hypothetical escalation |
| Taiwan Strait & W. Pacific | Taiwan + United States + Japan vs China | Hypothetical |

**What you can do**
- Real Earth (day/night imagery, terrain normals, clouds, atmosphere), real borders, nations at war tinted, and indicative front lines: the Ukraine front, the Line of Control, the Taiwan Strait median line and the Hormuz shipping lane.
- About 330 assets with silhouette icons: S-400, Patriot, Iron Dome, Arrow, THAAD, Akash, HQ-9, Rafale, J-10C, F-35, J-20, carriers, submarines, Shahed and Harop drones, sea drones, rocket forces and strategic forces. All sit at public, city-level locations; anything marked "notional" has no public location.
- Tap any icon to open six tabs:
  - **Overview**
  - **Network:** the live chain to its national AI, the coalition link and human command
  - **Decision:** objective weights, parameters and the last decision's score
  - **Comms**
  - **Orders**
  - **Pros/Cons**
- Each theatre runs seven phases: Watch → Cyber & EW → Strike war → Air & sea → Front line → Nuclear threshold (alerts only, **never launched**) → De-escalation.

**Disclaimer:** this is a hypothetical, educational simulation. Combat outcomes are randomised and are not predictions. The AI names refer to real public programmes (CJADC2, IACCS, Akashteer, JADGE, Delta, NTsUO); their behaviour here is illustrative.

**Tech:** plain ES modules with Three.js r170 (custom Earth shader, bloom) and Bootstrap 5.3, all vendored in `lib/`. There is no build step. Earth textures come from the three.js examples and borders from Natural Earth (public domain). Serve the folder statically.

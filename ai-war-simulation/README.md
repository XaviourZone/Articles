# AI at War — Real-World Defence AI Simulation

An interactive 3D globe showing how national military AI networks would **sense, decide and fight** across four real flashpoints. It uses public, approximate data:

| Theatre | Sides | Status (Dec 2026) |
|---|---|---|
| Russia – Ukraine | Ukraine vs Russia | Active war |
| Iran war | Israel + United States vs Iran + Houthis | Active since 28 Feb 2026; ceasefire since April, Hormuz incidents continue |
| India – Pakistan (LoC) | India vs Pakistan | Hypothetical escalation |
| Taiwan Strait & W. Pacific | Taiwan + United States + Japan vs China | Hypothetical |

**v4 additions**
- **About 30-second autoplay**: a cinematic camera tours all four conflict zones. Clicking or dragging the map hands you control and stops the autoplay. The ▶ Autoplay button restarts it.
- **New map controls**: drag pans the ground under your finger, scroll or pinch zooms smoothly, and right-drag or two fingers rotate and tilt, with inertia. A **North-up** button resets the orientation. The playback-speed buttons and the debrief have been removed.
- **National AI models** appear as holograms at each country's geographic centre. Animated data flows show satellites downlinking to the AI model, the AI model tasking its forces through regional nodes, and kill chains (satellite → AI → launcher) on every strike.
- **Bottom taskbar** with buttons for each conflict zone (Ukraine vs Russia, Israel & US vs Iran, India vs Pakistan, Taiwan · US · Japan vs China) and the tools.
- **Expanded Indian order of battle**:
  - **IAF**: Rafale, Su-30MKI (including BrahMos-A), MiG-29, Mirage 2000, Jaguar and Tejas squadrons; Netra and Phalcon AWACS; Il-78 tankers; Apache, Prachand and Chinook helicopters; four S-400 sectors plus Akash, MRSAM and SPYDER.
  - **Army**: strike-corps armour, Pinaka, K9 Vajra, M777, BrahMos and Pralay.
  - **Navy**: Western and Eastern Fleets, both carrier groups, P-8I and MQ-9B.
  - **Satellites**: Cartosat-3, EMISAT, GSAT-7/7A and NavIC.
- The India–Pakistan scenario is weighted toward India's larger, integrated force.

**v3 additions**
- Detailed procedural 3D models (fighters by family — stealth, delta-canard, twin-tail, single-engine; B-2, Tu-95/B-52, Tu-160/B-1; AWACS with spinning rotodomes; helicopters; tankers; maritime patrol; drones), warships with superstructure/VLS/guns/masts, carriers with jets on deck, submarines, tanks, SAM launchers, radars, launchers and bases. Models scale up when zoomed out so they stay readable.
- 31 naval task groups (carrier strike groups, amphibious groups, Black Sea Fleet, IRGC swarms, Western Fleet, PLAN carrier groups, Japanese escort flotillas, etc.) moving in formation, with ship wakes and aircraft contrails.
- Run the whole war in **30 s, 1 min or 1 min 30 s**.
- **Auto tour**: when you stop touching, the camera flies chase-cam shots of aircraft, fleets, missiles in flight and major events. Touch to take over; it resumes after a few seconds.
- Zoom-adaptive controls (slow, precise rotation near the ground), and overlays fade as you zoom in.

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

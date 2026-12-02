// Fictional factions, equipment catalog and order of battle.
// All names are invented. Equipment classes are generic real-world categories
// (e.g. "short-range dome interceptor", "long-range SAM") with illustrative stats only.

export const FACTIONS = {
  A: {
    id: 'A', name: 'Aurelion Federation', short: 'AURELION', ai: 'AEGIS',
    aiFull: 'Adaptive Engagement & Global Integrated Sentinel',
    color: 0x3fb6ff, css: '#3fb6ff', dark: '#0d3a5c',
    doctrine: 'Centralised brain · Human-on-the-loop · Explainable decisions',
    autonomy: 'Level 3 — AI recommends & executes defence; humans approve every offensive/lethal strike',
    weights: { 'Protect population': 0.30, 'Preserve own force': 0.25, 'Achieve objective': 0.20, 'Minimise escalation': 0.25 },
    model: 'Transformer world-model · 1.8T params · 4 redundant data centres',
    salvo: 1, pkBonus: 0.06, humanDelay: 0.9,
  },
  K: {
    id: 'K', name: 'Kharvos Dominion', short: 'KHARVOS', ai: 'HYDRA',
    aiFull: 'Hyper-Distributed Response Array',
    color: 0xff4b3e, css: '#ff4b3e', dark: '#5c1610',
    doctrine: 'Distributed swarm brain · High autonomy · Speed-first',
    autonomy: 'Level 4 — units act on local AI; humans set intent, intervene by exception',
    weights: { 'Protect population': 0.15, 'Preserve own force': 0.20, 'Achieve objective': 0.45, 'Minimise escalation': 0.20 },
    model: 'Swarm of 9,000 edge models · peer-to-peer consensus · no single core',
    salvo: 2, pkBonus: 0.0, humanDelay: 0.0,
  },
};

export const CITIES = [
  { side: 'A', name: 'Valoria (capital)', lat: 32, lon: -61, pop: 8.4 },
  { side: 'A', name: 'Port Seren', lat: 10, lon: -40, pop: 3.1 },
  { side: 'A', name: 'Ironhold', lat: 46, lon: -82, pop: 2.2 },
  { side: 'A', name: 'Calden', lat: -12, lon: -58, pop: 1.6 },
  { side: 'K', name: 'Drakmar (capital)', lat: 27, lon: 61, pop: 9.1 },
  { side: 'K', name: 'Tarsk Port', lat: 10, lon: 42, pop: 2.8 },
  { side: 'K', name: 'Karath', lat: 44, lon: 84, pop: 2.4 },
  { side: 'K', name: 'Vel-Mora', lat: -10, lon: 60, pop: 1.9 },
];

// ---------- Equipment catalog ----------
// cat: c2 | space | sensor | ad | air | sea | land | strike | strategic | civil
export const TYPES = {
  core: {
    label: 'AI Command Core', cat: 'c2', glyph: 'AI', names: { A: 'AEGIS Core · Valoria', K: 'HYDRA Prime Cluster · Drakmar' },
    desc: 'Hardened underground data centre hosting the national military AI. Fuses every sensor feed into one Common Operational Picture, predicts enemy actions and issues orders to every unit.',
    sensors: ['Fused feed from all national sensors'], weapons: ['None — issues orders'],
    comms: 'Fibre backbone + SATCOM + HF backup', hp: 400,
    pros: ['Sees the whole battlespace at once', 'Thousands of decisions per second', 'Coordinates air, sea and land as one force'],
    cons: ['High-value target for missiles and cyber attacks', 'Errors propagate to every unit', 'Needs huge power and cooling'],
  },
  node: {
    label: 'Regional Edge Node', cat: 'c2', glyph: 'N', names: { A: 'AEGIS Edge Node', K: 'HYDRA Mesh Hub' },
    desc: 'Mobile edge data centre that runs a local copy of the AI. Relays orders and keeps fighting if the link to the core is cut.',
    sensors: ['Regional radar & unit feeds'], weapons: ['None'], comms: 'Tactical data link + fibre + SATCOM', hp: 160,
    pros: ['Low-latency local decisions', 'Survives core outage'], cons: ['Jamming and cyber target', 'Limited compute'],
  },
  sat_isr: {
    label: 'ISR Satellite', cat: 'space', glyph: 'S', names: { A: 'Argus ISR Sat', K: 'Oko-K ISR Sat' },
    desc: 'Imaging + radar satellite in low orbit. On-board AI detects ships, launchers and troop movement and downlinks only the important tracks.',
    sensors: ['Synthetic-aperture radar', 'Electro-optical imaging', 'Signals intelligence'], weapons: ['None'], comms: 'Laser cross-link + Ka-band downlink', hp: 60,
    pros: ['Global coverage', 'Very hard to hide from'], cons: ['Predictable orbit', 'Vulnerable to anti-satellite attack and jamming'],
  },
  sat_com: {
    label: 'Comms Satellite', cat: 'space', glyph: 'C', names: { A: 'Relay-Star', K: 'Svyaz-Net' },
    desc: 'Communications relay. Becomes the backup path for orders when ground links are jammed or destroyed.',
    sensors: ['—'], weapons: ['None'], comms: 'Ka/Ku-band, laser mesh', hp: 60,
    pros: ['Beyond-line-of-sight comms', 'Backup when ground network fails'], cons: ['Higher latency', 'Bandwidth limited'],
  },
  ewr: {
    label: 'Early-Warning Radar', cat: 'sensor', glyph: 'R', names: { A: 'Longsight EWR', K: 'Volna EWR' },
    desc: 'Long-range radar that detects aircraft and missiles hundreds of kilometres away. AI classifies tracks and filters decoys.',
    sensors: ['AESA radar 360°'], weapons: ['None'], comms: 'Fibre + tactical data link', hp: 90, sensorRange: 22,
    pros: ['Early detection gives interceptors time', 'AI filters clutter'], cons: ['Emits — easy to locate and strike', 'Fixed site'],
  },
  dome: {
    label: 'Short-Range Dome Interceptor', cat: 'ad', glyph: 'D', names: { A: 'Aegis Dome', K: 'Shieldwall' },
    desc: 'Short-range rocket, drone and cruise-missile defence (Iron Dome class). AI predicts impact point and only fires at threats that would hit defended areas.',
    sensors: ['Fire-control radar'], weapons: ['Short-range interceptors'], comms: 'Tactical data link to battle manager', hp: 80,
    range: 5, ammo: 24, interceptor: 'int_short', pk: { rocket: .9, shell: .85, cruise: .75, antiship: .7, atgm: .7, ballistic: .35, hypersonic: .1, icbm: 0, slbm: 0, aircraft: .5 },
    pros: ['Cheap interceptors', 'Ignores rockets that will miss'], cons: ['Short range', 'Saturated by large salvos'],
  },
  mrsam: {
    label: 'Medium-Range SAM', cat: 'ad', glyph: 'M', names: { A: 'Guardian PAC', K: 'Vigil-M' },
    desc: 'Medium-range air and missile defence (Patriot class). Defends bases against aircraft, cruise and short-range ballistic missiles.',
    sensors: ['Phased-array radar'], weapons: ['Hit-to-kill interceptors'], comms: 'Tactical data link', hp: 90,
    range: 9, ammo: 14, interceptor: 'int_long', pk: { cruise: .8, antiship: .75, ballistic: .65, hypersonic: .3, rocket: .6, aircraft: .8, icbm: 0, slbm: 0 },
    pros: ['Handles ballistic & cruise threats', 'Mobile'], cons: ['Expensive interceptors', 'Radar emits'],
  },
  lrsam: {
    label: 'Long-Range SAM', cat: 'ad', glyph: 'L', names: { A: 'Sentinel-LR', K: 'Triumvir-400' },
    desc: 'Long-range layered air-defence system (S-400 class) with several missile types. Creates a no-fly bubble hundreds of kilometres wide.',
    sensors: ['Long-range surveillance radar', 'Engagement radar'], weapons: ['Long / medium / short interceptors'], comms: 'Tactical data link + fibre', hp: 110,
    range: 16, ammo: 18, interceptor: 'int_long', pk: { aircraft: .85, cruise: .75, antiship: .7, ballistic: .6, hypersonic: .35, rocket: .5, icbm: 0, slbm: 0 },
    pros: ['Huge engagement bubble', 'Denies enemy air power'], cons: ['Priority target for strikes', 'Struggles vs hypersonic'],
  },
  bmd: {
    label: 'Ballistic Missile Defence', cat: 'ad', glyph: 'B', names: { A: 'Halo BMD', K: 'Zenith BMD' },
    desc: 'High-altitude ballistic-missile defence (THAAD class). The only layer that can attempt to stop ICBMs and nuclear warheads.',
    sensors: ['X-band radar', 'Space early-warning cue'], weapons: ['Exo-atmospheric kill vehicles'], comms: 'Fibre + SATCOM', hp: 100,
    range: 22, ammo: 8, interceptor: 'int_bmd', pk: { ballistic: .85, icbm: .55, slbm: .55, hypersonic: .25 },
    pros: ['Last line against nuclear missiles'], cons: ['Very expensive, few interceptors', 'Can be overwhelmed by decoys'],
  },
  airbase: {
    label: 'Air Base', cat: 'land', glyph: 'AB', names: { A: 'Aurelion Air Base', K: 'Kharvos Air Base' },
    desc: 'Runways, hangars and fuel. AI schedules sorties, maintenance and refuelling to keep aircraft available.',
    sensors: ['Airfield radar'], weapons: ['—'], comms: 'Fibre + tactical link', hp: 140,
    pros: ['Projects air power'], cons: ['Fixed, well-known location'],
  },
  fighter: {
    label: 'Multirole Fighter', cat: 'air', glyph: 'F', names: { A: 'F-50 Talon', K: 'K-57 Viper' },
    desc: 'Stealth multirole fighter with an AI co-pilot that manages sensors, threat warnings and weapon cueing while the pilot decides.',
    sensors: ['AESA radar', 'IR search & track', 'Radar warning'], weapons: ['Air-to-air missiles'], comms: 'Low-probability-of-intercept data link', hp: 40,
    range: 7, ammo: 6, pk: { aircraft: .55, drone: .7 },
    pros: ['AI handles sensor overload', 'Faster threat reaction'], cons: ['Pilot can be over-trusting', 'Data link can be jammed'],
  },
  bomber: {
    label: 'Stealth Bomber', cat: 'air', glyph: 'BM', names: { A: 'B-9 Nightshade', K: 'Kr-160 Dusk' },
    desc: 'Long-range stealth bomber that launches cruise missiles from stand-off range. AI plans routes around enemy SAM bubbles.',
    sensors: ['Passive sensors', 'Terrain-mapping radar'], weapons: ['Stand-off cruise missiles'], comms: 'SATCOM', hp: 60, ammo: 4,
    pros: ['AI threat-avoidance routing', 'Huge payload'], cons: ['Few and very expensive'],
  },
  awacs: {
    label: 'Airborne Early Warning', cat: 'air', glyph: 'AW', names: { A: 'E-9 Skywatch', K: 'A-70 Overseer' },
    desc: 'Flying radar that sees low-flying aircraft and missiles over the sea, feeding tracks into the AI in real time.',
    sensors: ['Rotating radome radar 400 km'], weapons: ['None'], comms: 'Data link hub for fighters', hp: 50, sensorRange: 18,
    pros: ['Sees over the horizon'], cons: ['High-value target'],
  },
  male_drone: {
    label: 'Armed Recon Drone', cat: 'air', glyph: 'UV', names: { A: 'MQ-40 Kestrel', K: 'Shrike-7' },
    desc: 'Long-endurance drone that loiters for 30+ hours. Edge AI spots targets; strike approval routed to a human.',
    sensors: ['EO/IR turret', 'Ground-moving-target radar'], weapons: ['Precision light missiles'], comms: 'SATCOM', hp: 25, ammo: 4,
    pros: ['Persistent surveillance', 'No pilot at risk'], cons: ['Slow, easy to shoot down', 'Link-dependent'],
  },
  swarm: {
    label: 'Autonomous Drone Swarm', cat: 'air', glyph: 'SW', names: { A: 'Wasp Swarm ×48', K: 'Locust Swarm ×64' },
    desc: 'Dozens of small drones sharing one swarm AI. They split up, re-form and attack from many directions to overwhelm defences.',
    sensors: ['Cameras on every drone', 'Swarm mesh sharing'], weapons: ['Loitering munitions'], comms: 'Drone-to-drone mesh', hp: 30,
    pros: ['Overwhelms defences', 'Cheap, expendable'], cons: ['Hard to control precisely', 'Vulnerable to EW and lasers'],
  },
  carrier: {
    label: 'Aircraft Carrier', cat: 'sea', glyph: 'CV', names: { A: 'AV Resolute', K: 'KNS Leviathan' },
    desc: 'Floating air base and fleet command ship. AI orchestrates the entire strike group — sensors, escorts and aircraft.',
    sensors: ['3D air search radar', 'Fleet fusion centre'], weapons: ['Close-in defence'], comms: 'SATCOM + fleet data link', hp: 260,
    range: 3, ammo: 10, interceptor: 'int_short', pk: { antiship: .4, cruise: .4, hypersonic: .05 },
    pros: ['Fleet command hub', 'Massive sensor picture'], cons: ['Huge, priority target', 'Hypersonic threat'],
  },
  destroyer: {
    label: 'Air-Defence Destroyer', cat: 'sea', glyph: 'DD', names: { A: 'Vanguard-class DDG', K: 'Tempest-class DDG' },
    desc: 'Guided-missile destroyer with an AI combat-management system that tracks 100+ targets and assigns interceptors automatically.',
    sensors: ['Phased-array radar', 'Hull sonar'], weapons: ['Ship-launched interceptors', 'Anti-ship missiles'], comms: 'Fleet data link', hp: 140,
    range: 7, ammo: 18, interceptor: 'int_long', pk: { antiship: .7, cruise: .7, ballistic: .5, aircraft: .7, hypersonic: .25 },
    pros: ['Shields the fleet', 'Automated threat response'], cons: ['Magazine limits', 'Saturation attacks'],
  },
  frigate: {
    label: 'Frigate', cat: 'sea', glyph: 'FF', names: { A: 'Harbinger-class FFG', K: 'Squall-class FFG' },
    desc: 'Multi-mission escort hunting submarines and defending against missiles.',
    sensors: ['Towed sonar array', 'Radar'], weapons: ['Interceptors', 'Torpedoes'], comms: 'Fleet data link', hp: 100,
    range: 5, ammo: 10, interceptor: 'int_short', pk: { antiship: .6, cruise: .6, aircraft: .5, hypersonic: .15 },
    pros: ['AI sonar classification'], cons: ['Light air defence'],
  },
  ssn: {
    label: 'Attack Submarine', cat: 'sea', glyph: 'SS', names: { A: 'Trident-class SSN', K: 'Shadow-class SSN' },
    desc: 'Nuclear-powered hunter submarine. AI processes sonar to classify ships by sound signature.',
    sensors: ['Passive sonar', 'AI acoustic classifier'], weapons: ['Heavy torpedoes', 'Cruise missiles'], comms: 'Very-low-frequency radio (slow, one-way)', hp: 90, ammo: 6,
    pros: ['Stealthy', 'Hard to detect'], cons: ['Very limited comms — must act autonomously'],
  },
  ssbn: {
    label: 'Ballistic Missile Submarine', cat: 'strategic', glyph: 'SB', names: { A: 'Sovereign-class SSBN', K: 'Abyss-class SSBN' },
    desc: 'Carries nuclear missiles. Its survival guarantees second-strike deterrence. Launch requires human national command authority.',
    sensors: ['Passive sonar'], weapons: ['Submarine-launched ballistic missiles (nuclear)'], comms: 'VLF / ELF strategic link', hp: 120, ammo: 1,
    pros: ['Survivable deterrent'], cons: ['Any launch is catastrophic and irreversible'],
  },
  tank: {
    label: 'Main Battle Tank', cat: 'land', glyph: 'TK', names: { A: 'M-12 Paladin MBT', K: 'Bastion-9 MBT' },
    desc: 'Tank with AI target recognition and active protection that shoots down incoming anti-tank missiles.',
    sensors: ['Thermal sights', '360° cameras', 'Active-protection radar'], weapons: ['Main gun'], comms: 'Tactical radio mesh', hp: 60, range: 6, ammo: 20,
    pros: ['AI spots targets faster than crew', 'Active protection'], cons: ['Drones attack from above'],
  },
  ifv: {
    label: 'Infantry Fighting Vehicle', cat: 'land', glyph: 'IFV', names: { A: 'Warden IFV', K: 'Kurgan IFV' },
    desc: 'Armoured vehicle carrying infantry, sharing their wearable sensor data with the AI.',
    sensors: ['Day/night sights'], weapons: ['Autocannon', 'Anti-tank missiles'], comms: 'Tactical radio mesh', hp: 45, range: 4, ammo: 20,
    pros: ['Moves troops safely'], cons: ['Lighter armour'],
  },
  infantry: {
    label: 'Infantry Squad (wearables)', cat: 'land', glyph: 'INF', names: { A: 'Ranger Squad', K: 'Strelok Squad' },
    desc: 'Soldiers with smart helmets, biometric sensors and body cameras. The AI tracks each soldier’s health, fatigue, ammo and position.',
    sensors: ['Heart-rate & body temperature', 'Helmet cameras', 'GPS / inertial'], weapons: ['Rifles', 'Shoulder-fired missiles'], comms: 'Soldier radio mesh → IFV relay', hp: 30, range: 3, ammo: 30,
    pros: ['AI warns of fatigue & injury', 'Every soldier is a sensor'], cons: ['Privacy & data-leak risk', 'Radio emissions can reveal position'],
  },
  mlrs: {
    label: 'Rocket Artillery', cat: 'land', glyph: 'MLR', names: { A: 'Thunder MLRS', K: 'Hailstorm MLRS' },
    desc: 'Truck-mounted guided rocket launcher. AI computes firing solutions and shoot-and-scoot timing.',
    sensors: ['Fire-control computer'], weapons: ['Guided rockets'], comms: 'Fires network', hp: 50, range: 24, ammo: 24,
    pros: ['Long-range precision fires'], cons: ['Counter-battery radar finds it'],
  },
  sph: {
    label: 'Self-Propelled Howitzer', cat: 'land', glyph: 'SPH', names: { A: 'Anvil SPH', K: 'Molot SPH' },
    desc: 'Armoured artillery. AI matches each target with the best gun and shell type.',
    sensors: ['Counter-battery radar cue'], weapons: ['155 mm-class shells'], comms: 'Fires network', hp: 55, range: 14, ammo: 30,
    pros: ['High volume of fire'], cons: ['Shorter range'],
  },
  ew: {
    label: 'Electronic Warfare Unit', cat: 'land', glyph: 'EW', names: { A: 'Spectre EW', K: 'Krasukha-X EW' },
    desc: 'Jams enemy radars and data links and fakes radar tracks. Turns the electromagnetic spectrum into a weapon.',
    sensors: ['Wideband signals receiver'], weapons: ['Jammers', 'Spoofers'], comms: 'Tactical link', hp: 50, jamRange: 9,
    pros: ['Blinds enemy AI sensors', 'Creates decoys'], cons: ['Emits strongly — target for anti-radiation missiles'],
  },
  logistics: {
    label: 'Logistics Convoy', cat: 'land', glyph: 'LOG', names: { A: 'Supply Column', K: 'Supply Column' },
    desc: 'Fuel, food and ammunition trucks. AI predicts what each unit will need before it runs out and reroutes around threats.',
    sensors: ['Vehicle telemetry'], weapons: ['—'], comms: 'Logistics network', hp: 40,
    pros: ['Predictive resupply'], cons: ['Soft target'],
  },
  cruise: {
    label: 'Missile Launcher Battery', cat: 'strike', glyph: 'CM', names: { A: 'Longbow Strike Battery', K: 'Kalibr-X Battery' },
    desc: 'Launches cruise and short-range ballistic missiles. AI plans routes that hug terrain and avoid known SAM bubbles.',
    sensors: ['Targeting data from AI'], weapons: ['Cruise missiles', 'Short-range ballistic missiles'], comms: 'Fires network + SATCOM', hp: 60, ammo: 40,
    pros: ['Deep precision strike'], cons: ['Launch reveals position'],
  },
  hypersonic: {
    label: 'Hypersonic Launcher', cat: 'strike', glyph: 'HG', names: { A: 'Lance HGV Battery', K: 'Avangard-K Battery' },
    desc: 'Hypersonic glide vehicle launcher (Mach 5+). Manoeuvres in flight, so defences have very little time to react.',
    sensors: ['—'], weapons: ['Hypersonic glide vehicles (dual-capable)'], comms: 'Strategic link', hp: 70, ammo: 6,
    pros: ['Very hard to intercept'], cons: ['Dual-capable — enemy may assume nuclear'],
  },
  icbm: {
    label: 'ICBM Silo Field', cat: 'strategic', glyph: 'ICB', names: { A: 'Sky-Lance ICBM Field', K: 'Sarmat-K ICBM Field' },
    desc: 'Hardened silos with intercontinental nuclear missiles. Launch authority belongs to humans at national command.',
    sensors: ['—'], weapons: ['Intercontinental ballistic missiles (nuclear)'], comms: 'Strategic hardened link', hp: 200, ammo: 2,
    pros: ['Deterrence'], cons: ['Launch-on-warning risk if AI misreads data'],
  },
  ncb: {
    label: 'National Command Bunker', cat: 'strategic', glyph: 'NC', names: { A: 'Aurelion National Command', K: 'Kharvos Supreme Command' },
    desc: 'Where human leaders hold nuclear authority. AI can advise, but the two-person rule and leader codes are required to launch.',
    sensors: ['Fused strategic picture'], weapons: ['Nuclear release authority'], comms: 'Hardened strategic network', hp: 300,
    pros: ['Keeps humans in control of nuclear decisions'], cons: ['Minutes-long timelines pressure humans to trust AI'],
  },
  cyber: {
    label: 'Cyber Command', cat: 'c2', glyph: 'CY', names: { A: 'Aurelion Cyber Command', K: 'Kharvos Unit 74 Cyber' },
    desc: 'Offensive and defensive cyber operators supported by AI that finds vulnerabilities and detects intrusions in milliseconds.',
    sensors: ['Network intrusion sensors'], weapons: ['Cyber payloads'], comms: 'Isolated secure network', hp: 80,
    pros: ['Disables enemy systems without firing'], cons: ['Effects unpredictable'],
  },
  city: {
    label: 'City (civilian)', cat: 'civil', glyph: '◎', names: { A: '', K: '' },
    desc: 'Civilian population centre. Both AIs are told to protect civilians — but how strongly is a weighting that humans choose.',
    sensors: ['Civil defence sirens'], weapons: ['—'], comms: 'Civil alert network', hp: 1000,
    pros: [], cons: [],
  },
};

// Order of battle. Coordinates are approximate; land/sea snapping happens at load time.
// mirror() creates the Kharvos equivalent by flipping longitude.
const A_OOB = [
  ['core', 30, -64], ['ncb', 34, -69], ['cyber', 27, -67],
  ['node', 44, -76, 'North'], ['node', 10, -56, 'Central'], ['node', 16, -43, 'Coastal'],
  ['ewr', 22, -38], ['ewr', 2, -41], ['ewr', 36, -48],
  ['dome', 11, -41], ['dome', 31, -60], ['dome', 19, -40], ['dome', -8, -50],
  ['lrsam', 24, -44], ['lrsam', 5, -45], ['lrsam', 33, -66],
  ['mrsam', 14, -48], ['mrsam', 40, -56],
  ['bmd', 36, -62],
  ['airbase', 20, -52], ['airbase', 36, -72], ['airbase', 0, -52],
  ['cruise', 24, -50], ['cruise', 4, -48], ['hypersonic', 28, -54],
  ['icbm', 41, -66],
  ['tank', 20, -58], ['tank', 14, -50], ['ifv', 18, -56], ['infantry', 12, -46], ['mlrs', 16, -45], ['sph', 8, -48], ['ew', 12, -44], ['logistics', 22, -60],
  // Archipelago garrison (west islands)
  ['tank', 9, -9, 'isl'], ['tank', 5, -6, 'isl'], ['ifv', 7, -8, 'isl'], ['infantry', 6, -7, 'isl'], ['infantry', -12, -3, 'isl'], ['mlrs', -1, -16, 'isl'], ['sph', -12, -4, 'isl'], ['ew', 8, -6, 'isl'],
  // Navy
  ['carrier', 12, -28], ['destroyer', 17, -26], ['destroyer', 5, -25], ['destroyer', 12, -21], ['frigate', 22, -30], ['frigate', -2, -31],
  ['ssn', 8, -19], ['ssn', -2, -24], ['ssbn', 30, -28],
  // Air
  ['fighter', 20, -52], ['fighter', 20, -52], ['fighter', 0, -52], ['fighter', 0, -52], ['fighter', 36, -72], ['fighter', 36, -72],
  ['bomber', 36, -72], ['bomber', 36, -72], ['awacs', 20, -52],
  ['male_drone', 20, -52], ['male_drone', 0, -52], ['swarm', 16, -43],
];

export const OOB = [];
for (const [t, lat, lon, tag] of A_OOB) {
  OOB.push({ side: 'A', type: t, lat, lon, tag });
  // Kharvos is the near-mirror image. Archipelago garrison goes to the eastern islands.
  let klat = lat, klon = -lon;
  if (tag === 'isl') {
    const map = { '9,-9': [-3, 8], '5,-6': [-6, 5], '7,-8': [-4, 9], '6,-7': [-2, 6], '-12,-3': [16, 6], '-1,-16': [14, 7], '-12,-4': [15, 5], '8,-6': [-5, 7] };
    [klat, klon] = map[`${lat},${lon}`];
  }
  OOB.push({ side: 'K', type: t, lat: klat + (tag === 'isl' ? 0 : 1.5), lon: klon, tag });
}
// Kharvos gets one extra swarm (doctrine: mass), Aurelion one extra AWACS-linked drone
OOB.push({ side: 'K', type: 'swarm', lat: 13, lon: 46 });
OOB.push({ side: 'A', type: 'male_drone', lat: 36, lon: -72 });

export const SATS = [
  { side: 'A', type: 'sat_isr', inc: 35, phase: 0, period: 70, node: 0 },
  { side: 'A', type: 'sat_isr', inc: -25, phase: 2.2, period: 80 },
  { side: 'A', type: 'sat_com', inc: 8, phase: 1.2, period: 140 },
  { side: 'A', type: 'sat_com', inc: 55, phase: 4.0, period: 120 },
  { side: 'K', type: 'sat_isr', inc: -38, phase: 3.1, period: 72 },
  { side: 'K', type: 'sat_isr', inc: 28, phase: 5.0, period: 84 },
  { side: 'K', type: 'sat_com', inc: -10, phase: 0.6, period: 140 },
  { side: 'K', type: 'sat_com', inc: 60, phase: 2.5, period: 118 },
];

// Projectile kinds: speed in degrees of arc per sim-second; peak altitude factor.
export const PROJ = {
  cruise: { label: 'Cruise missile', speed: 3.2, peak: 0.04, color: 0xffb347, trail: 30, threat: 'cruise' },
  ballistic: { label: 'Ballistic missile', speed: 6, peak: 0.45, color: 0xff7043, trail: 40, threat: 'ballistic' },
  hypersonic: { label: 'Hypersonic glide vehicle', speed: 9, peak: 0.15, color: 0xff3df5, trail: 50, threat: 'hypersonic' },
  antiship: { label: 'Anti-ship missile', speed: 4, peak: 0.03, color: 0xffd54f, trail: 30, threat: 'antiship' },
  rocket: { label: 'Guided rocket', speed: 5, peak: 0.25, color: 0xffa726, trail: 18, threat: 'rocket' },
  shell: { label: 'Artillery shell', speed: 6, peak: 0.3, color: 0xffe082, trail: 10, threat: 'shell' },
  atgm: { label: 'Drone strike missile', speed: 5, peak: 0.05, color: 0xfff176, trail: 12, threat: 'atgm' },
  torpedo: { label: 'Heavy torpedo', speed: 1.6, peak: 0, color: 0x80deea, trail: 40, threat: 'torpedo', under: true },
  aam: { label: 'Air-to-air missile', speed: 7, peak: 0.02, color: 0xffffff, trail: 16, threat: 'aam' },
  int_short: { label: 'Short-range interceptor', speed: 6, peak: 0.2, color: 0x7cf7ff, trail: 14, interceptor: true },
  int_long: { label: 'Long-range interceptor', speed: 8, peak: 0.2, color: 0x7cf7ff, trail: 22, interceptor: true },
  int_bmd: { label: 'Exo-atmospheric kill vehicle', speed: 11, peak: 0.25, color: 0xb3ffff, trail: 30, interceptor: true },
  icbm: { label: 'ICBM (nuclear)', speed: 9, peak: 0.6, color: 0xff1744, trail: 70, threat: 'icbm', nuclear: true },
  slbm: { label: 'SLBM (nuclear)', speed: 9, peak: 0.55, color: 0xff1744, trail: 70, threat: 'slbm', nuclear: true },
};

export const PHASES = [
  { id: 0, t: 0, name: 'PHASE 1 · WATCH', desc: 'Satellites, radars and drones map the enemy. Both AIs build their “world model”. No shots fired.', esc: 1 },
  { id: 1, t: 35, name: 'PHASE 2 · CYBER & ELECTRONIC WAR', desc: 'Jammers switch on, data links are attacked, fake radar tracks are injected to fool the enemy AI.', esc: 2 },
  { id: 2, t: 70, name: 'PHASE 3 · AIR & MISSILE WAR', desc: 'Missile salvos against radars, air bases and air defences. Dome systems and long-range SAMs intercept.', esc: 3 },
  { id: 3, t: 132, name: 'PHASE 4 · NAVAL BATTLE', desc: 'Fleets close on the Shard Archipelago. Anti-ship missiles, ship air-defence and submarine torpedoes.', esc: 3 },
  { id: 4, t: 182, name: 'PHASE 5 · ARCHIPELAGO LAND BATTLE', desc: 'Artillery duels, tank fire and autonomous drone swarms fight for the islands.', esc: 4 },
  { id: 5, t: 230, name: 'PHASE 6 · NUCLEAR THRESHOLD', desc: 'An AI recommends nuclear use. Humans hold the codes — but the timelines are minutes.', esc: 5 },
  { id: 6, t: 288, name: 'PHASE 7 · CEASEFIRE & AFTERMATH', desc: 'De-escalation protocols, hotline, fallout and the cost of war.', esc: 2 },
];
export const SIM_END = 305;

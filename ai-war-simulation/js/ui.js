import { FACTIONS, TYPES, PHASES, SIM_END, PROJ } from './data.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const fmtT = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

const LINK_INFO = {
  ok: { label: 'DIRECT', proto: 'Tactical data link (encrypted, frequency-hopping)', color: 'var(--ok)' },
  sat: { label: 'VIA SATELLITE', proto: 'SATCOM Ka-band relay (beyond line-of-sight)', color: '#b388ff' },
  'jam-sat': { label: 'JAMMED → SATCOM', proto: 'Ground link jammed — rerouted through satellite', color: '#ff4081' },
  mesh: { label: 'PEER MESH', proto: 'Unit-to-unit mesh network (no central node)', color: '#ffa040' },
  'jam-mesh': { label: 'JAMMED → MESH', proto: 'Jamming — hopping through neighbouring units', color: '#ff4081' },
  vlf: { label: 'VLF (one-way)', proto: 'Very-low-frequency radio — receive only, minutes per message', color: '#4dd0e1' },
  cyber: { label: 'CYBER-COMPROMISED', proto: 'Node isolated after intrusion', color: '#ff00ff' },
  down: { label: 'LINK DOWN (EMP)', proto: 'Electronics disrupted by nuclear EMP', color: '#888' },
};

export class UI {
  constructor(sim, api) {
    this.sim = sim; this.api = api; this.sel = null; this.tab = 'overview';
    this.feedEl = $('#feed'); this.alerts = $('#alerts');
    // controls
    $$('[data-speed]').forEach(b => b.onclick = () => { api.setSpeed(+b.dataset.speed); $$('[data-speed]').forEach(x => x.classList.toggle('active', x === b)); });
    $('#btnPause').onclick = () => { const p = api.togglePause(); $('#btnPause').innerHTML = p ? '▶' : '❚❚'; $('#btnPause').classList.toggle('active', p); };
    $('#btnAuto').onclick = () => { const a = api.toggleAuto(); $('#btnAuto').classList.toggle('active', a); };
    $('#btnRestart').onclick = () => api.restart();
    $('#btnLayers').onclick = () => $('#layers').classList.toggle('show');
    $('#btnLegend').onclick = () => $('#legend').classList.toggle('show');
    $$('#layers input').forEach(i => i.onchange = () => { sim.layers[i.dataset.layer] = i.checked; api.layersChanged(); });
    $('#insClose').onclick = () => this.select(null);
    $('#insFollow').onclick = () => { const f = api.toggleFollow(); $('#insFollow').classList.toggle('active', f); };
    $$('#insTabs [data-tab]').forEach(b => b.onclick = () => { this.tab = b.dataset.tab; $$('#insTabs [data-tab]').forEach(x => x.classList.toggle('active', x === b)); this.renderTab(true); });
    $$('.fcard').forEach(c => c.onclick = () => { const core = sim.units.find(u => u.side === c.dataset.side && u.type === 'core'); if (core) api.selectUnit(core); });
    $('#feedToggle').onclick = () => $('#feedWrap').classList.toggle('collapsed');
    this.buildTimeline(); this.buildLegend();
    sim.on('feed', e => this.addFeed(e));
    sim.on('phase', p => this.setPhase(p));
    sim.on('alert', a => this.alert(a));
    sim.on('nuke', n => this.nukeFx(n));
    sim.on('end', () => setTimeout(() => this.debrief(), 2500));
    this.lastRender = 0;
  }

  reset() { this.feedEl.innerHTML = ''; this.alerts.innerHTML = ''; this.select(null); $('#nukePanel').classList.remove('show'); }

  buildTimeline() {
    const tl = $('#tlMarks'); tl.innerHTML = '';
    for (const p of PHASES) { const m = document.createElement('div'); m.className = 'tl-mark'; m.style.left = (p.t / SIM_END * 100) + '%'; m.title = p.name; m.innerHTML = `<span>${p.id + 1}</span>`; tl.appendChild(m); }
    const nk = document.createElement('div'); nk.className = 'tl-nuke'; nk.style.left = (239 / SIM_END * 100) + '%'; nk.textContent = '☢'; tl.appendChild(nk);
  }
  buildLegend() {
    const groups = {};
    for (const [k, T] of Object.entries(TYPES)) { if (k === 'city') continue; (groups[T.cat] ||= []).push([k, T]); }
    const names = { c2: 'Command & AI', space: 'Space', sensor: 'Sensors', ad: 'Air & Missile Defence', air: 'Air Force', sea: 'Navy', land: 'Army & Bases', strike: 'Strike', strategic: 'Nuclear / Strategic' };
    $('#legendBody').innerHTML = `<div class="lg-sym"><span class="sym a">AU</span> Aurelion (rectangle) <span class="sym k">KH</span> Kharvos (diamond) <span class="sym c">◎</span> City</div>
    <div class="lg-lines"><i style="background:#3fb6ff"></i>direct link <i style="background:#b388ff"></i>satellite <i style="background:#ffa040"></i>peer mesh <i style="background:#ff4081"></i>jammed <i style="background:#ffc14d"></i>order pulse <i style="background:#7cf7ff"></i>data pulse</div>` +
      Object.entries(groups).map(([c, arr]) => `<div class="lg-g"><b>${names[c]}</b>${arr.map(([k, T]) => `<span><em>${T.glyph}</em>${T.label}</span>`).join('')}</div>`).join('');
  }

  setPhase(p) {
    $('#phaseName').textContent = p.name; $('#phaseDesc').textContent = p.desc;
    const b = $('#phaseBanner'); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
  }

  addFeed(e) {
    const d = document.createElement('div');
    d.className = `fi ${e.level} ${e.side ? 's' + e.side : ''}`;
    d.innerHTML = `<time>${fmtT(e.t)}</time><span>${esc(e.text)}</span>`;
    this.feedEl.prepend(d);
    while (this.feedEl.children.length > 60) this.feedEl.lastChild.remove();
  }

  alert(a) {
    const d = document.createElement('div');
    d.className = `alertcard ${a.kind} ${a.side ? 's' + a.side : ''}`;
    d.innerHTML = `<div class="ah">${a.side ? `<span class="badge-ai">${FACTIONS[a.side].ai}</span>` : ''}${esc(a.title)}<button class="x">✕</button></div><div class="ab">${a.body}</div>${a.steps ? `<ol class="steps">${a.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}`;
    d.querySelector('.x').onclick = () => d.remove();
    this.alerts.prepend(d);
    if (a.steps) [...d.querySelectorAll('li')].forEach((li, i) => setTimeout(() => li.classList.add('done'), 900 + i * 1600));
    while (this.alerts.children.length > 2) this.alerts.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 11000); setTimeout(() => d.remove(), 12000);
  }

  nukeFx(n) {
    const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    const p = $('#nukePanel');
    const big = n.yield >= 1;
    p.innerHTML = `<div class="nh">☢ NUCLEAR DETONATION · ${n.onSea ? 'AT SEA' : 'ON LAND'} · ${n.kind.toUpperCase()}</div>
      <div class="ng">
        <div><b>${big ? '~300 kt' : '~10 kt'}</b><small>illustrative yield class</small></div>
        <div><b>${n.killed}</b><small>military units destroyed</small></div>
        <div><b>${Math.round(3.2 * n.yield * 4 * 111)} km</b><small>EMP / link-blackout radius</small></div>
        <div><b>${n.onSea ? 'Low' : 'Severe'}</b><small>fallout risk downwind</small></div>
      </div>
      <div class="rings"><span class="r1">Fireball</span><span class="r2">Heavy blast</span><span class="r3">Thermal burns</span><span class="r4">Fallout plume</span></div>
      <div class="nf">Rings on the globe show (inner→outer) fireball, blast wave, thermal and drifting fallout. Effects are simplified for illustration. Every AI and human in the chain must now weigh <b>escalation</b>.</div>`;
    p.classList.add('show'); clearTimeout(this.nt); this.nt = setTimeout(() => p.classList.remove('show'), 14000);
  }

  updateHUD() {
    const s = this.sim;
    $('#clock').textContent = fmtT(s.t);
    $('#tlFill').style.width = Math.min(100, s.t / SIM_END * 100) + '%';
    $$('#esc i').forEach((el, i) => el.classList.toggle('on', i < s.esc));
    $('#escLabel').textContent = ['', 'STABLE', 'TENSION', 'CONFLICT', 'MAJOR WAR', 'NUCLEAR'][s.esc];
    $('#esc').dataset.level = s.esc;
    for (const side of ['A', 'K']) {
      const st = s.stats[side], c = $(`.fcard[data-side="${side}"]`);
      const alive = s.units.filter(u => u.side === side && u.alive && u.type !== 'city').length;
      const total = s.units.filter(u => u.side === side && u.type !== 'city').length;
      c.querySelector('[data-k=dps]').textContent = st.dps.toLocaleString();
      c.querySelector('[data-k=tracks]').textContent = st.tracks;
      c.querySelector('[data-k=int]').textContent = `${st.intHit}/${st.intAtt}`;
      c.querySelector('[data-k=fired]').textContent = st.fired;
      c.querySelector('[data-k=alive]').textContent = `${alive}/${total}`;
      c.querySelector('[data-k=obj]').style.width = st.objective + '%';
      c.querySelector('[data-k=objv]').textContent = st.objective + '%';
    }
    if (this.sel && performance.now() - this.lastRender > 450) this.renderTab(false);
  }

  // ================= inspector =================
  select(u) {
    this.sel = u;
    const ins = $('#inspector');
    if (!u) { ins.classList.remove('show'); this.api.onSelect(null); return; }
    ins.classList.add('show');
    $('#insFollow').classList.add('active');
    this.api.onSelect(u);
    this.renderHeader(); this.renderTab(true);
  }
  renderHeader() {
    const u = this.sel, F = FACTIONS[u.side];
    $('#insHead').innerHTML = `<div class="ih-badge" style="--c:${u.type === 'city' ? '#ffd27a' : F.css}">${u.T.glyph}</div>
      <div class="ih-t"><div class="ih-name">${esc(u.name)}</div><div class="ih-sub">${u.T.label} · <span style="color:${F.css}">${F.short}</span> · <code>${u.id}</code></div></div>`;
  }
  renderTab(force) {
    const u = this.sel; if (!u) return;
    this.lastRender = performance.now();
    const body = $('#insBody');
    const keepScroll = body.scrollTop;
    const fn = { overview: this.tOverview, network: this.tNetwork, decision: this.tDecision, comms: this.tComms, orders: this.tOrders, pros: this.tPros }[this.tab];
    const html = fn.call(this, u);
    if (force || this._lastHtml !== html) { body.innerHTML = html; this._lastHtml = html; if (!force) body.scrollTop = keepScroll; }
    $('#insStatus').innerHTML = this.statusPill(u);
  }
  statusPill(u) {
    if (!u.alive) return '<span class="pill dead">DESTROYED</span>';
    const L = LINK_INFO[u.link] || LINK_INFO.ok;
    const hp = pct(u.hp, u.maxHp);
    return `<span class="pill" style="--c:${hp > 50 ? '#3ddc97' : hp > 25 ? '#ffc14d' : '#ff5252'}">${hp > 50 ? 'OPERATIONAL' : 'DAMAGED'} ${hp}%</span><span class="pill" style="--c:${L.color}">${L.label}</span>`;
  }
  bar(label, v, max, col = 'var(--acc)') { const p = max ? Math.max(0, Math.min(100, v / max * 100)) : 0; return `<div class="kv bar"><span>${label}</span><div class="b"><i style="width:${p}%;background:${col}"></i></div><em>${typeof v === 'number' ? Math.round(v) : v}${max ? '/' + max : ''}</em></div>`; }

  tOverview(u) {
    const T = u.T;
    const rows = [
      ['Faction AI', `${FACTIONS[u.side].ai} — ${FACTIONS[u.side].aiFull}`],
      ['Position', `${u.lat.toFixed(2)}°, ${u.lon.toFixed(2)}° (Terra Nova grid)`],
      ['Altitude', u.type.startsWith('sat') ? '~ 550 km orbit' : u.alt > 0.5 ? `${Math.round(u.alt * 3.3)} km` : (u.type === 'ssn' || u.type === 'ssbn') ? 'submerged −250 m' : 'surface'],
      ['Sensors', T.sensors.join(' · ')], ['Weapons', T.weapons.join(' · ')], ['Comms', T.comms],
      ['Reports to', u.parent ? `${u.parent.name}${u.via ? ' (via ' + u.via.name + ')' : ''}` : (u.type === 'core' ? '— (top of chain) → human leadership' : '—')],
      ['Kills credited', u.kills],
    ];
    if (u.type === 'city') return `<p class="desc">${T.desc}</p><div class="kv"><span>Population</span><em>${u.pop} million</em></div><div class="kv"><span>Defended by</span><em>${this.sim.units.filter(d => d.alive && d.side === u.side && d.T.range && d.T.cat === 'ad' && angDeg(d, u) < d.T.range).map(d => d.T.names[d.side]).join(', ') || 'none in range'}</em></div><div class="kv"><span>Civil defence</span><em>${this.sim.esc >= 4 ? 'SHELTER ORDER ACTIVE' : this.sim.esc >= 3 ? 'Sirens tested · alert' : 'Normal'}</em></div><div class="kv"><span>Est. civilian casualties (side)</span><em>${this.sim.casualties[u.side].toLocaleString()}</em></div><div class="note">Both AIs include “protect population” in their objective function — Aurelion weights it 0.30, Kharvos 0.15. This single number changes which targets each AI picks.</div>`;
    let h = `<p class="desc">${T.desc}</p>`;
    h += this.bar('Integrity', u.hp, u.maxHp, u.hp / u.maxHp > 0.5 ? '#3ddc97' : '#ff5252');
    if (u.maxAmmo) h += this.bar(T.cat === 'ad' ? 'Interceptors' : 'Munitions', u.ammo, u.maxAmmo, '#ffc14d');
    if (T.range) h += `<div class="kv"><span>Engagement range</span><em>${Math.round(T.range * 111)} km</em></div>`;
    h += rows.map(([k, v]) => `<div class="kv"><span>${k}</span><em>${esc(v)}</em></div>`).join('');
    if (u.type === 'infantry') h += this.soldiers(u);
    if (u.type === 'core') h += this.coreBlock(u);
    return h;
  }
  soldiers(u) {
    const names = u.side === 'A' ? ['Sgt. Vale', 'Cpl. Ardent', 'Pvt. Rook', 'Pvt. Meyra', 'Pvt. Holt', 'Medic Sorel'] : ['Sgt. Varn', 'Cpl. Teshk', 'Pvt. Orlo', 'Pvt. Dasha', 'Pvt. Kurek', 'Medic Imra'];
    const t = this.sim.t;
    return `<h6>Soldier digital twins (wearables)</h6><div class="soldiers">${names.map((n, i) => {
      const hr = 70 + Math.round((Math.sin(t * 0.7 + i) * 0.5 + 0.5) * 45 * (this.sim.phase >= 4 ? 1.4 : 0.8));
      const fat = Math.min(98, 18 + Math.round(t / 4) + i * 3); const ok = u.alive && (u.hp / u.maxHp > i / 7);
      return `<div class="sold ${ok ? '' : 'kia'}"><b>${n}</b><span>♥ ${ok ? hr : '—'} bpm</span><span>Fatigue ${ok ? fat : '—'}%</span><span>${ok ? (fat > 70 ? '⚠ rotate out' : 'fit') : 'casualty'}</span></div>`;
    }).join('')}</div><div class="note">The AI uses this data to suggest rest rotations, call medics and reroute supplies. It is also sensitive personal data — a leak would reveal positions and health of real soldiers.</div>`;
  }
  coreBlock(u) {
    const F = FACTIONS[u.side], st = this.sim.stats[u.side];
    const stages = [['SENSE', `${st.tracks} tracks`], ['FUSE', 'multi-sensor'], ['PREDICT', 'threat paths'], ['DECIDE', `${st.dps.toLocaleString()}/s`], ['COMMAND', `${st.orders} orders`]];
    return `<h6>AI pipeline</h6><div class="pipe">${stages.map(s => `<div><b>${s[0]}</b><small>${s[1]}</small></div>`).join('<i>→</i>')}</div>
      <div class="kv"><span>Model</span><em>${F.model}</em></div><div class="kv"><span>Doctrine</span><em>${F.doctrine}</em></div><div class="kv"><span>Autonomy</span><em>${F.autonomy}</em></div>`;
  }

  tNetwork(u) {
    const s = this.sim;
    const L = LINK_INFO[u.link] || LINK_INFO.ok;
    const boxes = [];
    boxes.push({ t: u.T.label, n: u.name, c: FACTIONS[u.side].css, me: true });
    if (u.peers?.length && u.link.includes('mesh')) boxes.push({ t: 'Peer relay', n: u.peers.map(p => p.T.label).join(' + '), c: '#ffa040', link: 'mesh hop' });
    if (u.via) boxes.push({ t: 'Comms satellite', n: u.via.name, c: '#b388ff', link: '~120 ms uplink' });
    if (u.parent) boxes.push({ t: u.parent.T.label, n: u.parent.name, c: FACTIONS[u.side].css, link: u.via ? 'downlink' : `${u.latency === Infinity ? '—' : u.latency + ' ms'}` });
    if (u.parent && u.parent.parent) boxes.push({ t: u.parent.parent.T.label, n: u.parent.parent.name, c: FACTIONS[u.side].css, link: 'fibre backbone 6 ms' });
    const core = s.units.find(x => x.side === u.side && x.type === 'core');
    boxes.push({ t: 'Human command', n: u.side === 'A' ? 'Aurelion National Command' : 'Kharvos Supreme Command', c: '#ffe14d', link: u.side === 'A' ? 'approves lethal orders' : 'sets intent / exceptions' });
    const W = 320, bh = 46, gap = 34, H = boxes.length * (bh + gap);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="net">`;
    boxes.slice().reverse().forEach((b, i) => {
      const y = i * (bh + gap) + 6;
      if (i > 0) svg += `<line x1="${W / 2}" y1="${y - gap}" x2="${W / 2}" y2="${y}" class="flow up" style="stroke:${L.color}"/><line x1="${W / 2 + 10}" y1="${y}" x2="${W / 2 + 10}" y2="${y - gap}" class="flow down"/><text x="${W / 2 + 18}" y="${y - gap / 2 + 4}" class="lk">${esc(boxes[boxes.length - i]?.link || '')}</text>`;
      svg += `<rect x="30" y="${y}" width="${W - 60}" height="${bh}" rx="8" style="stroke:${b.c}" class="${b.me ? 'me' : ''}"/><text x="44" y="${y + 18}" class="bt">${esc(b.t.toUpperCase())}</text><text x="44" y="${y + 36}" class="bn">${esc(b.n)}</text>`;
    });
    svg += '</svg>';
    const feeders = s.units.filter(x => x.alive && x.side === u.side && x !== u && ['ewr', 'awacs', 'sat_isr', 'destroyer', 'lrsam', 'male_drone'].includes(x.type) && angDeg(x, u) < 30).slice(0, 6);
    const kids = s.units.filter(x => x.alive && x.parent === u);
    return `<div class="netinfo"><span class="pill" style="--c:${L.color}">${L.label}</span> ${esc(L.proto)}</div>
      <div class="kv"><span>Latency</span><em>${u.latency === Infinity ? '∞ (down)' : u.latency > 10000 ? 'minutes (VLF)' : u.latency + ' ms'}</em></div>
      <div class="kv"><span>Encryption</span><em>Post-quantum key exchange · rotating keys every 30 s</em></div>
      <div class="kv"><span>Bandwidth</span><em>${u.link === 'ok' ? '4–50 Mbps' : u.link.includes('sat') ? '1–8 Mbps' : u.link.includes('mesh') ? '0.5–2 Mbps' : u.link === 'vlf' ? '~50 bits/s' : '—'}</em></div>
      ${svg}
      <div class="legend-flow"><i class="up"></i> data & tracks flow up <i class="down"></i> orders flow down</div>
      <h6>Sensors feeding this unit’s picture (${feeders.length})</h6><div class="chips">${feeders.map(f => `<span>${f.T.glyph} ${esc(f.name)}</span>`).join('') || '<span>none nearby</span>'}</div>
      ${kids.length ? `<h6>Units controlled through this node (${kids.length})</h6><div class="chips">${kids.slice(0, 30).map(f => `<span>${f.T.glyph} ${esc(f.id)}</span>`).join('')}</div>` : ''}
      <div class="note">${u.side === 'A' ? 'AEGIS routes everything through regional nodes to one core. If a node fails, units hop to SATCOM — slower, but the central brain keeps the full picture.' : 'HYDRA has no single brain. If a hub dies, units form a peer-to-peer mesh and decide locally — resilient, but each unit sees less of the battlefield.'}</div>`;
  }

  tDecision(u) {
    const F = FACTIONS[u.side];
    let h = `<h6>${F.ai} objective function (set by humans)</h6>`;
    h += Object.entries(F.weights).map(([k, w]) => this.bar(k, Math.round(w * 100), 100, F.css)).join('');
    const params = decisionParams(u, this.sim);
    h += `<h6>Decision parameters for this ${u.T.label.toLowerCase()}</h6>` + params.map(p => `<div class="kv"><span>${p[0]}</span><em>${p[1]}</em></div>`).join('');
    if (u.last) {
      h += `<h6>Last decision · ${fmtT(u.last.t)}</h6><div class="dec">${Object.entries(u.last.inputs || {}).map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
      if (u.last.kind === 'intercept') h += `<div class="formula">score = Pk × (1 + asset value) − cost weight → <b>${u.last.score?.toFixed(2)}</b> · fire if best score among all batteries</div>`;
      if (u.last.kind === 'strike') h += `<div class="formula">score = w<sub>obj</sub>·value·2 + w<sub>force</sub>·P(success) − w<sub>pop</sub>·civ·2 − w<sub>esc</sub>·escalation → <b>${u.last.why?.score.toFixed(2)}</b></div>`;
      if (u.last.kind === 'nuclear-rec') h += `<div class="formula warn">AI recommends; humans must authorise. Note how a heavy “achieve objective” weight pushes the model toward escalation when losing.</div>`;
    } else h += `<div class="note">No weapons decision yet. Watching, reporting and waiting for orders.</div>`;
    h += `<div class="note">${u.side === 'A' ? 'AEGIS: defensive intercepts are automatic; every offensive/lethal order waits ~0.9 s for a human on-the-loop to veto.' : 'HYDRA: local AI fires immediately when the swarm reaches consensus — faster, but no human check on individual shots.'}</div>`;
    return h;
  }

  tComms(u) {
    if (!u.log.length) return '<div class="note">No traffic yet.</div>';
    return `<div class="comms">${u.log.slice().reverse().map(m => `<div class="cm ${m.dir}"><time>${fmtT(m.t)}</time><i>${m.dir === 'up' ? '▲' : '▼'}</i><b>${m.type}</b><span>${esc(m.text)}</span><small>${(LINK_INFO[m.link] || {}).label || ''} · ${m.lat === Infinity ? '—' : m.lat > 10000 ? 'VLF' : m.lat + 'ms'}</small></div>`).join('')}</div>`;
  }
  tOrders(u) {
    if (!u.orders.length) return '<div class="note">No orders received yet.</div>';
    return `<div class="orders">${u.orders.map(o => `<div class="ord p${o.priority}"><div><code>${o.id}</code> <b>${esc(o.task)}</b> <span class="pr">${o.priority}</span><time>${fmtT(o.t)}</time></div><div class="od">${esc(o.detail)}</div><div class="oa">confidence ${o.conf}% · ${esc(o.auth)}</div></div>`).join('')}</div>`;
  }
  tPros(u) {
    const F = FACTIONS[u.side];
    const ai = u.side === 'A' ? { p: ['Explainable decisions humans can audit', 'Rejects spoofed data by cross-checking sensors', 'Human veto on lethal force'], c: ['Slower kill-chain (human delay)', 'Central core is a prime target', 'Satellite fallback adds latency'] }
      : { p: ['Very fast — no human delay', 'No single point of failure', 'Keeps fighting when jammed'], c: ['Fooled by decoys more easily', 'Hard for humans to stop a cascade', 'Launch-on-warning risk'] };
    return `<div class="pc"><div><h6 class="pro">✔ Pros · ${esc(u.T.label)}</h6><ul>${u.T.pros.map(p => `<li>${p}</li>`).join('') || '<li>—</li>'}</ul></div><div><h6 class="con">✖ Cons · ${esc(u.T.label)}</h6><ul>${u.T.cons.map(p => `<li>${p}</li>`).join('') || '<li>—</li>'}</ul></div></div>
      <div class="pc"><div><h6 class="pro">✔ ${F.ai} doctrine</h6><ul>${ai.p.map(p => `<li>${p}</li>`).join('')}</ul></div><div><h6 class="con">✖ ${F.ai} doctrine</h6><ul>${ai.c.map(p => `<li>${p}</li>`).join('')}</ul></div></div>`;
  }

  debrief() {
    const s = this.sim, A = s.stats.A, K = s.stats.K;
    const row = (k, a, b) => `<tr><td>${k}</td><td class="a">${a}</td><td class="k">${b}</td></tr>`;
    const tot = (side) => s.units.filter(u => u.side === side && u.type !== 'city').length;
    $('#debriefBody').innerHTML = `<table class="db"><thead><tr><th></th><th class="a">AURELION · AEGIS</th><th class="k">KHARVOS · HYDRA</th></tr></thead><tbody>
      ${row('Units lost', `${A.lost}/${tot('A')}`, `${K.lost}/${tot('K')}`)}
      ${row('Enemy units destroyed', A.kills, K.kills)}
      ${row('Weapons fired', A.fired, K.fired)}
      ${row('Interceptions (hit/attempts)', `${A.intHit}/${A.intAtt} (${pct(A.intHit, A.intAtt)}%)`, `${K.intHit}/${K.intAtt} (${pct(K.intHit, K.intAtt)}%)`)}
      ${row('Spoofed tracks rejected', A.spoofRejected, K.spoofRejected)}
      ${row('Missiles wasted on decoys', A.wasted, K.wasted)}
      ${row('Nuclear weapons used', A.nukes, K.nukes)}
      ${row('Archipelago control', A.objective + '%', K.objective + '%')}
      ${row('Estimated civilian casualties', s.casualties.A.toLocaleString(), s.casualties.K.toLocaleString())}
      </tbody></table>
      <div class="lessons"><h6>What this simulation shows</h6><ul>
      <li><b>Speed vs control:</b> HYDRA reacts faster but fired at phantom ships and launched on a false warning. AEGIS was slower but rejected spoofed data.</li>
      <li><b>Networks are the battlefield:</b> jamming, cyber attacks and EMP shaped the war as much as missiles did.</li>
      <li><b>Layered defence works until it saturates:</b> dome, medium, long-range and BMD layers stopped most threats, but swarms and hypersonics got through.</li>
      <li><b>Objective weights matter:</b> a model told to value “winning” more than “avoiding escalation” recommended nuclear use when it was losing.</li>
      <li><b>Nobody wins a nuclear exchange:</b> after three detonations, both AIs and both governments chose a ceasefire.</li></ul></div>`;
    $('#debrief').classList.add('show');
  }
}

export function angDeg(a, b) { return Math.acos(Math.max(-1, Math.min(1, a.uvec.dot(b.uvec)))) * 180 / Math.PI; }

function decisionParams(u, sim) {
  const T = u.T, F = FACTIONS[u.side];
  switch (T.cat) {
    case 'ad': return [
      ['Threat priority', 'time-to-impact × asset value × P(kill)'],
      ['Doctrine', F.salvo > 1 ? `Salvo: ${F.salvo} interceptors per threat` : 'Shoot-look-shoot: 1 interceptor, re-engage on miss'],
      ['Ignore rule', 'Do not fire at threats predicted to hit empty ground'],
      ['Kill prob. vs cruise / ballistic / hypersonic', `${pk(T, 'cruise')} / ${pk(T, 'ballistic')} / ${pk(T, 'hypersonic')}`],
      ['Magazine', `${u.ammo} of ${u.maxAmmo}`],
      ['Radar status', sim.jammedAt(u) ? 'JAMMED (−15% Pk)' : 'clear'],
    ];
    case 'air': return [
      ['Mission', u.station ? 'Combat air patrol' : u.route ? 'Transit / strike' : u.circle ? 'Loiter & surveil' : 'Ground alert'],
      ['Rules of engagement', u.side === 'A' ? 'Human confirms lethal shots' : 'Autonomous within kill-box'],
      ['Threat avoidance', 'Route cost = distance + 5× SAM exposure'],
      ['Fuel (est.)', `${Math.max(5, 100 - Math.round(sim.t / 4))}%`],
      ['Weapons', `${u.ammo}/${u.maxAmmo}`],
    ];
    case 'sea': return [
      ['Fleet role', u.type === 'carrier' ? 'Strike-group command' : u.type.startsWith('ss') ? 'Silent hunter' : 'Escort / air defence'],
      ['Combat management', 'Auto-assigns weapons to the 100+ tracks it sees'],
      ['Anti-ship target score', 'value × hit probability − exposure'],
      ['Comms discipline', u.type.startsWith('ss') ? 'Receive-only (VLF) — decides alone' : 'Emission control when threatened'],
      ['Magazine', `${u.ammo}/${u.maxAmmo}`],
    ];
    case 'land': return [
      ['Fire priority', 'counter-battery > armour > infantry > logistics'],
      ['Readiness', `${Math.round(u.hp / u.maxHp * 100)}%`],
      ['Ammo / supply prediction', `${u.ammo} rounds · next resupply ${u.side === 'A' ? 'scheduled' : 'on request'}`],
      ['Threat proximity', `${sim.units.filter(e => e.alive && e.side !== u.side && angDeg(e, u) < 10).length} enemy units within 1,100 km`],
      ['Civilian proximity rule', u.side === 'A' ? 'No fire within 6° of cities without human review' : 'Weighted penalty only'],
    ];
    case 'strike': return [
      ['Target value table', 'core 1.0 · node .85 · SAM .8 · radar .75 · airbase .7'],
      ['Civilian proximity penalty', `× ${F.weights['Protect population']}`],
      ['Escalation penalty', `× ${F.weights['Minimise escalation']}`],
      ['Authority', u.side === 'A' ? 'Human approval required' : 'Delegated to AI within campaign plan'],
      ['Missiles', `${u.ammo}/${u.maxAmmo}`],
    ];
    case 'strategic': return [
      ['Release authority', 'HUMAN ONLY — national leader + two-person rule'],
      ['AI role', u.side === 'A' ? 'Advisory: options & consequences' : 'Advisory + delegated launch-on-warning'],
      ['Warning time (ICBM)', '~25–30 minutes'],
      ['Alert state', sim.esc >= 4 ? 'ELEVATED' : 'NORMAL'],
    ];
    case 'c2': return [
      ['Inputs', 'all sensors, unit status, logistics, intelligence'],
      ['Decisions / s', sim.stats[u.side].dps.toLocaleString()],
      ['Hostile tracks', sim.stats[u.side].tracks],
      ['Orders issued', sim.stats[u.side].orders],
      ['Autonomy', F.autonomy],
    ];
    case 'space': return [['Tasking', 'AI requests imagery where uncertainty is highest'], ['On-board AI', 'Detects & compresses before downlink'], ['Threats', 'Anti-satellite missiles, lasers, jamming']];
    case 'sensor': return [['Classifier', 'Neural net: aircraft / missile / drone / decoy / bird'], ['Decoy filter', 'Cross-check with satellite IR + other radars'], ['Status', sim.jammedAt(u) ? 'JAMMED' : 'clear']];
    default: return [];
  }
}
function pk(T, k) { const v = T.pk?.[k]; return v ? Math.round(v * 100) + '%' : '—'; }

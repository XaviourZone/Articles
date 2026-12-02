import { NATIONS, THEATRES, TYPES, PHASES, SIM_END } from './data.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const fmtT = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const flag = (n) => `<span class="flag">${NATIONS[n].flag.map(c => `<i style="background:${c}"></i>`).join('')}</span>`;

const LINK_INFO = {
  ok: { label: 'DIRECT', proto: 'Encrypted tactical data link', color: 'var(--ok)' },
  sat: { label: 'VIA SATELLITE', proto: 'SATCOM relay (beyond line-of-sight)', color: '#b388ff' },
  'jam-sat': { label: 'JAMMED → SATCOM', proto: 'Ground link jammed — rerouted through satellite', color: '#ff4081' },
  mesh: { label: 'PEER MESH', proto: 'Unit-to-unit mesh network', color: '#ffa040' },
  'jam-mesh': { label: 'JAMMED → MESH', proto: 'Jamming — hopping via neighbouring units', color: '#ff4081' },
  vlf: { label: 'VLF (one-way)', proto: 'Very-low-frequency radio — receive only, slow', color: '#4dd0e1' },
  cyber: { label: 'CYBER-COMPROMISED', proto: 'Node isolated after intrusion', color: '#ff00ff' },
};

export class UI {
  constructor(sim, api) {
    this.sim = sim; this.api = api; this.sel = null; this.tab = 'overview'; this.theatre = 'ALL';
    this.feedEl = $('#feed'); this.alerts = $('#alerts');
    $$('[data-speed]').forEach(b => b.onclick = () => { api.setSpeed(+b.dataset.speed); $$('[data-speed]').forEach(x => x.classList.toggle('active', x === b)); });
    $('#btnPause').onclick = () => { const p = api.togglePause(); $('#btnPause').innerHTML = p ? '▶' : '❚❚'; $('#btnPause').classList.toggle('active', p); };
    $('#btnAuto').onclick = () => { const a = api.toggleAuto(); $('#btnAuto').classList.toggle('active', a); };
    $('#btnRestart').onclick = () => api.restart();
    $('#btnLayers').onclick = () => { $('#layers').classList.toggle('show'); $('#legend').classList.remove('show'); };
    $('#btnLegend').onclick = () => { $('#legend').classList.toggle('show'); $('#layers').classList.remove('show'); };
    $$('#layers input').forEach(i => i.onchange = () => { sim.layers[i.dataset.layer] = i.checked; api.layersChanged(); });
    $('#insClose').onclick = () => this.select(null);
    $('#insFollow').onclick = () => { const f = api.toggleFollow(); $('#insFollow').classList.toggle('active', f); };
    $$('#insTabs [data-tab]').forEach(b => b.onclick = () => { this.tab = b.dataset.tab; $$('#insTabs [data-tab]').forEach(x => x.classList.toggle('active', x === b)); this.renderTab(true); });
    $('#feedToggle').onclick = () => $('#feedWrap').classList.toggle('collapsed');
    $('#thCardToggle').onclick = () => $('#thCard').classList.toggle('collapsed');
    this.buildTheatreBar(); this.buildTimeline(); this.buildLegend();
    if (matchMedia('(max-width: 860px)').matches) $('#thCard').classList.add('collapsed');
    sim.on('feed', e => this.addFeed(e));
    sim.on('phase', () => this.renderTheatreBar());
    sim.on('alert', a => this.alert(a));
    sim.on('end', () => setTimeout(() => this.debrief(), 2000));
    this.lastRender = 0;
  }
  reset() { this.feedEl.innerHTML = ''; this.alerts.innerHTML = ''; this.select(null); $('#debrief').classList.remove('show'); }

  buildTheatreBar() {
    const bar = $('#thBar');
    bar.innerHTML = `<button data-th="ALL" class="active"><b>🌐 ALL</b><small>world view</small></button>` + Object.entries(THEATRES).map(([k, T]) => `<button data-th="${k}"><b>${T.short}</b><small data-ph="${k}">standby</small><i class="dot" data-esc="${k}"></i></button>`).join('');
    $$('#thBar button').forEach(b => b.onclick = () => this.setTheatre(b.dataset.th, true));
  }
  setTheatre(k, fly) {
    this.theatre = k;
    $$('#thBar button').forEach(b => b.classList.toggle('active', b.dataset.th === k));
    this.api.onTheatre(k, fly);
    this.renderTheatreCard(true);
    $$('#feed .fi').forEach(el => el.style.display = (k === 'ALL' || el.dataset.th === k || !el.dataset.th) ? '' : 'none');
  }
  renderTheatreBar() {
    for (const k of Object.keys(THEATRES)) {
      const s = this.sim.th[k];
      const el = $(`[data-ph="${k}"]`); if (el) el.textContent = s.phase >= 0 ? PHASES[s.phase].name : 'standby';
      const d = $(`[data-esc="${k}"]`); if (d) d.dataset.level = s.phase >= 0 ? s.esc : 0;
    }
  }
  renderTheatreCard(force) {
    const card = $('#thCard'); const k = this.theatre === 'ALL' ? this.api.focusTheatre() : this.theatre;
    if (!k) return;
    const T = THEATRES[k], s = this.sim.th[k];
    const blocks = ['A', 'B'].map(b => {
      const st = this.sim.stats[k + '-' + b];
      const units = this.sim.units.filter(u => u.th === k && u.bloc === b && u.type !== 'city');
      const alive = units.filter(u => u.alive).length;
      return `<div class="bloc"><div class="bn">${T[b].map(n => `<button class="nat" data-core="${k}:${n}" style="--c:${NATIONS[n].color}">${flag(n)}${NATIONS[n].name}</button>`).join('')}</div>
        <div class="ai">${T[b].map(n => NATIONS[n].ai).join(' + ')}</div>
        <div class="fg"><div><b>${st.dps.toLocaleString()}</b><small>decisions/s</small></div><div><b>${st.tracks}</b><small>tracks</small></div><div><b>${st.intHit}/${st.intAtt}</b><small>intercepts</small></div><div><b>${st.fired}</b><small>fired</small></div><div><b>${alive}/${units.length}</b><small>units</small></div><div><b>${st.kills}</b><small>kills</small></div></div></div>`;
    }).join('<div class="vs">VS</div>');
    const html = `<div class="th-h"><b>${T.name}</b><span class="ph">${s.phase >= 0 ? PHASES[s.phase].name : 'STANDBY'}</span></div>
      <div class="th-status ${T.status.startsWith('ACTIVE') ? 'live' : 'hypo'}">${esc(T.status)}</div>
      <div class="th-body">${blocks}<div class="th-scn">${esc(T.scenario)}</div></div>`;
    if (force || this._thHtml !== html) { $('#thCardBody').innerHTML = html; this._thHtml = html; $$('#thCardBody [data-core]').forEach(b => b.onclick = () => { const [th, n] = b.dataset.core.split(':'); const c = this.sim.units.find(u => u.th === th && u.nat === n && u.type === 'core'); if (c) this.api.selectUnit(c); }); }
    card.style.setProperty('--c', NATIONS[T.A[0]].color);
  }
  buildTimeline() {
    const tl = $('#tlMarks'); tl.innerHTML = '';
    for (const [k, T] of Object.entries(THEATRES)) {
      const row = document.createElement('div'); row.className = 'tl-row';
      row.innerHTML = `<span>${T.short}</span>` + PHASES.map((p, i) => { const a = (T.offset + p.t) / SIM_END * 100, b = (T.offset + (PHASES[i + 1]?.t ?? (SIM_END - T.offset))) / SIM_END * 100; return `<i class="seg p${p.id}" style="left:${a}%;width:${Math.max(0, b - a)}%" title="${T.short}: ${p.name}"></i>`; }).join('');
      tl.appendChild(row);
    }
  }
  buildLegend() {
    const groups = {};
    for (const [k, T] of Object.entries(TYPES)) { if (k === 'city') continue; (groups[T.cat] ||= []).push([k, T]); }
    const names = { c2: 'Command & AI', space: 'Space', sensor: 'Sensors', ad: 'Air & Missile Defence', air: 'Air', sea: 'Naval', land: 'Land & Bases', strike: 'Strike', strategic: 'Nuclear / Strategic' };
    $('#legendBody').innerHTML = `<div class="lg-n">${Object.entries(NATIONS).map(([k, n]) => `<span style="--c:${n.color}">${flag(k)}${n.name}</span>`).join('')}</div>
      <div class="lg-lines"><i style="background:#7cf7ff"></i>data up <i style="background:#ffc14d"></i>orders down <i style="background:#b388ff"></i>satellite <i style="background:#ffa040"></i>mesh <i style="background:#ff4081"></i>jammed <i style="background:#fff"></i>allied link</div>` +
      Object.entries(groups).map(([c, arr]) => `<div class="lg-g"><b>${names[c]}</b>${arr.map(([k, T]) => `<span><img src="${this.api.iconURL(k)}">${T.label}</span>`).join('')}</div>`).join('') +
      `<div class="note">Rings show nation colour; the arc under each icon shows its flag colours. Dashed gold ring = nuclear-capable / strategic. Locations are public & approximate; “notional” = not publicly known.</div>`;
  }
  addFeed(e) {
    const d = document.createElement('div');
    d.className = `fi ${e.level === 'phase' ? 'phs' : e.level}`; if (e.th) d.dataset.th = e.th;
    d.style.setProperty('--c', e.nat ? NATIONS[e.nat].color : 'transparent');
    d.innerHTML = `<time>${fmtT(e.t)}</time>${e.th ? `<em>${THEATRES[e.th].short}</em>` : ''}<span>${esc(e.text)}</span>`;
    if (this.theatre !== 'ALL' && e.th && e.th !== this.theatre) d.style.display = 'none';
    this.feedEl.prepend(d);
    while (this.feedEl.children.length > 80) this.feedEl.lastChild.remove();
  }
  alert(a) {
    const d = document.createElement('div');
    d.className = `alertcard ${/STRATEGIC|NUCLEAR|THRESHOLD/.test(a.title) ? 'nuke' : ''}`;
    d.style.setProperty('--c', a.nat ? NATIONS[a.nat].color : '#7cf7ff');
    d.innerHTML = `<div class="ah"><span class="badge-th">${THEATRES[a.th].short}</span>${esc(a.title)}<button class="x">✕</button></div><div class="ab">${a.body}</div>${a.steps ? `<ol class="steps">${a.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}`;
    d.querySelector('.x').onclick = () => d.remove();
    this.alerts.prepend(d);
    if (a.steps) [...d.querySelectorAll('li')].forEach((li, i) => setTimeout(() => li.classList.add('done'), 900 + i * 1500));
    while (this.alerts.children.length > 2) this.alerts.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 12000); setTimeout(() => d.remove(), 13000);
    this.api.onAlert(a);
  }
  updateHUD() {
    const s = this.sim;
    $('#clock').textContent = fmtT(s.t);
    const g = s.escGlobal();
    $$('#esc i').forEach((el, i) => el.classList.toggle('on', i < g));
    $('#escLabel').textContent = ['', 'TENSION', 'GREY-ZONE', 'CONFLICT', 'MAJOR WAR', 'NUCLEAR ALERT'][g];
    $('#esc').dataset.level = g;
    $('#tlFill').style.left = Math.min(100, s.t / SIM_END * 100) + '%';
    this.renderTheatreBar(); this.renderTheatreCard(false);
    if (this.sel && performance.now() - this.lastRender > 450) this.renderTab(false);
  }

  // ================= inspector =================
  select(u) {
    this.sel = u;
    const ins = $('#inspector');
    document.body.classList.toggle('ins-open', !!u);
    if (!u) { ins.classList.remove('show'); this.api.onSelect(null); return; }
    ins.classList.add('show'); $('#insFollow').classList.add('active');
    this.api.onSelect(u); this.renderHeader(); this.renderTab(true);
  }
  renderHeader() {
    const u = this.sel, N = u.N;
    $('#insHead').innerHTML = `<img class="ih-icon" src="${this.api.iconURL(u.type, u.nat)}">
      <div class="ih-t"><div class="ih-name">${esc(u.name)}</div><div class="ih-sub">${flag(u.nat)}<span style="color:${N.color}">${N.name}</span> · ${u.T.label} · <code>${u.id}</code></div></div>`;
  }
  renderTab(force) {
    const u = this.sel; if (!u) return;
    this.lastRender = performance.now();
    const body = $('#insBody'), keep = body.scrollTop;
    const fn = { overview: this.tOverview, network: this.tNetwork, decision: this.tDecision, comms: this.tComms, orders: this.tOrders, pros: this.tPros }[this.tab];
    const html = fn.call(this, u);
    if (force || this._lastHtml !== html) { body.innerHTML = html; this._lastHtml = html; if (!force) body.scrollTop = keep; }
    $('#insStatus').innerHTML = this.statusPill(u);
  }
  statusPill(u) {
    if (!u.alive) return '<span class="pill dead">DESTROYED</span>';
    if (u.type === 'city') return `<span class="pill" style="--c:#ffd27a">CIVILIAN</span>`;
    const L = LINK_INFO[u.link] || LINK_INFO.ok, hp = pct(u.hp, u.maxHp);
    return `<span class="pill" style="--c:${hp > 50 ? '#3ddc97' : hp > 25 ? '#ffc14d' : '#ff5252'}">${hp > 50 ? 'OPERATIONAL' : 'DAMAGED'} ${hp}%</span><span class="pill" style="--c:${L.color}">${L.label}</span>${this.sim.th[u.th].alert && u.T.cat === 'strategic' ? '<span class="pill" style="--c:#ff2d55">ALERT</span>' : ''}`;
  }
  bar(label, v, max, col = 'var(--acc)') { const p = max ? Math.max(0, Math.min(100, v / max * 100)) : 0; return `<div class="kv bar"><span>${label}</span><div class="b"><i style="width:${p}%;background:${col}"></i></div><em>${typeof v === 'number' ? Math.round(v) : v}${max ? '/' + max : ''}</em></div>`; }

  tOverview(u) {
    const T = u.T;
    if (u.type === 'city') {
      const def = this.sim.units.filter(d => d.alive && d.th === u.th && d.side === u.side && d.T.cat === 'ad' && d.T.range && angDeg(d, u) < d.T.range).map(d => d.name);
      return `<p class="desc">${T.desc}</p><div class="kv"><span>Defended by</span><em>${esc(def.join(', ') || 'none in range')}</em></div><div class="kv"><span>Civil defence</span><em>${this.sim.th[u.th].esc >= 3 ? 'Air-raid alerts active' : 'Normal'}</em></div><div class="note">The simulation reports impacts near cities as civilian-risk events but does not estimate casualties for real places.</div>`;
    }
    const rows = [
      ['Nation AI network', `${u.N.ai} — ${u.N.aiFull}`],
      ['Position (approx.)', `${u.lat.toFixed(2)}°, ${u.lon.toFixed(2)}°${/notional/.test(u.name) ? ' — notional' : ''}`],
      ['Altitude', u.type.startsWith('sat') ? (u.type === 'sat_com' ? 'high orbit' : '~ 500–900 km orbit') : u.alt > 0.2 ? `${Math.round(u.alt * 15)} km (scaled)` : (u.type === 'ssn' || u.type === 'ssbn') ? 'submerged' : 'surface'],
      ['Sensors', T.sensors.join(' · ')], ['Weapons', T.weapons.join(' · ')],
      ['Weapon types used', u.kinds.length ? u.kinds.map(k => this.sim.wname(u, k)).join(' · ') : '—'],
      ['Comms', T.comms], ['Reports to', u.parent ? `${u.parent.name}${u.via ? ' (via ' + u.via.name + ')' : ''}` : (u.type === 'core' ? 'Top of chain → national leadership' : '—')], ['Kills credited', u.kills],
    ];
    let h = `<p class="desc">${T.desc}</p>`;
    h += this.bar('Integrity', u.hp, u.maxHp, u.hp / u.maxHp > 0.5 ? '#3ddc97' : '#ff5252');
    if (u.maxAmmo && u.maxAmmo < 900) h += this.bar(T.cat === 'ad' ? 'Interceptors' : 'Munitions', u.ammo, u.maxAmmo, '#ffc14d');
    if (T.range) h += `<div class="kv"><span>Engagement radius (sim)</span><em>~${Math.round(T.range * 111)} km</em></div>`;
    h += rows.map(([k, v]) => `<div class="kv"><span>${k}</span><em>${esc(v)}</em></div>`).join('');
    if (u.type === 'infantry') h += this.soldiers(u);
    if (u.type === 'core') h += this.coreBlock(u);
    return h;
  }
  soldiers(u) {
    const t = this.sim.t;
    return `<h6>Soldier digital twins (wearables)</h6><div class="soldiers">${['Section lead', 'Rifleman 1', 'Rifleman 2', 'Drone operator', 'Gunner', 'Medic'].map((n, i) => {
      const hr = 70 + Math.round((Math.sin(t * 0.7 + i) * 0.5 + 0.5) * 45 * (this.sim.th[u.th].phase >= 4 ? 1.4 : 0.8));
      const fat = Math.min(98, 18 + Math.round(t / 4) + i * 3); const ok = u.alive && (u.hp / u.maxHp > i / 7);
      return `<div class="sold ${ok ? '' : 'kia'}"><b>${n}</b><span>♥ ${ok ? hr : '—'} bpm</span><span>Fatigue ${ok ? fat : '—'}%</span><span>${ok ? (fat > 70 ? '⚠ rotate out' : 'fit') : 'casualty'}</span></div>`;
    }).join('')}</div><div class="note">Illustrative data. The AI uses wearables to suggest rest rotations, call medics and plan resupply — and that data is a privacy and security risk if leaked.</div>`;
  }
  coreBlock(u) {
    const st = this.sim.stats[u.side];
    const stages = [['SENSE', `${st.tracks} tracks`], ['FUSE', 'multi-sensor'], ['PREDICT', 'threat paths'], ['DECIDE', `${st.dps.toLocaleString()}/s`], ['COMMAND', `${st.orders} orders`]];
    return `<h6>AI pipeline</h6><div class="pipe">${stages.map(s => `<div><b>${s[0]}</b><small>${s[1]}</small></div>`).join('<i>→</i>')}</div>
      <div class="kv"><span>Doctrine</span><em>${u.N.doctrine}</em></div><div class="kv"><span>Autonomy</span><em>${u.N.autonomy}</em></div><div class="note">AI names refer to real public programmes where they exist; how they behave here is illustrative.</div>`;
  }
  tNetwork(u) {
    const L = LINK_INFO[u.link] || LINK_INFO.ok;
    const boxes = [{ t: u.T.label, n: u.name, c: u.N.color, me: true }];
    if (u.peers?.length && u.link.includes('mesh')) boxes.push({ t: 'Peer relay', n: u.peers.map(p => p.name).join(' + '), c: '#ffa040', link: 'mesh hop' });
    if (u.via) boxes.push({ t: 'Comms satellite', n: u.via.name, c: '#b388ff', link: '~120 ms uplink' });
    if (u.parent) boxes.push({ t: u.parent.T.label, n: u.parent.name, c: u.N.color, link: u.via ? 'downlink' : `${u.latency > 10000 ? 'VLF' : u.latency + ' ms'}` });
    if (u.parent && u.parent.parent) boxes.push({ t: u.parent.parent.T.label, n: u.parent.parent.name, c: u.N.color, link: 'fibre backbone' });
    const allies = THEATRES[u.th][u.bloc].filter(n => n !== u.nat);
    if (allies.length) boxes.push({ t: 'Coalition link', n: allies.map(n => NATIONS[n].ai + ' (' + NATIONS[n].name + ')').join(' + '), c: '#ffffff', link: 'allied data-sharing' });
    boxes.push({ t: 'Human command', n: `${u.N.name} national leadership`, c: '#ffe14d', link: u.N.humanDelay >= 0.8 ? 'approves lethal orders' : 'sets intent' });
    const W = 320, bh = 46, gap = 34, H = boxes.length * (bh + gap);
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="net">`;
    boxes.slice().reverse().forEach((b, i) => {
      const y = i * (bh + gap) + 6;
      if (i > 0) svg += `<line x1="${W / 2}" y1="${y - gap}" x2="${W / 2}" y2="${y}" class="flow up" style="stroke:${L.color}"/><line x1="${W / 2 + 10}" y1="${y}" x2="${W / 2 + 10}" y2="${y - gap}" class="flow down"/><text x="${W / 2 + 18}" y="${y - gap / 2 + 4}" class="lk">${esc(boxes[boxes.length - i]?.link || '')}</text>`;
      svg += `<rect x="20" y="${y}" width="${W - 40}" height="${bh}" rx="8" style="stroke:${b.c}" class="${b.me ? 'me' : ''}"/><text x="34" y="${y + 18}" class="bt">${esc(b.t.toUpperCase())}</text><text x="34" y="${y + 36}" class="bn">${esc(b.n.length > 40 ? b.n.slice(0, 39) + '…' : b.n)}</text>`;
    });
    svg += '</svg>';
    const feeders = this.sim.units.filter(x => x.alive && x.side === u.side && x !== u && ['ewr', 'awacs', 'sat_isr', 'destroyer', 'lrsam', 'male_drone'].includes(x.type) && angDeg(x, u) < 10).slice(0, 6);
    const kids = this.sim.units.filter(x => x.alive && x.parent === u);
    return `<div class="netinfo"><span class="pill" style="--c:${L.color}">${L.label}</span> ${esc(L.proto)}</div>
      <div class="kv"><span>Latency</span><em>${u.latency > 10000 ? 'minutes (VLF)' : u.latency + ' ms'}</em></div>
      <div class="kv"><span>Encryption</span><em>Encrypted, frequency-hopping; keys rotated</em></div>
      ${svg}<div class="legend-flow"><i class="up"></i> data & tracks flow up <i class="down"></i> orders flow down</div>
      <h6>Sensors feeding this unit (${feeders.length})</h6><div class="chips">${feeders.map(f => `<span>${esc(f.name)}</span>`).join('') || '<span>none nearby</span>'}</div>
      ${kids.length ? `<h6>Units controlled through here (${kids.length})</h6><div class="chips">${kids.slice(0, 30).map(f => `<span>${esc(f.name)}</span>`).join('')}</div>` : ''}`;
  }
  tDecision(u) {
    let h = `<h6>${u.N.ai} objective weights (set by humans, illustrative)</h6>`;
    h += Object.entries(u.N.weights).map(([k, w]) => this.bar(k, Math.round(w * 100), 100, u.N.color)).join('');
    h += `<h6>Decision parameters · ${u.T.label}</h6>` + decisionParams(u, this.sim).map(p => `<div class="kv"><span>${p[0]}</span><em>${esc(p[1])}</em></div>`).join('');
    if (u.last) {
      h += `<h6>Last decision · ${fmtT(u.last.t)}</h6><div class="dec">${Object.entries(u.last.inputs || {}).map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
      if (u.last.kind === 'intercept') h += `<div class="formula">score = Pk × (1 + asset value) − interceptor cost → <b>${u.last.score?.toFixed(2)}</b>; the best-scoring battery fires</div>`;
      if (u.last.kind === 'strike') h += `<div class="formula">score = w<sub>obj</sub>·value·2 + w<sub>force</sub>·P(success) − w<sub>pop</sub>·civ·2 → <b>${u.last.why?.score.toFixed(2)}</b></div>`;
    } else h += `<div class="note">No weapons decision yet — watching and reporting.</div>`;
    return h;
  }
  tComms(u) {
    if (!u.log.length) return '<div class="note">No traffic yet.</div>';
    return `<div class="comms">${u.log.slice().reverse().map(m => `<div class="cm ${m.dir}"><time>${fmtT(m.t)}</time><i>${m.dir === 'up' ? '▲' : '▼'}</i><b>${m.type}</b><span>${esc(m.text)}</span><small>${(LINK_INFO[m.link] || {}).label || ''} · ${m.lat > 10000 ? 'VLF' : m.lat + 'ms'}</small></div>`).join('')}</div>`;
  }
  tOrders(u) {
    if (!u.orders.length) return '<div class="note">No orders received yet.</div>';
    return `<div class="orders">${u.orders.map(o => `<div class="ord p${o.priority}"><div><code>${o.id}</code> <b>${esc(o.task)}</b> <span class="pr">${o.priority}</span><time>${fmtT(o.t)}</time></div><div class="od">${esc(o.detail)}</div><div class="oa">confidence ${o.conf}% · ${esc(o.auth)}</div></div>`).join('')}</div>`;
  }
  tPros(u) {
    return `<div class="pc"><div><h6 class="pro">✔ Strengths</h6><ul>${u.T.pros.map(p => `<li>${p}</li>`).join('') || '<li>—</li>'}</ul></div><div><h6 class="con">✖ Risks</h6><ul>${u.T.cons.map(p => `<li>${p}</li>`).join('') || '<li>—</li>'}</ul></div></div>
      <h6>${u.N.ai} doctrine</h6><div class="kv"><span>Style</span><em>${u.N.doctrine}</em></div><div class="kv"><span>Autonomy</span><em>${u.N.autonomy}</em></div>
      <div class="note">Faster, more autonomous AIs (higher salvo, lower human delay) intercept and strike quicker but waste more interceptors and are easier to fool. Human-on-the-loop systems are slower but more controllable.</div>`;
  }
  debrief() {
    const s = this.sim;
    const rows = Object.entries(THEATRES).map(([k, T]) => {
      const A = s.stats[k + '-A'], B = s.stats[k + '-B'];
      const cell = (st, b) => `<td><b>${st.kills}</b> kills · ${st.lost} lost<br><small>${st.intHit}/${st.intAtt} intercepts (${pct(st.intHit, st.intAtt)}%) · ${st.fired} fired</small></td>`;
      return `<tr><td><b>${T.name}</b><br><small>${T.status.split('—')[0]}</small></td><td><small>${T.A.map(n => NATIONS[n].name).join(' + ')}</small></td>${cell(A)}<td><small>${T.B.map(n => NATIONS[n].name).join(' + ')}</small></td>${cell(B)}</tr>`;
    }).join('');
    $('#debriefBody').innerHTML = `<table class="db"><thead><tr><th>Theatre</th><th colspan="2">Side A</th><th colspan="2">Side B</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="lessons"><h6>What this simulation shows</h6><ul>
      <li><b>Layered air defence is a numbers game:</b> cheap drones and rockets drain expensive interceptors; lasers and guns change that maths.</li>
      <li><b>Networks are targets:</b> jamming, cyber attacks and cut cables push forces onto satellites and mesh links — slower, but alive.</li>
      <li><b>Speed vs control:</b> pre-delegated AIs react faster; human-on-the-loop AIs make fewer irreversible mistakes.</li>
      <li><b>Objective weights matter:</b> how much an AI is told to value “protect population” or “avoid escalation” changes what it targets.</li>
      <li><b>The nuclear threshold stays human:</b> in every theatre the AI could only recommend alert levels; leaders chose hotlines and pauses.</li></ul>
      <div class="note">Hypothetical simulation using public, approximate information. Outcomes are randomised and are not predictions about any real conflict.</div></div>`;
    $('#debrief').classList.add('show');
  }
}

export function angDeg(a, b) { return Math.acos(Math.max(-1, Math.min(1, a.uvec.dot(b.uvec)))) * 180 / Math.PI; }

function decisionParams(u, sim) {
  const T = u.T, N = u.N;
  const pk = (k) => T.pk?.[k] ? Math.round(T.pk[k] * 100) + '%' : '—';
  switch (T.cat) {
    case 'ad': return [['Threat priority', 'time-to-impact × asset value × P(kill)'], ['Doctrine', N.salvo > 1 ? `Salvo: ${N.salvo} interceptors per threat` : 'Shoot-look-shoot'], ['Ignore rule', 'Do not engage threats predicted to hit empty ground'], ['Pk vs drone / cruise / ballistic / hypersonic', `${pk('drone')} / ${pk('cruise')} / ${pk('ballistic')} / ${pk('hypersonic')}`], ['Magazine', u.ammo === 999 ? 'unlimited (power-limited)' : `${u.ammo} of ${u.maxAmmo}`], ['Radar', sim.jammedAt(u) ? 'JAMMED (−15% Pk)' : 'clear']];
    case 'air': return [['Mission', u.station ? 'Combat air patrol' : u.route ? 'Transit / strike' : u.circle ? 'Orbit / surveillance' : 'On ground'], ['Rules of engagement', N.humanDelay >= 0.8 ? 'Human confirms lethal shots' : 'Pre-delegated within kill-box'], ['Routing cost', 'distance + 5 × SAM exposure'], ['Weapons', `${u.ammo}/${u.maxAmmo}`]];
    case 'sea': return [['Role', u.type === 'carrier' ? 'Strike-group command' : u.type.startsWith('ss') ? 'Silent hunter' : u.type === 'usv' ? 'Expendable sea drone' : 'Escort / strike'], ['Combat system', 'Auto-assigns weapons to tracks'], ['Comms discipline', u.type.startsWith('ss') ? 'Receive-only — decides alone' : 'Emission control when threatened'], ['Magazine', `${u.ammo}/${u.maxAmmo}`]];
    case 'land': return [['Fire priority', 'counter-battery > armour > infantry > logistics'], ['Readiness', `${Math.round(u.hp / u.maxHp * 100)}%`], ['Threats within 1,100 km', `${sim.units.filter(e => e.alive && e.side !== u.side && e.th === u.th && angDeg(e, u) < 10).length}`], ['Civilian rule', `penalty × ${N.weights['Protect population']}`]];
    case 'strike': return [['Target value table', 'core 1.0 · node .85 · SAM .8 · radar .75 · base .7'], ['Civilian proximity penalty', `× ${N.weights['Protect population']}`], ['Authority', N.humanDelay >= 0.8 ? 'Human approval' : 'Delegated within campaign plan'], ['Rounds', `${u.ammo}/${u.maxAmmo}`]];
    case 'strategic': return [['Release authority', 'HUMAN ONLY — national leadership'], ['AI role', 'Warning, options, consequence forecasts'], ['Alert state', sim.th[u.th].alert ? 'RAISED' : 'NORMAL'], ['In this simulation', 'Never launched']];
    case 'c2': return [['Inputs', 'all sensors, unit status, logistics, intelligence'], ['Decisions / s', sim.stats[u.side].dps.toLocaleString()], ['Hostile tracks', sim.stats[u.side].tracks], ['Orders issued', sim.stats[u.side].orders]];
    case 'space': return [['Tasking', 'AI points sensors where uncertainty is highest'], ['On-board AI', 'Detect & compress before downlink'], ['Threats', 'Anti-satellite weapons, jamming']];
    case 'sensor': return [['Classifier', 'aircraft / missile / drone / decoy / bird'], ['Decoy filter', 'Cross-check with other radars & satellites'], ['Status', sim.jammedAt(u) ? 'JAMMED' : 'clear']];
    default: return [];
  }
}

// Chapter "Thermal behaviour": the fade test (stops from 100 km/h, flat-out back to 100 between them) on one front
// disc seen as a single lump of metal; how the heat is shared between disc and pad; how the disc gets rid of it; fade.
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';

const G = 9.81, V0 = 100 / 3.6, T_AIR = 20;
const ROT = 0.04;     // rotating parts add about 4 % to the mass (chapter 01)
const SIGMA = 0.9;    // share of the heat that goes into the disc
const FRONT = 0.7;    // front share of the braking
const DECEL = 0.9;    // g, held on every stop
const ETA = 0.55;     // share of the engine power that ends up as speed (gear shifts, traction, power curve)
const SHOW = 16;      // s: the whole test is played in about this time
const DT = 0.05;      // s, simulation step
// laden mass kg, engine kW
const CARS = { city: { M: 1350, P: 70 }, sedan: { M: 1950, P: 120 }, suv: { M: 2500, P: 180 }, sport: { M: 1900, P: 450 } };
// one front disc: mass kg, specific heat J/(kg.K), mean cooling h*S over the cycle W/K, limit °C (none for carbon)
const DISCS = {
  solid: { m: 6, c: 500, hS: 10, limit: 700, base: [138, 138, 138] },
  vented: { m: 10, c: 500, hS: 22, limit: 700, base: [138, 138, 138] },
  ccm: { m: 5.5, c: 1000, hS: 22, limit: null, base: [74, 74, 74] },
};

const p = { car: 'sedan', disc: 'vented', P: CARS.sedan.P, n: 10 };
const sim = { phase: 'idle', t: 0, angle: 0, last: 0 };
const $ = id => document.getElementById(id);
const f1 = v => v.toFixed(1);

// ---------------------------------------------------------------- physics
function calc() {
  const car = CARS[p.car], d = DISCS[p.disc], Me = car.M * (1 + ROT), a = DECEL * G;
  const share = SIGMA * FRONT / 2;                        // of the kinetic energy, into one front disc
  const E = share * 0.5 * Me * V0 * V0, mc = d.m * d.c, z = mc / d.hS, rise = E / mc;
  const tb = V0 / a;                                      // stop
  const ta = Math.max(0.5 * Me * V0 * V0 / (ETA * p.P * 1e3), V0 / (0.8 * G));   // back to 100 km/h
  const tc = tb + ta, tEnd = (p.n - 1) * tc + tb;
  // speed and heat input at time s
  const state = s => {
    const i = Math.min(p.n - 1, Math.floor(s / tc)), u = s - i * tc;
    if (u < tb) return { i, v: V0 - a * u, q: share * Me * a * (V0 - a * u) };
    return { i, v: V0 * Math.sqrt(Math.min(1, (u - tb) / ta)), q: 0 };
  };
  const th = [T_AIR];
  for (let s = 0; s < tEnd; s += DT) {
    const k = th[th.length - 1];
    th.push(k + (state(s).q / mc - (k - T_AIR) / z) * DT);
  }
  const final = th[th.length - 1];
  return { d, E, mc, z, rise, tb, ta, tc, tEnd, state, th, final, eq: T_AIR + rise / (1 - Math.exp(-tc / z)) };
}
const tempAt = (k, s) => k.th[Math.min(k.th.length - 1, Math.round(s / DT))];

// ---------------------------------------------------------------- colour of hot metal
// glow colour and strength: dull red from about 525 °C (Draper point), orange near 900 °C
const GLOW = [[480, 60, 12, 8, 0], [550, 110, 25, 15, 0.35], [650, 170, 35, 20, 0.65], [750, 215, 55, 25, 0.85], [900, 255, 120, 35, 1], [1000, 255, 170, 70, 1]];
function glow(T) {
  if (T <= GLOW[0][0]) return { rgb: GLOW[0].slice(1, 4), a: 0 };
  for (let i = 1; i < GLOW.length; i++) {
    if (T <= GLOW[i][0]) {
      const [t0, ...a] = GLOW[i - 1], [t1, ...b] = GLOW[i], u = (T - t0) / (t1 - t0);
      const m = a.map((x, j) => x + (b[j] - x) * u);
      return { rgb: m.slice(0, 3), a: m[3] };
    }
  }
  return { rgb: GLOW.at(-1).slice(1, 4), a: 1 };
}
function metal(T, base) {
  const g = glow(T), c = base.map((x, j) => Math.round(x + (g.rgb[j] - x) * g.a));
  return { fill: `rgb(${c})`, halo: `rgb(${g.rgb.map(Math.round)})`, a: g.a };
}

// ---------------------------------------------------------------- controls
$('cars').innerHTML = Object.keys(CARS).map(k => `<button class="chip" type="button" data-car="${k}" data-i18n="car.${k}"></button>`).join('');
$('discs').innerHTML = Object.keys(DISCS).map(k => `<button class="chip" type="button" data-disc="${k}" data-i18n="disc.${k}"></button>`).join('');
document.querySelectorAll('[data-car]').forEach(b => b.addEventListener('click', () => {
  p.car = b.dataset.car;
  p.P = CARS[p.car].P;
  $('r-power').value = p.P;
  reset();
}));
document.querySelectorAll('[data-disc]').forEach(b => b.addEventListener('click', () => { p.disc = b.dataset.disc; reset(); }));
$('r-power').addEventListener('input', e => { p.P = +e.target.value; reset(); });
$('r-stops').addEventListener('input', e => { p.n = +e.target.value; reset(); });

function lock(on) {
  ['r-power', 'r-stops', 'play'].forEach(id => ($(id).disabled = on));
  document.querySelectorAll('[data-car], [data-disc]').forEach(b => (b.disabled = on));
}
$('play').addEventListener('click', () => {
  if (sim.phase === 'run') return;
  Object.assign(sim, { phase: 'run', t: 0, last: performance.now() });
  lock(true);
  requestAnimationFrame(frame);
});
function reset() { Object.assign(sim, { phase: 'idle', t: 0 }); refresh(); }

let K;   // current results
function refresh() {
  document.querySelectorAll('[data-car]').forEach(b => b.setAttribute('aria-pressed', b.dataset.car === p.car));
  document.querySelectorAll('[data-disc]').forEach(b => b.setAttribute('aria-pressed', b.dataset.disc === p.disc));
  K = calc();
  $('o-power').textContent = `${fmt(p.P)} kW`;
  $('o-stops').textContent = fmt(p.n);
  $('o-e').textContent = `${fmt(K.E / 1e3)} kJ`;
  $('o-rise').textContent = `+${fmt(K.rise)} °C`;
  $('o-cycle').textContent = `${fmt(K.tc, 1)} s`;
  $('o-final').textContent = `${fmt(K.final)} °C`;
  $('o-z').innerHTML = `${fmt(K.z)} s <small>(${fmt(K.z / 60, 1)} min)</small>`;
  $('o-eq').textContent = K.eq > 1000 ? t('out.huge') : `${fmt(K.eq)} °C`;
  drawDisc();
  drawChart();
  live();
  drawFade();
}

// ---------------------------------------------------------------- the disc, glowing, with a temperature scale
const CX = 270, CY = 205, R = 175;
const SX = 600, ST = 40, SB = 380, TMAX = 1000;     // scale: x, top (1000 °C), bottom (0 °C)
const SY = T => SB - Math.min(T, TMAX) / TMAX * (SB - ST);
let dref = {};

function drawDisc() {
  const d = K.d, ccm = p.disc === 'ccm';
  let g = `<defs><filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>
    <linearGradient id="scale" x1="0" y1="1" x2="0" y2="0">`;
  for (let T = 0; T <= TMAX; T += 50) g += `<stop offset="${T / TMAX}" stop-color="${metal(T, DISCS.vented.base).fill}"/>`;
  g += `</linearGradient></defs>
    <circle id="halo" cx="${CX}" cy="${CY}" r="${R + 10}" filter="url(#blur)" opacity="0"/>
    <circle id="track" cx="${CX}" cy="${CY}" r="${R}"/>`;
  for (let r = 0.66 * R; r < R - 3; r += 9) g += `<circle class="groove" cx="${CX}" cy="${CY}" r="${f1(r)}"/>`;
  // what turns: vane marks (or carbon specks), the bell and its bolts
  g += '<g id="rot">';
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, c = Math.cos(a), s = Math.sin(a);
    g += `<line class="mark" x1="${f1(CX + 0.9 * R * c)}" y1="${f1(CY + 0.9 * R * s)}" x2="${f1(CX + (R - 1) * c)}" y2="${f1(CY + (R - 1) * s)}"/>`;
  }
  if (ccm) for (let i = 0; i < 70; i++) {
    const a = i * 2.39996, r = R * (0.64 + 0.34 * ((i * 0.618) % 1));
    g += `<circle class="speck" cx="${f1(CX + r * Math.cos(a))}" cy="${f1(CY + r * Math.sin(a))}" r="1.6"/>`;
  }
  const hat = 0.6 * R;
  g += `<circle class="${ccm ? 'bell light' : 'bell'}" cx="${CX}" cy="${CY}" r="${hat}"/>`;
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5 - Math.PI / 2;
    g += `<circle class="bolt" cx="${f1(CX + 0.55 * hat * Math.cos(a))}" cy="${f1(CY + 0.55 * hat * Math.sin(a))}" r="${f1(0.09 * hat)}"/>`;
  }
  g += `<circle class="bore" cx="${CX}" cy="${CY}" r="${f1(0.28 * hat)}"/></g>`;
  // the caliper, fixed, over the top right of the disc
  const pt = (r, a) => `${f1(CX + r * Math.cos(a))} ${f1(CY + r * Math.sin(a))}`;
  const a0 = -1.25, a1 = -0.45, r0 = 0.6 * R, r1 = R + 16;
  g += `<path class="caliper" d="M${pt(r1, a0)} A${r1} ${r1} 0 0 1 ${pt(r1, a1)} L${pt(r0, a1)} A${r0} ${r0} 0 0 0 ${pt(r0, a0)} Z"/>`;
  // temperature scale with its marks: the disc starts to glow, the cast iron limit
  g += `<rect class="scale" x="${SX - 6}" y="${ST}" width="12" height="${SB - ST}" fill="url(#scale)"/>`;
  for (let T = 0; T <= TMAX; T += 200) g += `<text class="tick" x="${SX + 14}" y="${f1(SY(T) + 4)}">${fmt(T)}</text>`;
  g += `<text class="plain" x="${SX}" y="${ST - 14}" text-anchor="middle">${t('v.scale')}</text>
    <line class="mark-line" x1="${SX - 30}" x2="${SX + 6}" y1="${SY(525)}" y2="${SY(525)}"/>
    <text class="plain" x="${SX - 36}" y="${f1(SY(525) + 4)}" text-anchor="end">${t('v.draper')}</text>`;
  if (d.limit) g += `<line class="mark-line red" x1="${SX - 30}" x2="${SX + 6}" y1="${SY(d.limit)}" y2="${SY(d.limit)}"/>
    <text class="plain red" x="${SX - 36}" y="${f1(SY(d.limit) + 4)}" text-anchor="end">${t('v.limit')}</text>`;
  g += `<path id="pointer" class="pointer" d="M0 0 L-12 -7 L-12 7 Z"/>`;
  $('disc').innerHTML = g;
  dref = { halo: $('halo'), track: $('track'), rot: $('rot'), pointer: $('pointer') };
}

// ---------------------------------------------------------------- temperature against time
const CW = 560, CH = 330, ml = 62, mr = 24, mt = 20, mb = 48;
let cref = {};
function niceStep(span, n) {
  const raw = span / n, e = 10 ** Math.floor(Math.log10(raw)), m = raw / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
}

function drawChart() {
  const peak = Math.max(...K.th), ymax = Math.max(800, Math.ceil(peak * 1.1 / 200) * 200), ystep = ymax > 800 ? 200 : 100;
  const X = s => ml + s / K.tEnd * (CW - ml - mr), Y = T => CH - mb - T / ymax * (CH - mt - mb);
  const ts = niceStep(K.tEnd, 6);
  let g = '<g class="grid">';
  for (let s = 0; s <= K.tEnd; s += ts) g += `<line x1="${f1(X(s))}" x2="${f1(X(s))}" y1="${mt}" y2="${CH - mb}"/>`;
  for (let T = 0; T <= ymax; T += ystep) g += `<line x1="${ml}" x2="${CW - mr}" y1="${f1(Y(T))}" y2="${f1(Y(T))}"/>`;
  g += '</g><g class="axis">';
  for (let s = 0; s <= K.tEnd; s += ts) g += `<text x="${f1(X(s))}" y="${CH - mb + 18}" text-anchor="middle">${fmt(s)}</text>`;
  for (let T = 0; T <= ymax; T += ystep) g += `<text x="${ml - 10}" y="${f1(Y(T) + 4)}" text-anchor="end">${fmt(T)}</text>`;
  g += `<text class="title" x="${(ml + CW - mr) / 2}" y="${CH - 8}" text-anchor="middle">${t('chart.axisX')}</text>
    <text class="title" transform="translate(14 ${(mt + CH - mb) / 2}) rotate(-90)" text-anchor="middle">${t('chart.axisY')}</text></g>`;
  if (K.d.limit) g += `<line class="limit" x1="${ml}" x2="${CW - mr}" y1="${f1(Y(K.d.limit))}" y2="${f1(Y(K.d.limit))}"/>
    <text class="limit-label" x="${ml + 8}" y="${f1(Y(K.d.limit) - 8)}">${t('chart.limitVal')}</text>`;
  // the whole test in grey, the part already played in red (clipped)
  const pts = K.th.filter((_, i) => i % 4 === 0 || i === K.th.length - 1)
    .map((T, i, a) => `${f1(X(i === a.length - 1 ? K.tEnd : i * 4 * DT))},${f1(Y(T))}`).join(' ');
  g += `<clipPath id="played"><rect id="clip" x="0" y="0" width="${CW}" height="${CH}"/></clipPath>
    <polyline class="th-ghost" points="${pts}"/>
    <polyline class="th-line" points="${pts}" clip-path="url(#played)"/>
    <line class="cursor" id="c-line" y1="${mt}" y2="${CH - mb}" visibility="hidden"/>
    <circle class="now" id="c-dot" r="7" visibility="hidden"/>`;
  $('chart').innerHTML = g;
  cref = { X, Y, clip: $('clip'), line: $('c-line'), dot: $('c-dot') };
}

// ---------------------------------------------------------------- what follows the test
function live() {
  const idle = sim.phase === 'idle', s = Math.min(sim.t, K.tEnd);
  const st = idle ? { i: -1, v: V0 } : K.state(s), T = idle ? T_AIR : tempAt(K, s);
  $('h-temp').innerHTML = `${fmt(T)}<small>°C</small>`;
  $('h-stop').innerHTML = `${idle ? 0 : st.i + 1}<small>/ ${p.n}</small>`;
  $('h-speed').innerHTML = `${fmt(st.v * 3.6)}<small>km/h</small>`;
  // disc colour and glow
  const m = metal(T, K.d.base);
  dref.track.setAttribute('fill', m.fill);
  dref.halo.setAttribute('fill', m.halo);
  dref.halo.setAttribute('opacity', f1(0.85 * m.a));
  dref.rot.setAttribute('transform', `rotate(${f1(sim.angle)} ${CX} ${CY})`);
  dref.pointer.setAttribute('transform', `translate(${SX - 8} ${f1(SY(T))})`);
  // chart: played part, cursor
  const x = cref.X(s);
  cref.clip.setAttribute('width', idle ? CW : f1(x));
  for (const el of [cref.line, cref.dot]) el.setAttribute('visibility', idle ? 'hidden' : 'visible');
  if (!idle) {
    cref.line.setAttribute('x1', f1(x)); cref.line.setAttribute('x2', f1(x));
    cref.dot.setAttribute('cx', f1(x)); cref.dot.setAttribute('cy', f1(cref.Y(T)));
  }
  const speedup = Math.max(1, K.tEnd / SHOW);
  $('fast').hidden = sim.phase !== 'run';
  $('fast').textContent = t('warn.fast').replace('{k}', fmt(speedup));
  $('over').hidden = !(K.d.limit && T > K.d.limit);
  return st;
}

function frame(now) {
  if (sim.phase !== 'run') return;
  const dt = Math.min(0.5, (now - sim.last) / 1000), speedup = Math.max(1, K.tEnd / SHOW);
  sim.last = now;
  sim.t += dt * speedup;
  if (sim.t >= K.tEnd) { sim.t = K.tEnd; sim.phase = 'done'; lock(false); }
  const st = live();
  sim.angle = (sim.angle + st.v / V0 * 300 * dt) % 360;   // at most 300 degrees per second, to stay readable
  if (sim.phase === 'run') requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- disc–pad heat split
// k W/(m.K), rho kg/m3, c J/(kg.K) ("Braking data": cast iron, carbon-ceramic, pads 0.5 to 12 W/(m.K))
const SD = { iron: { k: 50, rho: 7200, c: 500 }, ccm: { k: 120, rho: 2100, c: 1000 } };
const SP = { organic: { k: 0.8, rho: 2000, c: 1200 }, semimet: { k: 5, rho: 2600, c: 1000 } };
const sp = { disc: 'iron', pad: 'organic' };
const eff = m => Math.sqrt(m.k * m.rho * m.c);
$('split-discs').innerHTML = Object.keys(SD).map(k => `<button class="chip" type="button" data-sd="${k}" data-i18n="sd.${k}"></button>`).join('');
$('split-pads').innerHTML = Object.keys(SP).map(k => `<button class="chip" type="button" data-sp="${k}" data-i18n="sp.${k}"></button>`).join('');
document.querySelectorAll('[data-sd]').forEach(b => b.addEventListener('click', () => { sp.disc = b.dataset.sd; drawSplit(); }));
document.querySelectorAll('[data-sp]').forEach(b => b.addEventListener('click', () => { sp.pad = b.dataset.sp; drawSplit(); }));

function drawSplit() {
  document.querySelectorAll('[data-sd]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sd === sp.disc));
  document.querySelectorAll('[data-sp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sp === sp.pad));
  const ed = eff(SD[sp.disc]), ep = eff(SP[sp.pad]), s = ed / (ed + ep);
  const y0 = 46, y1 = 166, ym = (y0 + y1) / 2, W = 40;
  const arrow = (x0, x1, w) => {   // horizontal arrow from x0 to x1, shaft width w
    const dir = Math.sign(x1 - x0), hw = Math.max(w, 6) / 2 + 7, xh = x1 - dir * 16;
    return `<path class="flux" d="M${x0} ${f1(ym - w / 2)} H${xh} V${f1(ym - hw)} L${x1} ${ym} L${xh} ${f1(ym + hw)} V${f1(ym + w / 2)} H${x0} Z"/>`;
  };
  const pc = v => `${fmt(100 * v)} %`;
  $('split').innerHTML = `
    <rect class="${sp.disc === 'ccm' ? 'm-ccm' : 'm-iron'}" x="20" y="${y0}" width="236" height="${y1 - y0}"/>
    <rect class="m-pad" x="262" y="${y0}" width="110" height="${y1 - y0}"/>
    <rect class="m-plate" x="372" y="${y0}" width="10" height="${y1 - y0}"/>
    <rect class="m-piston" x="382" y="${y0 + 20}" width="82" height="${y1 - y0 - 40}"/>
    <rect class="m-fluid" x="464" y="${y0 + 20}" width="76" height="${y1 - y0 - 40}"/>
    <rect class="m-iface" x="255" y="${y0 - 6}" width="8" height="${y1 - y0 + 12}"/>
    ${arrow(254, 44, W * s)}${arrow(264, 352, W * (1 - s))}
    <text class="pct" x="140" y="${y0 - 14}" text-anchor="middle">${pc(s)}</text>
    <text class="pct small" x="317" y="${y0 - 14}" text-anchor="middle">${pc(1 - s)}</text>
    <text class="plain" x="140" y="${y1 + 24}" text-anchor="middle">${t('v.disc')}</text>
    <text class="plain" x="317" y="${y1 + 24}" text-anchor="middle">${t('v.pad')}</text>
    <text class="plain" x="461" y="${y1 + 24}" text-anchor="middle">${t('v.piston')}</text>
    <text class="eff" x="140" y="${y1 + 44}" text-anchor="middle">e ≈ ${fmt(Math.round(ed / 100) * 100)}</text>
    <text class="eff" x="317" y="${y1 + 44}" text-anchor="middle">e ≈ ${fmt(Math.round(ep / 100) * 100)}</text>
    <text class="eff" x="461" y="${y1 + 44}" text-anchor="middle">W·s½/(m²·K)</text>`;
}

// ---------------------------------------------------------------- radiation against convection
const RAD = [[100, 2], [300, 6], [500, 12], [700, 21]];
function drawRad() {
  $('rad').innerHTML = RAD.map(([T, r]) => `<div class="rad-row"><span>${fmt(T)} °C</span>
    <i style="width:${r / 25 * 100}%"></i><b>${fmt(r)} %</b></div>`).join('');
}

// ---------------------------------------------------------------- fade: friction coefficient against temperature
// schematic knots (°C, mu), joined by smooth steps
const FADE = {
  race: [[0, 0.42], [250, 0.49], [350, 0.5], [650, 0.5], [800, 0.46]],
  semimet: [[0, 0.42], [350, 0.42], [500, 0.37], [650, 0.29], [800, 0.26]],
  organic: [[0, 0.35], [200, 0.36], [300, 0.32], [450, 0.22], [600, 0.17], [800, 0.15]],
};
function mu(knots, T) {
  for (let i = 1; i < knots.length; i++) {
    const [t0, m0] = knots[i - 1], [t1, m1] = knots[i];
    if (T <= t1) { const u = (T - t0) / (t1 - t0), w = (1 - Math.cos(Math.PI * u)) / 2; return m0 + (m1 - m0) * w; }
  }
  return knots.at(-1)[1];
}
function drawFade() {
  const W = 560, H = 330, l = 62, r = 24, tp = 20, b = 48, TM = 800, MM = 0.6;
  const X = T => l + T / TM * (W - l - r), Y = m => H - b - m / MM * (H - tp - b);
  let g = '<g class="grid">';
  for (let T = 0; T <= TM; T += 100) g += `<line x1="${X(T)}" x2="${X(T)}" y1="${tp}" y2="${H - b}"/>`;
  for (let m = 0; m <= MM + 1e-9; m += 0.1) g += `<line x1="${l}" x2="${W - r}" y1="${f1(Y(m))}" y2="${f1(Y(m))}"/>`;
  g += '</g><g class="axis">';
  for (let T = 0; T <= TM; T += 100) g += `<text x="${X(T)}" y="${H - b + 18}" text-anchor="middle">${fmt(T)}</text>`;
  for (let m = 0; m <= MM + 1e-9; m += 0.1) g += `<text x="${l - 10}" y="${f1(Y(m) + 4)}" text-anchor="end">${fmt(m, 1)}</text>`;
  g += `<text class="title" x="${(l + W - r) / 2}" y="${H - 8}" text-anchor="middle">${t('fade.axisX')}</text>
    <text class="title" transform="translate(14 ${(tp + H - b) / 2}) rotate(-90)" text-anchor="middle">${t('fade.axisY')}</text></g>`;
  for (const name of ['organic', 'semimet', 'race']) {
    const pts = [];
    for (let T = 0; T <= TM; T += 10) pts.push(`${f1(X(T))},${f1(Y(mu(FADE[name], T)))}`);
    g += `<polyline class="mu-${name}" points="${pts.join(' ')}"/>`;
  }
  // where the lab test ended
  const Tf = Math.min(TM, K.final), anchor = Tf > TM - 150 ? 'end' : 'start', dx = anchor === 'end' ? -8 : 8;
  g += `<line class="mark-end" x1="${f1(X(Tf))}" x2="${f1(X(Tf))}" y1="${tp}" y2="${H - b}"/>
    <text class="mark-label" x="${f1(X(Tf) + dx)}" y="${tp + 14}" text-anchor="${anchor}">${t('fade.mark')} · ${fmt(K.final)} °C</text>`;
  $('fade').innerHTML = g;
}

onLang(() => { refresh(); drawSplit(); drawRad(); });
initPage({ chapter: 'thermal' });

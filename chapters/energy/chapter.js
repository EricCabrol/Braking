// Chapter "Braking means heating": a car brakes to a stop at constant deceleration. Kinetic energy, braking power
// against engine power, stopping distance, and the temperature rise of the discs (no cooling: an order of magnitude).
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';

const G = 9.81;
const ROT = 0.04;     // rotating parts (wheels, discs, drivetrain) add about 4 % to the mass: m = I / R^2
const SIGMA = 0.9;    // share of the heat that goes into the discs ("Braking system": 90 to 95 %)
// M kg, engine kW, md total disc mass kg (cast iron c 500 J/kg/K, carbon 1000), gmax g, vmax km/h, reaction time s
const CARS = {
  city:  { M: 1100, P: 55,  md: 18,  c: 500,  gmax: 1.0, vmax: 180, v: 100, g: 0.9, tr: 1 },
  sedan: { M: 1500, P: 110, md: 30,  c: 500,  gmax: 1.0, vmax: 230, v: 100, g: 1.0, tr: 1 },
  gt:    { M: 1850, P: 480, md: 23,  c: 1000, gmax: 1.2, vmax: 320, v: 200, g: 1.1, tr: 1 },
  f1:    { M: 800,  P: 750, md: 4.8, c: 1000, gmax: 5.0, vmax: 350, v: 300, g: 4.0, tr: 0 },
};
const MAX_SHOW = 6;   // s: longer stops are played faster

const p = { car: 'sedan', v: 100, g: 1.0 };
const sim = { phase: 'idle', t: 0, pitch: 0 };
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- physics
function calc() {
  const c = CARS[p.car], Me = c.M * (1 + ROT), v0 = p.v / 3.6, gam = p.g * G;
  const E = 0.5 * Me * v0 * v0;
  const dr = v0 * c.tr, db = v0 * v0 / (2 * gam), tb = v0 / gam;
  return {
    c, Me, v0, gam, E, dr, db, tb, d: dr + db, T: c.tr + tb,
    h: v0 * v0 / (2 * G), Pmax: Me * gam * v0, dT: SIGMA * E / (c.md * c.c),
  };
}
// state at time t after the driver sees the danger: reaction at constant speed, then constant deceleration
function at(k, tt) {
  if (tt < k.c.tr) return { v: k.v0, x: k.v0 * tt, P: 0 };
  const tb = Math.min(tt - k.c.tr, k.tb), v = Math.max(0, k.v0 - k.gam * tb);
  return { v, x: k.dr + k.v0 * tb - 0.5 * k.gam * tb * tb, P: tt - k.c.tr < k.tb ? k.Me * k.gam * v : 0 };
}

const fmtE = E => E < 1e6 ? [fmt(E / 1e3), 'kJ'] : [fmt(E / 1e6, 2), 'MJ'];
const fmtP = P => P < 1e6 ? [fmt(P / 1e3), 'kW'] : [fmt(P / 1e6, 2), 'MW'];
const txt = ([n, u]) => `${n} ${u}`;
const hud = ([n, u]) => `${n}<small>${u}</small>`;

// ---------------------------------------------------------------- controls
$('cars').innerHTML = Object.keys(CARS)
  .map(k => `<button class="chip" type="button" data-car="${k}" data-i18n="car.${k}"></button>`).join('');
document.querySelectorAll('[data-car]').forEach(b => b.addEventListener('click', () => {
  const c = CARS[b.dataset.car];
  Object.assign(p, { car: b.dataset.car, v: c.v, g: c.g });
  setRanges();
  reset();
}));
function setRanges() {
  const c = CARS[p.car];
  Object.assign($('r-speed'), { max: c.vmax, value: p.v });
  Object.assign($('r-decel'), { max: c.gmax, value: p.g });
}
$('r-speed').addEventListener('input', e => { p.v = +e.target.value; reset(); });
$('r-decel').addEventListener('input', e => { p.g = +e.target.value; reset(); });

function lock(on) {
  ['r-speed', 'r-decel', 'play'].forEach(id => ($(id).disabled = on));
  document.querySelectorAll('[data-car]').forEach(b => (b.disabled = on));
}
$('play').addEventListener('click', () => {
  if (sim.phase === 'react' || sim.phase === 'brake') return;
  Object.assign(sim, { phase: 'react', t: 0 });
  lock(true);
  drawChart();
});
function reset() { Object.assign(sim, { phase: 'idle', t: 0 }); refresh(); }

function refresh() {
  document.querySelectorAll('[data-car]').forEach(b => b.setAttribute('aria-pressed', b.dataset.car === p.car));
  const k = calc();
  $('o-speed').textContent = `${fmt(p.v)} km/h`;
  $('o-decel').textContent = `${fmt(p.g, 2)} g`;
  $('o-e').textContent = txt(fmtE(k.E));
  $('o-h').innerHTML = `${fmt(k.h)} m <small>${t('out.floors').replace('{n}', fmt(k.h / 3))}</small>`;
  $('o-d').textContent = `${fmt(k.d)} m`;
  $('o-t').textContent = `${fmt(k.tb, 1)} s`;
  $('o-p').innerHTML = `${txt(fmtP(k.Pmax))} <small>${t('out.ratio').replace('{n}', fmt(k.Pmax / (k.c.P * 1e3), 1))}</small>`;
  $('o-dt').textContent = `+${fmt(k.dT)} °C`;
  drawScene();
  drawChart();
  live();
}

// ---------------------------------------------------------------- scene: the car, the road, the stopping distance
const CY = 312, R = 38, GROUND = CY + R, WHEELS = [185, 415];
const RX0 = 40, RX1 = 560;   // ruler, 0 to the stopping distance
let ref = {}, angle = 0, offset = 0;

// disc colour from its temperature rise: grey, dark red, orange, yellow-white
const HEAT = [[0, [74, 74, 74]], [150, [110, 40, 28]], [350, [190, 50, 26]], [550, [255, 106, 26]], [800, [255, 214, 130]]];
function heat(dT) {
  let i = 1;
  while (i < HEAT.length - 1 && dT > HEAT[i][0]) i++;
  const [t0, a] = HEAT[i - 1], [t1, b] = HEAT[i], f = Math.min(1, Math.max(0, (dT - t0) / (t1 - t0)));
  return `rgb(${a.map((x, j) => Math.round(x + f * (b[j] - x))).join(',')})`;
}

function niceStep(span, n) {
  const raw = span / n, e = 10 ** Math.floor(Math.log10(raw)), m = raw / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
}

function drawScene() {
  const k = calc(), RX = x => RX0 + x / k.d * (RX1 - RX0);
  let g = `<defs><filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter></defs>`;

  // ruler: reaction in grey, braking in red, with the car's position
  const xr = RX(k.dr);
  if (k.dr > 0) g += `<rect class="seg-react" x="${RX0}" y="42" width="${xr - RX0}" height="10"/>`;
  g += `<rect class="seg-brake" x="${xr}" y="42" width="${RX1 - xr}" height="10"/>`;
  const step = niceStep(k.d, 5);
  for (let x = 0; RX1 - RX(x) > 50; x += step) {   // stop short of the total, labelled below
    g += `<line class="tick" x1="${RX(x)}" x2="${RX(x)}" y1="54" y2="60"/><text class="tick-label" x="${RX(x)}" y="74" text-anchor="middle">${fmt(x)}</text>`;
  }
  g += `<text class="tick-label" x="${RX1}" y="74" text-anchor="middle">${fmt(k.d)} m</text>`;
  if (k.dr > 0 && xr - RX0 > 110) g += `<text class="seg-label" x="${RX0}" y="32">${t('scene.react')} · ${fmt(k.dr)} m</text>`;
  if (RX1 - xr > 110) g += `<text class="seg-label red" x="${RX1}" y="32" text-anchor="end">${t('scene.brake')} · ${fmt(k.db)} m</text>`;
  g += `<rect class="pos" id="pos" x="${RX0 - 1.5}" y="36" width="3" height="22"/>`;

  // direction of travel
  g += `<text class="small" x="560" y="128" text-anchor="end">${t('scene.dir')}</text>
    <line class="dir" x1="470" y1="140" x2="548" y2="140"/><path class="dir-head" d="M560 140 l-14 -6 v12 z"/>`;

  // road, scrolling dashes
  g += `<line class="ground" x1="0" y1="${GROUND}" x2="600" y2="${GROUND}"/><g id="road">`;
  for (let x = -40; x <= 640; x += 40) g += `<line class="dash" x1="${x}" y1="${GROUND + 12}" x2="${x + 18}" y2="${GROUND + 12}"/>`;
  g += '</g>';
  g += `<ellipse class="shadow" cx="300" cy="${GROUND + 2}" rx="215" ry="6"/>`;

  // body, pitching nose down under braking (rotation about the middle of the wheelbase)
  g += `<g id="body">
    <path class="body" d="M105,310 L105,278 C108,260 125,250 150,246 L215,238 C245,210 285,196 330,196 C365,196 392,210 418,236 L470,246 C488,250 495,264 495,280 L495,310 Z"/>
    <path class="glass" d="M232,236 C255,214 288,204 325,204 C352,204 375,214 396,234 Z"/>
    <path class="shine" d="M140,262 C250,255 380,255 482,262"/>
    ${WHEELS.map(x => `<path class="arch" d="M${x - 46},311 A46,46 0 0 1 ${x + 46},311 Z"/>`).join('')}
  </g>`;

  // wheels: tyre, glowing disc, caliper, rotating spokes
  WHEELS.forEach((x, i) => {
    g += `<g transform="translate(${x} ${CY})">
      <circle class="tyre" r="${R}"/>
      <circle class="glow" id="glow${i}" r="30" opacity="0" filter="url(#glow)"/>
      <circle class="disc" id="disc${i}" r="26"/>
      <rect class="caliper" x="-9" y="-31" width="18" height="12" transform="rotate(-35)"/>
      <g id="spin${i}">`;
    for (let s = 0; s < 5; s++) {
      const a = s * 2 * Math.PI / 5;
      g += `<line class="spoke" x1="${7 * Math.cos(a)}" y1="${7 * Math.sin(a)}" x2="${25 * Math.cos(a)}" y2="${25 * Math.sin(a)}"/>`;
    }
    g += `<circle class="hub" r="7"/></g></g>`;
  });

  $('scene').innerHTML = g;
  ref = {
    pos: $('pos'), road: $('road'), body: $('body'), RX,
    spin: [0, 1].map(i => $(`spin${i}`)), disc: [0, 1].map(i => $(`disc${i}`)), glow: [0, 1].map(i => $(`glow${i}`)),
  };
}

// ---------------------------------------------------------------- braking power against time
const CW = 560, CH = 330, ml = 64, mr = 24, mt = 24, mb = 48;
let cref = {};

function drawChart() {
  const k = calc(), Peng = k.c.P * 1e3, tmax = k.T * 1.1, top = Math.max(k.Pmax, Peng) * 1.2;
  const mw = top > 2e6, unit = mw ? 'MW' : 'kW', div = mw ? 1e6 : 1e3;
  const X = s => ml + s / tmax * (CW - ml - mr), Y = P => CH - mb - P / top * (CH - mt - mb);
  const ts = niceStep(tmax, 5), ps = niceStep(top / div, 4) * div;

  let c = '<g class="grid">';
  for (let s = 0; s <= tmax; s += ts) c += `<line x1="${X(s)}" x2="${X(s)}" y1="${mt}" y2="${CH - mb}"/>`;
  for (let P = 0; P <= top; P += ps) c += `<line x1="${ml}" x2="${CW - mr}" y1="${Y(P)}" y2="${Y(P)}"/>`;
  c += '</g><g class="axis">';
  for (let s = 0; s <= tmax; s += ts) c += `<text x="${X(s)}" y="${CH - mb + 18}" text-anchor="middle">${fmt(s, ts < 1 ? 1 : 0)}</text>`;
  for (let P = 0; P <= top; P += ps) c += `<text x="${ml - 10}" y="${Y(P) + 4}" text-anchor="end">${fmt(P / div, ps / div < 1 ? 1 : 0)}</text>`;
  c += `<text class="title" x="${(ml + CW - mr) / 2}" y="${CH - 8}" text-anchor="middle">${t('chart.axisX')}</text>
    <text class="title" transform="translate(14 ${(mt + CH - mb) / 2}) rotate(-90)" text-anchor="middle">${t('chart.axisY').replace('{u}', unit)}</text></g>`;

  // engine power, for scale
  c += `<line class="engine" x1="${ml}" x2="${CW - mr}" y1="${Y(Peng)}" y2="${Y(Peng)}"/>
    <text class="engine-label" x="${CW - mr - 4}" y="${Y(Peng) - 7}" text-anchor="end">${t('chart.engineVal').replace('{p}', txt(fmtP(Peng)))}</text>`;
  // braking power: nothing during the reaction, then P = M gamma v, falling with the speed; its area is the energy
  const tr = k.c.tr, T = k.T;
  // peak label beside the peak, or above both lines when the engine line runs close to it
  const my = Math.abs(k.Pmax - Peng) < 0.1 * top ? Y(Math.max(k.Pmax, Peng)) - 10 : Y(k.Pmax) + 4;
  const ey = [1 / 3, 1 / 2, 1 / 5].map(f => f * k.Pmax).find(P => Math.abs(P - Peng) > 0.1 * top) ?? k.Pmax / 3;
  c += `<polygon class="p-area" points="${X(tr)},${Y(0)} ${X(tr)},${Y(k.Pmax)} ${X(T)},${Y(0)}"/>
    <polyline class="p-line" points="${X(0)},${Y(0)} ${X(tr)},${Y(0)} ${X(tr)},${Y(k.Pmax)} ${X(T)},${Y(0)} ${X(tmax)},${Y(0)}"/>
    <text class="note-label" x="${X(tr) + 8}" y="${my}">${t('chart.peak').replace('{p}', txt(fmtP(k.Pmax)))}</text>
    <text class="note-label" x="${X(tr + k.tb / 4)}" y="${Y(ey) + 4}" text-anchor="middle">${txt(fmtE(k.E))}</text>`;
  if (tr > 0) c += `<text class="engine-label" x="${X(0) + 6}" y="${Y(0) - 8}">${t('chart.react')}</text>`;
  c += `<line class="cursor" id="c-line" y1="${mt}" y2="${CH - mb}" visibility="hidden"/>
    <circle class="now" id="c-dot" r="7" visibility="hidden"/>`;
  $('chart').innerHTML = c;
  cref = { X, Y, line: $('c-line'), dot: $('c-dot') };
}

// ---------------------------------------------------------------- animation
function live() {
  const k = calc(), running = sim.phase !== 'idle', s = running ? at(k, sim.t) : { v: k.v0, x: 0, P: 0 };
  const Ed = 0.5 * k.Me * (k.v0 * k.v0 - s.v * s.v), dT = SIGMA * Ed / (k.c.md * k.c.c);
  $('h-speed').innerHTML = `${fmt(s.v * 3.6)}<small>km/h</small>`;
  $('h-power').innerHTML = hud(fmtP(s.P));
  $('h-energy').innerHTML = hud(fmtE(Ed));
  ref.pos.setAttribute('x', ref.RX(s.x) - 1.5);
  ref.disc.forEach(d => d.setAttribute('fill', heat(dT)));
  ref.glow.forEach(d => { d.setAttribute('fill', heat(dT)); d.setAttribute('opacity', Math.min(0.9, dT / 350)); });
  for (const el of [cref.line, cref.dot]) el.setAttribute('visibility', running ? 'visible' : 'hidden');
  if (running) {
    const x = cref.X(Math.min(sim.t, k.T)), y = cref.Y(s.P);
    cref.line.setAttribute('x1', x); cref.line.setAttribute('x2', x);
    cref.dot.setAttribute('cx', x); cref.dot.setAttribute('cy', y);
  }
  const speedup = Math.max(1, k.T / MAX_SHOW);
  $('fast').hidden = !(running && speedup > 1.05);
  $('fast').textContent = t('warn.fast').replace('{k}', fmt(speedup, 1));
  return { k, s, speedup };
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);   // generous cap: a slow screen must not slow the stop down
  last = now;
  if (ref.road) {
    const k = calc(), speedup = Math.max(1, k.T / MAX_SHOW), dts = dt * speedup;
    if (sim.phase === 'react' || sim.phase === 'brake') {
      sim.t += dts;
      sim.phase = sim.t < k.c.tr ? 'react' : 'brake';
      if (sim.t >= k.T) { sim.t = k.T; sim.phase = 'stop'; lock(false); }
    }
    const { s } = live();
    const vis = 1.6 * s.v * 3.6;   // px/s: the road scrolls slower than life, in proportion to the speed
    offset = (offset - vis * dts) % 40;
    angle += vis * dts / R;
    const target = sim.phase === 'brake' ? Math.min(3, 0.8 * p.g) : 0;   // degrees, nose down
    sim.pitch += (target - sim.pitch) * Math.min(1, dt * 6);
    ref.road.setAttribute('transform', `translate(${offset} 0)`);
    ref.body.setAttribute('transform', `rotate(${sim.pitch} 300 ${CY})`);
    ref.spin.forEach(el => el.setAttribute('transform', `rotate(${angle * 180 / Math.PI})`));
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

setRanges();
onLang(() => { refresh(); });
initPage({ chapter: 'energy' });

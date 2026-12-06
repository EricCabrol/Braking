// Chapter "Braking means heating": a car brakes to a stop at constant deceleration. Kinetic energy, braking power
// against engine power, stopping distance, and the temperature rise of the discs (no cooling: an order of magnitude).
// The 3D car of car-stage.js: the 911 for the road cars, the W14 for the F1.
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';
import { createCarStage } from '../../assets/js/car-stage.js';

const G = 9.81;
const ROT = 0.04;     // rotating parts (wheels, discs, drivetrain) add about 4 % to the mass: m = I / R^2
const SIGMA = 0.9;    // share of the heat that goes into the discs ("Braking system": 90 to 95 %)
// M kg, engine kW, md total disc mass kg (cast iron c 500 J/kg/K, carbon 1000), gmax g, vmax km/h, reaction time s
const CARS = {
  city:  { M: 1100, P: 55,  md: 18,  c: 500,  gmax: 1.0, vmax: 180, v: 100, g: 0.9, tr: 1, model: 'porsche_911' },
  sedan: { M: 1500, P: 110, md: 30,  c: 500,  gmax: 1.0, vmax: 230, v: 100, g: 1.0, tr: 1, model: 'porsche_911' },
  gt:    { M: 1850, P: 480, md: 23,  c: 1000, gmax: 1.2, vmax: 320, v: 200, g: 1.1, tr: 1, model: 'porsche_911' },
  f1:    { M: 800,  P: 750, md: 4.8, c: 1000, gmax: 5.0, vmax: 350, v: 300, g: 4.0, tr: 0, model: 'mercedes_w14' },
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
  stage.setModel(c.model);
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
  drawRuler();
  drawChart();
  live();
}

// ---------------------------------------------------------------- stopping distance ruler, over the 3D stage
const RX0 = 40, RX1 = 560;   // 0 to the stopping distance
let ref = {};

function niceStep(span, n) {
  const raw = span / n, e = 10 ** Math.floor(Math.log10(raw)), m = raw / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
}

function drawRuler() {
  const k = calc(), RX = x => RX0 + x / k.d * (RX1 - RX0);
  let g = '';
  // reaction in grey, braking in red, with the car's position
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
  $('ruler').innerHTML = g;
  ref = { pos: $('pos'), RX };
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

// ---------------------------------------------------------------- readouts that follow the stop
function live() {
  const k = calc(), running = sim.phase !== 'idle', s = running ? at(k, sim.t) : { v: k.v0, x: 0, P: 0 };
  const Ed = 0.5 * k.Me * (k.v0 * k.v0 - s.v * s.v);
  $('h-speed').innerHTML = `${fmt(s.v * 3.6)}<small>km/h</small>`;
  $('h-power').innerHTML = hud(fmtP(s.P));
  $('h-energy').innerHTML = hud(fmtE(Ed));
  ref.pos.setAttribute('x', ref.RX(s.x) - 1.5);
  for (const el of [cref.line, cref.dot]) el.setAttribute('visibility', running ? 'visible' : 'hidden');
  if (running) {
    const x = cref.X(Math.min(sim.t, k.T)), y = cref.Y(s.P);
    cref.line.setAttribute('x1', x); cref.line.setAttribute('x2', x);
    cref.dot.setAttribute('cx', x); cref.dot.setAttribute('cy', y);
  }
  const speedup = Math.max(1, k.T / MAX_SHOW);
  $('fast').hidden = !(running && speedup > 1.05);
  $('fast').textContent = t('warn.fast').replace('{k}', fmt(speedup, 1));
  return s;
}

// ---------------------------------------------------------------- 3D car
const stage = createCarStage($('stage'), { model: CARS[p.car].model });
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
  stage.setView(b.dataset.view);
  document.querySelectorAll('[data-view]').forEach(o => o.setAttribute('aria-pressed', o === b));
}));

stage.ready.then(geom => {
  let travel = 0, angle = 0;
  stage.onFrame(dt => {
    const k = calc(), speedup = Math.max(1, k.T / MAX_SHOW), dts = dt * speedup;
    if (sim.phase === 'react' || sim.phase === 'brake') {
      sim.t += dts;
      sim.phase = sim.t < k.c.tr ? 'react' : 'brake';
      if (sim.t >= k.T) { sim.t = k.T; sim.phase = 'stop'; lock(false); }
    }
    const s = live();
    // the floor goes by slower than life at high speed (at most 15 m/s), the wheels roll on it
    const ds = s.v * Math.min(1, 15 / k.v0) * dts;
    travel += ds;
    angle += ds / geom.radius;
    stage.setTravel(travel);
    stage.spinWheels(angle);
    // nose down while braking, eased in and out (about 1 degree per g, at most 1.5)
    const target = sim.phase === 'brake' ? -Math.min(1.5, p.g) * Math.PI / 180 : 0;
    sim.pitch += (target - sim.pitch) * Math.min(1, dt * 6);
    stage.setPitch(sim.pitch, geom.xRear + 0.6 * (geom.xFront - geom.xRear), 0.35);
  });
});

setRanges();
onLang(() => { refresh(); });
initPage({ chapter: 'energy' });

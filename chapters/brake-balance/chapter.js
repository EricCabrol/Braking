// Chapter "Brake balance": 3D lab (emergency stop until the first axle locks) and the ideal braking diagram.
// All forces are shares of the weight Mg, decelerations are in g (z = gamma / g).
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';
import { createCarStage } from '../../assets/js/car-stage.js';

const G = 9.81;
const V0 = 130 / 3.6;                 // braking from 130 km/h: speed is left for the spin after the slow ramp
const V_REF = 100 / 3.6;              // speed at which the yaw instability has its reference strength
const N_PER_M = 12000;                // arrow scale: 12 kN per metre
const RAMP_TIME = 3.5;                // s: the driver squeezes the pedal slowly, the first lock comes after this
const LOCKED = 0.8;                   // a locked wheel slides with about 80 % of the peak grip
const MAX_BRAKE_TIME = 9;             // s: on ice a full stop would last half a minute
const PITCH_SHOW = 1.5;               // display magnification of the pitch (legend says so)
const PITCH_PER_G = 1.5 * PITCH_SHOW * Math.PI / 180;
const PITCH_W = 2 * Math.PI * 1.6, PITCH_Z = 0.35;

// beta: front share of the braking force, as built into the brakes (pistons, disc radii, pads)
const PRESETS = {
  alpine: { M: 1178, f: 0.44, h: 0.46, L: 2.42, beta: 0.66 },
  compact: { M: 1350, f: 0.62, h: 0.55, L: 2.65, beta: 0.84 },
  suv: { M: 2100, f: 0.53, h: 0.70, L: 2.90, beta: 0.78 },
  proto: { M: 950, f: 0.45, h: 0.30, L: 2.75, beta: 0.58 },
};
const SURFACES = { dry: 1.0, wet: 0.7, snow: 0.35, ice: 0.1 };
const FIELDS = [
  { k: 'beta', min: 0.4, max: 0.95, step: 0.01, cls: 'red', out: v => `${fmt(v * 100)} %` },
  { k: 'f', min: 0.35, max: 0.7, step: 0.01, out: v => `${fmt(v * 100)} %` },
  { k: 'h', min: 0.2, max: 0.9, step: 0.01, out: v => `${fmt(v, 2)} m` },
  { k: 'L', min: 1.8, max: 3.4, step: 0.01, out: v => `${fmt(v, 2)} m` },
];

const p = { ...PRESETS.alpine, mu: SURFACES.dry };
const sim = {
  playing: false, phase: '', tp: 0, v: 0, rate: 0, zd: 0, z: 0, TF: 0, TR: 0, lockF: false, lockR: false,
  travel: 0, spinF: 0, spinR: 0, th: 0, thd: 0, yaw: 0, yawd: 0,
};
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- physics
const chi = () => p.h / p.L;
const loadF = z => Math.min(1, p.f + z * chi());      // front axle load / weight (chapter 03)
const loadR = z => 1 - loadF(z);
const zStar = () => (p.beta - p.f) / chi();            // installed balance = ideal balance

// first lock on a surface of grip mu: deceleration reached and which axle goes first
function firstLock(mu = p.mu) {
  const dF = p.beta - mu * chi();
  const zF = dF > 0 ? mu * p.f / dF : Infinity;
  const zR = mu * (1 - p.f) / (1 - p.beta + mu * chi());
  return zF <= zR ? { z: zF, axle: 'front' } : { z: zR, axle: 'rear' };
}

// deceleration and axle forces for a braking demand zd. A locked axle gives LOCKED * mu * its load,
// and its load depends on the deceleration it creates: linear, so each case is solved exactly.
function forces(zd) {
  const ml = LOCKED * p.mu, c = chi();
  let z;
  if (sim.lockF && sim.lockR) z = ml;
  else if (sim.lockF) z = (ml * p.f + (1 - p.beta) * zd) / (1 - ml * c);
  else if (sim.lockR) z = (p.beta * zd + ml * (1 - p.f)) / (1 + ml * c);
  else z = zd;
  return {
    z,
    TF: sim.lockF ? ml * loadF(z) : p.beta * zd,
    TR: sim.lockR ? ml * loadR(z) : (1 - p.beta) * zd,
  };
}

// at rest the lab shows the instant just before the first lock
function idle() {
  const z = firstLock().z;
  Object.assign(sim, { zd: z, z, TF: p.beta * z, TR: (1 - p.beta) * z, lockF: false, lockR: false });
}

// ---------------------------------------------------------------- controls
$('surfaces').innerHTML = Object.keys(SURFACES)
  .map(k => `<button class="chip" type="button" data-surface="${k}" data-i18n="surface.${k}"></button>`).join('');
$('presets').innerHTML = Object.keys(PRESETS)
  .map(k => `<button class="chip" type="button" data-preset="${k}" data-i18n="preset.${k}"></button>`).join('');
$('fields').innerHTML = FIELDS.map(f => `<div class="field">
  <div class="top"><span class="label" data-i18n="f.${f.k}"></span><output id="o-${f.k}"></output></div>
  <input type="range" class="${f.cls || ''}" id="r-${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${p[f.k]}">
</div>`).join('');

FIELDS.forEach(f => $(`r-${f.k}`).addEventListener('input', e => { p[f.k] = +e.target.value; refresh(); }));
document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
  Object.assign(p, PRESETS[b.dataset.preset]);
  FIELDS.forEach(f => ($(`r-${f.k}`).value = p[f.k]));
  refresh();
}));
document.querySelectorAll('[data-surface]').forEach(b => b.addEventListener('click', () => {
  p.mu = SURFACES[b.dataset.surface];
  refresh();
}));

function refresh() {
  FIELDS.forEach(f => ($(`o-${f.k}`).textContent = f.out(p[f.k])));
  const match = Object.keys(PRESETS).find(k => ['f', 'h', 'L', 'beta'].every(q => Math.abs(PRESETS[k][q] - p[q]) < 1e-6));
  document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', b.dataset.preset === match));
  document.querySelectorAll('[data-surface]').forEach(b => b.setAttribute('aria-pressed', SURFACES[b.dataset.surface] === p.mu));

  const fl = firstLock(), zs = zStar();
  $('o-first').textContent = t(fl.axle === 'front' ? 'out.front' : 'out.rear');
  $('o-first').className = fl.axle === 'rear' ? 'red' : '';
  $('o-zlock').textContent = `${fmt(fl.z, 2)} g`;
  $('o-used').textContent = `${fmt(100 * fl.z / p.mu)} %`;
  $('o-zstar').textContent = zs <= 0 ? t('out.never') : zs > 2 ? '> 2 g' : `${fmt(zs, 2)} g`;
  if (!sim.playing) idle();
  drawChart();
}

// ---------------------------------------------------------------- ideal braking diagram
const CW = 560, CH = 330, ml = 56, mr = 20, mt = 24, mb = 48;
const XMAX = 1.2, S = (CW - ml - mr) / XMAX, YMAX = (CH - mt - mb) / S; // same scale on both axes
const X = v => ml + v * S, Y = v => CH - mb - v * S;
const pt = (a, b) => `${X(a).toFixed(1)},${Y(b).toFixed(1)}`;

function drawChart() {
  const c = chi(), f = p.f, mu = p.mu, b = p.beta;
  let s = `<defs><clipPath id="plot"><rect x="${ml}" y="${mt}" width="${CW - ml - mr}" height="${CH - mt - mb}"/></clipPath></defs>`;

  // grid and axes
  s += '<g class="grid">';
  for (let v = 0; v <= XMAX + 1e-9; v += 0.2) s += `<line x1="${X(v)}" x2="${X(v)}" y1="${mt}" y2="${CH - mb}"/>`;
  for (let v = 0; v <= YMAX + 1e-9; v += 0.2) s += `<line x1="${ml}" x2="${CW - mr}" y1="${Y(v)}" y2="${Y(v)}"/>`;
  s += '</g><g class="axis">';
  for (let v = 0; v <= XMAX + 1e-9; v += 0.2) s += `<text x="${X(v)}" y="${CH - mb + 18}" text-anchor="middle">${fmt(v, 1)}</text>`;
  for (let v = 0; v <= YMAX + 1e-9; v += 0.2) s += `<text x="${ml - 10}" y="${Y(v) + 4}" text-anchor="end">${fmt(v, 1)}</text>`;
  s += `<text class="title" x="${(ml + CW - mr) / 2}" y="${CH - 8}" text-anchor="middle">${t('chart.axisX')}</text>
    <text class="title" transform="translate(14 ${(mt + CH - mb) / 2}) rotate(-90)" text-anchor="middle">${t('chart.axisY')}</text></g>`;

  s += '<g clip-path="url(#plot)">';
  // iso-deceleration lines: T_F + T_R = z
  s += '<g class="iso">';
  for (let z = 0.2; z <= 1.81; z += 0.2) {
    s += `<line x1="${X(z)}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(z)}"/>`;
    const a = z - 0.04;
    if (a < XMAX) s += `<text transform="translate(${X(a) - 2} ${Y(0.04) - 3}) rotate(-45)">${fmt(z, 1)} g</text>`;
  }
  s += '</g>';

  // ideal parabola: both axles at their limit, z = mu; shaded below = front locks first
  const par = [];
  for (let z = 0; z <= 3; z += 0.01) {
    const tf = z * (f + z * c), tr = z * (1 - f - z * c);
    if (tr < 0) break;
    par.push([tf, tr]);
    if (tf > XMAX) break;
  }
  const last = par[par.length - 1];
  s += `<polygon class="ideal-zone" points="${pt(0, 0)} ${par.map(q => pt(...q)).join(' ')} ${pt(last[0], 0)}"/>`;
  s += `<text class="zone-label" x="${X(1.15)}" y="${Y(0.05)}" text-anchor="end">${t('chart.stable')}</text>`;
  s += `<text class="zone-label unstable" x="${X(0.05)}" y="${Y(YMAX - 0.05)}">${t('chart.unstable')}</text>`;
  s += `<polyline class="ideal" points="${par.map(q => pt(...q)).join(' ')}"/>`;

  // grip limits of each axle on this surface (iso-adhesion lines); they cross on the parabola at z = mu
  if (1 - mu * c > 0) {
    const tfOf = tr => (mu * f + mu * c * tr) / (1 - mu * c);
    s += `<line class="limit" x1="${X(tfOf(0))}" y1="${Y(0)}" x2="${X(tfOf(YMAX))}" y2="${Y(YMAX)}"/>`;
    const lx = Math.min(tfOf(YMAX * 0.82), XMAX - 0.02);
    s += `<text class="limit-label" x="${X(lx) + 6}" y="${Y(YMAX * 0.82)}">${t('chart.limF')}</text>`;
  }
  const trOf = tf => (mu * (1 - f) - mu * c * tf) / (1 + mu * c);
  s += `<line class="limit" x1="${X(0)}" y1="${Y(trOf(0))}" x2="${X(XMAX)}" y2="${Y(trOf(XMAX))}"/>`;
  s += `<text class="limit-label" x="${X(0.02)}" y="${Y(trOf(0.02)) - 6}">${t('chart.limR')}</text>`;

  // installed balance: a straight line through the origin
  s += `<line class="installed" x1="${X(0)}" y1="${Y(0)}" x2="${X(3 * b)}" y2="${Y(3 * (1 - b))}"/>`;
  s += '</g>';

  // critical point z*
  const zs = zStar();
  let cx = -1e3, cy = -1e3;
  if (zs > 0 && b * zs < XMAX && (1 - b) * zs < YMAX) {
    [cx, cy] = [X(b * zs), Y((1 - b) * zs)];
    const right = b * zs < XMAX * 0.7;
    s += `<circle class="star" cx="${cx}" cy="${cy}" r="6"/>
      <text class="star-label" x="${cx + (right ? 12 : -12)}" y="${cy + 18}" text-anchor="${right ? 'start' : 'end'}">z* = ${fmt(zs, 2)} g</text>`;
  }

  // operating point: just before the first lock at rest, the live forces during a stop
  if (sim.TF + sim.TR > 1e-3) {
    const [ox, oy] = [X(Math.min(sim.TF, XMAX)), Y(Math.min(sim.TR, YMAX))];
    s += `<circle class="op" cx="${ox}" cy="${oy}" r="7"/>`;
    // label on the side away from z*: below right before it (front lock), above left after it (rear lock)
    const before = firstLock(p.mu).axle === 'front', near = Math.hypot(ox - cx, oy - cy) < 24;
    if (!sim.playing && !near) s += before
      ? `<text class="op-label" x="${ox + 12}" y="${oy + 20}">${t('chart.lock')}</text>`
      : `<text class="op-label" x="${ox - 12}" y="${oy - 10}" text-anchor="end">${t('chart.lock')}</text>`;
  }
  $('chart').innerHTML = s;
}

// ---------------------------------------------------------------- HUD
function hud() {
  $('h-speed').innerHTML = sim.playing ? `${fmt(sim.v * 3.6)}<small>km/h</small>` : `—<small>km/h</small>`;
  $('h-decel').innerHTML = `${fmt(sim.z, 2)}<small>g</small>`;
  // grip used by each axle: braking force / (mu * load); 100 % = about to lock
  const used = (T, P, locked) => locked ? `<span class="locked">${t('hud.locked')}</span>`
    : `${fmt(Math.min(100, 100 * T / (p.mu * Math.max(P, 1e-6))))}<small>%</small>`;
  $('h-front').innerHTML = used(sim.TF, loadF(sim.z), sim.lockF);
  $('h-rear').innerHTML = used(sim.TR, loadR(sim.z), sim.lockR);
  const lock = $('lock');
  lock.hidden = !(sim.playing && (sim.lockF || sim.lockR));
  if (!lock.hidden) lock.textContent = t(sim.lockR ? 'warn.rear' : 'warn.front');

  // gauge: braking demand from 0 to mu (the best any balance could do); the mark is the first lock
  const pct = v => `${Math.min(100, 100 * v / p.mu)}%`;
  $('g-top').textContent = `μ ${fmt(p.mu, 2)} g`;
  $('g-fill').style.height = pct(sim.zd);
  $('g-mark').style.bottom = pct(firstLock().z);
  $('g-val').innerHTML = `${fmt(sim.zd, 2)}<small>g</small>`;
}

// ---------------------------------------------------------------- emergency stop
$('play').addEventListener('click', () => {
  if (sim.playing) return;
  Object.assign(sim, { playing: true, phase: 'coast', tp: 0, v: V0, rate: firstLock().z / RAMP_TIME, zd: 0, z: 0, TF: 0, TR: 0, lockF: false, lockR: false });
  $('play').disabled = true;
  $('controls').disabled = true;
  $('play').innerHTML = t('lab.playing');
});

function step(dt) {
  if (!sim.playing) return;
  sim.tp += dt;
  if (sim.phase === 'coast' && sim.tp > 0.7) { sim.phase = 'brake'; sim.tp = 0; }
  if (sim.phase === 'brake') {
    // the driver presses harder until an axle locks, then holds the pedal
    if (!sim.lockF && !sim.lockR) sim.zd += sim.rate * dt;
    const z = forces(sim.zd).z;
    if (!sim.lockF && p.beta * sim.zd > p.mu * loadF(z)) sim.lockF = true;
    if (!sim.lockR && (1 - p.beta) * sim.zd > p.mu * loadR(z)) {
      sim.lockR = true;
      sim.yawd = (Math.random() < 0.5 ? -1 : 1) * 0.2; // a slight disturbance (steering, camber) starts the spin
    }
    Object.assign(sim, forces(sim.zd));
    sim.v = Math.max(0, sim.v - sim.z * G * dt);
    if (sim.v === 0 || sim.tp > MAX_BRAKE_TIME) {
      Object.assign(sim, { phase: 'stopped', tp: 0, v: 0, z: 0, TF: 0, TR: 0 });
    }
  }
  if (sim.phase === 'stopped' && sim.tp > 2.5) {
    sim.playing = false;
    $('play').disabled = false;
    $('controls').disabled = false;
    $('play').innerHTML = t('lab.play');
    refresh();
    return;
  }
  sim.travel += sim.v * dt;
}

// ---------------------------------------------------------------- 3D
const stage = createCarStage($('stage'));
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
  stage.setView(b.dataset.view);
  document.querySelectorAll('[data-view]').forEach(o => o.setAttribute('aria-pressed', o === b));
}));

stage.ready.then(geom => {
  const { THREE } = stage;
  const mat = color => new THREE.MeshBasicMaterial({ color });
  const shaft = m => new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 16).translate(0, 0.5, 0), m);
  const head = m => new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 20).translate(0, 0.08, 0), m);
  const HEAD = 0.16, RED = 0xda291c, GREY = 0x8a8a8a;
  const zOut = geom.trackHalf + 0.3;

  // horizontal arrow at a contact patch, pointing rearward (the braking force on the car)
  function arrow(color, x, y, lbl) {
    const g = new THREE.Group(), a = { g, shaft: shaft(mat(color)), head: head(mat(color)), lbl };
    g.add(a.shaft, a.head, lbl);
    g.position.set(x, y, zOut);
    g.rotation.z = Math.PI / 2; // +Y -> -X
    stage.car.add(g);
    return a;
  }
  function setArrow(a, len, text) {
    const hl = Math.min(HEAD, len);
    a.shaft.position.y = 0; a.shaft.scale.y = Math.max(1e-4, len - hl); a.shaft.visible = len - hl > 2e-3;
    a.head.position.y = len - hl; a.head.scale.y = Math.max(1e-4, hl / HEAD); a.head.visible = len > 2e-3;
    a.lbl.position.y = len;
    a.lbl.element.textContent = text;
  }
  // per axle: grey = grip available (mu * load), red = braking force, just above it
  const axle = x => {
    const limit = arrow(GREY, x, 0.05, stage.label('grey', 0.5, 1));
    const force = arrow(RED, x, 0.2, stage.label('red', 0.5, 0));
    limit.lbl.element.style.marginTop = '6px';
    force.lbl.element.style.marginTop = '-6px';
    return { limit, force };
  };
  const front = axle(geom.xFront), rear = axle(geom.xRear);
  const kN = share => `${fmt(share * p.M * G / 1000, 1)} kN`;
  const len = share => share * p.M * G / N_PER_M;

  const Lm = geom.xFront - geom.xRear;
  stage.onFrame(dt => {
    const n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) {
      step(h);
      // pitch: spring-damper towards the steady-state angle
      sim.thd += (PITCH_W * PITCH_W * (-PITCH_PER_G * sim.z - sim.th) - 2 * PITCH_Z * PITCH_W * sim.thd) * h;
      sim.th += sim.thd * h;
      // yaw: with the rear locked the car is an arrow flying feathers first, an inverted pendulum
      if (sim.lockR && sim.v > 0) sim.yawd += (10 * (sim.v / V_REF) * Math.sin(sim.yaw) - 1.5 * sim.yawd) * h;
      else sim.yawd *= Math.exp(-6 * h);
      sim.yaw += sim.yawd * h;
      if (!sim.playing) sim.yaw *= Math.exp(-3 * h); // back to straight between runs
      // a locked axle stops turning
      if (!sim.lockF) sim.spinF += sim.v / geom.radius * h;
      if (!sim.lockR) sim.spinR += sim.v / geom.radius * h;
    }
    if (sim.playing) drawChart();

    const lf = loadF(sim.z), lr = loadR(sim.z), lockWord = ` · ${t('hud.locked')}`;
    setArrow(front.limit, len(p.mu * lf), `μP ${kN(p.mu * lf)}`);
    setArrow(rear.limit, len(p.mu * lr), `μP ${kN(p.mu * lr)}`);
    setArrow(front.force, len(sim.TF), kN(sim.TF) + (sim.lockF ? lockWord : ''));
    setArrow(rear.force, len(sim.TR), kN(sim.TR) + (sim.lockR ? lockWord : ''));
    // the arrows are drawn in the car's frame: hide them once the car turns sideways
    const straight = Math.abs(Math.sin(sim.yaw)) < 0.25 && Math.cos(sim.yaw) > 0;
    for (const a of [front.limit, front.force, rear.limit, rear.force]) {
      a.g.visible = straight;
      a.lbl.visible = straight && a.head.visible;
    }

    stage.setPitch(sim.th, geom.xRear + p.f * Lm, 0.35);
    stage.car.rotation.y = sim.yaw;
    stage.spinWheels(sim.spinF, sim.spinR);
    stage.setTravel(sim.travel);
    hud();
  });
});

onLang(() => { refresh(); if (sim.playing) $('play').innerHTML = t('lab.playing'); });
initPage({ chapter: 'brake-balance' });

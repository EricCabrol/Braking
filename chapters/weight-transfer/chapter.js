// Chapter "Weight transfer": 3D lab (emergency stop + sliders), load-vs-deceleration chart.
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';
import { createCarStage } from '../../assets/js/car-stage.js';

const G = 9.81;
const V0 = 100 / 3.6;                 // emergency stop from 100 km/h
const N_PER_M = 12000;                // arrow scale: 12 kN per metre
const PITCH_SHOW = 1.5; // display magnification of the pitch (legend says so)
const PITCH_PER_G = 1.5 * PITCH_SHOW * Math.PI / 180; // 1.5 deg/g real
const PITCH_W = 2 * Math.PI * 1.6, PITCH_Z = 0.35; // pitch mode: 1.6 Hz, 35 % damping

const PRESETS = {
  alpine: { M: 1178, f: 0.44, h: 0.46, L: 2.42 }, // 1103 kg DIN + driver; h estimated
  compact: { M: 1350, f: 0.62, h: 0.55, L: 2.65 },
  suv: { M: 2100, f: 0.53, h: 0.70, L: 2.90 },
  proto: { M: 950, f: 0.45, h: 0.30, L: 2.75 },
};
const FIELDS = [
  { k: 'gamma', min: 0, max: 1.5, step: 0.01, cls: 'red', out: v => `${fmt(v, 2)} g` },
  { k: 'M', min: 600, max: 2500, step: 10, out: v => `${fmt(v)} kg` },
  { k: 'f', min: 0.35, max: 0.7, step: 0.01, out: v => `${fmt(v * 100)} %` },
  { k: 'h', min: 0.2, max: 0.9, step: 0.01, out: v => `${fmt(v, 2)} m` },
  { k: 'L', min: 1.8, max: 3.4, step: 0.01, out: v => `${fmt(v, 2)} m` },
];

const p = { ...PRESETS.alpine, gamma: 0.8 };
const sim = { playing: false, phase: '', tp: 0, v: 0, gamma: p.gamma, travel: 0, spin: 0, th: 0, thd: 0 };
const $ = id => document.getElementById(id);

function loads(gamma) {
  const W = p.M * G, Pf0 = p.f * W, Pr0 = W - Pf0;
  let dP = p.M * gamma * G * p.h / p.L;
  const lift = dP >= Pr0;
  if (lift) dP = Pr0;
  return { W, Pf0, Pr0, dP, Pf: Pf0 + dP, Pr: Pr0 - dP, lift, tip: (1 - p.f) * p.L / p.h };
}

// ---------------------------------------------------------------- controls
$('presets').innerHTML = Object.keys(PRESETS)
  .map(k => `<button class="chip" type="button" data-preset="${k}" data-i18n="preset.${k}"></button>`).join('');
$('fields').innerHTML = FIELDS.map(f => `<div class="field">
  <div class="top"><span class="label" data-i18n="f.${f.k}"></span><output id="o-${f.k}"></output></div>
  <input type="range" class="${f.cls || ''}" id="r-${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${p[f.k]}">
</div>`).join('');

FIELDS.forEach(f => $(`r-${f.k}`).addEventListener('input', e => {
  p[f.k] = +e.target.value;
  if (f.k === 'gamma' && !sim.playing) sim.gamma = p.gamma;
  refresh();
}));
document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
  Object.assign(p, PRESETS[b.dataset.preset]);
  FIELDS.forEach(f => ($(`r-${f.k}`).value = p[f.k]));
  refresh();
}));

function refresh() {
  FIELDS.forEach(f => ($(`o-${f.k}`).textContent = f.out(f.k === 'gamma' ? (sim.playing ? sim.gamma : p.gamma) : p[f.k])));
  const match = Object.keys(PRESETS).find(k => ['M', 'f', 'h', 'L'].every(q => Math.abs(PRESETS[k][q] - p[q]) < 1e-6));
  document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', b.dataset.preset === match));
  const l = loads(sim.gamma);
  $('o-dP').textContent = `${fmt(l.dP)} N`;
  $('o-dPpct').textContent = `${fmt(100 * l.dP / l.W, 1)} %`;
  $('lift').hidden = !l.lift;
  drawChart();
}

// ---------------------------------------------------------------- chart
let chartGamma = -1;
function drawChart(force = true) {
  if (!force && Math.abs(chartGamma - sim.gamma) < 0.002) return;
  chartGamma = sim.gamma;
  const W = 560, H = 340, ml = 56, mr = 20, mt = 30, mb = 50, GMAX = 1.5;
  const x = g => ml + (g / GMAX) * (W - ml - mr);
  const y = pct => mt + (1 - pct / 100) * (H - mt - mb);
  const l0 = loads(0);
  const front = g => Math.min(100, 100 * (p.f + g * p.h / p.L));
  let s = `<rect class="zone" x="${x(1)}" y="${mt}" width="${x(GMAX) - x(1)}" height="${H - mt - mb}"/>
    <text class="zone-label" x="${x(0.5)}" y="${mt - 10}" text-anchor="middle">${t('chart.road')}</text>
    <text class="zone-label" x="${x(1.25)}" y="${mt - 10}" text-anchor="middle">${t('chart.slick')}</text><g class="grid">`;
  for (let pc = 0; pc <= 100; pc += 25) s += `<line x1="${ml}" x2="${W - mr}" y1="${y(pc)}" y2="${y(pc)}"/>`;
  for (let g = 0; g <= GMAX + 1e-9; g += 0.25) s += `<line x1="${x(g)}" x2="${x(g)}" y1="${mt}" y2="${H - mb}"/>`;
  s += `</g><g class="axis">`;
  for (let pc = 0; pc <= 100; pc += 25) s += `<text x="${ml - 10}" y="${y(pc) + 4}" text-anchor="end">${pc}</text>`;
  for (let g = 0; g <= GMAX + 1e-9; g += 0.5) s += `<text x="${x(g)}" y="${H - mb + 20}" text-anchor="middle">${fmt(g, 1)}</text>`;
  s += `<text class="title" x="${(ml + W - mr) / 2}" y="${H - 8}" text-anchor="middle">${t('chart.axisX')}</text>
    <text class="title" transform="translate(14 ${(mt + H - mb) / 2}) rotate(-90)" text-anchor="middle">${t('chart.axisY')}</text></g>`;
  // lines, with the kink where the rear axle lifts
  const pts = [0];
  if (l0.tip < GMAX) pts.push(l0.tip);
  pts.push(GMAX);
  s += `<polyline class="rear" points="${pts.map(g => `${x(g)},${y(100 - front(g))}`).join(' ')}"/>`;
  s += `<polyline class="front" points="${pts.map(g => `${x(g)},${y(front(g))}`).join(' ')}"/>`;
  if (l0.tip < GMAX) {
    s += `<line class="tip" x1="${x(l0.tip)}" x2="${x(l0.tip)}" y1="${mt}" y2="${H - mb}"/>
      <text class="zone-label" x="${x(l0.tip) - 6}" y="${y(50) - 6}" text-anchor="end" style="fill:#da291c">${t('chart.tip')}</text>`;
  }
  // cursor at the current deceleration
  const g = sim.gamma, fp = front(g), rp = 100 - fp;
  s += `<line class="cursor" x1="${x(g)}" x2="${x(g)}" y1="${mt}" y2="${H - mb}"/>
    <circle cx="${x(g)}" cy="${y(fp)}" r="6" fill="#da291c"/><circle cx="${x(g)}" cy="${y(rp)}" r="6" fill="#e8e8e8"/>`;
  const side = g > 1.1 ? 'end' : 'start', dx = g > 1.1 ? -12 : 12;
  s += `<text class="val" x="${x(g) + dx}" y="${y(fp) - 10}" text-anchor="${side}" fill="#da291c">${fmt(fp)} %</text>
    <text class="val" x="${x(g) + dx}" y="${y(rp) + 22}" text-anchor="${side}" fill="#e8e8e8">${fmt(rp)} %</text>`;
  $('chart').innerHTML = s;
}

// ---------------------------------------------------------------- HUD
function hud() {
  const l = loads(sim.gamma);
  $('h-speed').innerHTML = sim.playing ? `${fmt(sim.v * 3.6)}<small>km/h</small>` : `—<small>km/h</small>`;
  $('h-decel').innerHTML = `${fmt(sim.gamma, 2)}<small>g</small>`;
  $('h-front').innerHTML = `${fmt(100 * l.Pf / l.W)}<small>%</small>`;
  $('h-rear').innerHTML = `${fmt(100 * l.Pr / l.W)}<small>%</small>`;
}

// ---------------------------------------------------------------- emergency stop
$('play').addEventListener('click', () => {
  if (sim.playing) return;
  Object.assign(sim, { playing: true, phase: 'coast', tp: 0, v: V0, gamma: 0 });
  $('play').disabled = true;
  $('r-gamma').disabled = true;
  $('play').innerHTML = t('lab.playing');
});
function step(dt) {
  if (!sim.playing) return;
  sim.tp += dt;
  const target = p.gamma >= 0.2 ? p.gamma : 1.0;
  if (sim.phase === 'coast' && sim.tp > 0.7) { sim.phase = 'brake'; sim.tp = 0; }
  if (sim.phase === 'brake') {
    sim.gamma = Math.min(target, target * sim.tp / 0.3); // brake rise time 0.3 s
    sim.v -= sim.gamma * G * dt;
    if (sim.v <= 0) { sim.v = 0; sim.gamma = 0; sim.phase = 'stopped'; sim.tp = 0; }
  }
  if (sim.phase === 'stopped' && sim.tp > 2.2) {
    Object.assign(sim, { playing: false, gamma: p.gamma });
    $('play').disabled = false;
    $('r-gamma').disabled = false;
    $('play').innerHTML = t('lab.play');
    refresh();
    return;
  }
  sim.travel += sim.v * dt;
}
function refreshLive() {
  $('o-gamma').textContent = `${fmt(sim.gamma, 2)} g`;
  const l = loads(sim.gamma);
  $('o-dP').textContent = `${fmt(l.dP)} N`;
  $('o-dPpct').textContent = `${fmt(100 * l.dP / l.W, 1)} %`;
  drawChart(false);
}

// ---------------------------------------------------------------- 3D
const stage = createCarStage($('stage'));
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
  stage.setView(b.dataset.view);
  document.querySelectorAll('[data-view]').forEach(o => o.setAttribute('aria-pressed', o === b));
}));

stage.ready.then(geom => {
  const { THREE } = stage;
  const mat = (color, opacity = 1, onTop = false) => new THREE.MeshBasicMaterial({
    color, transparent: opacity < 1 || onTop, opacity, depthWrite: opacity === 1 && !onTop, depthTest: !onTop,
  });
  const shaft = m => new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 16).translate(0, 0.5, 0), m);
  const head = m => new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 20).translate(0, 0.08, 0), m);
  const span = (o, y0, y1) => { o.position.y = y0; o.scale.y = Math.max(1e-4, y1 - y0); o.visible = y1 - y0 > 2e-3; };

  const RED = 0xda291c, GREY = 0x8a8a8a, WHITE = 0xffffff;
  const HEAD = 0.16, GAP = 0.1;
  const zOut = geom.trackHalf + 0.3;
  // one arrow = shaft + head, tip exactly at the value; its label sits beside the tip
  function arrow(color, x, lbl) {
    const g = new THREE.Group(), a = { g, shaft: shaft(mat(color)), head: head(mat(color)), lbl };
    g.add(a.shaft, a.head, lbl);
    g.position.set(x, 0, zOut);
    stage.car.add(g);
    return a;
  }
  function setArrow(a, len, text) {
    const hl = Math.min(HEAD, len);
    span(a.shaft, 0, len - hl);
    a.head.position.y = len - hl; a.head.scale.y = hl / HEAD; a.head.visible = len > 2e-3;
    a.lbl.position.y = len;
    a.lbl.element.textContent = text;
  }
  // per axle: grey = load at rest (behind), red = load while braking (in front), side by side
  const axle = x => ({
    rest: arrow(GREY, x - GAP, stage.label('grey', 1, 0.5)),
    brake: arrow(RED, x + GAP, stage.label('red', 0, 0.5)),
  });
  const front = axle(geom.xFront), rear = axle(geom.xRear);
  for (const a of [front, rear]) { a.rest.lbl.element.style.marginLeft = '-8px'; a.brake.lbl.element.style.marginLeft = '8px'; }
  const kN = n => `${fmt(n / 1000, 1)} kN`;

  // centre of gravity marker and inertia force, drawn on top of the body
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x2 = c.getContext('2d');
  x2.fillStyle = '#181818'; x2.beginPath(); x2.arc(64, 64, 56, 0, 7); x2.fill();
  x2.fillStyle = '#fff';
  for (const a0 of [0, Math.PI]) { x2.beginPath(); x2.moveTo(64, 64); x2.arc(64, 64, 56, a0, a0 + Math.PI / 2); x2.fill(); }
  x2.strokeStyle = '#fff'; x2.lineWidth = 8; x2.beginPath(); x2.arc(64, 64, 56, 0, 7); x2.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const cg = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  cg.scale.set(0.17, 0.17, 1); cg.renderOrder = 10;
  const inertia = new THREE.Group();
  const iShaft = shaft(mat(WHITE, 1, true)), iHead = head(mat(WHITE, 1, true));
  iShaft.renderOrder = iHead.renderOrder = 9;
  const iLbl = stage.label('white', 0.5, 1); // above the middle of the arrow
  iLbl.element.style.marginTop = '-8px';
  inertia.add(iShaft, iHead, iLbl);
  inertia.rotation.z = -Math.PI / 2; // +Y -> +X (forward)
  stage.bodyRoot.add(cg, inertia);

  const Lm = geom.xFront - geom.xRear;
  stage.onFrame(dt => {
    // fixed small sub-steps: the run keeps real time even when the browser draws few frames
    const n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) {
      step(h);
      if (!sim.playing) sim.gamma = p.gamma;
      // pitch: spring-damper towards the steady-state angle, so the body rocks back at standstill
      const target = -PITCH_PER_G * sim.gamma;
      sim.thd += (PITCH_W * PITCH_W * (target - sim.th) - 2 * PITCH_Z * PITCH_W * sim.thd) * h;
      sim.th += sim.thd * h;
      sim.spin += sim.v / geom.radius * h;
    }
    if (sim.playing && sim.phase !== 'coast') refreshLive();
    const l = loads(sim.gamma);
    const s = n => n / N_PER_M;

    setArrow(front.rest, s(l.Pf0), kN(l.Pf0)); setArrow(front.brake, s(l.Pf), kN(l.Pf));
    setArrow(rear.rest, s(l.Pr0), kN(l.Pr0)); setArrow(rear.brake, s(l.Pr), kN(l.Pr));

    const xcg = geom.xRear + p.f * Lm;
    cg.position.set(xcg, p.h, 0);
    inertia.position.set(xcg, p.h, 0);
    const li = s(p.M * sim.gamma * G);
    span(iShaft, 0, Math.max(0, li - 0.16)); iHead.position.y = Math.max(0, li - 0.16); inertia.visible = li > 0.02;
    iLbl.position.y = li / 2; iLbl.visible = li > 0.02; iLbl.element.textContent = `Mγ = ${kN(p.M * sim.gamma * G)}`;

    stage.setPitch(sim.th, xcg, 0.35);
    stage.spinWheels(sim.spin);
    stage.setTravel(sim.travel);
    hud();
    $('lift').hidden = !l.lift;
  });
});

onLang(() => { refresh(); if (sim.playing) $('play').innerHTML = t('lab.playing'); });
initPage({ chapter: 'weight-transfer' });

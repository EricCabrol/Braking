// Chapter "System architecture": the force of the foot followed from the pedal to the road (pedal lever, booster,
// hydraulics), the booster curve, and what is left of the braking when one of the two circuits leaks.
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';

const G = 9.81;
const MU_PAD = 0.4;       // pad friction coefficient
const MU_ROAD = 1.0;      // dry road: beyond 1 g the wheels would lock, ABS takes over
const CUT_IN = 15;        // N at the pedal before the booster starts (return springs)
const F_MAX = 500;        // N, slider and chart range
const P_MAX = 140;        // bar, chart range
// piston diameters in mm (one side of the caliper, or the master cylinder bore) -> area in m2
const area = ds => ds.reduce((s, d) => s + Math.PI * d * d / 4, 0) * 1e-6;
// M kg, Rw loaded wheel radius m, R pedal ratio, k boost ratio, mc master cylinder bore mm, Pj jump-in bar,
// Psat booster saturation bar; f, r: caliper pistons on one side (mm) and effective disc radius (m)
const CARS = {
  city:  { M: 1100, Rw: 0.29, R: 3.6, k: 5.0, mc: 20.6, Pj: 10, Psat: 85,  f: { d: [54], r: 0.100 }, r: { d: [34], r: 0.095 } },
  sedan: { M: 1500, Rw: 0.31, R: 3.5, k: 5.5, mc: 22.2, Pj: 10, Psat: 90,  f: { d: [57], r: 0.115 }, r: { d: [38], r: 0.105 } },
  gt:    { M: 1850, Rw: 0.34, R: 3.4, k: 5.5, mc: 25.4, Pj: 10, Psat: 100, f: { d: [38, 42], r: 0.155 }, r: { d: [42], r: 0.140 } },
};

const p = { car: 'sedan', F: 100, on: true };
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- physics
// pedal force F (N) -> every stage of the chain; P in Pa
function calc(F, on = p.on, c = CARS[p.car]) {
  const S = area([c.mc]), Af = area(c.f.d), Ar = area(c.r.d);
  const Ft = c.R * F, Fj = c.Pj * 1e5 * S, Fsat = c.Psat * 1e5 * S;
  let Fmc = Ft;
  if (on && F >= CUT_IN) {
    Fmc = Fj + c.k * Ft;                                       // jump-in, then the boost ratio
    if (Fmc > Fsat) Fmc = Fsat + Ft - (Fsat - Fj) / c.k;       // saturated: only the foot adds force
  }
  const P = Fmc / S;
  const clamp = P * Af, Cf = 2 * MU_PAD * clamp * c.f.r, Cr = 2 * MU_PAD * P * Ar * c.r.r;
  return { S, Af, Ar, Ft, Fmc, P, clamp, Cf, Cr, Tf: Cf / c.Rw, g: 2 * (Cf + Cr) / c.Rw / (c.M * G), beta: Cf / (Cf + Cr) };
}
const kneeForce = (c = CARS[p.car]) => (c.Psat - c.Pj) * 1e5 * area([c.mc]) / c.k / c.R;   // pedal force at saturation
// deceleration (g) per Pa of pressure: 4 brakes, 2 pads each
const gPerPa = (c = CARS[p.car]) => 4 * MU_PAD * (area(c.f.d) * c.f.r + area(c.r.d) * c.r.r) / c.Rw / (c.M * G);

const N = v => v < 1000 ? `${fmt(v)} N` : `${fmt(v / 1000, v < 1e4 ? 2 : 1)} kN`;
const bar = P => `${fmt(P / 1e5)} bar`;
const times = x => `×${fmt(x, x < 20 ? 1 : 0)}`;

// ---------------------------------------------------------------- controls
$('cars').innerHTML = Object.keys(CARS)
  .map(k => `<button class="chip" type="button" data-car="${k}" data-i18n="car.${k}"></button>`).join('');
document.querySelectorAll('[data-car]').forEach(b => b.addEventListener('click', () => { p.car = b.dataset.car; refresh(); }));
document.querySelectorAll('[data-assist]').forEach(b => b.addEventListener('click', () => { p.on = b.dataset.assist === 'on'; refresh(); }));
$('r-force').addEventListener('input', e => { p.F = +e.target.value; refresh(); });

function refresh() {
  document.querySelectorAll('[data-car]').forEach(b => b.setAttribute('aria-pressed', b.dataset.car === p.car));
  document.querySelectorAll('[data-assist]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.assist === 'on') === p.on));
  $('o-force').textContent = `${fmt(p.F)} N`;
  $('tick').hidden = !p.on;
  $('tick').style.left = `calc(7px + ${kneeForce() / F_MAX} * (100% - 14px))`;
  const k = calc(p.F), c = CARS[p.car];
  $('o-lever').textContent = times(c.R);
  $('o-boost').textContent = p.F > 0 ? times(k.Fmc / k.Ft) : '–';
  $('o-hydro').textContent = times(k.Af / k.S);
  $('o-total').textContent = p.F > 0 ? times(k.clamp / p.F) : '–';
  $('o-torque').textContent = `${fmt(k.Cf)} N·m`;
  $('o-front').textContent = `${fmt(100 * k.beta)} %`;
  drawChart(k);
  drawCar();
  kick();
}

// ---------------------------------------------------------------- the chain, eased towards the target
const anim = { F: p.F, P: calc(p.F).P };
let raf = 0, last = 0, ready = false;
function kick() {
  if (!ready || raf) return;
  last = performance.now();
  raf = requestAnimationFrame(step);
}
function step(now) {
  const dt = Math.min(0.05, (now - last) / 1000), target = calc(p.F), a = Math.min(1, dt * 7);
  last = now;
  anim.F += (p.F - anim.F) * a;
  anim.P += (target.P - anim.P) * a;
  const done = Math.abs(p.F - anim.F) < 0.2 && Math.abs(target.P - anim.P) < 100;
  if (done) Object.assign(anim, { F: p.F, P: target.P });
  drawChain();
  raf = done ? 0 : requestAnimationFrame(step);
}

// fluid: grey at rest, Rosso Corsa under pressure
function fluid(P) {
  const u = Math.min(1, P / 100e5) ** 0.8, mix = (a, b) => Math.round(a + (b - a) * u);
  return `rgb(${mix(74, 218)},${mix(74, 41)},${mix(74, 28)})`;
}
// a value tag: small grey name, the value under it
const tag = (x, y, name, value, anchor = 'middle', cls = '') =>
  `<text class="tag-name" x="${x}" y="${y - 17}" text-anchor="${anchor}">${name}</text>
   <text class="tag-value ${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${value}</text>`;
const spring = (x0, x1, y = 230, h = 8, n = 6) => {
  let d = `M${x0} ${y}`;
  for (let i = 1; i <= n; i++) d += ` L${(x0 + (x1 - x0) * (i - 0.5) / n).toFixed(1)} ${y + (i % 2 ? -h : h)}`;
  return `<path class="spring" d="${d} L${x1} ${y}"/>`;
};

// Side view of the chain, not to scale. The wheel is cut through its axle (we look along the road), so the disc is
// seen edge-on and the floating caliper straddles it. Travels are exaggerated: a few pixels of pad clearance,
// a dozen pixels of master cylinder stroke.
function drawChain() {
  const c = CARS[p.car], base = calc(0), P = anim.P, F = anim.F;
  const pn = Math.min(1, P / (P_MAX * 1e5)), take = Math.min(1, P / 3e5);
  const gap = 3 * (1 - take), b = 3 - gap, s = 5 * take + 7 * Math.sqrt(pn);
  const th = Math.asin(s / 80), deg = th * 180 / Math.PI, fl = fluid(P);
  const clamp = P * base.Af, Tf = 2 * MU_PAD * clamp * c.f.r / c.Rw, Fmc = P * base.S;
  let g = '';

  // wheel: tyre above and below the axle, rim, hub, disc
  g += `<rect class="tyre" x="40" y="40" width="200" height="68" rx="26"/>
    <rect class="tyre" x="40" y="424" width="200" height="68" rx="26"/>
    <line class="ground" x1="10" y1="493" x2="250" y2="493"/>
    <rect class="rim" x="52" y="108" width="176" height="8"/><rect class="rim" x="52" y="416" width="176" height="8"/>
    <rect class="rim" x="66" y="116" width="10" height="300"/>
    <rect class="hub" x="76" y="246" width="52" height="48"/>
    <rect class="disc" x="128" y="150" width="14" height="240"/>`;
  // force at the road, perpendicular to the drawing: a dot in a circle, brighter as it grows
  g += `<circle class="road-force" cx="140" cy="493" r="8" style="opacity:${0.25 + 0.75 * Math.min(1, Tf / 5000)}"/>
    <circle class="road-force-dot" cx="140" cy="493" r="2.5"/>`;

  // floating caliper: the piston pushes the inner pad, the body slides the other way and pulls the outer pad
  g += `<rect class="caliper" x="${102 + b}" y="132" width="98" height="12"/>
    <rect class="caliper" x="${102 + b}" y="132" width="14" height="88"/>
    <rect class="caliper" x="${150 + b}" y="132" width="50" height="90"/>
    <rect x="${150 + b}" y="158" width="38" height="40" fill="${fl}"/>
    <rect class="piston" x="${151 + gap}" y="160" width="22" height="36"/>
    <rect class="pad" x="${116 + b}" y="154" width="9" height="56"/>
    <rect class="pad" x="${142 + gap}" y="154" width="9" height="56"/>`;

  // brake line from the master cylinder, and the second circuit
  g += `<polyline class="pipe" stroke="${fl}" points="${200 + b},178 290,178 290,230 330,230"/>
    <polyline class="pipe" stroke="${fl}" points="392,250 392,285 320,285"/>
    <path d="M308 285 l12 -6 v12 z" fill="${fl}"/>
    <text class="plain" x="302" y="289" text-anchor="end">${t('d.circuit2')}</text>`;

  // tandem master cylinder: secondary piston (circuit 1, to the caliper drawn), primary piston (circuit 2)
  g += `<rect class="reservoir" x="352" y="176" width="84" height="26" rx="4"/>
    <rect class="stem" x="358" y="202" width="6" height="8"/><rect class="stem" x="406" y="202" width="6" height="8"/>
    <rect class="body" x="330" y="210" width="122" height="40" rx="4"/>
    <rect x="334" y="216" width="114" height="28" fill="${fl}"/>
    <rect class="low" x="${432 - s}" y="216" width="${16 + s}" height="28"/>
    ${spring(334, 366 - s)}${spring(384 - s, 414 - s)}
    <rect class="piston" x="${366 - s}" y="217" width="18" height="26"/>
    <rect class="piston" x="${414 - s}" y="217" width="18" height="26"/>
    <rect class="rod" x="${432 - s}" y="227" width="${20 + s}" height="6"/>`;

  // booster on the bulkhead, its diaphragm pushed along by the pushrod
  g += `<line class="wall" x1="546" y1="100" x2="546" y2="360"/>
    <rect class="booster${p.on ? '' : ' off'}" x="452" y="150" width="88" height="160" rx="22"/>
    <path class="diaphragm" d="M${500 - s} 160 Q${488 - s} 230 ${500 - s} 300"/>`;
  if (!p.on) g += `<text class="failed" x="496" y="334" text-anchor="middle">${t('d.failed')}</text>`;

  // hanging pedal: pivot at the top, pushrod 80 px below it, pad 280 px below (ratio 3.5 on the drawing)
  const cx = 600 - 80 * Math.sin(th), cy = 150 + 80 * Math.cos(th);
  const px = 600 + 17 * Math.cos(th) - 280 * Math.sin(th), py = 150 + 17 * Math.sin(th) + 280 * Math.cos(th);
  const L = 12 + 34 * Math.min(1, F / F_MAX);
  g += `<line class="rod-line" x1="540" y1="230" x2="${cx}" y2="${cy}"/><circle class="pivot" cx="${cx}" cy="${cy}" r="4"/>
    <path class="bracket" d="M546 112 H600 V150"/>
    <g transform="rotate(${deg} 600 150)">
      <path class="pedal" d="M600 150 V300 Q600 380 614 428"/>
      <rect class="pedal-pad" x="598" y="424" width="34" height="12" rx="3"/>
    </g>
    <circle class="pivot" cx="600" cy="150" r="6"/>`;
  if (F > 0.5) g += `<line class="foot" x1="${px + 22 + L}" y1="${py}" x2="${px + 30}" y2="${py}"/>
    <path class="foot-head" d="M${px + 20} ${py} l12 -7 v14 z"/>`;

  // values along the chain
  g += tag(676, 482, t('d.pedal'), N(F), 'end')
    + tag(612, 238, t('d.rod'), N(c.R * F), 'start')
    + tag(496, 128, t('d.booster'), N(Fmc))
    + tag(250, 218, t('d.line'), bar(P), 'middle', 'red')
    + tag(212, 150, t('d.caliper'), N(clamp), 'start')
    + tag(252, 460, t('d.tyre'), N(Tf), 'start')
    + `<text class="plain" x="391" y="168" text-anchor="middle">${t('d.mc')}</text>
       <text class="plain" x="150" y="404">${t('d.disc')}</text>`;
  $('chain').innerHTML = g;

  // HUD
  const gam = P * gPerPa();
  $('h-p').innerHTML = `${fmt(P / 1e5)}<small>bar</small>`;
  $('h-clamp').innerHTML = `${fmt(clamp / 1000, 1)}<small>kN</small>`;
  $('h-g').innerHTML = `${fmt(Math.min(MU_ROAD, gam), 2)}<small>g</small>`;
  $('abs').hidden = gam <= MU_ROAD;
}

// ---------------------------------------------------------------- booster curve: pressure against pedal force
const CW = 560, CH = 330, ml = 56, mr = 24, mt = 20, mb = 48;
const X = F => ml + F / F_MAX * (CW - ml - mr), Y = Pb => CH - mb - Pb / P_MAX * (CH - mt - mb);

function drawChart(k) {
  let c = '<g class="grid">';
  for (let v = 0; v <= F_MAX; v += 100) c += `<line x1="${X(v)}" x2="${X(v)}" y1="${mt}" y2="${CH - mb}"/>`;
  for (let v = 0; v <= P_MAX; v += 20) c += `<line x1="${ml}" x2="${CW - mr}" y1="${Y(v)}" y2="${Y(v)}"/>`;
  c += '</g><g class="axis">';
  for (let v = 0; v <= F_MAX; v += 100) c += `<text x="${X(v)}" y="${CH - mb + 18}" text-anchor="middle">${fmt(v)}</text>`;
  for (let v = 0; v <= P_MAX; v += 20) c += `<text x="${ml - 10}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  c += `<text class="title" x="${(ml + CW - mr) / 2}" y="${CH - 8}" text-anchor="middle">${t('chart.axisX')}</text>
    <text class="title" transform="translate(14 ${(mt + CH - mb) / 2}) rotate(-90)" text-anchor="middle">${t('chart.axisY')}</text></g>`;

  // wheels lock beyond 1 g on a dry road
  const Plock = MU_ROAD / gPerPa() / 1e5;
  c += `<line class="lock" x1="${ml}" x2="${CW - mr}" y1="${Y(Plock)}" y2="${Y(Plock)}"/>`;
  // with and without booster
  const pts = on => {
    const fs = [0, CUT_IN - 0.01];
    for (let f = CUT_IN; f <= F_MAX; f += 2) fs.push(f);
    return fs.map(f => `${X(f).toFixed(1)},${Y(Math.min(P_MAX, calc(f, on).P / 1e5)).toFixed(1)}`).join(' ');
  };
  c += `<polyline class="curve-off" points="${pts(false)}"/><polyline class="curve" points="${pts(true)}"/>`;
  const cc = CARS[p.car], Fk = kneeForce();
  c += `<text class="note-label" x="${X(CUT_IN) + 8}" y="${Y(cc.Pj) + 4}">${t('chart.jump')}</text>
    <circle class="knee" cx="${X(Fk)}" cy="${Y(cc.Psat)}" r="4"/>
    <text class="note-label" x="${X(Fk) + 10}" y="${Y(cc.Psat) + 18}">${t('chart.sat')}</text>`;
  // operating point
  const Pb = Math.min(P_MAX, k.P / 1e5);
  c += `<line class="cursor" x1="${X(p.F)}" x2="${X(p.F)}" y1="${Y(Pb)}" y2="${CH - mb}"/>
    <line class="cursor" x1="${ml}" x2="${X(p.F)}" y1="${Y(Pb)}" y2="${Y(Pb)}"/>
    <circle class="op" cx="${X(p.F)}" cy="${Y(Pb)}" r="7"/>`;
  $('chart').innerHTML = c;
}

// ---------------------------------------------------------------- two circuits, seen from above (front at the top)
const circ = { split: 'x', leak: 0 };
const WHEELS = { fl: [117, 102], fr: [303, 102], rl: [117, 298], rr: [303, 298] };
const SPLITS = { x: { 1: ['fl', 'rr'], 2: ['fr', 'rl'] }, h: { 1: ['fl', 'fr'], 2: ['rl', 'rr'] } };
// pipes from the two ports of the tandem master cylinder to the wheels
const PIPES = {
  x: {
    1: [[[186, 121], [186, 140], [150, 140], [150, 102], [134, 102]], [[186, 140], [186, 230], [270, 230], [270, 298], [286, 298]]],
    2: [[[234, 121], [234, 140], [270, 140], [270, 102], [286, 102]], [[234, 140], [234, 250], [160, 250], [160, 298], [134, 298]]],
  },
  h: {
    1: [[[186, 121], [186, 140], [150, 140], [150, 102], [134, 102]], [[186, 140], [270, 140], [270, 102], [286, 102]]],
    2: [[[234, 121], [234, 250], [160, 250], [160, 298], [134, 298]], [[234, 250], [260, 250], [260, 298], [286, 298]]],
  },
};
$('splits').innerHTML = ['x', 'h'].map(k => `<button class="chip" type="button" data-split="${k}" data-i18n="split.${k}"></button>`).join('');
$('leaks').innerHTML = [0, 1, 2].map(k => `<button class="chip" type="button" data-leak="${k}" data-i18n="leak.${k || 'none'}"></button>`).join('');
document.querySelectorAll('[data-split]').forEach(b => b.addEventListener('click', () => { circ.split = b.dataset.split; drawCar(); }));
document.querySelectorAll('[data-leak]').forEach(b => b.addEventListener('click', () => { circ.leak = +b.dataset.leak; drawCar(); }));

function drawCar() {
  document.querySelectorAll('[data-split]').forEach(b => b.setAttribute('aria-pressed', b.dataset.split === circ.split));
  document.querySelectorAll('[data-leak]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.leak === circ.leak));
  const beta = calc(100, true, CARS.sedan).beta, split = SPLITS[circ.split];
  const lost = circ.leak ? split[circ.leak] : [];
  const braking = Object.keys(WHEELS).filter(w => !lost.includes(w));
  const share = w => (w[0] === 'f' ? beta : 1 - beta) / 2;

  let g = `<text class="plain" x="20" y="24">↑ ${t('car.front')}</text>
    <rect class="car-body" x="140" y="30" width="140" height="340" rx="40"/>
    <rect class="cabin" x="160" y="160" width="100" height="140" rx="16"/>`;
  for (const [w, [x, y]] of Object.entries(WHEELS)) {
    g += `<rect class="wheel${lost.includes(w) ? ' off' : ''}" x="${x - 15}" y="${y - 32}" width="30" height="64" rx="6"/>`;
  }
  for (const n of [1, 2]) {
    const off = circ.leak === n;
    for (const line of PIPES[circ.split][n]) {
      g += `<polyline class="pipe c${n}${off ? ' off' : ''}" points="${line.map(q => q.join(',')).join(' ')}"/>`;
    }
  }
  // master cylinder: one half per circuit, and the leak
  g += `<rect class="mc c1${circ.leak === 1 ? ' off' : ''}" x="176" y="105" width="34" height="16"/>
    <rect class="mc c2${circ.leak === 2 ? ' off' : ''}" x="210" y="105" width="34" height="16"/>
    <text class="plain small" x="210" y="96" text-anchor="middle">${t('car.mc')}</text>`;
  if (circ.leak) {
    // beside the leaking port, on the outer side, clear of the pipes
    const [x, anchor] = circ.leak === 1 ? [176, 'end'] : [244, 'start'], dx = circ.leak === 1 ? -6 : 6;
    g += `<path class="drop" d="M${x} 156 q-6 9 0 12 q6 -3 0 -12 z"/>
      <text class="leak" x="${x + dx}" y="168" text-anchor="${anchor}">${t('car.leak')}</text>`;
  }
  // braking forces, rearward (down the page), in proportion to each wheel's share
  for (const w of braking) {
    const [x, y] = WHEELS[w], L = 64 * share(w) / (beta / 2);
    g += `<line class="force" x1="${x}" y1="${y}" x2="${x}" y2="${y + L - 8}"/><path class="force-head" d="M${x} ${y + L + 4} l-7 -13 h14 z"/>`;
  }
  // X split with a leak: one front brake only, the car yaws towards it
  const pull = circ.split === 'x' && circ.leak ? (braking.includes('fr') ? 1 : -1) : 0;
  if (pull) {
    const [a, z] = pull > 0 ? [170, 250] : [250, 170];
    g += `<path class="yaw" d="M${a} 22 Q210 2 ${z} 22"/><path class="yaw-head" d="M${z + 6 * pull} 26 l${-12 * pull} -2 l${5 * pull} -10 z"/>`;
  }
  g += `<line class="pipe c1" x1="40" y1="388" x2="64" y2="388"/><text class="plain" x="72" y="392">${t('car.c1')}</text>
    <line class="pipe c2" x1="230" y1="388" x2="254" y2="388"/><text class="plain" x="262" y="392">${t('car.c2')}</text>`;
  $('car').innerHTML = g;

  const left = braking.reduce((s, w) => s + share(w), 0);
  $('c-left').textContent = `${fmt(100 * left)} %`;
  $('c-wheels').textContent = circ.leak ? braking.map(w => t('w.' + w)).join(' + ') : t('w.all');
  $('c-behaviour').textContent = t(!circ.leak ? 'b.ok'
    : circ.split === 'x' ? (pull > 0 ? 'b.pullR' : 'b.pullL')
    : circ.leak === 1 ? 'b.rear' : 'b.front');
}

onLang(() => { ready = true; refresh(); drawChain(); });
initPage({ chapter: 'architecture' });

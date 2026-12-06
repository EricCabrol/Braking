// Chapter "Tyre and grip": a braking wheel (slip, contact patch with the brush model), the grip-slip curve,
// and the friction circle. All grips are shares of the wheel load N.
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';

const PEAK = 0.12;            // slip at the grip peak ("Braking 101": 10 to 15 %)
const LOCKED = 0.8;           // locked wheel: 20 % below the peak, as in chapter 04
const N = 3000;               // wheel load, N (about a front wheel of a small car)
const V_KMH = 100;            // vehicle speed shown
const V_VIS = 160;            // px/s: how fast the road scrolls in the drawing
const ABS = [0.08, 0.2];      // slip window an ABS aims at, around the peak
const SURFACES = { dry: 1.0, wet: 0.7, snow: 0.35 };

const p = { mu: SURFACES.dry, s: 0.0625 };
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- grip model
// share of the peak grip used at slip s: brush model up to the peak (the whole patch slides there),
// then a smooth drop to LOCKED for a locked wheel
const shape = s => s <= PEAK
  ? (q => 3 * q - 3 * q * q + q * q * q)(s / PEAK)
  : 1 - (1 - LOCKED) * Math.sin(Math.PI * (s - PEAK) / (2 * (1 - PEAK))) ** 2;
const muOf = (s, mu = p.mu) => mu * shape(s);
// the slider gives u in [0, 1] and slip s = u^2: fine control where the curve rises
const sOfU = u => u * u, uOfS = s => Math.sqrt(s);

// brush model, u = position in the patch from its leading edge (0) to its trailing edge (1):
// limit = mu * pressure, parabolic; a bristle stuck to the road is sheared in proportion to u
const envelope = u => 4 * u * (1 - u);
function local(u, s) {
  const th = Math.min(1, s / PEAK);                    // share of the patch that slides
  if (u < 1 - th) return { q: 4 * th * u, slide: false };
  return { q: envelope(u) * (s > PEAK ? shape(s) : 1), slide: true };
}

// ---------------------------------------------------------------- controls
$('surfaces').innerHTML = Object.keys(SURFACES)
  .map(k => `<button class="chip" type="button" data-surface="${k}" data-i18n="surface.${k}"></button>`).join('');
document.querySelectorAll('[data-surface]').forEach(b => b.addEventListener('click', () => {
  p.mu = SURFACES[b.dataset.surface];
  refresh();
}));
$('r-slip').value = uOfS(p.s);
$('r-slip').addEventListener('input', e => { p.s = sOfU(+e.target.value); refresh(); });
$('tick').style.left = `calc(7px + ${uOfS(PEAK)} * (100% - 14px))`;

const pct = s => `${fmt(100 * s, s < 0.1 && s > 0 ? 1 : 0)} %`;

function refresh() {
  document.querySelectorAll('[data-surface]').forEach(b => b.setAttribute('aria-pressed', SURFACES[b.dataset.surface] === p.mu));
  const s = p.s, mu = muOf(s), locked = s >= 0.999;
  $('o-slip').textContent = pct(s);
  $('o-v').textContent = `${V_KMH} km/h`;
  $('o-rw').textContent = `${fmt(V_KMH * (1 - s))} km/h`;
  $('o-mu').textContent = fmt(mu, 2);
  $('o-slide').textContent = `${fmt(100 * Math.min(1, s / PEAK))} %`;
  $('h-slip').innerHTML = `${fmt(100 * s, s < 0.1 && s > 0 ? 1 : 0)}<small>%</small>`;
  $('h-mu').innerHTML = fmt(mu, 2);
  $('h-force').innerHTML = `${fmt(mu * N / 1000, 2)}<small>kN</small>`;
  $('lock').hidden = !locked;
  drawWheel();
  drawChart();
}

// ---------------------------------------------------------------- wheel and contact patch
const W = { cx: 300, cy: 215, R: 125, ground: 340 };
const PATCH = { x0: 60, x1: 540, belt: 410, road: 470, base: 592, h: 95, dmax: 34, n: 25 };
const px = u => PATCH.x1 - u * (PATCH.x1 - PATCH.x0);   // the leading edge is at the front, on the right
let spin = null, road = null, angle = 0, offset = 0;

function drawWheel() {
  const s = p.s, { cx, cy, R, ground } = W;
  let g = '';

  // speeds: the road goes by at V, the tread at R omega = V (1 - g)
  const bx = 150, bl = 290;
  g += `<text class="bar-label" x="24" y="35">V</text><rect class="bar-v" x="${bx}" y="24" width="${bl}" height="12"/>
    <text class="bar-label" x="${bx + bl + 10}" y="35">${V_KMH} km/h</text>
    <text class="bar-label" x="24" y="61">Rω</text><rect class="bar-rw" x="${bx}" y="50" width="${Math.max(0, bl * (1 - s))}" height="12"/>
    <text class="bar-label" x="${bx + bl * (1 - s) + 10}" y="61">${fmt(V_KMH * (1 - s))} km/h</text>`;
  // direction of travel
  g += `<text class="small" x="560" y="112" text-anchor="end">${t('wheel.dir')}</text>
    <line class="dir" x1="470" y1="124" x2="548" y2="124"/><path class="dir-head" d="M560 124 l-14 -6 v12 z"/>`;

  // road with dashes that scroll; the wheel spins clockwise
  g += `<line class="ground" x1="20" y1="${ground}" x2="580" y2="${ground}"/><g id="road">`;
  for (let x = -40; x <= 640; x += 40) g += `<line class="dash" x1="${x}" y1="${ground + 12}" x2="${x + 18}" y2="${ground + 12}"/>`;
  g += '</g>';
  g += `<g id="spin"><circle class="tyre" cx="${cx}" cy="${cy}" r="${R}"/>`;
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    g += `<line class="tread" x1="${cx + (R - 13) * Math.cos(a)}" y1="${cy + (R - 13) * Math.sin(a)}" x2="${cx + (R - 2) * Math.cos(a)}" y2="${cy + (R - 2) * Math.sin(a)}"/>`;
  }
  g += `<circle class="rim" cx="${cx}" cy="${cy}" r="80"/><circle class="rim-in" cx="${cx}" cy="${cy}" r="70"/>`;
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5 - Math.PI / 2;
    g += `<line class="spoke" x1="${cx + 16 * Math.cos(a)}" y1="${cy + 16 * Math.sin(a)}" x2="${cx + 72 * Math.cos(a)}" y2="${cy + 72 * Math.sin(a)}"/>`;
  }
  g += `<circle class="hub" cx="${cx}" cy="${cy}" r="16"/><circle class="marker" cx="${cx}" cy="${cy - R + 7}" r="6"/></g>`;

  // magnified contact patch
  const { x0, x1, belt, road: ry, base, h, dmax, n } = PATCH;
  g += `<rect class="zoom" x="${cx - 34}" y="${ground - 12}" width="68" height="16"/>
    <line class="zoom" x1="${cx - 34}" y1="${ground + 4}" x2="${x0}" y2="${belt}"/><line class="zoom" x1="${cx + 34}" y1="${ground + 4}" x2="${x1}" y2="${belt}"/>`;
  g += `<line class="belt" x1="${x0}" y1="${belt}" x2="${x1}" y2="${belt}"/><line class="road" x1="${x0 - 20}" y1="${ry}" x2="${x1 + 20}" y2="${ry}"/>`;
  // bristles: base on the belt, tip on the road, dragged rearward (to the left) by the braking force
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, { q, slide } = local(u, s), x = px(u);
    g += `<line class="bristle${slide ? ' slide' : ''}" x1="${x}" y1="${belt}" x2="${x - q * dmax}" y2="${ry}"/>`;
  }
  // local force along the patch: the dashed limit mu * pressure, filled where it is used
  const N_PTS = 80, th = Math.min(1, s / PEAK), Y = q => base - q * h;
  const env = [], stick = [], slide = [];
  for (let i = 0; i <= N_PTS; i++) {
    const u = i / N_PTS, { q, slide: sl } = local(u, s);
    env.push(`${px(u)},${Y(envelope(u))}`);
    (sl ? slide : stick).push([px(u), Y(q)]);
  }
  const poly = (pts, cls) => pts.length > 1
    ? `<polygon class="${cls}" points="${pts[0][0]},${base} ${pts.map(q => q.join(',')).join(' ')} ${pts[pts.length - 1][0]},${base}"/>` : '';
  g += poly(stick, 'q-stick') + poly(slide, 'q-slide');
  g += `<polyline class="env" points="${env.join(' ')}"/><line class="road" x1="${x0}" y1="${base}" x2="${x1}" y2="${base}"/>`;
  // zones over the belt
  const xs = px(1 - th), by = belt - 10;
  if (x1 - xs > 4) g += `<path class="bracket" stroke="#d8d8d8" d="M${x1} ${by + 5} V${by} H${xs + 2} V${by + 5}"/>`;
  if (xs - x0 > 4) g += `<path class="bracket" stroke="#da291c" d="M${xs - 2} ${by + 5} V${by} H${x0} V${by + 5}"/>`;
  if (x1 - xs > 90) g += `<text class="zone-stick" x="${(x1 + xs) / 2}" y="${by - 6}" text-anchor="middle">${t('wheel.stick')}</text>`;
  if (xs - x0 > 90) g += `<text class="zone-slide" x="${(xs + x0) / 2}" y="${by - 6}" text-anchor="middle">${t('wheel.slide')}</text>`;
  g += `<text class="small" x="${x0}" y="612">${t('wheel.rear')}</text>
    <text class="small" x="${(x0 + x1) / 2}" y="612" text-anchor="middle">${t('wheel.patch')}</text>
    <text class="small" x="${x1}" y="612" text-anchor="end">${t('wheel.front')}</text>`;

  $('wheel').innerHTML = g;
  spin = $('spin'); road = $('road');
  place();
}

function place() {
  spin.setAttribute('transform', `rotate(${angle * 180 / Math.PI} ${W.cx} ${W.cy})`);
  road.setAttribute('transform', `translate(${offset} 0)`);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  angle += V_VIS * (1 - p.s) / W.R * dt;   // R omega = V (1 - g)
  offset = (offset - V_VIS * dt) % 40;     // in the wheel's frame the road runs rearward at V
  if (spin) place();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- grip-slip curve
const CW = 560, CH = 330, ml = 56, mr = 24, mt = 20, mb = 48, YTOP = 1.1;
const X = s => ml + s * (CW - ml - mr), Y = m => CH - mb - m / YTOP * (CH - mt - mb);

function drawChart() {
  let c = '<g class="grid">';
  for (let v = 0; v <= 1.0001; v += 0.2) c += `<line x1="${X(v)}" x2="${X(v)}" y1="${mt}" y2="${CH - mb}"/>`;
  for (let v = 0; v <= 1.0001; v += 0.2) c += `<line x1="${ml}" x2="${CW - mr}" y1="${Y(v)}" y2="${Y(v)}"/>`;
  c += '</g><g class="axis">';
  for (let v = 0; v <= 1.0001; v += 0.2) c += `<text x="${X(v)}" y="${CH - mb + 18}" text-anchor="middle">${fmt(100 * v)} %</text>`;
  for (let v = 0; v <= 1.0001; v += 0.2) c += `<text x="${ml - 10}" y="${Y(v) + 4}" text-anchor="end">${fmt(v, 1)}</text>`;
  c += `<text class="title" x="${(ml + CW - mr) / 2}" y="${CH - 8}" text-anchor="middle">${t('chart.axisX')}</text>
    <text class="title" transform="translate(14 ${(mt + CH - mb) / 2}) rotate(-90)" text-anchor="middle">${t('chart.axisY')}</text></g>`;

  // ABS window and the peak
  c += `<rect class="abs-zone" x="${X(ABS[0])}" y="${mt}" width="${X(ABS[1]) - X(ABS[0])}" height="${CH - mt - mb}"/>
    <line class="peak-line" x1="${X(PEAK)}" x2="${X(PEAK)}" y1="${mt}" y2="${CH - mb}"/>`;

  // the three surfaces, the chosen one in white
  const path = mu => Array.from({ length: 201 }, (_, i) => { const s = i / 200; return `${X(s).toFixed(1)},${Y(muOf(s, mu)).toFixed(1)}`; }).join(' ');
  for (const [k, mu] of Object.entries(SURFACES)) {
    if (mu === p.mu) continue;
    c += `<polyline class="curve-other" points="${path(mu)}"/>
      <text class="curve-label" x="${X(1) - 4}" y="${Y(mu * LOCKED) - 7}" text-anchor="end">${t('name.' + k)}</text>`;
  }
  c += `<polyline class="curve" points="${path(p.mu)}"/>`;
  c += `<text class="zone-label unstable" x="${X(0.97)}" y="${Y(0.15)}" text-anchor="end">${t('chart.unstable')}</text>`;
  // locked wheel and the operating point
  c += `<circle class="lock-pt" cx="${X(1)}" cy="${Y(p.mu * LOCKED)}" r="5"/>
    <text class="note-label" x="${X(1) - 10}" y="${Y(p.mu * LOCKED) + 18}" text-anchor="end">${t('chart.locked')}</text>
    <text class="note-label" x="${X(PEAK) + 6}" y="${Y(p.mu) - 8}">${t('chart.peak')}</text>
    <circle class="op" cx="${X(p.s)}" cy="${Y(muOf(p.s))}" r="7"/>`;
  $('chart').innerHTML = c;
}

// ---------------------------------------------------------------- friction circle
const C = { cx: 210, cy: 205, R: 150 };
const fc = { x: 0, y: 0.6 };   // lateral and braking shares of mu N (braking: downward)

function drawCircle() {
  const { cx, cy, R } = C, lat = Math.sqrt(Math.max(0, 1 - fc.y * fc.y));
  const hx = cx + fc.x * R, hy = cy + fc.y * R;
  $('circle').innerHTML = `
    <line class="axis-line" x1="${cx - R - 10}" y1="${cy}" x2="${cx + R + 10}" y2="${cy}"/>
    <line class="axis-line" x1="${cx}" y1="${cy - R - 10}" x2="${cx}" y2="${cy + R + 10}"/>
    <circle class="ring" cx="${cx}" cy="${cy}" r="${R}"/>
    <line class="lat-left" x1="${cx - lat * R}" y1="${hy}" x2="${cx + lat * R}" y2="${hy}"/>
    <line class="vec" x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}"/>
    <circle class="handle" cx="${hx}" cy="${hy}" r="11"/>
    <text class="dir-label" x="${cx}" y="${cy + R + 34}" text-anchor="middle">${t('circle.down')}</text>
    <text class="dir-label" x="${cx}" y="${cy - R - 20}" text-anchor="middle">${t('circle.up')}</text>
    <text class="dir-label" x="${cx + R + 8}" y="${cy - 8}" text-anchor="end">${t('circle.side')}</text>
    <text class="dir-label" x="${cx - R - 8}" y="${cy - 8}">${t('circle.side')}</text>`;
  $('c-brake').textContent = `${fmt(100 * fc.y)} %`;
  $('c-lat').textContent = `${fmt(100 * Math.abs(fc.x))} %`;
  $('c-left').textContent = `${fmt(100 * lat)} %`;
}

// drag the red point; it stays inside the circle and on the braking side
const svgC = $('circle');
function drag(e) {
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svgC.getScreenCTM().inverse());
  let x = (pt.x - C.cx) / C.R, y = Math.max(0, (pt.y - C.cy) / C.R);
  const r = Math.hypot(x, y);
  if (r > 1) { x /= r; y /= r; }
  Object.assign(fc, { x, y });
  drawCircle();
}
svgC.addEventListener('pointerdown', e => { svgC.setPointerCapture(e.pointerId); drag(e); });
svgC.addEventListener('pointermove', e => { if (svgC.hasPointerCapture(e.pointerId)) drag(e); });

onLang(() => { refresh(); drawCircle(); });
initPage({ chapter: 'grip' });

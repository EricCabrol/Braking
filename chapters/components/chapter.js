// Chapter "Calipers, pads, discs": from the line pressure to the brake torque (clamp force, effective radius, C/P),
// floating against fixed calipers, and the families of discs.
import { initPage, t, fmt, onLang } from '../../assets/js/shell.js';

const P_MAX = 120;          // bar, slider and chart range
// pistons on one side of the caliper (diameters, mm), pad radial height and length (mm), default disc diameter (mm)
const CALIPERS = {
  float1: { fixed: false, d: [57], h: 50, len: 100, D: 300 },
  float2: { fixed: false, d: [42, 42], h: 55, len: 130, D: 330 },
  fixed4: { fixed: true, d: [40, 44], h: 55, len: 135, D: 360 },
  fixed6: { fixed: true, d: [34, 38, 42], h: 60, len: 175, D: 390 },
};
const PADS = { organic: 0.35, semimet: 0.42, race: 0.5 };

const p = { cal: 'float1', P: 60, D: 300, mu: PADS.semimet };
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- model (lengths in mm, areas in mm2)
function calc(calName = p.cal, D = p.D, P = p.P, mu = p.mu) {
  const c = CALIPERS[calName];
  const A = c.d.reduce((s, d) => s + Math.PI * d * d / 4, 0);   // pistons on one side
  const re = D / 2 - 4, ri = re - c.h;                           // pad edges: 4 mm inside the disc edge
  const reffW = (re + ri) / 2;                                   // uniform wear (bedded-in pad)
  const reffP = 2 / 3 * (re ** 3 - ri ** 3) / (re ** 2 - ri ** 2); // uniform pressure (new pad)
  const phi = c.len / reffW;                                     // angle covered by the pad
  const padArea = (re * re - ri * ri) / 2 * phi;
  const clamp = P * 0.1 * A;                                     // N: 1 bar = 0.1 N/mm2
  const cp = 2 * mu * 0.1 * A * reffW / 1000;                    // N.m per bar
  return { c, A, re, ri, reffW, reffP, phi, padArea, clamp, friction: 2 * mu * clamp, cp, torque: cp * P };
}

// ---------------------------------------------------------------- controls
$('calipers').innerHTML = Object.keys(CALIPERS)
  .map(k => `<button class="chip" type="button" data-cal="${k}" data-i18n="cal.${k}"></button>`).join('');
$('pads').innerHTML = Object.keys(PADS)
  .map(k => `<button class="chip" type="button" data-pad="${k}" data-i18n="pad.${k}"></button>`).join('');
document.querySelectorAll('[data-cal]').forEach(b => b.addEventListener('click', () => {
  p.cal = b.dataset.cal;
  p.D = CALIPERS[p.cal].D;
  $('r-d').value = p.D;
  refresh();
}));
document.querySelectorAll('[data-pad]').forEach(b => b.addEventListener('click', () => { p.mu = PADS[b.dataset.pad]; refresh(); }));
$('r-p').addEventListener('input', e => { p.P = +e.target.value; refresh(); });
$('r-d').addEventListener('input', e => { p.D = +e.target.value; refresh(); });

function refresh() {
  document.querySelectorAll('[data-cal]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cal === p.cal));
  document.querySelectorAll('[data-pad]').forEach(b => b.setAttribute('aria-pressed', PADS[b.dataset.pad] === p.mu));
  const k = calc();
  $('o-p').textContent = `${fmt(p.P)} bar`;
  $('o-d').textContent = `${fmt(p.D)} mm`;
  $('h-clamp').innerHTML = `${fmt(k.clamp / 1000, 1)}<small>kN</small>`;
  $('h-torque').innerHTML = `${fmt(k.torque)}<small>N·m</small>`;
  $('h-cp').innerHTML = `${fmt(k.cp, 1)}<small>N·m/bar</small>`;
  $('o-pistons').textContent = `${fmt(k.A / 100, 1)} cm²`;
  $('o-pad').textContent = `${fmt(k.padArea / 100)} cm²`;
  $('o-friction').textContent = `${fmt(k.friction / 1000, 1)} kN`;
  $('o-reffW').textContent = `${fmt(k.reffW)} mm`;
  $('o-reffP').textContent = `${fmt(k.reffP)} mm`;
  $('o-gap').textContent = `${fmt(100 * (k.reffP - k.reffW) / k.reffW, 1)} %`;
  drawBrake(k);
  drawChart(k);
}

// ---------------------------------------------------------------- drawing helpers
function fluid(P) {
  const u = Math.min(1, P / 100) ** 0.8, mix = (a, b) => Math.round(a + (b - a) * u);
  return `rgb(${mix(74, 218)},${mix(74, 41)},${mix(74, 28)})`;
}
const txt = (x, y, s, cls = 'plain', anchor = 'middle') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`;
const f1 = v => v.toFixed(1);

// Face view on the left: disc, pad sector, radii. Top view cut through the pads on the right: the disc seen
// edge-on (vented), pads and pistons, the clearances closing as the pressure rises.
function drawBrake(k) {
  const { c, re, ri, reffW, phi } = k, fl = fluid(p.P);
  let g = '';

  // ---- face view
  const cx = 195, cy = 275, s = 160 / 210, R = p.D / 2 * s;
  const pt = (r, a) => [cx + r * s * Math.cos(a), cy + r * s * Math.sin(a)];
  const sector = (r0, r1, a0, a1) => {
    const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
    return `M${f1(x0)} ${f1(y0)} A${f1(r1 * s)} ${f1(r1 * s)} 0 0 1 ${f1(x1)} ${f1(y1)} L${f1(x2)} ${f1(y2)} A${f1(r0 * s)} ${f1(r0 * s)} 0 0 0 ${f1(x3)} ${f1(y3)} Z`;
  };
  const hat = (ri - 8) * s;
  g += txt(cx, 50, t('v.face'), 'title');
  g += `<circle class="track" cx="${cx}" cy="${cy}" r="${f1(R)}"/>`;
  for (let r = ri + 6; r < p.D / 2 - 2; r += 9) g += `<circle class="groove" cx="${cx}" cy="${cy}" r="${f1(r * s)}"/>`;
  g += `<circle class="hat" cx="${cx}" cy="${cy}" r="${f1(hat)}"/>`;
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5 - Math.PI / 2;
    g += `<circle class="bolt" cx="${f1(cx + 0.55 * hat * Math.cos(a))}" cy="${f1(cy + 0.55 * hat * Math.sin(a))}" r="${f1(0.09 * hat)}"/>`;
  }
  g += `<circle class="bore" cx="${cx}" cy="${cy}" r="${f1(0.28 * hat)}"/>`;
  // caliper outline over the pad, the pad, and the effective radius
  const a0 = -Math.PI / 2 - phi / 2, a1 = -Math.PI / 2 + phi / 2, dPhi = 14 / reffW;
  g += `<path class="cal-outline" d="${sector(ri - 6, p.D / 2 + 14, a0 - dPhi, a1 + dPhi)}"/>
    <path class="pad-face" d="${sector(ri, re, a0, a1)}"/>
    <circle class="reff" cx="${cx}" cy="${cy}" r="${f1(reffW * s)}"/>
    <line class="radius" x1="${cx}" y1="${cy}" x2="${cx}" y2="${f1(cy - re * s)}"/>`;
  // radii, labelled to the right of the pad
  const lx = cx + re * s * Math.sin(phi / 2) + 22;
  for (const [r, name, cls] of [[re, 'r<tspan dy="3" font-size="8">e</tspan>', ''], [reffW, 'r<tspan dy="3" font-size="8">eff</tspan>', ' red'], [ri, 'r<tspan dy="3" font-size="8">i</tspan>', '']]) {
    const y = cy - r * s;
    g += `<line class="leader${cls}" x1="${cx}" y1="${f1(y)}" x2="${f1(lx - 4)}" y2="${f1(y)}"/>
      <text class="dim${cls}" x="${f1(lx)}" y="${f1(y + 4)}">${name}<tspan dy="-3"> ${fmt(r)} mm</tspan></text>`;
  }

  // ---- top view, cut through the pads
  const sc = 1.35, my = 275, L = c.len * sc, top = my - L / 2, bot = my + L / 2;
  const take = Math.min(1, p.P / 3), gap = 3 * (1 - take), b = 3 - gap;
  const yc = i => my + (i - (c.d.length - 1) / 2) * L / c.d.length;
  g += txt(560, 50, t('v.section'), 'title');
  // vented disc, edge-on
  g += `<rect class="cheek" x="526" y="${f1(top - 46)}" width="9" height="${f1(L + 92)}"/>
    <rect class="vanes" x="535" y="${f1(top - 46)}" width="10" height="${f1(L + 92)}"/>
    <rect class="cheek" x="545" y="${f1(top - 46)}" width="9" height="${f1(L + 92)}"/>`;
  // inboard side: housing, fluid, pistons (they move with the clearance), pad
  const hx = 566 + (c.fixed ? 0 : b);
  g += `<rect class="housing" x="${f1(hx)}" y="${f1(top - 12)}" width="60" height="${f1(L + 24)}" rx="6"/>`;
  c.d.forEach((d, i) => {
    const h = d * sc, y = yc(i) - h / 2;
    g += `<rect x="${f1(600 + gap)}" y="${f1(y)}" width="${f1(hx + 54 - 600 - gap)}" height="${f1(h)}" fill="${fl}"/>
      <rect class="piston" x="${f1(570 + gap)}" y="${f1(y)}" width="30" height="${f1(h)}"/>`;
  });
  g += `<rect class="pad" x="${f1(554 + gap)}" y="${f1(top)}" width="16" height="${f1(L)}"/>`;
  // outboard side: opposed pistons (fixed) or the fingers of the sliding housing (floating)
  if (c.fixed) {
    g += `<rect class="housing" x="460" y="${f1(top - 12)}" width="60" height="${f1(L + 24)}" rx="6"/>`;
    c.d.forEach((d, i) => {
      const h = d * sc, y = yc(i) - h / 2;
      g += `<rect x="466" y="${f1(y)}" width="${f1(11 + b)}" height="${f1(h)}" fill="${fl}"/>
        <rect class="piston" x="${f1(477 + b)}" y="${f1(y)}" width="30" height="${f1(h)}"/>`;
    });
    // crossover drilling: the fluid goes over the disc to reach the outboard pistons
    const yb = top - 12;
    g += `<polyline class="cross" stroke="${fl}" points="490,${f1(yb)} 490,${f1(yb - 44)} 596,${f1(yb - 44)} 596,${f1(yb)}"/>
      ${txt(543, f1(yb - 52), t('v.cross'))}`;
  } else {
    g += `<rect class="housing" x="${f1(479 + b)}" y="${f1(top - 4)}" width="28" height="${f1(L + 8)}" rx="4"/>`;
    // guide pins on the carrier (fixed to the knuckle), the housing's ears slide along them
    for (const y of [top - 34, bot + 34]) {
      g += `<line class="pin" x1="470" y1="${f1(y)}" x2="650" y2="${f1(y)}"/>
        <rect class="housing" x="${f1(600 + b)}" y="${f1(y - 7)}" width="26" height="14" rx="3"/>
        <rect class="carrier" x="640" y="${f1(y - 11)}" width="16" height="22"/>`;
    }
    g += txt(652, f1(top - 46), t('v.pins'), 'plain', 'end');
  }
  g += `<rect class="pad" x="${f1(507 + b)}" y="${f1(top)}" width="16" height="${f1(L)}"/>`;
  g += txt(540, f1(bot + 64), t('v.disc')) + txt(470, f1(bot + 90), t('v.wheel')) + txt(612, f1(bot + 90), t('v.chassis'));
  $('brake').innerHTML = g;
}

// ---------------------------------------------------------------- torque against pressure, one line per caliper
const CW = 560, CH = 330, ml = 62, mr = 82, mt = 20, mb = 48;
function drawChart(k) {
  const lines = Object.keys(CALIPERS).map(name => ({ name, cp: calc(name).cp }));
  const top = Math.max(...lines.map(l => l.cp)) * P_MAX;
  const step = [500, 1000, 2000, 2500, 5000].find(st => top / st <= 6), ymax = Math.ceil(top / step) * step;
  const X = P => ml + P / P_MAX * (CW - ml - mr), Y = C => CH - mb - C / ymax * (CH - mt - mb);
  let g = '<g class="grid">';
  for (let v = 0; v <= P_MAX; v += 20) g += `<line x1="${X(v)}" x2="${X(v)}" y1="${mt}" y2="${CH - mb}"/>`;
  for (let v = 0; v <= ymax; v += step) g += `<line x1="${ml}" x2="${CW - mr}" y1="${Y(v)}" y2="${Y(v)}"/>`;
  g += '</g><g class="axis">';
  for (let v = 0; v <= P_MAX; v += 20) g += `<text x="${X(v)}" y="${CH - mb + 18}" text-anchor="middle">${fmt(v)}</text>`;
  for (let v = 0; v <= ymax; v += step) g += `<text x="${ml - 10}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  g += `<text class="title" x="${(ml + CW - mr) / 2}" y="${CH - 8}" text-anchor="middle">${t('chart.axisX')}</text>
    <text class="title" transform="translate(14 ${(mt + CH - mb) / 2}) rotate(-90)" text-anchor="middle">${t('chart.axisY')}</text></g>`;
  // the lines, labelled at their right end, labels kept 14 px apart
  const labels = lines.map(l => ({ ...l, y: Y(l.cp * P_MAX) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 14);
  for (const l of lines) {
    const on = l.name === p.cal;
    g += `<line class="${on ? 'cp-line' : 'cp-other'}" x1="${X(0)}" y1="${Y(0)}" x2="${X(P_MAX)}" y2="${Y(l.cp * P_MAX)}"/>`;
  }
  for (const l of labels) {
    g += `<text class="line-label${l.name === p.cal ? ' on' : ''}" x="${X(P_MAX) + 8}" y="${f1(l.y + 4)}">${t(`cal.${l.name}.short`)}</text>`;
  }
  g += `<line class="cursor" x1="${X(p.P)}" x2="${X(p.P)}" y1="${Y(k.torque)}" y2="${CH - mb}"/>
    <circle class="op" cx="${X(p.P)}" cy="${Y(k.torque)}" r="7"/>`;
  $('chart').innerHTML = g;
}

// ---------------------------------------------------------------- floating or fixed: comparison cards
function drawCards() {
  $('cards').innerHTML = [1, 2, 3, 4, 5, 6].map(i => `<div class="card">
      <h3>${t(`cmp.${i}.t`)}</h3>
      <p><span class="label">${t('cmp.fl')}</span>${t(`cmp.${i}.fl`)}</p>
      <p><span class="label red">${t('cmp.fx')}</span>${t(`cmp.${i}.fx`)}</p>
    </div>`).join('');
}

// ---------------------------------------------------------------- which disc
const DISCS = ['solid', 'vented', 'drilled', 'ccm', 'cc'];
let disc = 'vented';
$('discs').innerHTML = DISCS.map(k => `<button class="chip" type="button" data-disc="${k}" data-i18n="disc.${k}"></button>`).join('');
document.querySelectorAll('[data-disc]').forEach(b => b.addEventListener('click', () => { disc = b.dataset.disc; drawDisc(); }));

function drawDisc() {
  document.querySelectorAll('[data-disc]').forEach(b => b.setAttribute('aria-pressed', b.dataset.disc === disc));
  for (const f of ['mat', 'mass', 'temp', 'life', 'use']) $(`s-${f}`).textContent = t(`d.${disc}.${f}`);
  $('disc-desc').textContent = t(`d.${disc}.desc`);
  const carbon = disc === 'ccm' || disc === 'cc', vented = disc !== 'solid';
  const cls = disc === 'cc' ? 'cc' : disc === 'ccm' ? 'ccm' : 'iron';
  let g = '';

  // ---- half section: axis at the bottom, ring at the top, bell (hat) joining them
  const ax = 300, ro = 270, rin = 150, x0 = 180, th = disc === 'solid' ? 16 : disc === 'cc' ? 36 : 30;
  g += txt(130, 24, t('dv.section'), 'title');
  g += `<line class="axis-line" x1="30" y1="${ax}" x2="250" y2="${ax}"/>`;
  // bell: separate part (lighter) on carbon discs, cast with the ring otherwise
  const bellCls = carbon ? 'bell' : cls;
  g += `<path class="${bellCls}" d="M86 ${ax - rin} H${x0 + 10} V${ax - rin + 10} H96 V${ax - 42} H86 Z"/>`;
  if (carbon) g += `<circle class="bolt" cx="${x0 + 5}" cy="${ax - rin + 5}" r="3"/>`;
  // ring: solid, or two cheeks with vanes between them
  const yT = ax - ro, hR = ro - rin + 10;
  if (vented) {
    const ch = disc === 'cc' ? 12 : 10;
    g += `<rect class="${cls}" x="${x0}" y="${yT}" width="${ch}" height="${hR}"/>
      <rect class="vane-gap" x="${x0 + ch}" y="${yT}" width="${th - 2 * ch}" height="${hR}"/>
      <rect class="${cls}" x="${x0 + th - ch}" y="${yT}" width="${ch}" height="${hR}"/>`;
    if (disc === 'cc') for (let y = yT + 8; y < yT + hR - 4; y += 9) g += `<line class="cc-hole" x1="${x0}" y1="${y}" x2="${x0 + th}" y2="${y}"/>`;
    if (disc === 'drilled') for (const y of [yT + 22, yT + 52, yT + 82]) g += `<rect class="vane-gap" x="${x0 - 1}" y="${y}" width="${th + 2}" height="6"/>`;
  } else {
    g += `<rect class="${cls}" x="${x0}" y="${yT}" width="${th}" height="${hR}"/>`;
  }
  g += txt(x0 + th + 10, yT + 30, t('dv.track'), 'plain', 'start') + txt(70, ax - rin - 12, t('dv.hat'), 'plain', 'middle');
  if (vented && disc !== 'cc') g += txt(x0 + th + 10, yT + 76, t('dv.vanes'), 'plain', 'start');

  // ---- face view
  const cx = 410, cy = 168, R = 130, rI = 78;
  g += txt(cx, 24, t('dv.face'), 'title');
  g += `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${R}"/>`;
  if (disc === 'ccm') {   // speckled composite
    let seed = 7;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 260; i++) {
      const a = rnd() * 2 * Math.PI, r = rI + rnd() * (R - rI);
      g += `<circle class="speck" cx="${f1(cx + r * Math.cos(a))}" cy="${f1(cy + r * Math.sin(a))}" r="${f1(0.8 + rnd())}"/>`;
    }
  }
  for (let r = rI + 8; r < R - 3; r += 10) g += `<circle class="groove" cx="${cx}" cy="${cy}" r="${r}"/>`;
  if (vented && !carbon) {
    // cut-away quarter: the front cheek removed, the vanes show
    const q = (r, a) => `${f1(cx + r * Math.cos(a))} ${f1(cy + r * Math.sin(a))}`;
    g += `<path class="vane-gap" d="M${q(rI, -Math.PI / 2)} L${q(R, -Math.PI / 2)} A${R} ${R} 0 0 1 ${q(R, 0)} L${q(rI, 0)} A${rI} ${rI} 0 0 0 ${q(rI, -Math.PI / 2)} Z"/>`;
    for (let a = -Math.PI / 2 + 0.06; a < 0; a += Math.PI / 18) g += `<line class="vane" x1="${f1(cx + rI * Math.cos(a))}" y1="${f1(cy + rI * Math.sin(a))}" x2="${f1(cx + R * Math.cos(a))}" y2="${f1(cy + R * Math.sin(a))}"/>`;
  }
  if (disc === 'drilled') {
    // holes on the left half, slots on the bottom right
    for (let i = 0; i < 18; i++) for (const [j, r] of [[0, 92], [1, 106], [2, 120]]) {
      const a = Math.PI / 2 + i * Math.PI / 18 + j * Math.PI / 54;
      if (a > 1.5 * Math.PI) continue;
      g += `<circle class="hole" cx="${f1(cx + r * Math.cos(a))}" cy="${f1(cy + r * Math.sin(a))}" r="3.2"/>`;
    }
    for (let a = 0.1; a < Math.PI / 2; a += Math.PI / 12) {
      const p0 = [cx + (rI + 6) * Math.cos(a), cy + (rI + 6) * Math.sin(a)], p1 = [cx + (R - 6) * Math.cos(a + 0.28), cy + (R - 6) * Math.sin(a + 0.28)];
      g += `<line class="slot" x1="${f1(p0[0])}" y1="${f1(p0[1])}" x2="${f1(p1[0])}" y2="${f1(p1[1])}"/>`;
    }
  }
  if (disc === 'cc') for (let a = 0; a < 2 * Math.PI; a += Math.PI / 60) {
    g += `<line class="cc-hole" x1="${f1(cx + (R - 7) * Math.cos(a))}" y1="${f1(cy + (R - 7) * Math.sin(a))}" x2="${f1(cx + R * Math.cos(a))}" y2="${f1(cy + R * Math.sin(a))}"/>`;
  }
  g += `<circle class="${bellCls}" cx="${cx}" cy="${cy}" r="${rI - 4}"/>`;
  const nb = carbon ? 10 : 5;
  for (let i = 0; i < nb; i++) {
    const a = i * 2 * Math.PI / nb - Math.PI / 2, r = carbon ? rI - 12 : 40;
    g += `<circle class="bolt" cx="${f1(cx + r * Math.cos(a))}" cy="${f1(cy + r * Math.sin(a))}" r="${carbon ? 3 : 5}"/>`;
  }
  if (carbon) for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5 - Math.PI / 2;
    g += `<circle class="bore" cx="${f1(cx + 40 * Math.cos(a))}" cy="${f1(cy + 40 * Math.sin(a))}" r="5"/>`;
  }
  g += `<circle class="bore" cx="${cx}" cy="${cy}" r="22"/>`;
  $('disc').innerHTML = g;
}

onLang(() => { refresh(); drawCards(); drawDisc(); });
initPage({ chapter: 'components' });

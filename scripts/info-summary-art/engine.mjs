/**
 * Drawing kit for the illustrated worker information summary: a jointed worker figure (hands and feet are
 * placed by coordinates, the elbows and knees follow) and the site props around it. Original artwork, SVG
 * only. Scenes are 320×200; the ground line is y = 176.
 */
export const W = 320, H = 200, G = 176;
const INK = '#1f2937';
const n = (v) => Math.round(v * 10) / 10;
const rad = (d) => (d * Math.PI) / 180;

// ── primitives ──────────────────────────────────────────────────────────
export const r = (x, y, w, h, fill = '#fff', { rx = 1.5, sw = 1.8, rot = 0, op = 1 } = {}) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${rx}" fill="${fill}" stroke="${sw ? INK : 'none'}" stroke-width="${sw}"${op < 1 ? ` opacity="${op}"` : ''}${rot ? ` transform="rotate(${rot} ${n(x + w / 2)} ${n(y + h / 2)})"` : ''}/>`;
export const c = (x, y, rr, fill = '#fff', sw = 1.8) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(rr)}" fill="${fill}" stroke="${sw ? INK : 'none'}" stroke-width="${sw}"/>`;
export const p = (d, fill = 'none', sw = 1.8, stroke = INK) => `<path d="${d}" fill="${fill}" stroke="${sw ? stroke : 'none'}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
/** Polyline as an outlined tube. */
export const tube = (pts, color, w) => {
  const d = 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L');
  return p(d, 'none', w + 3, INK) + p(d, 'none', w, color);
};
export const line = (pts, color = INK, w = 2) => p('M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L'), 'none', w, color);
export const at = (x, y, body, { rot = 0, s = 1, flip = false } = {}) =>
  `<g transform="translate(${n(x)} ${n(y)})${rot ? ` rotate(${rot})` : ''}${s !== 1 || flip ? ` scale(${flip ? -s : s} ${s})` : ''}">${body}</g>`;

// ── worker ──────────────────────────────────────────────────────────────
function ik(a, b, l1, l2, bend) {
  let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 0.01;
  const max = l1 + l2 - 0.5;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  const end = [a[0] + dx, a[1] + dy];
  const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  return [[a[0] + (dx * k) / d - (bend * h * dy) / d, a[1] + (dy * k) / d + (bend * h * dx) / d], end];
}

function head({ helmet = '#fbbf24', mood = 'ok', glasses, mask, ears, shield, weld, skin, hair = '#3f2a1d', neck }) {
  let o = '';
  if (neck) o += p('M-11 2 Q-15 12 -9 16 L-2 10 Z', '#f8fafc');
  o += c(0, 0, 11, skin) + p('M10.5 -1 Q14.5 2 10 4', skin, 1.5);
  if (!helmet) o += p('M-11 1 Q-13 -13 1 -13 Q10 -13 10 -5 Q2 -8 -4 -5 Q-6 0 -9 2 Z', hair, 1.5);
  if (weld) return o + p('M-11.5 1 Q-13 -14 1 -14 Q8 -14 9 -8 L0 -4 L-2 6 Z', '#4b5563') + p('M-3 -11 Q14 -14 15 -2 L14 12 Q6 17 -1 12 Z', '#374151') + r(5, -5, 9, 6, '#34d399');
  o += c(-3, 1.5, 2.2, skin, 1.2);
  if (mood === 'ouch') o += p('M3 -4 L7 -1 M7 -4 L3 -1', 'none', 1.6) + c(6, 6, 2.6, '#7f1d1d', 1);
  else o += c(5.5, -1.5, 1.3, INK, 0) + p(mood === 'ok' ? 'M3 5.5 Q6 8 8.5 5' : 'M3 7 Q6 4.5 8.5 7', 'none', 1.5) + (mood === 'ok' ? '' : p('M3 -5.5 L8 -4', 'none', 1.3));
  if (mask) o += p('M2 2 Q9 0 12.5 4 Q13 10 7 11 Q2 10 1 6 Z', mask === 'chem' ? '#64748b' : '#f8fafc', 1.4) + p('M1.5 4 L-8 -1 M2 8 L-8 6', 'none', 1.1) + (mask === 'chem' ? c(9, 8.5, 3.6, '#f472b6', 1.3) : c(9, 6.5, 1.8, '#cbd5e1', 0.9));
  if (glasses) o += r(1.5, -5, 10, 6, '#a5e3f7', { rx: 2.5, sw: 1.4 }) + p('M1.5 -2.5 L-8 -2', 'none', 1.4);
  if (helmet) o += p('M-12.5 -3.5 Q-12 -17 0 -17 Q12 -17 12 -4 Z', helmet) + p('M-12.5 -3.5 H16.5', 'none', 3.2) + p('M-2 -17 Q2 -11 1 -5', 'none', 1) + p('M-6 -3 Q-5 9 2 10.5', 'none', 1);
  if (ears) o += p('M-3 -16 Q-6 -10 -4 -4', 'none', 2.4, '#dc2626') + r(-7.5, -4, 7.5, 11, '#dc2626', { rx: 3.5, sw: 1.4 });
  if (shield) o += p('M3 -7 L15 -6 Q18 4 13 14 L4 13 Z', 'rgba(147,210,240,.55)', 1.4);
  return o;
}

/**
 * x,y = hip. Hands h1 (near) / h2 (far) and feet f1 / f2 are scene points, or {o:[dx,dy]} from the
 * shoulder / hip in the facing direction. `tool` is drawn between the body and the near arm.
 */
let highest = H;
/** Clears the record of how high the workers of the previous drawing reached (frame() zooms out to fit). */
export const start = () => { highest = H; };

export function fig(o) {
  const { x, face = 1, lean = 0, tilt = 0, s = 1, vest = '#f97316', shirt = '#2563eb', pants = '#334155', gloves, boots = '#57340f',
    skin = '#d9a066', tool = '', lan, harness, bend = 1, elbow = 1, knees } = o;
  const y = o.y ?? G - 54 * s;
  const up = [Math.sin(rad(lean)) * face, -Math.cos(rad(lean))];
  const sh = [x + up[0] * 36 * s, y + up[1] * 36 * s];
  const hd = [sh[0] + Math.sin(rad(lean + tilt)) * face * 18 * s, sh[1] - Math.cos(rad(lean + tilt)) * 18 * s];
  highest = Math.min(highest, hd[1] - 19 * s);
  const pt = (v, from, def) => { const q = v ?? { o: def }; return Array.isArray(q) ? q : [from[0] + q.o[0] * face * s, from[1] + q.o[1] * s]; };
  const h1 = pt(o.h1, sh, [7, 34]), h2 = pt(o.h2, sh, [-6, 34]);
  const f1 = pt(o.f1, [x, y], [5, 50]), f2 = pt(o.f2, [x, y], [-9, 50]);
  const arm = (t, far) => {
    const a = [sh[0] + up[0] * -4 * s, sh[1] - up[1] * -4 * s + 0], [e, w] = ik(a, t, 19 * s, 18 * s, elbow * face);
    const m = [e[0] + (w[0] - e[0]) * 0.55, e[1] + (w[1] - e[1]) * 0.55];
    return tube([a, e, w], skin, 6.4 * s) + tube([a, e, m], far ? shade(shirt) : shirt, 8.4 * s) + c(w[0], w[1], 5 * s, gloves ?? skin, 1.8);
  };
  const leg = (t, far) => {
    const [k, a] = ik([x, y], t, 26 * s, 26 * s, -bend * face);
    const ang = o.foot ?? 0;
    return tube([[x, y], k, a], far ? shade(pants) : pants, 11 * s)
      + at(a[0], a[1], p('M-6 -5 H5 L6 0 Q14 1 14 5.5 H-6 Z', boots) + p('M-6 5.5 H14', 'none', 2.6), { s, flip: face < 0, rot: ang * face })
      + (knees && !far ? c(k[0], k[1], 7 * s, '#111827') : '');
  };
  const perp = [-up[1], up[0]];
  const q = (a, w, t) => [a[0] + perp[0] * w * s + up[0] * t * s, a[1] + perp[1] * w * s + up[1] * t * s];
  const P = (...pts) => 'M' + pts.map((v) => `${n(v[0])} ${n(v[1])}`).join(' L') + ' Z';
  const hip = [x, y];
  const mid = (t) => [x + (sh[0] - x) * t, y + (sh[1] - y) * t];
  let body = p(P(q(hip, -8, -2), q(hip, 8, -2), q(sh, 10, 0), q(sh, 6, 5), q(sh, -6, 5), q(sh, -10, 0)), vest || shirt, 2);
  if (vest) body += line([q(mid(0.35), -8.4, 0), q(mid(0.35), 8.4, 0)], '#fef08a', 4 * s) + line([q(mid(0.66), -9, 0), q(mid(0.66), 9, 0)], '#fef08a', 4 * s);
  if (harness || lan) body += line([q(sh, -7, 3), q(hip, 7, 4)], '#111827', 2.6) + line([q(sh, 7, 3), q(hip, -7, 4)], '#111827', 2.6) + line([q(hip, -8, 2), q(hip, 8, 2)], '#111827', 3);
  const back = q(sh, -9 * face, -4);
  const rope = lan ? p(`M${n(back[0])} ${n(back[1])} Q${n((back[0] + lan[0]) / 2 - 6 * face)} ${n(Math.max(back[1], lan[1]) + 4)} ${n(lan[0])} ${n(lan[1])}`, 'none', 2.6, '#dc2626') + c(lan[0], lan[1], 4.2, '#e5e7eb') + c(lan[0], lan[1], 1.4, INK, 0) : '';
  return arm(h2, true) + leg(f2, true) + leg(f1, false) + tube([sh, hd], skin, 6 * s) + body
    + at(hd[0], hd[1], head({ ...o, skin }), { s, flip: face < 0, rot: (lean + tilt) * face * 0.8 }) + rope + tool + arm(h1, false);
}
function shade(hex) { const v = parseInt(hex.slice(1), 16); const f = (k) => Math.round(((v >> k) & 255) * 0.78); return `#${((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1)}`; }

// ── ground and structures ───────────────────────────────────────────────
export const EARTH = '#c9a77c', CONC = '#c3c8d0', STEEL = '#94a3b8', WOOD = '#d8a45f', YEL = '#fbbf24';
export const ground = (y = G, fill = CONC) => `<rect x="0" y="${y}" width="${W + 120}" height="${H - y}" fill="${fill}"/>` + line([[0, y], [W + 120, y]], INK, 2);
export const slab = (x, y, w, h = 12, fill = CONC) => r(x, y, w, h, fill);
export const rail = (x1, x2, y, color = YEL) => {
  let o = '';
  const k = Math.max(1, Math.round((x2 - x1) / 45));
  for (let i = 0; i <= k; i++) o += tube([[x1 + ((x2 - x1) * i) / k, y], [x1 + ((x2 - x1) * i) / k, y - 42]], color, 3);
  return o + tube([[x1, y - 41], [x2, y - 41]], color, 3) + tube([[x1, y - 22], [x2, y - 22]], color, 3) + r(x1, y - 8, x2 - x1, 8, WOOD);
};
export const ladder = (x1, y1, x2, y2, color = '#f59e0b', wd = 15) => {
  const L = Math.hypot(x2 - x1, y2 - y1), px = (-(y2 - y1) / L) * wd / 2, py = ((x2 - x1) / L) * wd / 2;
  let o = tube([[x1 - px, y1 - py], [x2 - px, y2 - py]], color, 3) + tube([[x1 + px, y1 + py], [x2 + px, y2 + py]], color, 3);
  for (let t = 9; t < L - 3; t += 11) { const a = t / L, X = x1 + (x2 - x1) * a, Y = y1 + (y2 - y1) * a; o += line([[X - px, Y - py], [X + px, Y + py]], INK, 3); }
  return o;
};
/** Scaffold: decks at the given heights. */
export const scaf = (x, w, decks, { rails = true, brace = true, base = G, top = 34, wheels } = {}) => {
  const hi = Math.min(...decks) - top, b = wheels ? base - 9 : base;
  let o = '';
  if (brace) o += line([[x, b], [x + w, decks[0]]], '#64748b', 3);
  for (const X of [x, x + w]) o += tube([[X, b], [X, hi]], STEEL, 3.4);
  for (const d of decks) { o += r(x - 4, d, w + 8, 6, WOOD); if (rails) o += tube([[x, d - 32], [x + w, d - 32]], YEL, 2.6) + tube([[x, d - 17], [x + w, d - 17]], YEL, 2.6) + r(x, d - 6, w, 6, WOOD, { sw: 1.2 }); }
  for (const X of [x, x + w]) o += wheels ? c(X, base - 5, 5, '#374151') + (wheels === 'lock' ? r(X - 2, base - 13, 9, 4, '#dc2626', { sw: 1.2 }) : '') : r(X - 6, base - 3, 12, 3, '#475569', { sw: 1 });
  return o;
};
export const prop = (x, y1, y2, rot = 0) => at(x, y2, tube([[0, 0], [0, y1 - y2]], '#dc2626', 4) + r(-3, (y1 - y2) * 0.55, 6, 8, YEL, { sw: 1.2 }) + r(-8, -3, 16, 3, '#475569', { sw: 1 }) + r(-8, y1 - y2, 16, 3, '#475569', { sw: 1 }), { rot });
export const blocks = (x, y, cols, rows, { bw = 22, bh = 12, fill = '#b6bcc6', rot = 0 } = {}) => {
  let o = '';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const off = j % 2 ? bw / 2 : 0, w = off && i === cols - 1 ? bw / 2 : bw;
    if (off && i === 0) o += r(0, -(j + 1) * bh, bw / 2, bh, fill, { sw: 1.4 });
    o += r(i * bw + off, -(j + 1) * bh, w, bh, fill, { sw: 1.4 });
  }
  return at(x, y, o, { rot });
};
export const rebar = (x1, x2, y, h, k, caps) => {
  let o = '';
  for (let i = 0; i < k; i++) { const X = x1 + ((x2 - x1) * i) / Math.max(1, k - 1); o += line([[X, y], [X, y - h]], '#92400e', 3.2) + (caps ? r(X - 4.5, y - h - 5, 9, 8, '#f97316', { rx: 3, sw: 1.4 }) : ''); }
  return o;
};
export const trench = (x1, x2, depth, { shore, slope = 0, fill = EARTH } = {}) => {
  const b = G - 60 + depth;
  let o = p(`M0 ${G - 60} H${x1 - slope} L${x1} ${b} H${x2} L${x2 + slope} ${G - 60} H${W + 120} V${H} H0 Z`, fill, 0) + p(`M0 ${G - 60} H${x1 - slope} L${x1} ${b} H${x2} L${x2 + slope} ${G - 60} H${W + 120}`, 'none', 2);
  if (shore) { o += r(x1, G - 72, 7, depth + 12, WOOD) + r(x2 - 7, G - 72, 7, depth + 12, WOOD); for (const y of [G - 48, G - 60 + depth - 22]) o += tube([[x1 + 7, y], [x2 - 7, y]], STEEL, 4); }
  return o;
};
export const wall = (x, w, y = 0, h = G, fill = '#e2e5ea') => r(x, y, w, h, fill);

// ── effects ─────────────────────────────────────────────────────────────
export const burst = (x, y, R = 15) => {
  let d = '';
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, q = i % 2 ? R * 0.52 : R; d += `${i ? 'L' : 'M'}${n(x + Math.cos(a) * q)} ${n(y + Math.sin(a) * q)} `; }
  return p(d + 'Z', '#fde047', 2, '#dc2626');
};
export const arrow = (x1, y1, x2, y2, color = '#dc2626', w = 4.5) => {
  const a = Math.atan2(y2 - y1, x2 - x1), q = (t, l) => [x2 - Math.cos(a + t) * l, y2 - Math.sin(a + t) * l];
  const [A, B] = [q(0.5, 13), q(-0.5, 13)];
  return line([[x1, y1], [x2 - Math.cos(a) * 7, y2 - Math.sin(a) * 7]], color, w) + p(`M${n(x2)} ${n(y2)} L${n(A[0])} ${n(A[1])} L${n(B[0])} ${n(B[1])} Z`, color, 1, color);
};
export const cloud = (x, y, s = 1, fill = '#a8a29e', op = 0.75) => `<g opacity="${op}" fill="${fill}">${[[0, 0, 13], [-14, 5, 10], [14, 4, 11], [5, -9, 10], [-8, -6, 8]].map(([a, b, q]) => `<circle cx="${n(x + a * s)}" cy="${n(y + b * s)}" r="${n(q * s)}"/>`).join('')}</g>`;
export const flame = (x, y, s = 1) => at(x, y, p('M0 0 Q-14 -4 -11 -18 Q-7 -14 -6 -20 Q-5 -32 4 -38 Q3 -28 9 -22 Q15 -10 8 -2 Q5 0 0 0 Z', '#f97316', 1.8, '#b91c1c') + p('M0 -1 Q-6 -5 -3 -13 Q0 -18 1 -22 Q7 -12 5 -5 Q3 -1 0 -1 Z', '#fde047', 0), { s });
export const bolt = (x, y, s = 1) => at(x, y, p('M4 -16 L-9 3 H-1 L-5 17 L10 -4 H2 L8 -16 Z', '#fde047', 1.8, '#b45309'), { s });
export const drops = (x, y, k = 5, dx = 7, dy = 6, color = '#38bdf8') => Array.from({ length: k }, (_, i) => c(x + ((i * 37) % 5) * dx * 0.5 - dx, y + i * dy, 2.3, color, 0)).join('');
export const sparks = (x, y, dir = 1, k = 6) => Array.from({ length: k }, (_, i) => line([[x + dir * 4, y], [x + dir * (13 + (i % 3) * 7), y - 13 + i * 5.5]], i % 2 ? '#f97316' : '#facc15', 2.4)).join('');
export const waves = (x, y, dir = 1, color = '#dc2626') => [9, 17, 25].map((q) => p(`M${x + dir * q * 0.6} ${y - q} Q${x + dir * q * 1.5} ${y} ${x + dir * q * 0.6} ${y + q}`, 'none', 3, color)).join('');
export const wind = (x, y, w = 46, color = '#60a5fa') => p(`M${x} ${y} H${x + w} q9 0 9 -7 q-1 -7 -8 -5`, 'none', 3, color) + p(`M${x + 8} ${y + 9} H${x + w + 14}`, 'none', 3, color) + p(`M${x - 4} ${y + 18} H${x + w - 6} q9 0 8 7 q-2 6 -8 4`, 'none', 3, color);
export const sun = (x, y, q = 15) => Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return line([[x + Math.cos(a) * (q + 5), y + Math.sin(a) * (q + 5)], [x + Math.cos(a) * (q + 12), y + Math.sin(a) * (q + 12)]], '#f59e0b', 3.4); }).join('') + c(x, y, q, '#fde047', 1.8);
export const rain = (x, y, w, h) => Array.from({ length: 12 }, (_, i) => line([[x + ((i * 53) % w), y + ((i * 29) % h)], [x + ((i * 53) % w) - 4, y + ((i * 29) % h) + 10]], '#3b82f6', 2.2)).join('');
export const motion = (x, y, dir = 1) => [0, 8, 16].map((d, i) => line([[x, y + d], [x + dir * (16 - i * 3), y + d]], '#6b7280', 2.4)).join('');
export const cross = (x, y, q = 9) => line([[x - q, y - q], [x + q, y + q]], '#dc2626', 5) + line([[x + q, y - q], [x - q, y + q]], '#dc2626', 5);
export const tick = (x, y, s = 1) => at(x, y, p('M-8 0 L-2 7 L9 -8', 'none', 5, '#16a34a'), { s });

// ── equipment and materials ─────────────────────────────────────────────
export const cone = (x, y = G, s = 1) => at(x, y, p('M-4 -26 H4 L9 -3 H-9 Z', '#f97316') + p('M-5.6 -18 H5.6 L7 -11 H-7 Z', '#fff', 1.2) + r(-13, -4, 26, 4, '#f97316'), { s });
export const barrier = (x, w, y = G) => { let o = tube([[x + 6, y], [x + 6, y - 34]], STEEL, 3) + tube([[x + w - 6, y], [x + w - 6, y - 34]], STEEL, 3); for (const Y of [y - 36, y - 20]) { o += r(x, Y, w, 9, '#fff'); for (let i = 4; i < w - 8; i += 18) o += p(`M${x + i} ${Y + 9} l6 -9 h8 l-6 9 Z`, '#dc2626', 0); } return o; };
export const sign = (x, y, kind = 'warn', s = 1) => at(x, y, kind === 'warn' ? p('M0 -14 L15 12 H-15 Z', '#fde047', 2.4) + p('M0 -5 V3', 'none', 3.4) + c(0, 7.5, 1.9, INK, 0)
  : kind === 'bolt' ? p('M0 -14 L15 12 H-15 Z', '#fde047', 2.4) + p('M2 -7 L-4 2 H1 L-1 9 L5 0 H0 Z', INK, 0)
    : kind === 'no' ? c(0, 0, 13, '#fff', 0) + c(0, -6.5, 2.7, INK, 0) + p('M-4.5 -3 H4.5 V3 H3 V9 H0.6 V4 H-0.6 V9 H-3 V3 H-4.5 Z', INK, 0) + `<circle r="12" fill="none" stroke="#dc2626" stroke-width="4"/>` + line([[-8, -8], [8, 8]], '#dc2626', 4)
      : r(-13, -11, 26, 22, '#16a34a') + p('M-6 0 L-1 5 L7 -5', 'none', 3.6, '#fff'), { s });
export const post = (x, y, kind, s = 1, base = G) => tube([[x, base], [x, y + 8]], STEEL, 2.6) + sign(x, y, kind, s);
export const bucket = (x, y = G, fill = '#60a5fa', s = 1) => at(x, y, p('M-10 -20 H10 L8 0 H-8 Z', fill) + p('M-10 -20 Q0 -34 10 -20', 'none', 1.6), { s });
export const barrel = (x, y = G, fill = '#3b82f6', mark = '') => r(x - 14, y - 40, 28, 40, fill, { rx: 4 }) + line([[x - 14, y - 27], [x + 14, y - 27]], INK, 1.5) + line([[x - 14, y - 13], [x + 14, y - 13]], INK, 1.5) + (mark ? sign(x, y - 20, mark, 0.6) : '');
export const bag = (x, y = G, w = 30, fill = '#e7dcc6') => p(`M${x} ${y} Q${x - 4} ${y - 8} ${x + 2} ${y - 15} H${x + w - 2} Q${x + w + 4} ${y - 8} ${x + w} ${y} Z`, fill) + line([[x + 7, y - 8], [x + w - 7, y - 8]], '#64748b', 2.4);
export const ext = (x, y = G, s = 1) => at(x, y, r(-7, -28, 14, 28, '#dc2626', { rx: 4 }) + r(-4, -34, 8, 6, '#374151') + p('M4 -32 Q15 -30 12 -14', 'none', 2.6), { s });
export const cyl = (x, y = G, fill = '#2563eb', rot = 0, h = 58) => at(x, y, r(-8, -h, 16, h, fill, { rx: 6 }) + r(-4, -h - 7, 8, 7, '#d4a017'), { rot });
export const extpipe = (x, y, rr, fill = '#94a3b8') => c(x, y, rr, fill) + c(x, y, rr * 0.66, '#475569', 1.4);
export const planks = (x, y, w, k = 3) => Array.from({ length: k }, (_, i) => r(x + (i % 2) * 4, y - (i + 1) * 6, w, 6, WOOD, { sw: 1.4 })).join('');
export const nail = (x, y) => line([[x, y], [x, y - 9]], '#374151', 2.2) + line([[x - 2.4, y - 9], [x + 2.4, y - 9]], '#374151', 0);
export const nails = (x, y, w, k = 4) => r(x, y - 6, w, 6, WOOD) + Array.from({ length: k }, (_, i) => p(`M${n(x + 6 + (i * (w - 12)) / (k - 1))} ${y - 6} l1.6 -10 l1.6 10`, '#64748b', 1.2)).join('');
export const cable = (d, ok = true, w = 3.2) => p(d, 'none', w + 1.6, INK) + p(d, 'none', w, ok ? '#f97316' : '#111827');
/** Distribution board with a residual-current breaker. */
export const board = (x, y, { open = true, live, lock, w = 46, h = 62 } = {}) => r(x, y, w, h, '#cbd5e1') + (open ? r(x + 5, y + 6, w - 10, h - 12, '#f1f5f9', { sw: 1.4 }) + [0, 1, 2].map((i) => r(x + 9 + i * ((w - 18) / 3), y + 13, (w - 18) / 3 - 2, 15, i ? '#475569' : '#2563eb', { sw: 1.2 })).join('') + r(x + 10, y + 37, 8, 8, '#f97316', { sw: 1.2 }) + r(x + w - 18, y + 37, 8, 8, '#f97316', { sw: 1.2 }) : sign(x + w / 2, y + h / 2 - 3, 'bolt', 0.9)) + (live ? bolt(x + w / 2, y + h / 2, 1) : '') + (lock ? r(x + w - 9, y + h / 2 - 4, 13, 11, '#dc2626') + p(`M${x + w - 6} ${y + h / 2 - 4} q0 -8 3.5 -8 q3.5 0 3.5 8`, 'none', 2.4) : '');
export const powerline = (y = 26, x1 = 0, x2 = W) => p(`M${x1} ${y} Q${(x1 + x2) / 2} ${y + 14} ${x2} ${y}`, 'none', 2.6) + p(`M${x1} ${y + 9} Q${(x1 + x2) / 2} ${y + 23} ${x2} ${y + 9}`, 'none', 2.6);
export const pylon = (x, y = 20, base = G) => tube([[x, base], [x, y]], '#92743f', 5) + tube([[x - 13, y + 5], [x + 13, y + 5]], '#92743f', 3);

// hand tools: origin at the rear grip, pointing in +x
export const grinder = (x, y, { rot = 0, flip, guard = true, broken, s = 1 } = {}) => at(x, y, r(-4, -5, 32, 10, '#0f766e', { rx: 4 }) + r(26, -4, 9, 9, '#374151') + (broken ? p('M31 5 L21 13 L25 20 L31 17 L36 22 L41 14 Z', '#e5e7eb') : c(31, 11, 13, '#e5e7eb') + c(31, 11, 3, '#374151')) + (guard ? p('M17 11 A14 14 0 0 1 45 11 Z', '#facc15') : ''), { rot, flip, s });
export const drill = (x, y, { rot = 0, flip, s = 1 } = {}) => at(x, y, p('M-3 -5 H24 V6 H9 L7 18 H-3 Z', '#0f766e') + r(24, -2.5, 8, 6, '#374151') + r(32, -1, 18, 3, '#cbd5e1', { sw: 1 }), { rot, flip, s });
export const hammer = (x, y, rot = 0, s = 1) => at(x, y, tube([[0, 0], [0, -24]], WOOD, 3) + r(-8, -31, 17, 8, '#475569'), { rot, s });
export const jack = (x, y) => r(x - 7, y - 58, 14, 30, YEL) + tube([[x - 14, y - 60], [x + 14, y - 60]], '#374151', 4) + r(x - 4, y - 28, 8, 9, '#374151') + line([[x, y - 19], [x, y]], '#475569', 4.5);
export const knife = (x, y, rot = 0) => at(x, y, r(-2, -3, 16, 6, '#f97316') + p('M14 -3 L26 1 L14 3 Z', '#e5e7eb', 1.3), { rot });
export const paper = (x, y, { s = 1, ok, rot = 0 } = {}) => at(x, y, r(-12, -15, 24, 30, '#fff') + [-8, -2, 4].map((q) => line([[-7, q], [7, q]], '#94a3b8', 2)).join('') + (ok ? tick(3, 7, 0.7) : ''), { s, rot });
export const stopHand = (x, y) => c(x, y, 15, '#dc2626') + p(`M${x - 6} ${y + 8} V${y - 4} m4 6 V${y - 8} m4 10 V${y - 8} m4 10 V${y - 4}`, 'none', 3.4, '#fff');

// ── plant ───────────────────────────────────────────────────────────────
const cab = (person) => r(0, 0, 32, 36, '#bae6fd') + (person ? at(15, 21, head({ skin: '#d9a066', ears: person === 'ears' }), { s: 0.72 }) + p('M5 36 Q7 28 15 28 Q24 28 26 36 Z', '#f97316', 1.5) : '');
/** Excavator: x = centre of the tracks. `arm` = elbow and bucket points relative to the boom foot, forward positive. */
export const excavator = (x, y = G, { flip, arm = [[48, -48], [88, -10]], rot = 0, person = true, s = 1, bucketRot = 0 } = {}) => at(x, y, r(-40, -15, 80, 15, '#374151', { rx: 7 }) + [-28, -9, 10, 28].map((q) => c(q, -7.5, 4.6, '#9ca3af', 1.4)).join('') + r(-8, -21, 18, 7, '#4b5563')
  + r(-42, -48, 40, 27, YEL, { rx: 5 }) + at(-4, -61, cab(person)) + r(-4, -26, 38, 6, YEL)
  + (arm ? tube([[24, -28], [24 + arm[0][0], -28 + arm[0][1]]], YEL, 9) + tube([[24 + arm[0][0], -28 + arm[0][1]], [24 + arm[1][0], -28 + arm[1][1]]], YEL, 7) + at(24 + arm[1][0], -28 + arm[1][1], p('M-9 -3 H8 L6 15 Q-6 19 -14 8 Z', '#6b7280'), { rot: bucketRot }) : ''), { flip, rot, s });
/** Truck: x = centre; `tip` lifts the body, facing right. */
export const truck = (x, y = G, { flip, tip = 0, color = '#2563eb', rot = 0, person = true, load = '', s = 1, open } = {}) => at(x, y, r(-64, -22, 122, 8, '#374151') + at(-64, -22, `<g transform="rotate(${-tip})">${open ? r(0, -8, 82, 8, '#64748b') : p('M0 0 H82 L86 -32 H-4 Z', '#64748b') + line([[22, -2], [21, -30]], INK, 1.4) + line([[42, -2], [42, -30]], INK, 1.4) + line([[62, -2], [63, -30]], INK, 1.4)}${load}</g>`)
  + (tip ? tube([[10, -22], [10 - tip * 0.2, -22 - tip * 1.3]], '#9ca3af', 4) : '') + p('M24 -14 V-60 H46 L60 -38 V-14 Z', color) + p('M30 -38 V-54 H43 L53 -38 Z', '#bae6fd') + (person ? at(38, -42, head({ skin: '#d9a066', helmet: null }), { s: 0.55 }) : '')
  + [-46, -22, 42].map((q) => c(q, -10, 10.5, '#1f2937') + c(q, -10, 4, '#d1d5db', 1)).join(''), { flip, rot, s });
export const roller = (x, y = G, { flip, person = true, s = 1 } = {}) => at(x, y, c(-30, -19, 19, '#9ca3af') + c(-30, -19, 4, '#374151') + c(32, -16, 16, '#374151') + c(32, -16, 6, '#d1d5db', 1.4) + p('M-24 -36 H40 V-22 H-10 Z', YEL) + at(-2, -70, cab(person)), { flip, s });
export const hook = (x, y1, y2) => line([[x, y1], [x, y2 - 12]], INK, 2.4) + r(x - 5, y2 - 15, 10, 9, YEL) + p(`M${x} ${y2 - 6} v4 q0 6 -5 5 q-4 -1 -4 -5`, 'none', 3.4);
/** Load on slings under a hook. */
export const load = (x, y, w, body, { top = 0, rot = 0, up = 24 } = {}) => hook(x, top, y - up) + at(x, y, line([[0, -up], [-w / 2 + 4, 0]], '#111827', 2.6) + line([[0, -up], [w / 2 - 4, 0]], '#111827', 2.6) + body, { rot });
export const mobileCrane = (x, y = G, { flip, len = 120, ang = 58, legs = true, pads = true, rot = 0, s = 1 } = {}) => {
  const tip = [-6 + Math.cos(rad(ang)) * len, -34 - Math.sin(rad(ang)) * len];
  return at(x, y, (legs ? tube([[-52, -14], [-66, -4]], STEEL, 5) + tube([[48, -14], [66, -4]], STEEL, 5) + (pads ? r(-78, -4, 24, 4, WOOD) + r(54, -4, 24, 4, WOOD) : '') : '') + r(-56, -24, 108, 12, '#f59e0b') + p('M26 -24 V-48 H44 L54 -34 V-24 Z', '#f59e0b') + p('M32 -34 V-44 H42 L48 -34 Z', '#bae6fd')
    + r(-26, -44, 30, 20, YEL) + at(-4, -52, cab(true), { s: 0.62 }) + tube([[-16, -36], tip], YEL, 7) + [-40, -20, 16, 38].map((q) => c(q, -9, 9, '#1f2937') + c(q, -9, 3.4, '#d1d5db', 1)).join(''), { flip, rot, s });
};
export const manhole = (x, y = G, { cover } = {}) => `<ellipse cx="${x}" cy="${y}" rx="26" ry="7" fill="#111827" stroke="${INK}" stroke-width="2"/>` + (cover ? `<ellipse cx="${x + cover}" cy="${y}" rx="24" ry="6" fill="#64748b" stroke="${INK}" stroke-width="2"/>` : '');

/** Final frame: tinted background, coloured border and the ✓ / ✕ badge. */
export function frame(body, good) {
  const col = good ? '#16a34a' : '#dc2626';
  const zoom = highest < 9 ? (H - 9) / (H - highest) : 1;
  if (zoom < 1) body = `<g transform="translate(0 ${n(H * (1 - zoom))}) scale(${zoom.toFixed(3)})">${body}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><clipPath id="k"><rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="11"/></clipPath></defs>`
    + `<g clip-path="url(#k)"><rect width="${W}" height="${H}" fill="${good ? '#eaf6ee' : '#fdeeea'}"/>${body}</g>`
    + `<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="10" fill="none" stroke="${col}" stroke-width="5"/>`
    + `<circle cx="24" cy="24" r="16" fill="${col}" stroke="#fff" stroke-width="3"/>`
    + (good ? '<path d="M16 24 L22 31 L33 17" ' : '<path d="M17 17 L31 31 M31 17 L17 31" ') + 'fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
export const heroFrame = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${body}</svg>`;
export { head };

import * as E from './engine.mjs';
const { fig, r, c, p, tube, line, at, G, W, EARTH, CONC, WOOD, STEEL, YEL, ground, slab, rail, ladder, scaf, prop, blocks, rebar, trench, wall, burst, arrow, cloud, flame, bolt, drops, sparks, waves, wind, sun, rain, motion, cross, tick, cone, barrier, sign, post, bucket, barrel, bag, ext, cyl, planks, nails, cable, board, powerline, pylon, grinder, drill, hammer, jack, knife, paper, stopHand, excavator, truck, roller, hook, load, mobileCrane, manhole, extpipe } = E;


const GL = '#111827';
/** Worker in full protection for dusty / flying-particle work. */
const PPE = { glasses: true, mask: true, ears: true, gloves: GL };
const SOIL = '#a9825a';
const soil = (x, y, w, h = 24) => p(`M${x} ${y} Q${x + w * 0.45} ${y - h * 2} ${x + w} ${y} Z`, SOIL);
const water = (x, w, y = G) => `<ellipse cx="${x + w / 2}" cy="${y + 4}" rx="${w / 2}" ry="6" fill="#7dd3fc" stroke="#0284c7" stroke-width="1.6"/>`;
const lying = (x, y = G - 8, o = {}) => fig({ x, y, lean: -86, tilt: 4, mood: 'ouch', h1: { o: [-6, 8] }, h2: { o: [4, 8] }, f1: { o: [48, 2] }, f2: { o: [48, 4] }, foot: -80, ...o });
const tank = (x = 250, y = 34) => r(x, y, 34, 30, '#38bdf8', { rx: 5 });
const hose = (d, col = '#0284c7') => p(d, 'none', 6.5) + p(d, 'none', 3.8, col);
const floorEdge = (x, y = 110) => slab(0, y, x, 14) + r(24, y + 14, 14, 90, CONC);
const beam = (x, y, w, h = 14, rot = 0) => at(x, y, r(0, 0, w, h, '#b45309') + line([[2, h / 2], [w - 2, h / 2]], '#7c2d12', 2), { rot });
const sheet = (x, y, w, h, fill = '#f1f5f9', rot = 0) => r(x, y, w, h, fill, { rot });
const phone = (x, y) => r(x - 3.5, y - 7, 7, 13, '#111827', { rx: 2, sw: 1 });
const cup = (x, y) => p(`M${x - 5} ${y - 8} H${x + 5} L${x + 3} ${y + 5} H${x - 3} Z`, '#38bdf8', 1.5);
const tree = (x) => r(x - 4, 120, 8, 56, '#92743f') + cloud(x, 104, 2, '#4ade80', 1);

/** A sewer manhole cut open: street level at y = 92, the shaft between x = 156 and 226, the pipe at its bottom. */
const SHAFT = 92;
const shaft = () => r(-4, SHAFT, 470, 120, EARTH) + r(-6, 162, 480, 26, '#94a3b8') + r(146, SHAFT, 90, 104, CONC)
  + r(156, SHAFT - 1, 70, 97, '#e2e8f0', { sw: 0 }) + line([[156, SHAFT], [156, 188]], '#1f2937', 1.8) + line([[226, SHAFT], [226, 188]], '#1f2937', 1.8)
  + r(156, 186, 70, 10, '#8a9a5b', { sw: 0 }) + [106, 120, 134, 148, 162, 176].map((y) => line([[158, y], [170, y]], '#64748b', 3)).join('');
const collapsed = () => fig({ x: 186, y: 180, s: 0.6, lean: 34, tilt: 24, mood: 'ouch', h1: [214, 186], h2: [180, 186], f1: [218, 184], f2: [212, 186] });
const gas = () => cloud(208, 118, 0.7, '#84cc16', 0.7) + cloud(180, 138, 0.6, '#84cc16', 0.7);

export const SCENES = {
  // ── falls ─────────────────────────────────────────────────────────────
  edge_fall: {
    bad: () => slab(0, 110, 190, 14) + r(20, 124, 14, 76, CONC) + fig({ x: 226, y: 118, lean: 58, tilt: -20, mood: 'ouch', h1: [262, 84], h2: [240, 70], f1: [196, 100], f2: [204, 142] }) + arrow(278, 118, 278, 176),
    good: () => slab(0, 150, 230, 14) + r(20, 164, 14, 40, CONC) + fig({ x: 120, y: 96, h1: { o: [16, 22] }, h2: { o: [20, 26] }, gloves: '#fde68a', tool: hammer(138, 84, 60) }) + planks(150, 150, 46) + rail(60, 226, 150),
  },
  height_rail: {
    bad: () => scaf(70, 130, [104], { rails: false, top: 50 }) + ground() + fig({ x: 214, y: 82, lean: 62, tilt: -20, mood: 'ouch', helmet: null, h1: { o: [28, -10] }, h2: { o: [20, -22] }, f1: [186, 74], f2: [190, 104] }) + arrow(270, 100, 270, 166),
    good: () => scaf(80, 150, [112], { top: 60 }) + ground() + fig({ x: 150, y: 62, s: 0.92, h1: { o: [18, 16] } }) + sign(256, 132, 'ok'),
  },
  roof_back: {
    bad: () => slab(0, 116, 214, 84, '#d6d9df') + r(110, 106, 66, 10, '#1f2937', { rx: 5 }) + fig({ x: 200, y: 70, face: -1, lean: 30, h1: [172, 98], h2: [168, 102], f1: [206, 112], f2: [222, 114], mood: 'worry' }) + arrow(236, 118, 236, 172),
    good: () => slab(0, 136, 270, 64, '#d6d9df') + r(70, 126, 60, 10, '#1f2937', { rx: 5 }) + fig({ x: 170, y: 84, face: -1, lean: 24, h1: [136, 112], h2: [132, 120], gloves: GL }) + rail(214, 264, 136),
  },
  edge_roof: {
    bad: () => p('M0 200 L0 150 L190 78 L196 92 L196 200 Z', '#d08968') + fig({ x: 176, y: 32, lean: 12, h1: { o: [22, 14] }, h2: { o: [-20, 6] }, f1: [186, 78], f2: [164, 84], mood: 'worry', s: 0.92 }) + arrow(222, 90, 222, 168),
    good: () => p('M0 200 L0 160 L210 98 L216 110 L216 200 Z', '#d08968') + fig({ x: 140, y: 62, lean: 14, h1: { o: [22, 14] }, lan: [40, 134], f1: [150, 112], f2: [128, 118] }) + r(32, 132, 16, 14, '#64748b') + at(212, 104, tube([[0, 0], [0, -44]], YEL, 3) + tube([[-34, -34], [0, -43]], YEL, 3)),
  },
  fragile: {
    bad: () => p('M0 112 H120 M206 112 H460', 'none', 9) + p('M0 112 H120 M206 112 H460', 'none', 6, '#7dd3fc') + p('M120 112 l14 12 l-4 8 M206 112 l-12 14 l6 8', 'none', 3, '#0284c7') + fig({ x: 162, y: 130, lean: -8, mood: 'ouch', h1: [204, 78], h2: [130, 74] }) + arrow(236, 132, 236, 180),
    good: () => p('M0 142 H460', 'none', 9) + p('M0 142 H460', 'none', 6, '#7dd3fc') + r(40, 130, 230, 9, WOOD) + rail(60, 250, 130) + fig({ x: 150, y: 78, h1: { o: [14, 20] }, h2: { o: [-12, 24] }, lan: [40, 70] }) + tube([[40, 142], [40, 66]], STEEL, 4),
  },
  ladder_lean: {
    bad: () => ground() + wall(250, 70) + ladder(150, G, 226, 24) + fig({ x: 208, y: 86, lean: 40, mood: 'ouch', h1: [272, 56], h2: [226, 70], f1: [184, 118], f2: [176, 128] }) + arrow(150, 150, 118, 150),
    good: () => ground() + wall(250, 70) + ladder(206, G, 240, 24) + fig({ x: 206, y: 88, h1: [246, 52], h2: [226, 76], f1: [218, 128], f2: [214, 140] }),
  },
  ladder_elec: {
    bad: () => ground() + wall(262, 60) + ladder(180, G, 250, 20, '#cbd5e1') + fig({ x: 214, y: 84, lean: 26, mood: 'ouch', h1: [262, 46], h2: [240, 62], f1: [212, 126], f2: [204, 136] }) + bolt(276, 44, 1.3) + arrow(178, 160, 140, 160),
    good: () => scaf(120, 110, [128], { wheels: 'lock', top: 60, brace: false }) + ground() + r(216, 14, 80, 14, '#cbd5e1') + fig({ x: 178, y: 78, s: 0.92, h1: [206, 36], h2: [200, 44], glasses: true, gloves: '#dc2626' }),
  },
  sc_harness: {
    bad: () => scaf(60, 110, [120], { rails: false, top: 80 }) + ground() + fig({ x: 182, y: 74, lean: 36, tilt: -10, mood: 'ouch', h1: [214, 40], h2: [208, 62], f1: [168, 116], f2: [160, 116] }) + arrow(248, 90, 248, 164),
    good: () => scaf(60, 150, [124], { top: 110 }) + ground() + fig({ x: 150, y: 74, s: 0.94, lan: [62, 26], h1: [186, 58], h2: [182, 46], gloves: GL }) + tube([[186, 20], [186, 74]], STEEL, 3.4),
  },
  sc_anchor: {
    bad: () => ground() + wall(250, 70) + at(150, G, scaf(-50, 90, [-60, -108], { base: 0, top: 26, rails: false, brace: false }), { rot: -11 }) + arrow(120, 40, 78, 58) + burst(196, 170, 12) + fig({ x: 40, y: 122, face: 1, mood: 'ouch', h1: { o: [20, -22] }, h2: { o: [26, -16] }, lean: -14 }),
    good: () => ground() + wall(250, 70) + scaf(130, 96, [118, 66], { top: 32 }) + tube([[226, 66], [250, 66]], '#dc2626', 4) + tube([[226, 118], [250, 118]], '#dc2626', 4) + line([[226, G], [130, 118]], '#64748b', 3) + fig({ x: 74, h1: { o: [22, 6] }, h2: { o: [10, 30] } }) + paper(100, 88, { ok: true, s: 0.8 }),
  },
  sc_drop: {
    bad: () => scaf(30, 100, [92], { rails: false, top: 50 }) + ground() + fig({ x: 104, y: 44, s: 0.85, lean: 18, h1: { o: [30, 4] }, h2: { o: [20, 8] } }) + at(196, 88, tube([[-24, 0], [24, 0]], STEEL, 4), { rot: 40 }) + arrow(206, 104, 216, 122) + fig({ x: 226, y: 130, s: 0.86, helmet: null, mood: 'ouch', h1: { o: [10, -24] }, h2: { o: [-14, -22] } }) + burst(226, 74, 11),
    good: () => scaf(30, 110, [92], { top: 56 }) + ground() + fig({ x: 118, y: 46, s: 0.84, lean: 10, h1: [156, 32], h2: [148, 40] }) + line([[158, 32], [158, 128]], '#dc2626', 3) + tube([[142, 134], [176, 134]], STEEL, 4) + barrier(184, 76) + fig({ x: 290, y: 130, face: -1, s: 0.86 }),
  },
  sc_tag: {
    bad: () => ground() + scaf(120, 130, [110], { rails: false, top: 50, brace: false }) + r(150, 104, 36, 6, WOOD) + ladder(100, G, 122, 88) + fig({ x: 84, y: 112, h1: [112, 86], h2: [116, 96], f1: [104, 150], f2: [82, 166], mood: 'worry' }) + sign(270, 60, 'no', 1.4),
    good: () => ground() + scaf(150, 130, [110], { top: 50 }) + r(134, 118, 26, 32, '#dc2626') + `<circle cx="147" cy="131" r="8" fill="none" stroke="#fff" stroke-width="3"/>` + line([[141, 125], [153, 137]], '#fff', 3) + barrier(96, 52) + fig({ x: 62, h1: { o: [20, -10] } }) + stopHand(92, 66),
  },
  sc_mobile: {
    bad: () => ground() + scaf(150, 90, [92], { wheels: true, top: 46, rails: false }) + fig({ x: 194, y: 44, s: 0.85, lean: -16, mood: 'ouch', h1: { o: [26, -14] }, h2: { o: [-24, -10] } }) + fig({ x: 98, lean: 24, h1: [146, 98], h2: [146, 112] }) + arrow(252, 150, 292, 150),
    good: () => ground() + scaf(130, 100, [98], { wheels: 'lock', top: 56 }) + fig({ x: 178, y: 50, s: 0.85, h1: { o: [26, -4] }, glasses: true, gloves: GL }) + wall(262, 60) + tick(112, 168, 1) + tick(248, 168, 1),
  },
  bucket_stand: {
    bad: () => ground() + bucket(150, G, '#e5e7eb') + bucket(178, G, '#e5e7eb') + fig({ x: 168, y: 98, lean: 14, mood: 'ouch', h1: [206, 40], h2: [136, 60], f1: [178, 150], f2: [150, 150] }) + r(120, 18, 150, 8, '#cbd5e1') + arrow(214, 120, 240, 150),
    good: () => ground() + r(90, 128, 140, 8, WOOD) + line([[98, 136], [88, G]], STEEL, 5) + line([[222, 136], [232, G]], STEEL, 5) + line([[98, 136], [116, G]], STEEL, 5) + line([[222, 136], [204, G]], STEEL, 5) + fig({ x: 160, y: 80, s: 0.9, h1: [184, 26], h2: [176, 28], glasses: true }) + r(110, 12, 150, 8, '#cbd5e1') + rail(92, 128, 128),
  },
  window_fall: {
    bad: () => wall(0, 150, 0, 200) + r(150, 0, 14, 40, '#e2e5ea') + r(150, 130, 14, 70, '#e2e5ea') + fig({ x: 158, y: 104, lean: 62, mood: 'ouch', h1: [214, 76], h2: [206, 92], f1: [120, 134], f2: [112, 128] }) + sheet(204, 50, 8, 40, '#a5e3f7', 20) + arrow(248, 100, 248, 166),
    good: () => wall(0, 150, 0, 200) + r(150, 0, 14, 40, '#e2e5ea') + r(150, 142, 14, 58, '#e2e5ea') + fig({ x: 104, y: 96, lan: [40, 30], h1: [140, 76], h2: [138, 88], gloves: GL }) + r(0, 148, 150, 8, CONC) + sheet(150, 40, 8, 102, '#a5e3f7') + tube([[172, 142], [172, 84]], YEL, 3) + tube([[150, 90], [180, 90]], YEL, 3) + tube([[150, 114], [180, 114]], YEL, 3),
  },
  beam_harness: {
    bad: () => beam(0, 116, 230, 16) + r(40, 132, 16, 70, '#b45309') + fig({ x: 206, y: 66, lean: 24, mood: 'ouch', h1: { o: [28, -16] }, h2: { o: [-24, -12] }, f1: [212, 112], f2: [190, 112] }) + arrow(262, 86, 262, 160),
    good: () => beam(0, 130, 320, 16) + r(40, 146, 16, 60, '#b45309') + r(264, 146, 16, 60, '#b45309') + tube([[36, 130], [36, 60]], STEEL, 4) + tube([[288, 130], [288, 60]], STEEL, 4) + line([[36, 62], [288, 62]], '#dc2626', 3) + fig({ x: 160, y: 80, lan: [116, 62], h1: [192, 62], gloves: GL }),
  },
  borehole: {
    bad: () => p(`M0 126 H140 V200 H0 Z M196 126 H460 V200 H196 Z`, EARTH) + p('M140 126 V200 M196 126 V200', 'none', 2) + r(140, 126, 56, 80, '#3f2f22', { sw: 0 }) + fig({ x: 162, y: 112, lean: 34, mood: 'ouch', h1: [208, 92], h2: [196, 74] }) + arrow(224, 140, 224, 180, '#dc2626'),
    good: () => ground(140, EARTH) + `<ellipse cx="186" cy="146" rx="40" ry="8" fill="#64748b" stroke="#1f2937" stroke-width="2"/>` + line([[156, 146], [216, 146]], '#cbd5e1', 3) + barrier(120, 40, 158) + barrier(212, 40, 158) + sign(186, 92, 'warn', 1.1) + tube([[186, 106], [186, 140]], STEEL, 2.6) + fig({ x: 62, y: 86, h1: { o: [22, 6] } }),
  },
  trench_ladder: {
    bad: () => trench(130, 250, 76) + fig({ x: 122, y: 74, lean: 36, mood: 'ouch', h1: [162, 52], h2: [152, 68], f1: [130, 108], f2: [104, 116] }) + arrow(188, 90, 200, 150),
    good: () => trench(120, 236, 76, { shore: true }) + ladder(178, 192, 206, 72) + fig({ x: 176, y: 116, s: 0.9, h1: [206, 86], h2: [198, 98], f1: [196, 150], f2: [186, 162] }) + barrier(20, 80, 116),
  },
  hole_cover: {
    bad: () => p('M0 130 H120 V144 H0 Z M206 130 H460 V144 H206 Z', CONC) + r(60, 122, 70, 7, WOOD, { rot: -10 }) + fig({ x: 154, y: 124, mood: 'ouch', lean: -10, h1: [200, 92], h2: [118, 88] }) + arrow(236, 156, 236, 190),
    good: () => slab(0, 138, 440, 14) + r(150, 130, 90, 8, WOOD) + [158, 232].map((x) => c(x, 134, 2.2, '#374151', 0)).join('') + p('M176 130 l8 -8 M196 130 l8 -8 M216 130 l8 -8', 'none', 3, '#dc2626') + sign(196, 108, 'warn', 0.9) + fig({ x: 82, y: 84, h1: { o: [28, 8] } }) + tick(262, 126, 1.2),
  },
  wind_sheets: {
    bad: () => slab(0, 130, 230, 70, '#d08968') + wind(20, 60, 50) + sheet(196, 40, 62, 7, '#94a3b8', 24) + sheet(232, 88, 54, 7, '#94a3b8', -20) + fig({ x: 136, y: 80, lean: -14, mood: 'ouch', h1: { o: [28, -20] }, h2: { o: [24, -4] } }) + motion(180, 60, 1),
    good: () => ground() + r(170, 158, 110, 6, '#94a3b8') + r(170, 164, 110, 6, '#94a3b8') + r(170, 170, 110, 6, '#94a3b8') + line([[190, 176], [190, 152], [262, 152], [262, 176]], '#dc2626', 4) + wind(200, 50, 50) + fig({ x: 110, y: 124, gloves: GL, h1: { o: [22, 6] } }) + stopHand(148, 70) + tick(226, 132, 1.3),
  },
  // ── structures and falling objects ────────────────────────────────────
  fw_collapse: {
    bad: () => ground() + at(60, 96, r(0, 0, 210, 12, WOOD), { rot: 14 }) + prop(80, 104, G) + prop(150, 128, G, 24) + prop(214, 146, G, 48) + fig({ x: 168, y: 136, lean: 52, mood: 'ouch', h1: { o: [28, 10] }, h2: { o: [20, -10] } }) + burst(196, 124, 13) + p('M150 60 l10 18 l-6 6 l12 16', 'none', 3, '#dc2626'),
    good: () => ground() + r(110, 58, 196, 10, WOOD) + r(110, 46, 196, 12, CONC) + [130, 180, 230, 284].map((x) => prop(x, 68, G)).join('') + line([[130, 150], [180, 90]], '#64748b', 3) + line([[230, 150], [284, 90]], '#64748b', 3) + fig({ x: 66, h1: { o: [24, 6] } }) + paper(96, 90, { ok: true, s: 0.8 }),
  },
  fw_strip: {
    bad: () => ground() + r(130, 34, 180, 12, CONC) + r(150, 78, 90, 7, WOOD, { rot: 24 }) + arrow(210, 104, 210, 128) + fig({ x: 176, y: 128, helmet: null, mood: 'ouch', h1: { o: [14, -24] }, h2: { o: [-14, -24] } }) + nails(66, G, 60) + burst(200, 70, 10),
    good: () => ground() + r(130, 34, 180, 12, CONC) + [250, 296].map((x) => prop(x, 46, G)).join('') + fig({ x: 170, lean: 8, h1: [204, 78], h2: [200, 66], gloves: GL, glasses: true, tool: hammer(204, 80, 30) }) + planks(24, G, 74, 4) + barrier(100, 40),
  },
  panel_wind: {
    bad: () => ground() + r(150, 34, 12, 142, WOOD, { rot: 24 }) + wind(214, 60, 50) + fig({ x: 82, y: 126, lean: -28, mood: 'ouch', h1: { o: [28, -14] }, h2: { o: [24, -22] } }) + arrow(176, 28, 140, 36),
    good: () => ground() + r(190, 34, 12, 142, WOOD) + tube([[190, 74], [138, G]], STEEL, 4) + tube([[202, 74], [254, G]], STEEL, 4) + hook(196, 0, 32) + fig({ x: 82, h1: { o: [16, -20] }, h2: { o: [10, 28] } }) + tick(284, 50, 1.4),
  },
  fw_pour: {
    bad: () => ground() + r(90, 70, 200, 8, WOOD, { rot: 8 }) + p('M150 72 Q190 24 236 82 Z', CONC) + prop(112, 76, G) + prop(262, 100, G, 26) + fig({ x: 186, y: 132, s: 0.8, mood: 'ouch', h1: { o: [12, -26] }, h2: { o: [-12, -26] } }) + hose('M190 0 Q200 20 194 40', '#64748b'),
    good: () => ground() + r(70, 108, 230, 8, WOOD) + r(70, 98, 230, 10, CONC) + [90, 140, 190, 240, 288].map((x) => prop(x, 116, G)).join('') + fig({ x: 150, y: 46, s: 0.92, boots: '#111827', gloves: GL, glasses: true, h1: [182, 40], h2: [186, 30] }) + hose('M300 0 Q214 -8 186 34 L184 82', '#64748b') + p('M176 98 Q186 84 200 98 Z', CONC) + sign(28, 152, 'no', 1),
  },
  wall_collapse: {
    bad: () => ground() + blocks(176, G, 3, 11, { rot: -13 }) + fig({ x: 116, y: 126, lean: -18, mood: 'ouch', h1: { o: [26, -14] }, h2: { o: [20, -22] } }) + arrow(150, 34, 116, 48) + wind(250, 60, 40),
    good: () => ground() + blocks(190, G, 4, 7) + tube([[190, 110], [142, G]], WOOD, 5) + tube([[290, 110], [314, G]], WOOD, 5) + fig({ x: 92, h1: { o: [22, -14] }, gloves: GL }) + tube([[120, G], [120, 88]], '#0284c7', 2.5) + line([[112, 88], [128, 88]], '#0284c7', 3),
  },
  block_lift: {
    bad: () => ground() + fig({ x: 130, y: 118, lean: 78, tilt: -20, mood: 'ouch', h1: [176, 148], h2: [170, 150] }) + r(160, 150, 40, 26, '#b6bcc6') + burst(120, 104, 13) + blocks(230, G, 3, 6),
    good: () => ground() + fig({ x: 126, y: 142, lean: 14, h1: [156, 136], h2: [154, 126], f1: [140, 172], f2: [114, 172], gloves: GL }) + r(148, 118, 34, 26, '#b6bcc6') + at(238, G, r(-34, -30, 60, 8, '#dc2626') + tube([[-34, -30], [-52, -58]], '#dc2626', 4) + c(20, -9, 9, '#374151') + c(-20, -9, 9, '#374151')) + blocks(206, 146, 2, 2),
  },
  drop_tools: {
    bad: () => beam(0, 70, 240, 14) + ground() + fig({ x: 130, y: 24, s: 0.8, lean: 20, h1: { o: [26, 10] } }) + hammer(190, 116, 150) + c(206, 98, 4, '#94a3b8') + arrow(222, 96, 222, 122) + fig({ x: 206, y: 134, s: 0.8, helmet: null, mood: 'ouch', h1: { o: [10, -26] }, h2: { o: [-10, -26] } }),
    good: () => beam(0, 82, 220, 14) + ground() + fig({ x: 120, y: 34, s: 0.84, h1: [150, 26], tool: hammer(152, 30, 70), lan: [70, 20] }) + p('M150 28 Q140 52 128 40', 'none', 2.6, '#dc2626') + r(104, 36, 12, 16, '#92400e') + tube([[70, 82], [70, 16]], STEEL, 3) + barrier(60, 200, G),
  },
  beam_release: {
    bad: () => ground() + r(40, 60, 14, 116, '#b45309') + beam(50, 50, 170, 14, 16) + hook(180, 0, 40) + arrow(214, 112, 214, 150) + fig({ x: 236, y: 132, lean: -24, mood: 'ouch', face: -1, h1: { o: [22, -20] }, h2: { o: [26, -8] }, s: 0.86 }) + burst(56, 58, 12),
    good: () => ground() + r(110, 60, 14, 116, '#b45309') + r(286, 60, 14, 116, '#b45309') + beam(104, 50, 202, 14) + load(205, 50, 110, '', { up: 26 }) + [114, 121, 290, 297].map((x) => c(x, 57, 2.6, '#e5e7eb', 1)).join('') + fig({ x: 54, h1: { o: [14, -28] } }) + tick(130, 34, 1.2) + tick(286, 34, 1.2),
  },
  glass_drop: {
    bad: () => scaf(20, 100, [90], { rails: false, top: 44 }) + ground() + fig({ x: 92, y: 42, s: 0.85, lean: 20, mood: 'worry', h1: { o: [28, -4] } }) + sheet(166, 78, 34, 44, '#a5e3f7', 28) + arrow(196, 126, 200, 150) + fig({ x: 246, y: 130, s: 0.86, helmet: null, face: -1, mood: 'ouch', h1: { o: [20, -24] } }),
    good: () => scaf(20, 110, [90], { top: 52 }) + ground() + load(214, 58, 60, sheet(-30, 0, 60, 50, '#a5e3f7')) + fig({ x: 104, y: 44, s: 0.85, h1: { o: [26, -4] } }) + barrier(158, 116) ,
  },
  cut_block: {
    bad: () => slab(0, 90, 170, 16) + r(178, 96, 46, 24, CONC, { rot: 18 }) + fig({ x: 124, y: 48, s: 0.86, lean: 28, h1: [150, 60], h2: [156, 56], tool: grinder(144, 58, { rot: 20 }) }) + arrow(204, 128, 204, 148) + fig({ x: 212, y: 146, s: 0.6, helmet: null, mood: 'ouch', h1: { o: [8, -26] }, h2: { o: [-8, -26] } }) + ground(),
    good: () => slab(0, 90, 240, 16) + ground() + prop(196, 106, G) + prop(228, 106, G) + fig({ x: 134, y: 48, s: 0.86, lean: 28, ...PPE, h1: [160, 60], h2: [166, 56], tool: grinder(154, 58, { rot: 20 }) }) + barrier(24, 80) + barrier(250, 60) + drops(196, 74, 4),
  },
  demo_order: {
    bad: () => ground() + p('M150 176 V70 L176 84 L198 40 L230 74 L262 60 V176 Z', '#d6a08a') + p('M184 96 l14 20 l-10 14 l16 24', 'none', 3) + r(100, 56, 34, 20, '#d6a08a', { rot: 24 }) + r(134, 100, 26, 18, '#d6a08a', { rot: -20 }) + fig({ x: 96, y: 130, lean: -14, mood: 'ouch', h1: { o: [20, -26] }, h2: { o: [8, -30] } }) + hammer(66, 170, 90),
    good: () => ground() + p('M190 176 V60 H290 V176 Z', '#d6a08a') + r(206, 76, 22, 26, '#94a3b8') + r(250, 76, 22, 26, '#94a3b8') + excavator(92, G, { arm: [[40, -66], [80, -74]], bucketRot: -90 }) + barrier(4, 40) + p('M190 60 l10 -8 l12 8 l10 -10 l14 10 l12 -8 l12 8 l14 -8 l16 8', '#d6a08a') + paper(292, 30, { ok: true }),
  },
  glass_rack: {
    bad: () => ground() + wall(270, 50) + sheet(222, 90, 6, 86, '#a5e3f7', 26) + p('M150 150 l16 -10 l6 14 l14 -8 l-4 18 l-28 4 Z', '#a5e3f7') + fig({ x: 124, y: 124, lean: 40, mood: 'ouch', h1: [164, 144], h2: [158, 138] }) + p('M166 150 q6 8 0 12 q-6 -4 0 -12', '#dc2626', 1),
    good: () => ground() + p('M200 176 L226 66 L252 176 Z', 'none', 5, '#92743f') + sheet(214, 72, 6, 98, '#a5e3f7', 12) + sheet(206, 74, 6, 98, '#a5e3f7', 12) + line([[196, 130], [256, 130]], '#dc2626', 4) + fig({ x: 140, gloves: '#16a34a', shirt: '#16a34a', glasses: true, h1: { o: [28, 6] }, h2: { o: [30, 16] } }),
  },
  // ── plant and vehicles ────────────────────────────────────────────────
  swing: {
    bad: () => ground(G, EARTH) + excavator(120, G, { arm: [[50, -44], [100, -8]] }) + fig({ x: 262, y: 124, face: 1, lean: 10, mood: 'ouch', helmet: null, vest: null, s: 0.9 }) + burst(246, 116, 16),
    good: () => ground(G, EARTH) + excavator(98, G, { arm: [[42, -48], [74, -8]] }) + barrier(212, 38) + fig({ x: 280, y: 128, face: -1, s: 0.88, h1: { o: [14, -16] } }),
  },
  walkway: {
    bad: () => ground(G, EARTH) + truck(120, G, { flip: true, person: true }) + fig({ x: 246, y: 124, face: 1, helmet: null, vest: null, mood: 'ok', h1: { o: [14, -10] } }) + phone(262, 74) + arrow(188, 60, 224, 60) + burst(214, 130, 14),
    good: () => ground(G, EARTH) + truck(90, G, { flip: true }) + `<rect x="196" y="178" width="124" height="22" fill="#86efac"/>` + barrier(168, 50) + fig({ x: 262, y: 124, f1: { o: [16, 48] }, f2: { o: [-16, 48] }, h1: { o: [14, 28] } }) + sign(300, 44, 'ok', 1.1),
  },
  reverse_blind: {
    bad: () => ground(G, EARTH) + excavator(200, G, { arm: [[40, -50], [74, -20]] }) + arrow(150, 60, 112, 60) + fig({ x: 116, y: 142, face: -1, lean: 30, vest: null, helmet: null, h1: { o: [20, 26] }, h2: { o: [24, 24] }, f1: { o: [10, 30] }, f2: { o: [-12, 30] } }) + burst(148, 140, 14),
    good: () => ground(G, EARTH) + excavator(214, G, { arm: [[40, -50], [74, -20]] }) + arrow(160, 60, 126, 60, '#16a34a') + fig({ x: 68, h1: { o: [16, -30] }, h2: { o: [-14, -30] } }) + line([[92, 70], [184, 84]], '#16a34a', 2.4),
  },
  rollover: {
    bad: () => p('M0 200 V120 L190 140 L250 200 Z', EARTH) + at(196, 146, excavator(0, 0, { arm: [[44, -40], [80, -6]] }), { rot: 34 }) + arrow(236, 40, 276, 78) + p('M150 138 l6 14 l-8 8', 'none', 3, '#dc2626'),
    good: () => p('M0 200 V150 H226 V200 Z', EARTH) + p('M226 200 V150', 'none', 2) + excavator(100, 150, { arm: [[44, -44], [78, -8]] }) + r(222, 34, 84, 92, '#bae6fd', { rx: 6 }) + p('M238 126 Q238 92 262 92 Q288 92 290 126 Z', '#f97316') + at(262, 74, E.head({ skin: '#d9a066' }), { s: 1.3 }) + line([[246, 96], [286, 124]], '#111827', 6),
  },
  bucket_down: {
    bad: () => ground(G, EARTH) + excavator(90, G, { person: false, arm: [[56, -96], [120, -92]] }) + fig({ x: 232, y: 128, s: 0.9, mood: 'worry', h1: { o: [18, 10] } }) + arrow(270, 70, 270, 112),
    good: () => ground(G, EARTH) + excavator(110, G, { person: false, arm: [[50, -46], [86, 12]] }) + fig({ x: 264, y: 124, h1: { o: [18, -8] } }) + at(288, 78, c(0, 0, 6, YEL) + line([[0, 6], [0, 20]], '#1f2937', 3) + line([[0, 14], [6, 14]], '#1f2937', 3)),
  },
  power_excavator: {
    bad: () => ground(G, EARTH) + powerline(28) + excavator(100, G, { arm: [[50, -90], [98, -108]] }) + bolt(220, 44, 1.6) + bolt(238, 60, 1) + burst(222, 40, 12),
    good: () => ground(G, EARTH) + powerline(20) + excavator(84, G, { arm: [[40, -40], [74, -4]] }) + arrow(214, 44, 214, 112, '#16a34a', 3.6) + arrow(214, 112, 214, 44, '#16a34a', 3.6) + fig({ x: 272, y: 128, s: 0.88, face: -1, h1: { o: [10, -30] } }),
  },
  truck_reverse: {
    bad: () => ground(G, EARTH) + truck(226, G) + arrow(204, 74, 160, 74) + fig({ x: 128, y: 124, face: -1, vest: null, h1: { o: [14, 22] }, mood: 'ok' }) + burst(150, 138, 13),
    good: () => ground(G, EARTH) + truck(236, G) + arrow(182, 70, 146, 70, '#16a34a') + fig({ x: 84, h1: { o: [16, -30] }, h2: { o: [-14, -30] } }) + cone(142) ,
  },
  truck_tip: {
    bad: () => p('M0 200 V150 L320 188 V200 Z', EARTH) + at(170, 172, truck(0, 0, { tip: 44 }), { rot: 14 }) + arrow(150, 40, 200, 34) + p('M96 150 q-20 10 -34 12', 'none', 4, SOIL),
    good: () => ground(G, EARTH) + truck(196, G, { tip: 38 }) + soil(66, G, 74, 26) + barrier(4, 44) + tick(290, 60, 1.4),
  },
  truck_climb: {
    bad: () => ground() + truck(130, G) + fig({ x: 236, y: 98, lean: 38, mood: 'ouch', h1: { o: [28, 4] }, h2: { o: [24, -16] }, f1: { o: [-14, 46] }, f2: { o: [-28, 38] } }) + arrow(276, 110, 276, 160) + r(76, 92, 40, 24, WOOD, { rot: 16 }),
    good: () => ground() + truck(118, G, { load: r(8, -58, 34, 26, WOOD) + r(44, -58, 34, 26, WOOD) + line([[-2, -32], [12, -60], [74, -60], [86, -32]], '#dc2626', 3) }) + tube([[184, 118], [184, 160]], STEEL, 3) + r(176, 156, 18, 5, STEEL) + fig({ x: 212, y: 104, face: -1, h1: [186, 78], h2: [184, 96], f1: [192, 150], f2: [216, 158] }),
  },
  truck_power: {
    bad: () => ground(G, EARTH) + powerline(34) + truck(180, G, { tip: 52 }) + bolt(140, 46, 1.7) + burst(142, 46, 12),
    good: () => ground(G, EARTH) + powerline(34, 180, 320) + pylon(188, 26) + truck(92, G, { tip: 36 }) + sign(262, 104, 'bolt', 1.3) + barrier(236, 56),
  },
  roller_between: {
    bad: () => ground(G, '#4b5563') + roller(70, G, { flip: true }) + truck(262, G) + fig({ x: 146, y: 126, mood: 'ouch', s: 0.92, h1: { o: [24, -18] }, h2: { o: [-22, -18] } }) + arrow(96, 34, 126, 34) + arrow(206, 34, 174, 34),
    good: () => ground(G, '#4b5563') + roller(230, G) + arrow(200, 34, 164, 34, '#16a34a') + barrier(92, 60) + fig({ x: 54, h1: { o: [14, -30] } }),
  },
  roller_back: {
    bad: () => ground(G, EARTH) + roller(232, G) + arrow(190, 40, 150, 40) + fig({ x: 140, y: 146, face: -1, lean: 34, h1: { o: [14, 34] }, h2: { o: [20, 30] }, f1: { o: [8, 26] }, f2: { o: [-14, 26] } }) + [96, 74].map((x) => r(x, 170, 20, 6, '#b6bcc6')).join('') + burst(176, 150, 12),
    good: () => ground(G, EARTH) + roller(238, G) + fig({ x: 84, h1: { o: [18, -26] } }) + line([[112, 68], [212, 78]], '#16a34a', 2.4) + cone(150) + r(20, 170, 20, 6, '#b6bcc6') + r(42, 170, 20, 6, '#b6bcc6'),
  },
  road_cone: {
    bad: () => ground(G, '#4b5563') + line([[0, 188], [60, 188]], '#fff', 4) + line([[110, 188], [190, 188]], '#fff', 4) + truck(92, G) + fig({ x: 226, y: 126, face: 1, lean: 40, vest: null, helmet: null, h1: { o: [22, 26] }, h2: { o: [26, 22] } }) + burst(184, 128, 15),
    good: () => ground(G, '#4b5563') + truck(70, G, { s: 0.86 }) + [156, 184].map((x) => cone(x)).join('') + barrier(202, 44) + fig({ x: 274, face: -1, h1: { o: [14, 26] } }) + post(174, 70, 'warn', 1.1),
  },
  asphalt_road: {
    bad: () => ground(G, '#4b5563') + sun(282, 40) + truck(80, G) + fig({ x: 216, y: 126, lean: 20, mood: 'ouch', helmet: null, h1: { o: [4, -18] } }) + drops(230, 64, 4) + burst(170, 138, 12),
    good: () => ground(G, '#4b5563') + r(150, 40, 150, 8, '#fef3c7') + tube([[156, 48], [156, G]], STEEL, 3) + tube([[294, 48], [294, G]], STEEL, 3) + fig({ x: 226, h1: { o: [16, -12] } }) + cup(246, 72) + cone(62) + cone(102) + barrier(110, 40) + sun(26 + 40, 58, 11),
  },
  signal_truck: {
    bad: () => ground(G, EARTH) + truck(80, G) + fig({ x: 182, y: 124, face: 1, h1: { o: [20, -14] }, mood: 'ok' }) + burst(156, 130, 13) + excavator(264, G, { flip: true, s: 0.7, arm: [[40, -44], [66, -10]] }),
    good: () => ground(G, EARTH) + truck(94, G) + fig({ x: 256, y: 124, face: -1, h1: { o: [10, -32] }, h2: { o: [-12, -30] } }) + line([[142, 70], [232, 68]], '#16a34a', 2.4) + cone(204),
  },
  night: {
    bad: () => `<rect width="320" height="200" fill="#1e293b"/>` + c(280, 36, 13, '#fef3c7', 0) + ground(G, '#334155') + truck(90, G) + p('M156 132 L250 104 V176 H156 Z', 'rgba(254,240,138,.35)', 0) + fig({ x: 270, vest: null, shirt: '#334155', pants: '#1f2937', helmet: null, mood: 'worry' }),
    good: () => `<rect width="320" height="200" fill="#1e293b"/>` + c(280, 36, 13, '#fef3c7', 0) + ground(G, '#475569') + truck(70, G, { s: 0.9 }) + tube([[176, G], [176, 40]], STEEL, 4) + r(164, 30, 26, 12, '#fde047') + p('M166 42 L120 176 H280 L188 42 Z', 'rgba(254,240,138,.4)', 0) + fig({ x: 236, face: -1, vest: '#bef264', h1: [212, 74], h2: { o: [10, 30] } }) + tube([[212, 74], [204, 50]], '#dc2626', 5) + cone(150),
  },
  car_barrier: {
    bad: () => ground(G, '#4b5563') + truck(120, G) + at(196, 150, r(-24, -8, 48, 9, '#fff') + p('M-14 1 l6 -9 h8 l-6 9 Z', '#dc2626', 0), { rot: 40 }) + cone(214, 120, 0.9) + fig({ x: 264, y: 126, lean: 24, mood: 'ouch', h1: { o: [28, -4] }, f1: { o: [18, 44] }, f2: { o: [-20, 40] } }) + burst(186, 140, 13),
    good: () => ground(G, '#4b5563') + post(40, 66, 'warn', 1.2) + cone(76) + cone(104) + barrier(122, 60) + r(190, 146, 48, 30, '#cbd5e1') + p('M190 146 l8 -8 h32 l8 8', '#cbd5e1') + fig({ x: 280, y: 126, face: -1, h1: { o: [16, 10] } }) + paper(262, 90, { ok: true, s: 0.7 }),
  },
  plate: {
    bad: () => ground(G, EARTH) + at(190, G, r(-30, -8, 60, 8, '#475569') + r(-16, -30, 34, 22, YEL) + tube([[-16, -26], [-46, -66]], '#374151', 3.4)) + fig({ x: 116, lean: 12, h1: [144, 112], h2: { o: [-8, 32] }, f1: [164, 172], f2: [104, 172], mood: 'ouch' }) + waves(228, 160, 1) + burst(168, 160, 11),
    good: () => ground(G, EARTH) + at(204, G, r(-30, -8, 60, 8, '#475569') + r(-16, -30, 34, 22, YEL) + tube([[-16, -26], [-56, -66]], '#374151', 3.4)) + fig({ x: 108, lean: 14, ears: true, gloves: GL, h1: [148, 110], h2: [146, 106] }) + fig({ x: 284, y: 126, face: -1, s: 0.92, ears: true }),
  },
  rig_tilt: {
    bad: () => p('M0 200 V150 L200 168 L320 200 Z', EARTH) + at(170, 164, r(-44, -15, 88, 15, '#374151', { rx: 7 }) + r(-36, -46, 56, 31, YEL) + tube([[30, -14], [30, -128]], '#64748b', 9), { rot: 20 }) + arrow(250, 34, 284, 62),
    good: () => ground(G, EARTH) + r(80, 168, 170, 8, '#94a3b8') + at(160, 168, r(-44, -15, 88, 15, '#374151', { rx: 7 }) + r(-36, -46, 56, 31, YEL) + tube([[34, -14], [34, -138]], '#64748b', 9) + tube([[34, 6], [34, -20]], '#94a3b8', 5)) + fig({ x: 44, h1: { o: [20, -4] } }) + tick(278, 60, 1.4),
  },
  auger: {
    bad: () => ground(G, EARTH) + tube([[196, 0], [196, G]], '#64748b', 7) + [30, 54, 78, 102, 126, 150].map((y) => p(`M176 ${y + 8} Q196 ${y + 16} 216 ${y} `, 'none', 6, '#475569')).join('') + fig({ x: 138, lean: 16, mood: 'ouch', h1: [182, 104], h2: [178, 92] }) + p('M146 74 Q166 66 182 92', 'none', 4, '#dc2626') + burst(184, 102, 13) + p('M224 56 q12 14 0 28 m0 0 l-3 -10 m3 10 l9 -4', 'none', 3.4, '#dc2626'),
    good: () => ground(G, EARTH) + tube([[236, 0], [236, G]], '#64748b', 7) + [30, 54, 78, 102, 126, 150].map((y) => p(`M216 ${y + 8} Q236 ${y + 16} 256 ${y} `, 'none', 6, '#475569')).join('') + barrier(150, 52) + fig({ x: 82, ears: true, glasses: true, gloves: GL, h1: { o: [20, -10] } }) + stopHand(118, 60),
  },
  // ── lifting ───────────────────────────────────────────────────────────
  load_over: {
    bad: () => ground() + load(190, 58, 80, r(-40, 0, 80, 26, '#94a3b8'), { rot: 8 }) + fig({ x: 192, y: 130, s: 0.86, helmet: null, mood: 'worry', h1: { o: [14, 26] } }) + arrow(250, 70, 250, 120),
    good: () => ground() + load(220, 62, 80, r(-40, 0, 80, 26, '#94a3b8')) + p('M188 90 Q150 120 112 96', 'none', 2.6, '#dc2626') + fig({ x: 82, h1: [114, 96], h2: [104, 104], gloves: GL }) + barrier(168, 100),
  },
  overload: {
    bad: () => ground(G, EARTH) + mobileCrane(110, G, { rot: 16, legs: false, len: 130, ang: 40 }) + load(256, 116, 60, r(-30, 0, 60, 36, '#64748b'), { top: 100 }) + arrow(120, 40, 160, 34) + burst(256, 158, 13),
    good: () => ground(G, EARTH) + mobileCrane(110, G, { len: 128, ang: 62 }) + load(164, 84, 40, r(-20, 0, 40, 24, '#94a3b8'), { top: 30 }) + paper(262, 84, { ok: true, s: 1.9 }),
  },
  crane_people: {
    bad: () => ground() + load(150, 48, 80, r(-40, 0, 80, 24, '#94a3b8')) + arrow(204, 60, 244, 60) + fig({ x: 130, y: 132, s: 0.82, face: -1 }) + fig({ x: 186, y: 132, s: 0.82, shirt: '#16a34a' }),
    good: () => ground() + load(224, 52, 80, r(-40, 0, 80, 24, '#94a3b8')) + barrier(170, 110) + fig({ x: 92, h1: { o: [26, -26] }, h2: { o: [8, 32] }, vest: '#bef264' }) + stopHand(124, 48) + fig({ x: 40, y: 130, s: 0.82 }),
  },
  crane_power: {
    bad: () => ground(G, EARTH) + powerline(40) + mobileCrane(96, G, { len: 156, ang: 50 }) + bolt(186, 40, 1.7) + wind(236, 86, 40),
    good: () => ground(G, EARTH) + powerline(20, 220, 320) + pylon(232, 14) + mobileCrane(90, G, { len: 84, ang: 66 }) + arrow(150, 64, 218, 64, '#16a34a', 3.6) + arrow(218, 64, 150, 64, '#16a34a', 3.6) + sign(276, 128, 'bolt', 1.3) + tube([[276, 144], [276, G]], STEEL, 3),
  },
  outriggers: {
    bad: () => p('M0 200 V160 H214 V200 Z', EARTH) + p('M214 200 V160', 'none', 2) + at(150, 164, mobileCrane(0, 0, { pads: false, len: 118, ang: 48 }), { rot: 13 }) + arrow(236, 34, 272, 60) + burst(214, 172, 12),
    good: () => ground(G, EARTH) + mobileCrane(140, G, { len: 118, ang: 64 }) + tick(62, 160, 1.2) + tick(222, 160, 1.2) + barrier(264, 46),
  },
  sling_bad: {
    bad: () => ground() + hook(180, 0, 54) + line([[180, 54], [134, 96]], '#111827', 3) + line([[180, 54], [206, 74]], '#111827', 3) + line([[216, 84], [224, 92]], '#111827', 3) + r(130, 100, 100, 26, WOOD, { rot: 18 }) + burst(212, 78, 12) + fig({ x: 74, mood: 'ouch', lean: -12, h1: { o: [22, -22] } }),
    good: () => ground() + load(206, 84, 100, r(-50, 0, 100, 26, WOOD)) + r(222, 52, 16, 14, '#fff') + tick(230, 59, 0.6) + fig({ x: 92, h1: { o: [28, 2] }, h2: { o: [24, 12] }, gloves: GL }),
  },
  crush_wall: {
    bad: () => ground() + wall(262, 58) + load(186, 66, 60, r(-32, 0, 64, 58, '#94a3b8')) + arrow(130, 94, 152, 94) + fig({ x: 238, y: 126, s: 0.92, face: -1, mood: 'ouch', h1: [222, 84], h2: [222, 100] }) + burst(222, 92, 11),
    good: () => ground() + wall(262, 58) + load(204, 76, 60, r(-32, 0, 64, 58, '#94a3b8')) + fig({ x: 70, h1: [104, 96], h2: [96, 104], gloves: GL }) + p('M104 96 Q140 120 172 128', 'none', 2.6, '#dc2626'),
  },
  signal_one: {
    bad: () => ground() + load(170, 34, 50, r(-25, 0, 50, 20, '#94a3b8')) + fig({ x: 70, h1: { o: [16, -30] } }) + fig({ x: 250, face: -1, shirt: '#16a34a', h1: { o: [30, 12] } }) + p('M166 78 q0 -12 10 -12 q12 0 10 10 q-2 6 -8 9 v6', 'none', 5, '#dc2626') + c(178, 102, 3.4, '#dc2626', 0),
    good: () => ground() + load(238, 44, 60, r(-30, 0, 60, 22, '#94a3b8')) + fig({ x: 110, vest: '#bef264', h1: { o: [18, -30] }, h2: { o: [-20, 2] }, gloves: GL }) + sign(48, 100, 'ok', 1.4),
  },
  sling_hand: {
    bad: () => ground() + load(204, 90, 80, r(-40, 0, 80, 40, '#94a3b8'), { up: 34 }) + fig({ x: 122, lean: 10, mood: 'ouch', h1: [166, 90], h2: [160, 102] }) + burst(168, 90, 13) + arrow(260, 80, 260, 46),
    good: () => ground() + load(224, 90, 80, r(-40, 0, 80, 40, '#94a3b8'), { up: 34 }) + fig({ x: 72, h1: [106, 98], h2: [98, 108], gloves: GL }) + p('M106 98 Q150 140 186 126', 'none', 2.6, '#dc2626'),
  },
  rebar_load: {
    bad: () => ground() + hook(178, 0, 44) + line([[178, 44], [186, 74]], '#111827', 3) + at(180, 78, [0, 5, 10].map((q) => tube([[-70, q], [70, q]], '#92400e', 2.4)).join(''), { rot: 24 }) + fig({ x: 208, y: 134, s: 0.78, helmet: null, mood: 'ouch', h1: { o: [10, -26] } }) + arrow(262, 128, 262, 160),
    good: () => ground() + load(208, 74, 110, [0, 5, 10].map((q) => tube([[-70, q], [70, q]], '#92400e', 2.4)).join('') + r(-44, -3, 7, 18, '#111827') + r(38, -3, 7, 18, '#111827')) + fig({ x: 70, h1: [104, 96], h2: [96, 106], gloves: GL }) + p('M104 96 Q122 104 138 88', 'none', 2.6, '#dc2626'),
  },
  cage_lift: {
    bad: () => ground(G, EARTH) + at(188, 60, r(-14, -44, 28, 116, 'none') + [-28, -10, 8, 26, 44].map((q) => line([[-14, q], [14, q]], '#92400e', 3)).join('') + line([[-5, -44], [-5, 72]], '#92400e', 3) + line([[5, -44], [5, 72]], '#92400e', 3), { rot: 22 }) + hook(204, 0, 24) + fig({ x: 146, y: 132, s: 0.84, mood: 'ouch', lean: -18, h1: { o: [20, -22] } }) + arrow(222, 120, 196, 150),
    good: () => ground(G, EARTH) + at(224, 78, r(-14, -44, 28, 106, 'none') + [-28, -10, 8, 26, 44].map((q) => line([[-14, q], [14, q]], '#92400e', 3)).join('') + line([[-5, -44], [-5, 62]], '#92400e', 3) + line([[5, -44], [5, 62]], '#92400e', 3)) + hook(224, 0, 36) + fig({ x: 74, h1: [108, 96], h2: [100, 106], gloves: GL }) + p('M108 96 Q160 140 210 128', 'none', 2.6, '#dc2626') + barrier(136, 48),
  },
  board_two: {
    bad: () => ground() + fig({ x: 140, y: 122, lean: -20, mood: 'ouch', h1: [172, 84], h2: [164, 74] }) + sheet(160, 20, 9, 110, '#f1f5f9', 18) + burst(128, 118, 12),
    good: () => ground() + sheet(104, 74, 112, 44, '#f1f5f9') + fig({ x: 84, h1: [112, 104], h2: [108, 94], gloves: GL }) + fig({ x: 236, face: -1, h1: [208, 104], h2: [212, 94], gloves: GL, shirt: '#16a34a' }),
  },
  glass_vac: {
    bad: () => ground() + sheet(150, 44, 90, 74, '#a5e3f7', 6) + fig({ x: 138, y: 124, lean: -14, mood: 'ouch', h1: [168, 104], h2: [160, 74] }) + wind(250, 60, 30) + burst(122, 116, 11),
    good: () => ground() + load(204, 54, 60, sheet(-46, 6, 92, 74, '#a5e3f7') + r(-26, 0, 52, 7, '#dc2626') + c(-18, 24, 8, '#374151') + c(18, 24, 8, '#374151')) + fig({ x: 118, h1: [156, 96], h2: [156, 78], gloves: '#16a34a', glasses: true }),
  },
  kerb_lift: {
    bad: () => ground(G, EARTH) + fig({ x: 140, y: 120, lean: 76, tilt: -16, mood: 'ouch', h1: [184, 152], h2: [172, 152] }) + r(150, 154, 70, 18, '#b6bcc6') + burst(130, 106, 12) + burst(176, 166, 9),
    good: () => ground(G, EARTH) + r(110, 150, 90, 16, '#b6bcc6') + line([[124, 150], [116, 112]], '#374151', 4) + line([[186, 150], [194, 112]], '#374151', 4) + r(118, 142, 74, 6, '#dc2626') + fig({ x: 86, gloves: GL, h1: [116, 112], h2: [112, 108] }) + fig({ x: 224, face: -1, gloves: GL, shirt: '#16a34a', h1: [194, 112], h2: [198, 108] }),
  },
  overhead: {
    bad: () => ground() + r(90, 12, 200, 10, '#e5e7eb') + fig({ x: 150, y: 122, lean: -14, tilt: -16, mood: 'ouch', h1: [172, 50], h2: [160, 48] }) + burst(142, 88, 12) + bag(216, G, 36) + bag(218, 161, 36),
    good: () => ground() + r(110, 26, 200, 10, '#e5e7eb') + r(140, 144, 120, 7, WOOD) + line([[150, 151], [144, G]], STEEL, 5) + line([[250, 151], [256, G]], STEEL, 5) + fig({ x: 196, y: 96, s: 0.9, glasses: true, gloves: GL, h1: [224, 56], h2: [220, 60] }) + at(66, G, tube([[-20, -56], [-12, -4]], '#2563eb', 4) + r(-12, -6, 40, 5, '#2563eb') + c(-8, -3, 7, '#374151')) + bag(62, 168, 34),
  },
  // ── excavation, services, confined space ──────────────────────────────
  trench_collapse: {
    bad: () => trench(110, 210, 76) + fig({ x: 160, y: 140, lean: 24, mood: 'ouch', h1: [186, 90], h2: [140, 86] }) + p('M210 116 Q176 124 170 150 Q160 180 150 192 H210 Z', '#a9825a') + p('M110 150 Q130 160 134 192 H110 Z', '#a9825a') + arrow(222, 96, 196, 128),
    good: () => trench(104, 216, 76, { shore: true }) + ladder(196, 192, 214, 88) + fig({ x: 146, y: 138, h1: { o: [18, 14] } }) + p('M20 116 Q40 92 66 116 Z', '#a9825a') + barrier(238, 60, 116),
  },
  trench_box: {
    bad: () => trench(110, 210, 76) + extpipe(176, 178, 14) + fig({ x: 140, y: 140, lean: 20, mood: 'ouch', h1: [170, 104], h2: { o: [10, -26] } }) + p('M110 116 Q132 130 130 192 H110 Z', SOIL) + arrow(84, 96, 116, 124),
    good: () => trench(88, 232, 76) + r(94, 100, 8, 92, STEEL) + r(218, 100, 8, 92, STEEL) + tube([[102, 112], [218, 112]], STEEL, 5) + extpipe(136, 178, 14) + fig({ x: 170, y: 140, face: -1, h1: { o: [18, 22] } }) + ladder(196, 192, 210, 78),
  },
  pipe_under: {
    bad: () => trench(96, 224, 76) + load(160, 74, 50, extpipe(0, 14, 17)) + fig({ x: 160, y: 154, s: 0.74, mood: 'ouch', h1: { o: [12, -24] }, h2: { o: [-12, -24] } }) + arrow(204, 82, 204, 120),
    good: () => trench(140, 250, 76, { shore: true }) + load(194, 84, 50, extpipe(0, 14, 17)) + fig({ x: 66, y: 62, h1: { o: [22, -16] }, gloves: GL }) + stopHand(104, 34),
  },
  pipe_roll: {
    bad: () => ground(G, EARTH) + [[218, 160], [250, 160], [282, 160], [234, 132], [266, 132]].map(([a, b]) => extpipe(a, b, 16)).join('') + extpipe(182, 158, 16) + arrow(182, 128, 150, 140) + fig({ x: 128, mood: 'ouch', lean: -20, h1: { o: [24, -10] }, h2: { o: [18, -20] } }),
    good: () => ground(G, EARTH) + [[178, 160], [210, 160], [242, 160], [194, 132], [226, 132]].map(([a, b]) => extpipe(a, b, 16)).join('') + p(`M142 176 h20 v-14 Z`, WOOD) + p('M278 176 h-20 v-14 Z', WOOD) + line([[158, 150], [194, 114], [226, 114], [262, 150]], '#dc2626', 3) + fig({ x: 82, h1: { o: [20, 4] } }),
  },
  dig_cable: {
    bad: () => p('M0 200 V112 H96 L130 150 L200 150 L226 112 H460 V200 Z', EARTH) + cable('M0 160 H150', false) + cable('M182 160 H460', false) + excavator(70, 112, { s: 0.82, arm: [[70, -42], [118, 36]] }) + bolt(166, 146, 1.6) + burst(166, 152, 12),
    good: () => p('M0 200 V128 H120 L136 158 H206 L222 128 H460 V200 Z', EARTH) + r(120, 160, 100, 5, '#facc15', { sw: 1 }) + cable('M0 176 H460', false) + fig({ x: 100, y: 74, lean: 22, gloves: GL, h1: [146, 86], h2: [134, 62], tool: tube([[130, 56], [158, 134]], WOOD, 3.4) + p('M152 134 l14 -3 l2 16 l-9 6 Z', '#6b7280') }) + post(262, 72, 'bolt', 1.1, 128) ,
  },
  manhole: {
    bad: () => ground(G, CONC) + manhole(170, 172, { cover: 62 }) + fig({ x: 170, y: 146, mood: 'worry', h1: [202, 124], h2: [138, 124], f1: [174, 172], f2: [166, 172] }) + `<ellipse cx="170" cy="174" rx="27" ry="8" fill="#111827"/>` + ground(178) + cloud(214, 92, 1, '#84cc16', 0.6) + cloud(120, 80, 0.8, '#84cc16', 0.6) + sign(268, 60, 'no', 1.4),
    good: () => ground(G) + manhole(196) + line([[196, 60], [150, G]], STEEL, 5) + line([[196, 60], [242, G]], STEEL, 5) + line([[196, 60], [196, 172]], '#dc2626', 3) + c(196, 62, 6, YEL) + fig({ x: 92, h1: [126, 108], h2: { o: [14, -10] }, gloves: GL }) + r(120, 98, 14, 22, YEL) + r(123, 102, 8, 7, '#86efac', { sw: 1 }) + p('M127 120 Q150 150 190 172', 'none', 2.4) + paper(66, 34 + 100, { ok: true, s: 0.7 }) + at(280, G, r(-18, -34, 36, 30, '#2563eb') + c(0, -19, 10, '#e5e7eb')) + hose('M262 158 Q230 150 206 172', '#facc15'),
  },
  sewer_entry: {
    bad: () => shaft() + gas() + fig({ x: 196, y: 154, s: 0.6, mood: 'worry', h1: { o: [14, -14] }, h2: { o: [-14, -10] } })
      + `<ellipse cx="268" cy="88" rx="26" ry="6" fill="#64748b" stroke="#1f2937" stroke-width="2"/>` + sign(98, 54, 'no', 1.3) + arrow(191, 44, 191, 84),
    good: () => shaft() + line([[191, 20], [138, SHAFT]], STEEL, 5) + line([[191, 20], [244, SHAFT]], STEEL, 5)
      + p(`M264 78 Q214 70 214 100 V150`, 'none', 9) + p(`M264 78 Q214 70 214 100 V150`, 'none', 6, '#facc15') + r(262, 62, 34, 30, '#2563eb') + c(279, 77, 10, '#e5e7eb')
      + line([[191, 22], [190, 136]], '#dc2626', 2.8) + fig({ x: 190, y: 154, s: 0.6, harness: true, gloves: GL, h1: { o: [16, 22] } }) + r(179, 141, 8, 11, YEL, { sw: 1.4 })
      + fig({ x: 92, y: 60, s: 0.6, gloves: GL, h1: [118, 46], h2: { o: [14, 26] } }) + line([[191, 22], [112, 44]], '#dc2626', 2.8)
      + c(191, 22, 6, YEL) + paper(48, 66, { ok: true, s: 0.8 }),
  },
  manhole_rescue: {
    bad: () => shaft() + collapsed() + gas() + fig({ x: 182, y: 104, s: 0.6, mood: 'worry', face: -1, h1: [164, 88], h2: [160, 98], f1: [168, 132], f2: [166, 120] }) + arrow(252, 104, 252, 156),
    good: () => shaft() + collapsed() + gas() + fig({ x: 92, y: 60, s: 0.6, h1: { o: [6, -11] }, h2: { o: [24, 6] } }) + phone(99, 28)
      + r(116, 14, 62, 32, '#dc2626', { rx: 6 }) + '<text x="147" y="38" font-family="Arial" font-size="23" font-weight="700" fill="#fff" text-anchor="middle">102</text>'
      + sign(191, 74, 'no', 1) + cone(248, SHAFT) + cone(284, SHAFT),
  },
  hidden_cable: {
    bad: () => wall(170, 150, 0, 200, '#f1f5f9') + cable('M250 0 V90 Q250 110 230 110 H190', false) + fig({ x: 108, lean: 8, mood: 'ouch', h1: [148, 100], h2: [150, 106], tool: drill(144, 100) }) + bolt(200, 104, 1.6) + ground(),
    good: () => wall(180, 140, 0, 200, '#f1f5f9') + p('M250 0 V200', 'none', 3, '#dc2626') + p('M242 60 l16 16 m0 -16 l-16 16', 'none', 3, '#dc2626') + ground() + fig({ x: 122, h1: [160, 80], glasses: true, gloves: GL }) + r(158, 66, 20, 26, YEL) + r(161, 70, 13, 9, '#86efac', { sw: 1 }) + waves(180, 80, 1, '#16a34a'),
  },
  hidden_scan: {
    bad: () => slab(0, 122, 440, 78) + cable('M0 160 H168', false) + cable('M196 160 H320', false) + jack(182, 122) + line([[182, 122], [182, 154]], '#475569', 4.5) + fig({ x: 138, y: 68, lean: 18, mood: 'ouch', h1: [170, 62], h2: [194, 62] }) + bolt(204, 146, 1.6) + burst(182, 156, 12),
    good: () => slab(0, 130, 440, 70) + cable('M0 168 H460', false) + p('M200 130 v-1 M170 127 h60', 'none', 5, '#dc2626') + at(140, 126, r(-16, -12, 32, 12, YEL) + tube([[-10, -12], [-34, -52]], '#374151', 3)) + waves(140, 140, 0.01, '#16a34a') + fig({ x: 74, y: 76, h1: [106, 74], h2: { o: [8, 32] } }) + paper(276, 72, { ok: true, s: 1.4 }),
  },
  // ── electricity ───────────────────────────────────────────────────────
  bad_cable: {
    bad: () => ground() + water(150, 130) + cable('M0 168 Q80 150 150 172 Q220 186 250 150', false) + p('M176 170 l6 -8 l5 8 l6 -7', 'none', 3, '#d4a017') + bolt(196, 146, 1.4) + fig({ x: 226, y: 122, face: -1, mood: 'ouch', helmet: null, h1: { o: [20, -10] }, h2: { o: [-16, -14] } }),
    good: () => ground() + board(28, 70, { open: true }) + cable('M52 124 Q52 40 110 40 H210 Q236 40 226 96') + [110, 200].map((x) => tube([[x, G], [x, 44]], STEEL, 3)).join('') + fig({ x: 180, h1: [214, 100], h2: [210, 104], glasses: true, gloves: GL, tool: drill(212, 100, {}) }),
  },
  vibrator: {
    bad: () => ground() + p('M130 176 V150 H300 V176 Z', CONC) + water(20, 100) + cable('M0 160 Q50 190 96 150', false) + fig({ x: 100, y: 122, mood: 'ouch', h1: [140, 98], h2: [134, 108] }) + hose('M138 98 Q180 90 190 156', '#374151') + bolt(60, 150, 1.4),
    good: () => ground() + p('M150 176 V150 H300 V176 Z', CONC) + board(16, 64) + cable('M40 118 Q40 34 90 34 Q130 34 128 92') + fig({ x: 116, boots: '#111827', gloves: GL, glasses: true, h1: [150, 98], h2: [144, 108] }) + hose('M148 98 Q196 90 206 156', '#374151'),
  },
  loto: {
    bad: () => wall(190, 130) + ground() + board(206, 50, { w: 56, h: 74 }) + fig({ x: 150, mood: 'ouch', lean: -8, h1: [186, 80], h2: [184, 92], helmet: null }) + bolt(200, 84, 1.7) + burst(196, 86, 12),
    good: () => wall(190, 130) + ground() + board(214, 50, { w: 56, h: 74, open: false, lock: true }) + r(268, 100, 22, 28, '#fff') + sign(279, 113, 'no', 0.65) + fig({ x: 140, gloves: '#dc2626', glasses: true, h1: [176, 86], h2: { o: [10, 26] } }) + r(170, 74, 12, 22, YEL) + line([[182, 78], [200, 78]], '#1f2937', 2.6),
  },
  panel_live: {
    bad: () => wall(190, 130) + ground() + board(206, 50, { w: 56, h: 74 }) + flame(234, 92, 1.3) + sparks(204, 86, -1) + fig({ x: 128, mood: 'ouch', lean: -24, h1: { o: [24, -14] }, h2: { o: [18, -24] } }),
    good: () => wall(190, 130) + ground() + board(214, 50, { w: 56, h: 74, open: false }) + fig({ x: 146, shield: true, gloves: '#dc2626', h1: { o: [28, 4] } }) + ext(292) + tick(290, 60, 1.3),
  },
  panel_check: {
    bad: () => ground() + at(200, 60, board(0, 0, { w: 56, h: 74 }), { rot: 12 }) + cable('M214 128 Q190 150 210 172', false) + cable('M236 130 Q250 160 280 160', false) + rain(170, 0, 140, 60) + bolt(270, 96, 1.4) + fig({ x: 110, h1: { o: [14, 26] }, face: -1, mood: 'ok' }),
    good: () => ground() + tube([[212, G], [212, 60]], STEEL, 4) + tube([[260, G], [260, 60]], STEEL, 4) + p('M196 52 L236 34 L276 52 Z', '#94a3b8') + board(206, 56, { w: 60, h: 74 }) + fig({ x: 140, glasses: true, h1: { o: [28, 0] }, h2: { o: [18, 20] } }) + paper(166, 104, { ok: true, s: 0.8 }),
  },
  weld_shock: {
    bad: () => ground() + water(90, 160) + r(200, 128, 80, 8, '#64748b') + line([[210, 136], [210, G]], '#1f2937', 4) + line([[270, 136], [270, G]], '#1f2937', 4) + fig({ x: 150, mood: 'ouch', helmet: null, h1: [186, 104], h2: { o: [16, -20] } }) + line([[186, 104], [204, 126]], '#374151', 4) + bolt(166, 152, 1.6) + cable('M186 104 Q140 140 110 178', false),
    good: () => ground() + r(200, 128, 80, 8, '#64748b') + line([[210, 136], [210, G]], '#1f2937', 4) + line([[270, 136], [270, G]], '#1f2937', 4) + fig({ x: 150, weld: true, gloves: '#92400e', shirt: '#92400e', vest: null, h1: [186, 104], h2: { o: [18, 24] } }) + line([[186, 104], [206, 126]], '#374151', 4) + sparks(206, 126, 1, 5) + r(36, 136, 44, 40, '#dc2626') + c(58, 150, 7, '#fff') + cable('M80 150 Q120 190 186 106') + cable('M80 166 Q200 196 262 138', false) + r(256, 130, 10, 8, '#facc15', { sw: 1.2 }),
  },
  // ── cutting, tools ────────────────────────────────────────────────────
  saw_table: {
    bad: () => ground() + r(150, 128, 130, 10, STEEL) + line([[162, 138], [156, G]], '#1f2937', 5) + line([[268, 138], [274, G]], '#1f2937', 5) + p('M196 128 A20 20 0 0 1 236 128 Z', '#e5e7eb') + r(170, 120, 70, 8, WOOD) + fig({ x: 118, lean: 18, mood: 'ouch', h1: [194, 116], h2: [160, 116] }) + burst(198, 114, 13),
    good: () => ground() + r(150, 128, 130, 10, STEEL) + line([[162, 138], [156, G]], '#1f2937', 5) + line([[268, 138], [274, G]], '#1f2937', 5) + p('M196 128 A20 20 0 0 1 236 128 Z', '#e5e7eb') + p('M192 120 Q194 98 218 98 Q242 98 242 120 Z', YEL) + r(180, 120, 80, 8, WOOD) + fig({ x: 108, lean: 14, ...PPE, h1: [142, 104], h2: [146, 112] }) + tube([[142, 104], [180, 122]], '#dc2626', 3.6),
  },
  saw_kick: {
    bad: () => ground() + r(170, 128, 130, 10, STEEL) + line([[182, 138], [176, G]], '#1f2937', 5) + line([[288, 138], [294, G]], '#1f2937', 5) + p('M216 128 A20 20 0 0 1 256 128 Z', '#e5e7eb') + r(136, 96, 60, 8, WOOD, { rot: 12 }) + arrow(200, 84, 158, 78) + fig({ x: 118, lean: -14, mood: 'ouch', h1: { o: [14, 26] } }) + burst(138, 98, 12),
    good: () => ground() + r(130, 128, 150, 10, STEEL) + line([[142, 138], [136, G]], '#1f2937', 5) + line([[268, 138], [274, G]], '#1f2937', 5) + p('M190 128 A20 20 0 0 1 230 128 Z', '#e5e7eb') + p('M186 120 Q188 98 212 98 Q236 98 236 120 Z', YEL) + r(150, 120, 110, 8, WOOD) + fig({ x: 78, ...PPE, h1: { o: [26, 14] } }) + arrow(180, 78, 118, 78, '#94a3b8', 3) + tick(80, 34, 1),
  },
  wood_dust: {
    bad: () => ground() + r(176, 132, 110, 10, WOOD) + line([[186, 142], [180, G]], '#1f2937', 5) + line([[276, 142], [282, G]], '#1f2937', 5) + cloud(196, 100, 1.6, '#d6b88a') + cloud(156, 80, 1.1, '#d6b88a') + fig({ x: 134, lean: 14, mood: 'ouch', h1: [172, 120], h2: [166, 114] }) + r(170, 116, 34, 14, '#0f766e') + soil(210, G, 60, 9),
    good: () => ground() + r(176, 132, 90, 10, WOOD) + line([[186, 142], [180, G]], '#1f2937', 5) + line([[256, 142], [262, G]], '#1f2937', 5) + fig({ x: 134, lean: 14, ...PPE, h1: [172, 120], h2: [166, 114] }) + r(170, 116, 34, 14, '#0f766e') + hose('M204 122 Q240 96 276 130', '#94a3b8') + r(262, 130, 40, 40, '#dc2626', { rx: 5 }) + c(272, 172, 5, '#374151') + c(292, 172, 5, '#374151'),
  },
  cut_wet: {
    bad: () => ground() + r(196, 150, 70, 26, '#b6bcc6') + cloud(206, 118, 1.7) + cloud(170, 92, 1.3) + fig({ x: 118, y: 124, lean: 32, mood: 'ouch', h1: [172, 126], h2: [186, 122], tool: grinder(168, 122, { rot: 14, guard: false }) }) + sparks(222, 140, 1),
    good: () => ground() + r(196, 150, 70, 26, '#b6bcc6') + fig({ x: 118, y: 124, lean: 32, glasses: true, mask: true, ears: true, gloves: '#111827', h1: [172, 126], h2: [186, 122], tool: grinder(168, 122, { rot: 14 }) }) + p('M262 60 Q236 70 214 124', 'none', 4, '#0284c7') + drops(214, 130, 6) + r(250, 34, 34, 30, '#38bdf8', { rx: 5 }),
  },
  disc_guard: {
    bad: () => ground() + r(196, 134, 84, 12, STEEL) + line([[206, 146], [206, G]], '#1f2937', 5) + line([[270, 146], [270, G]], '#1f2937', 5) + fig({ x: 122, lean: 22, mood: 'ouch', h1: [172, 108], h2: { o: [12, 32] }, tool: grinder(168, 106, { rot: 10, guard: false, broken: true }) }) + p('M206 92 l14 -8 l2 13 Z', '#e5e7eb') + p('M178 76 l12 -8 l3 12 Z', '#e5e7eb') + arrow(196, 86, 162, 64) + sparks(214, 128, 1),
    good: () => ground() + r(196, 134, 84, 12, STEEL) + line([[206, 146], [206, G]], '#1f2937', 5) + line([[270, 146], [270, G]], '#1f2937', 5) + fig({ x: 122, lean: 22, glasses: true, shield: true, ears: true, gloves: GL, h1: [172, 108], h2: [186, 108], tool: grinder(168, 106, { rot: 10 }) }) + r(236, 122, 18, 12, '#dc2626'),
  },
  disc_pipe: {
    bad: () => ground() + tube([[180, 140], [300, 128]], '#94a3b8', 12) + fig({ x: 118, lean: 26, mood: 'ouch', helmet: null, h1: [170, 114], h2: { o: [8, 32] }, tool: grinder(166, 112, { rot: 6, guard: false }) }) + sparks(196, 118, -1, 7) + burst(156, 74, 10),
    good: () => ground() + tube([[180, 138], [300, 138]], '#94a3b8', 12) + [226, 276].map((x) => p(`M${x - 14} 176 L${x} 146 L${x + 14} 176`, 'none', 5, '#374151') + r(x - 9, 128, 18, 7, '#dc2626')).join('') + fig({ x: 118, lean: 26, glasses: true, shield: true, ears: true, gloves: GL, h1: [170, 114], h2: [184, 114], tool: grinder(166, 112, { rot: 6 }) }),
  },
  knife_cut: {
    bad: () => ground() + r(130, 128, 130, 10, '#f1f5f9') + line([[142, 138], [136, G]], '#1f2937', 5) + line([[248, 138], [254, G]], '#1f2937', 5) + fig({ x: 128, lean: 20, mood: 'ouch', h1: [172, 116], h2: [150, 122], tool: at(172, 116, knife(0, 0, 0), { flip: true }) }) + p('M148 128 q6 9 0 14 q-6 -5 0 -14', '#dc2626', 1) + cloud(216, 104, 1.1, '#e2e8f0', 1),
    good: () => ground() + r(130, 128, 150, 10, '#f1f5f9') + line([[142, 138], [136, G]], '#1f2937', 5) + line([[268, 138], [274, G]], '#1f2937', 5) + r(150, 121, 110, 6, STEEL) + fig({ x: 124, lean: 20, glasses: true, mask: true, gloves: '#16a34a', h1: [172, 114], h2: [150, 120], tool: knife(172, 114, 14) }) + arrow(204, 98, 246, 98, '#16a34a', 3.6),
  },
  finger_hole: {
    bad: () => r(40, 90, 150, 34, '#b45309') + r(150, 74, 140, 34, '#92400e', { rot: 5 }) + [170, 184].map((x) => c(x, 98, 6, '#fdeeea')).join('') + at(178, 60, tube([[0, -34], [0, 18]], '#d9a066', 13) + tube([[0, 10], [0, 36]], '#d9a066', 7)) + burst(178, 104, 14),
    good: () => r(40, 100, 150, 34, '#b45309') + r(150, 84, 140, 34, '#92400e') + tube([[172, 30], [172, 108]], '#94a3b8', 6) + at(172, 36, tube([[0, -30], [0, 0]], '#d9a066', 13) + c(0, 4, 11, '#111827')) + p('M160 116 L172 126 L184 116', '#94a3b8') + load(256, 84, 50, '', { up: 30 }),
  },
  bender: {
    bad: () => ground() + r(160, 118, 110, 58, '#0f766e') + c(196, 118, 12, '#94a3b8') + c(224, 118, 12, '#94a3b8') + tube([[120, 104], [250, 104]], '#92400e', 3) + fig({ x: 124, lean: 22, mood: 'ouch', h1: [194, 108], h2: [162, 104] }) + burst(200, 104, 14),
    good: () => ground() + r(190, 118, 100, 58, '#0f766e') + c(224, 118, 12, '#94a3b8') + c(252, 118, 12, '#94a3b8') + p('M210 104 H268 V92 H210 Z', YEL) + tube([[60, 106], [240, 106]], '#92400e', 3) + fig({ x: 122, gloves: GL, glasses: true, h1: [152, 106], h2: [140, 106] }) + fig({ x: 56, gloves: GL, shirt: '#16a34a', h1: [84, 106], h2: [74, 106] }) + c(280, 146, 6, '#dc2626'),
  },
  noise: {
    bad: () => ground() + jack(196, G) + fig({ x: 152, lean: 14, mood: 'ouch', h1: [184, 116], h2: [206, 116] }) + waves(214, 60, 1) + waves(126, 52, -1) + sparks(202, 168, 1, 4),
    good: () => ground() + jack(176, G) + fig({ x: 132, lean: 14, ...PPE, h1: [164, 116], h2: [186, 116] }) + fig({ x: 272, y: 126, face: -1, s: 0.92, ears: true, h1: { o: [14, 10] } }) + p('M224 50 a18 18 0 1 1 18 18', 'none', 4, '#16a34a') + p('M224 50 l-7 -2 m7 2 l5 -7', 'none', 4, '#16a34a'),
  },
  untrained: {
    bad: () => ground() + fig({ x: 116, helmet: null, vest: null, mood: 'worry', h1: { o: [28, 12] }, h2: { o: [24, 18] }, tool: grinder(144, 98, { guard: false }) }) + p('M196 52 q0 -16 14 -16 q16 0 14 14 q-2 8 -12 12 v10', 'none', 6, '#dc2626') + c(212, 86, 4, '#dc2626', 0) + sparks(190, 110, 1),
    good: () => ground() + fig({ x: 206, face: -1, vest: '#bef264', h1: { o: [28, 8] }, h2: { o: [14, 28] } }) + fig({ x: 104, glasses: true, gloves: GL, h1: { o: [22, 16] }, h2: { o: [28, 18] }, tool: grinder(124, 104, { s: 0.9 }) }) + sign(280, 60, 'ok', 1.3),
  },
  spray_gun: {
    bad: () => ground() + fig({ x: 116, mood: 'worry', h1: [152, 90], h2: { o: [14, 30] } }) + p('M150 82 h24 v7 h-14 l-2 14 h-8 Z', '#64748b') + p('M176 86 L236 70 V104 Z', 'rgba(37,99,235,.45)', 0) + fig({ x: 252, face: -1, mood: 'ouch', helmet: null, h1: { o: [18, -8] }, h2: { o: [12, -20] } }),
    good: () => ground() + wall(262, 60, 0, 200, '#dbeafe') + fig({ x: 146, glasses: true, mask: 'chem', gloves: GL, h1: [184, 90], h2: { o: [14, 30] } }) + p('M182 82 h24 v7 h-14 l-2 14 h-8 Z', '#64748b') + p('M208 86 L262 68 V104 Z', 'rgba(37,99,235,.35)', 0) + r(38, 138, 44, 38, '#475569') + c(60, 154, 9, '#fff') + line([[60, 154], [54, 160]], '#dc2626', 2.4) + hose('M82 150 Q140 190 186 102', '#64748b'),
  },
  // ── chemicals, fumes, burns, fire ─────────────────────────────────────
  concrete_burn: {
    bad: () => ground() + p('M80 176 Q160 146 290 176 Z', CONC) + fig({ x: 170, y: 132, lean: 34, mood: 'ouch', helmet: null, h1: [204, 156], h2: { o: [16, 34] }, f1: [178, 174], f2: [154, 174], boots: '#d9a066' }) + burst(206, 158, 11) + drops(220, 100, 5, 7, 6, '#94a3b8'),
    good: () => ground() + p('M150 176 Q220 150 312 176 Z', CONC) + fig({ x: 178, boots: '#111827', gloves: GL, glasses: true, h1: { o: [22, 20] }, h2: { o: [28, 24] }, tool: tube([[190, 96], [232, 164]], WOOD, 3.4) + r(222, 160, 26, 6, '#475569') }) + tank(30, 70) + p('M64 92 h14 v8', 'none', 5) + drops(80, 110, 6),
  },
  pump_hose: {
    bad: () => ground() + hose('M0 40 Q90 20 110 90 Q118 110 150 104', '#64748b') + p('M152 104 L214 88 L210 124 Z', CONC) + fig({ x: 238, face: -1, mood: 'ouch', lean: -22, h1: { o: [22, -10] }, h2: { o: [18, -22] } }) + burst(214, 104, 14),
    good: () => ground() + hose('M320 10 Q190 -10 172 80 L170 128', '#64748b') + p('M140 176 Q172 140 206 176 Z', CONC) + p('M166 130 h9 v24 h-9 Z', CONC, 1) + fig({ x: 118, boots: '#111827', gloves: GL, glasses: true, h1: [164, 96], h2: [164, 110], lean: 6 }) + fig({ x: 264, y: 126, s: 0.92, face: -1, h1: { o: [14, -20] } }),
  },
  eye_splash: {
    bad: () => ground() + bucket(206, G, '#e5e7eb', 1.5) + fig({ x: 146, lean: 26, mood: 'ouch', h1: [198, 116], h2: { o: [14, 6] } }) + tube([[196, 112], [206, 150]], WOOD, 3) + drops(178, 74, 6, 9, 5, '#94a3b8') + burst(182, 68, 10),
    good: () => ground() + bucket(150, G, '#e5e7eb', 1.5) + fig({ x: 94, lean: 20, glasses: true, gloves: GL, h1: [140, 116], h2: { o: [16, 14] } }) + tube([[138, 112], [150, 150]], WOOD, 3) + r(232, 40, 60, 74, '#16a34a', { rx: 5 }) + p('M244 82 Q262 66 280 82 Q262 98 244 82 Z', '#fff') + c(262, 82, 6, '#111827', 0) + drops(262, 50, 3, 5, 6, '#bae6fd') ,
  },
  plaster_pump: {
    bad: () => ground() + r(30, 130, 60, 46, '#f59e0b') + hose('M90 160 Q130 190 170 140', '#64748b') + p('M170 138 L226 84 L236 130 Z', CONC) + fig({ x: 146, mood: 'ouch', lean: -10, h1: [172, 112], h2: { o: [14, 20] } }) + burst(176, 136, 14),
    good: () => ground() + r(200, 130, 60, 46, '#f59e0b') + c(218, 118, 11, '#fff') + line([[218, 118], [210, 122]], '#dc2626', 2.4) + hose('M200 160 Q160 184 130 172', '#64748b') + fig({ x: 146, glasses: true, gloves: GL, h1: [180, 104], h2: { o: [10, 30] } }) + p('M180 104 l10 6', 'none', 5) + arrow(276, 90, 276, 124, '#16a34a', 4),
  },
  paint_fumes: {
    bad: () => wall(0, 320, 0, 176, '#f1f5f9') + ground() + bucket(210, G, '#a855f7', 1.3) + cloud(206, 116, 1.4, '#c084fc', 0.55) + cloud(170, 72, 1.3, '#c084fc', 0.55) + fig({ x: 140, lean: 14, mood: 'ouch', h1: { o: [6, -14] }, h2: { o: [18, 24] } }) + p('M126 34 q6 -8 12 0 q6 8 12 0', 'none', 3, '#dc2626'),
    good: () => wall(0, 320, 0, 176, '#f1f5f9') + r(222, 36, 74, 70, '#bae6fd') + p('M222 36 l-20 10 v70 l20 -10 Z', '#e0f2fe') + ground() + wind(200, 56, 40, '#0ea5e9') + bucket(170, G, '#a855f7', 1.3) + fig({ x: 110, glasses: true, mask: 'chem', gloves: GL, h1: { o: [28, 8] }, h2: { o: [12, 30] } }) + tube([[140, 92], [156, 70]], WOOD, 3) + r(146, 58, 24, 10, '#a855f7', { rot: 20 }),
  },
  paint_fire: {
    bad: () => ground() + barrel(220, G, '#dc2626', 'warn') + bucket(178, G, '#a855f7') + flame(196, 176, 1.3) + fig({ x: 112, helmet: null, mood: 'worry', h1: { o: [16, -14] } }) + tube([[132, 72], [142, 70]], '#fff', 2.6) + cloud(150, 52, 0.6),
    good: () => ground() + r(196, 60, 96, 116, YEL) + r(204, 70, 80, 98, '#fef9c3', { sw: 1.4 }) + barrel(226, 160, '#dc2626', 'warn') + bucket(262, 160, '#a855f7') + at(110, 40, sign(0, 0, 'no', 1.2)) + fig({ x: 130, gloves: GL, h1: { o: [26, 14] } }) + ext(44),
  },
  torch_burn: {
    bad: () => ground() + r(196, 160, 70, 16, '#1f2937', { rx: 8 }) + fig({ x: 128, lean: 30, mood: 'ouch', h1: [174, 122], h2: { o: [16, 34] } }) + tube([[172, 120], [196, 134]], '#94a3b8', 3) + at(198, 136, flame(0, 0, 1.1), { rot: 110 }) + burst(174, 122, 12) + flame(262, 160, 0.9),
    good: () => ground() + r(206, 160, 70, 16, '#1f2937', { rx: 8 }) + fig({ x: 128, lean: 24, glasses: true, gloves: '#92400e', shirt: '#92400e', h1: [170, 116], h2: { o: [14, 34] } }) + tube([[168, 114], [194, 134]], '#94a3b8', 3) + at(196, 136, flame(0, 0, 0.9), { rot: 110 }) + ext(46) + ext(66, G, 0.01),
  },
  torch_fire: {
    bad: () => ground() + cyl(206, G, '#2563eb') + bucket(240, G, '#a855f7') + flame(224, 176, 1.8) + flame(256, 176, 1.2) + fig({ x: 122, face: -1, h1: { o: [12, 26] } }) + cloud(236, 78, 1.4, '#57534e'),
    good: () => ground() + cyl(284, G, '#2563eb') + fig({ x: 146, glasses: true, gloves: '#92400e', h1: { o: [26, 14] } }) + ext(186) + r(222, 164, 30, 12, '#1f2937', { rx: 6 }) + p('M60 60 a22 22 0 1 0 .1 0', '#fff') + line([[60, 82], [60, 68]], '#1f2937', 3) + line([[60, 82], [72, 88]], '#1f2937', 3),
  },
  solder_fire: {
    bad: () => wall(210, 110, 0, 200, '#f1f5f9') + ground() + tube([[236, 0], [236, 176]], '#b45309', 6) + r(196, 146, 40, 30, WOOD) + flame(214, 148, 1.5) + fig({ x: 146, mood: 'ouch', h1: [186, 100], h2: { o: [10, 30] } }) + tube([[186, 100], [204, 96]], '#94a3b8', 3) + at(206, 96, flame(0, 0, 0.8), { rot: 90 }),
    good: () => wall(230, 90, 0, 200, '#f1f5f9') + r(222, 56, 8, 90, '#94a3b8') + ground() + tube([[216, 0], [216, 176]], '#b45309', 6) + fig({ x: 128, glasses: true, gloves: '#92400e', h1: [164, 96], h2: { o: [12, 28] } }) + tube([[164, 96], [186, 94]], '#94a3b8', 3) + at(188, 94, flame(0, 0, 0.7), { rot: 90 }) + ext(76) ,
  },
  pipe_pressure: {
    bad: () => ground() + tube([[150, 150], [214, 150]], '#94a3b8', 12) + tube([[250, 150], [320, 150]], '#94a3b8', 12) + p('M214 146 L250 80 L236 146 L280 96 L248 152 Z', '#38bdf8') + fig({ x: 176, y: 130, lean: -16, mood: 'ouch', h1: { o: [24, 4] }, h2: { o: [20, -20] }, f1: { o: [6, 42] }, f2: { o: [-12, 42] } }) + burst(232, 144, 15),
    good: () => ground() + tube([[160, 150], [320, 150]], '#94a3b8', 12) + c(210, 118, 14, '#fff') + line([[210, 132], [210, 142]], '#1f2937', 4) + line([[210, 118], [203, 111]], '#16a34a', 3) + barrier(222, 80) + fig({ x: 88, glasses: true, h1: { o: [24, 8] } }) + paper(118, 92, { ok: true, s: 0.8 }),
  },
  weld_mask: {
    bad: () => ground() + r(190, 134, 90, 10, '#64748b') + line([[200, 144], [200, G]], '#1f2937', 5) + line([[270, 144], [270, G]], '#1f2937', 5) + fig({ x: 134, lean: 14, mood: 'ouch', helmet: null, h1: [178, 112], h2: { o: [6, -14] } }) + line([[178, 112], [200, 132]], '#374151', 4) + burst(202, 128, 17) + sparks(204, 126, 1, 7) + waves(190, 100, -1),
    good: () => ground() + r(190, 134, 70, 10, '#64748b') + line([[200, 144], [200, G]], '#1f2937', 5) + line([[250, 144], [250, G]], '#1f2937', 5) + fig({ x: 134, lean: 14, weld: true, gloves: '#92400e', shirt: '#92400e', vest: null, h1: [178, 112], h2: [184, 120] }) + line([[178, 112], [200, 132]], '#374151', 4) + sparks(204, 128, 1, 5) + r(274, 50, 8, 126, '#dc2626') + fig({ x: 304, y: 130, s: 0.84, face: 1 }),
  },
  weld_fume: {
    bad: () => ground() + r(200, 134, 80, 10, '#64748b') + line([[210, 144], [210, G]], '#1f2937', 5) + line([[270, 144], [270, G]], '#1f2937', 5) + fig({ x: 150, lean: 30, weld: true, vest: null, shirt: '#92400e', h1: [194, 118], h2: { o: [14, 28] } }) + sparks(212, 128, 1, 5) + cloud(204, 96, 1.4, '#78716c') + cloud(188, 58, 1.6, '#78716c') + p('M60 60 q6 -8 12 0 q6 8 12 0', 'none', 3, '#dc2626'),
    good: () => ground() + r(200, 134, 80, 10, '#64748b') + line([[210, 144], [210, G]], '#1f2937', 5) + line([[270, 144], [270, G]], '#1f2937', 5) + fig({ x: 134, lean: 10, weld: true, vest: null, shirt: '#92400e', gloves: '#92400e', h1: [178, 112], h2: { o: [14, 28] } }) + line([[178, 112], [206, 130]], '#374151', 4) + sparks(210, 128, 1, 4) + hose('M320 30 Q250 20 238 70', '#94a3b8') + p('M224 96 L230 70 H248 L254 96 Z', '#94a3b8') + cloud(228, 112, 0.6, '#78716c') + arrow(238, 104, 240, 80, '#16a34a', 3),
  },
  cylinders: {
    bad: () => ground() + cyl(150, G, '#dc2626', 84) + cyl(230, G - 4, '#2563eb', 66) + flame(236, 172, 1.4) + burst(222, 140, 16) + fig({ x: 82, face: 1, lean: -18, mood: 'ouch', h1: { o: [24, -10] }, h2: { o: [18, -22] } }),
    good: () => ground() + at(210, G, tube([[-26, 0], [-30, -74]], '#2563eb', 4) + r(-28, -6, 60, 6, '#2563eb') + c(-30, -4, 7, '#374151')) + cyl(200, 170, '#dc2626') + cyl(222, 170, '#2563eb') + line([[178, 134], [236, 134]], '#facc15', 4) + c(200, 98, 5, '#fff', 1.4) + c(222, 98, 5, '#fff', 1.4) + fig({ x: 130, h1: [172, 104], gloves: GL }) + sign(286, 60, 'ok', 1.2),
  },
  asphalt_burn: {
    bad: () => ground(G, '#374151') + p('M150 176 Q210 140 290 176 Z', '#111827') + cloud(220, 126, 1.1, '#cbd5e1') + fig({ x: 160, lean: 22, mood: 'ouch', helmet: null, shirt: '#d9a066', pants: '#d9a066', h1: [198, 148], h2: { o: [18, 20] } }) + burst(200, 152, 12),
    good: () => ground(G, '#374151') + p('M200 176 Q250 146 306 176 Z', '#111827') + cloud(254, 134, 0.8, '#cbd5e1') + fig({ x: 146, lean: 10, gloves: '#92400e', h1: { o: [22, 20] }, h2: { o: [28, 24] }, tool: tube([[164, 94], [222, 164]], WOOD, 3.4) + r(214, 160, 26, 6, '#475569') }) + tank(28, 84) + drops(44, 124, 5),
  },
  asphalt_fume: {
    bad: () => ground(G, '#374151') + p('M170 176 Q230 140 300 176 Z', '#111827') + cloud(196, 108, 1.7, '#78716c') + cloud(178, 64, 1.3, '#78716c') + fig({ x: 146, lean: 36, mood: 'ouch', h1: { o: [22, 26] }, h2: { o: [28, 22] } }) + wind(240, 60, 40, '#60a5fa') + arrow(236, 90, 214, 90, '#60a5fa', 3),
    good: () => ground(G, '#374151') + p('M200 176 Q250 146 306 176 Z', '#111827') + cloud(270, 116, 1.2, '#78716c') + wind(20, 60, 46) + arrow(74, 96, 106, 96, '#60a5fa', 3) + fig({ x: 146, gloves: '#92400e', h1: { o: [22, 20] }, h2: { o: [28, 24] }, tool: tube([[164, 94], [222, 164]], WOOD, 3.4) + r(214, 160, 26, 6, '#475569') }),
  },
  asbestos: {
    bad: () => ground() + p('M180 70 l14 10 l14 -10 l14 10 l14 -10 l14 10 l14 -10 v34 l-14 10 l-14 -10 l-14 10 l-14 -10 l-14 10 l-14 -10 Z', '#cbd5e1') + cloud(200, 128, 1.5, '#e2e8f0', 1) + cloud(172, 84, 1.1, '#e2e8f0', 1) + fig({ x: 122, mood: 'worry', h1: { o: [28, -6] }, tool: hammer(154, 84, 70) }) + burst(190, 96, 12),
    good: () => ground() + p('M210 80 l12 10 l12 -10 l12 10 l12 -10 l12 10 l12 -10 v34 l-12 10 l-12 -10 l-12 10 l-12 -10 l-12 10 l-12 -10 Z', '#cbd5e1') + barrier(200, 92) + sign(246, 46, 'warn', 1.2) + fig({ x: 116, h1: { o: [8, -14] } }) + phone(128, 68) + stopHand(164, 78),
  },
  hazmat_bottle: {
    bad: () => ground() + r(96, 90, 26, 86, '#e2e8f0') + fig({ x: 160, helmet: null, h1: { o: [14, -14] }, mood: 'worry' }) + r(172, 52, 9, 22, '#bae6fd', { rot: 40 }) + r(173, 60, 8, 10, '#84cc16', { rot: 40, sw: 0 }) + barrel(240, G, '#84cc16') + sign(206, 60, 'warn', 1.1),
    good: () => ground() + barrel(224, G, '#3b82f6', 'warn') + paper(276, 92, { s: 1.4, ok: true }) + fig({ x: 146, glasses: true, mask: 'chem', gloves: GL, h1: { o: [28, 10] } }) + r(170, 88, 16, 24, '#3b82f6', { rx: 3 }) + sign(178, 101, 'warn', 0.45),
  },
  dust_sweep: {
    bad: () => ground() + fig({ x: 128, lean: 14, mood: 'ouch', h1: { o: [22, 20] }, h2: { o: [26, 10] }, tool: tube([[146, 80], [204, 164]], WOOD, 3.4) + p('M194 160 l18 -8 l12 22 h-24 Z', '#facc15') }) + cloud(222, 142, 1.8) + cloud(188, 92, 1.4),
    good: () => ground() + fig({ x: 118, lean: 8, mask: true, glasses: true, gloves: GL, h1: { o: [22, 20] }, h2: { o: [18, 26] }, tool: tube([[138, 96], [186, 170]], '#94a3b8', 4) + r(176, 168, 28, 7, '#374151') }) + hose('M138 96 Q210 70 238 136', '#94a3b8') + r(222, 132, 46, 38, '#dc2626', { rx: 6 }) + c(232, 172, 5, '#374151') + c(258, 172, 5, '#374151'),
  },
  demo_dust: {
    bad: () => ground() + p('M210 176 V50 H280 V176 Z', '#d6a08a') + hammer(196, 96, 70, 1.2) + fig({ x: 154, lean: 10, mood: 'ouch', helmet: null, h1: [190, 98], h2: [180, 100] }) + cloud(214, 86, 1.7) + r(180, 60, 10, 8, '#d6a08a', { rot: 30 }) + r(166, 78, 8, 7, '#d6a08a', { rot: 50 }) + waves(240, 40, 1),
    good: () => ground() + p('M210 176 V50 H280 V176 Z', '#d6a08a') + fig({ x: 154, lean: 10, ...PPE, h1: [190, 98], h2: [180, 100] }) + hammer(196, 96, 70, 1.2) + tank(26, 40) + hose('M60 56 Q140 10 206 60') + drops(212, 62, 7) + barrier(20, 70),
  },
  demo_power: {
    bad: () => ground() + p('M190 176 V44 H300 V176 Z', '#d6a08a') + cable('M300 80 H230 Q214 80 214 104', false) + fig({ x: 138, lean: 8, mood: 'ouch', h1: [184, 100], h2: { o: [18, 20] } }) + hammer(190, 100, 70, 1.1) + bolt(214, 104, 1.8) + flame(256, 176, 1.1),
    good: () => ground() + p('M200 176 V44 H310 V176 Z', '#d6a08a') + board(214, 70, { open: false, lock: true }) + c(284, 110, 11, '#facc15') + line([[284, 96], [284, 124]], '#dc2626', 5) + r(276, 130, 18, 13, '#dc2626') + fig({ x: 126, h1: { o: [24, 6] } }) + paper(158, 92, { ok: true, s: 0.9 }),
  },
  // ── walking, order, body ──────────────────────────────────────────────
  rebar_caps: {
    bad: () => ground() + rebar(196, 280, G, 56, 6, false) + fig({ x: 160, y: 104, lean: 52, tilt: -14, mood: 'ouch', h1: { o: [30, 12] }, h2: { o: [26, -6] }, f1: { o: [-26, 42] }, f2: { o: [-36, 30] } }) + burst(214, 114, 12) + r(116, 170, 24, 6, WOOD),
    good: () => ground() + rebar(196, 290, G, 56, 6, true) + r(40, 168, 130, 8, WOOD) + fig({ x: 110, y: 114, gloves: GL, h1: { o: [22, 12] } }),
  },
  rebar_walk: {
    bad: () => slab(0, 150, 440, 50) + [142, 130].map((y) => line([[20, y + 6], [300, y + 6]], '#92400e', 3.4)).join('') + Array.from({ length: 12 }, (_, i) => c(30 + i * 24, 143, 3, '#92400e', 1)).join('') + fig({ x: 150, y: 96, lean: 40, mood: 'ouch', h1: { o: [28, 10] }, h2: { o: [24, -10] }, f1: [166, 146], f2: [130, 134] }) + burst(166, 146, 10),
    good: () => slab(0, 156, 440, 44) + line([[20, 148], [300, 148]], '#92400e', 3.4) + Array.from({ length: 12 }, (_, i) => c(30 + i * 24, 148, 3, '#92400e', 1)).join('') + r(30, 134, 240, 8, WOOD) + fig({ x: 140, y: 82, gloves: GL, h1: { o: [12, 30] }, f1: { o: [14, 48] }, f2: { o: [-14, 48] } }) + rail(230, 300, 156),
  },
  nails: {
    bad: () => ground() + nails(150, G, 70) + planks(230, G, 60, 2) + bucket(70, G) + cable('M90 172 Q130 160 150 178', false) + fig({ x: 158, y: 110, lean: 16, mood: 'ouch', h1: { o: [24, -10] }, h2: { o: [-20, -8] }, f1: [182, 154], f2: [138, 168] }) + burst(190, 162, 11),
    good: () => ground() + at(256, G, p('M-44 -40 H44 L36 0 H-36 Z', '#16a34a') + r(-24, -52, 50, 7, WOOD, { rot: -14 }) + r(-10, -60, 40, 7, WOOD, { rot: 18 })) + planks(20, G, 60, 4) + fig({ x: 146, gloves: GL, h1: { o: [28, 6] }, h2: { o: [24, 12] } }) + r(172, 84, 44, 7, WOOD, { rot: -12 }),
  },
  waste_bin: {
    bad: () => scaf(26, 84, [84], { rails: false, top: 40 }) + ground() + fig({ x: 96, y: 38, s: 0.82, lean: 16, h1: { o: [28, 0] } }) + r(148, 58, 26, 20, '#b6bcc6', { rot: 24 }) + r(176, 90, 20, 16, WOOD, { rot: 40 }) + arrow(204, 96, 210, 120) + fig({ x: 224, y: 132, s: 0.82, helmet: null, mood: 'ouch', h1: { o: [10, -26] }, h2: { o: [-10, -26] } }),
    good: () => slab(0, 70, 120, 12) + rail(70, 118, 70) + p('M120 52 L142 60 L190 140 L172 146 Z', '#f59e0b') + line([[136, 78], [150, 70]], '#1f2937', 2) + line([[152, 104], [166, 96]], '#1f2937', 2) + ground() + at(212, G, p('M-50 -40 H50 L42 0 H-42 Z', '#16a34a')) + barrier(270, 44) + fig({ x: 58, y: 30, s: 0.72, h1: { o: [28, 10] } }),
  },
  slip: {
    bad: () => ground() + water(150, 90) + fig({ x: 176, y: 138, lean: -52, mood: 'ouch', h1: { o: [-18, 24] }, h2: { o: [24, -20] }, f1: { o: [46, 0] }, f2: { o: [40, 26] }, foot: -40 }) + bucket(270, G, '#60a5fa') + motion(214, 100, 1),
    good: () => ground() + fig({ x: 124, lean: 12, h1: { o: [22, 18] }, h2: { o: [26, 8] }, tool: tube([[142, 82], [196, 168]], WOOD, 3.4) + p('M184 164 h26 l6 12 h-36 Z', '#e2e8f0') }) + at(262, G, p('M-14 0 L-3 -40 H3 L14 0 Z', '#facc15') + p('M0 -30 V-16', 'none', 4) + c(0, -9, 2.4, '#1f2937', 0)),
  },
  knees: {
    bad: () => ground() + [180, 212, 244].map((x) => r(x, 170, 30, 6, '#e7c9a0')).join('') + fig({ x: 132, y: 142, lean: 58, tilt: -10, mood: 'ouch', h1: [196, 164], h2: [178, 164], f1: [118, 172], f2: [104, 172] }) + burst(122, 128, 11) + burst(152, 166, 10),
    good: () => ground() + [190, 222, 254].map((x) => r(x, 170, 30, 6, '#e7c9a0')).join('') + fig({ x: 138, y: 148, lean: 22, knees: true, gloves: GL, glasses: true, h1: [184, 160], h2: [176, 158], f1: [112, 172], f2: [120, 172] }) + at(276, 96, r(-16, -18, 32, 32, '#e7c9a0') + tube([[-8, -18], [-8, -26], [8, -26], [8, -18]], '#dc2626', 4)),
  },
  heat: {
    bad: () => ground(G, EARTH) + sun(268, 44, 20) + fig({ x: 150, lean: 16, helmet: null, vest: null, mood: 'ouch', h1: { o: [4, -16] }, h2: { o: [14, 30] } }) + drops(170, 60, 5) + p('M122 28 q6 -8 12 0 q6 8 12 0', 'none', 3, '#dc2626'),
    good: () => ground(G, EARTH) + sun(290, 34, 12) + r(60, 40, 170, 9, '#0ea5e9') + tube([[70, 49], [70, G]], STEEL, 3) + tube([[220, 49], [220, G]], STEEL, 3) + r(104, 142, 70, 7, WOOD) + line([[112, 149], [112, G]], '#1f2937', 4) + line([[166, 149], [166, G]], '#1f2937', 4) + fig({ x: 134, y: 136, neck: true, h1: { o: [16, -10] }, f1: { o: [28, 36] }, f2: { o: [22, 36] } }) + cup(152, 90) + r(192, 126, 22, 34, '#38bdf8', { rx: 4 }),
  },
  hygiene_wash: {
    bad: () => ground(G, EARTH) + sun(280, 40, 17) + fig({ x: 132, helmet: null, mood: 'ouch', lean: 10, h1: { o: [6, -14] } }) + drops(150, 62, 5) + fig({ x: 226, face: -1, y: 124, h1: { o: [16, -10] }, gloves: SOIL }) + r(200, 72, 14, 7, '#d8a45f') + cloud(208, 108, 0.7, SOIL),
    good: () => ground() + r(200, 112, 70, 10, '#e2e8f0') + line([[212, 122], [212, G]], '#1f2937', 4) + line([[258, 122], [258, G]], '#1f2937', 4) + p('M250 112 V84 H226 V92', 'none', 5) + drops(224, 96, 3, 3, 5) + fig({ x: 172, h1: [214, 106], h2: [220, 108], lean: 10 }) + fig({ x: 74, y: 124, h1: { o: [16, -12] }, shirt: '#16a34a' }) + cup(94, 72) + tree(26),
  },
  no_brief: {
    bad: () => ground() + fig({ x: 116, helmet: null, vest: null, mood: 'worry', h1: { o: [-8, -30] } }) + scaf(190, 100, [110], { rails: false, top: 40 }) + arrow(146, 92, 182, 92) + p('M60 52 q0 -14 12 -14 q14 0 12 12 q-2 7 -10 10 v8', 'none', 5, '#dc2626') + c(74, 78, 3.4, '#dc2626', 0),
    good: () => ground() + r(210, 40, 90, 60, '#fff') + sign(234, 68, 'warn', 0.9) + sign(274, 68, 'ok', 0.8) + tube([[222, 100], [216, G]], WOOD, 3) + tube([[288, 100], [294, G]], WOOD, 3) + fig({ x: 178, vest: '#bef264', helmet: '#f8fafc', h1: { o: [30, -10] } }) + fig({ x: 60, y: 126, s: 0.92 }) + fig({ x: 108, y: 126, s: 0.92, shirt: '#16a34a', skin: '#b97a4a', h1: { o: [18, 14] } }) + paper(130, 104, { ok: true, s: 0.7 }),
  },
  inspect: {
    bad: () => ground() + scaf(180, 110, [116, 64], { rails: false, top: 30, brace: false }) + at(180, 116, r(-20, 4, 60, 6, WOOD), { rot: 14 }) + fig({ x: 112, face: -1, helmet: '#f8fafc', h1: { o: [14, -12] } }) + phone(94, 72) + burst(286, 116, 11),
    good: () => ground() + scaf(180, 110, [116, 64], { top: 32 }) + fig({ x: 116, helmet: '#f8fafc', vest: '#bef264', h1: { o: [26, 10] }, h2: { o: [30, -18] } }) + paper(146, 100, { ok: true, s: 1 }) + sign(218, 146, 'ok'),
  },
  work_above: {
    bad: () => scaf(120, 130, [84], { rails: false, top: 40 }) + ground() + fig({ x: 160, y: 40, s: 0.8, lean: 20, h1: { o: [28, 6] }, tool: hammer(184, 34, 60) }) + sparks(210, 74, 1) + r(206, 96, 12, 9, '#b6bcc6', { rot: 30 }) + arrow(230, 92, 230, 118) + fig({ x: 206, y: 134, s: 0.78, helmet: null, mood: 'ouch', lean: 14 }) + burst(214, 82 + 8, 9),
    good: () => ground() + scaf(180, 110, [90], { top: 46 }) + fig({ x: 230, y: 46, s: 0.8, h1: { o: [24, 12] } }) + barrier(172, 126) + fig({ x: 84, helmet: '#f8fafc', vest: '#bef264', h1: { o: [24, 6] } }) + paper(114, 90, { ok: true }) + fig({ x: 34, y: 128, s: 0.88, shirt: '#16a34a' }),
  },
  emergency_call: {
    bad: () => ground() + lying(196) + fig({ x: 118, face: -1, h1: { o: [12, 28] } }) + r(20, 120, 30, 56, '#dc2626') + ext(36, 170, 0.8) + r(12, 128, 56, 48, WOOD) + r(18, 100, 40, 28, WOOD),
    good: () => ground() + lying(226, G - 8, { mood: 'worry' }) + fig({ x: 96, h1: { o: [10, -15] }, h2: { o: [30, 8] } }) + phone(108, 68) + r(26, 60, 34, 28, '#16a34a', { rx: 4 }) + r(39, 64, 8, 20, '#fff', { sw: 0 }) + r(33, 70, 20, 8, '#fff', { sw: 0 }) + cone(150) + cone(298),
  },
};

/** One portrait per occupation: the worker in the right protective equipment, with the tools of the trade. */
export const HEROES = {
  labourer: () => fig({ x: 128, gloves: GL, h1: { o: [28, 20] }, h2: { o: [24, 22] } }) + at(212, G, p('M-40 -46 H36 L16 -14 H-24 Z', '#16a34a') + tube([[-40, -46], [-62, -52]], '#374151', 4) + c(8, -9, 10, '#374151') + line([[-30, -14], [-34, 0]], '#1f2937', 4)) + bag(186, 128, 40),
  formwork: () => r(196, 40, 14, 136, WOOD) + r(196, 60, 60, 10, WOOD) + r(196, 120, 60, 10, WOOD) + prop(270, 60, G) + fig({ x: 128, glasses: true, ears: true, gloves: GL, harness: true, h1: { o: [30, 2] }, tool: hammer(160, 90, 40, 1.2) }),
  rebar: () => rebar(200, 300, G, 80, 6, true) + line([[196, 130], [304, 130]], '#92400e', 3) + line([[196, 150], [304, 150]], '#92400e', 3) + fig({ x: 138, glasses: true, gloves: GL, harness: true, h1: { o: [32, 14] }, h2: { o: [28, 24] } }) + tube([[172, 100], [186, 112]], '#dc2626', 4),
  concrete: () => p('M150 176 Q230 146 314 176 Z', CONC) + fig({ x: 128, boots: '#111827', glasses: true, gloves: GL, h1: { o: [32, 6] }, h2: { o: [30, 16] } }) + hose('M320 20 Q220 0 166 70 L164 100 L192 150', '#64748b'),
  scaffolder: () => scaf(196, 90, [120, 70], { top: 40 }) + fig({ x: 122, gloves: GL, harness: true, h1: { o: [24, -6] }, h2: { o: [20, 14] } }) + tube([[150, 20], [142, 150]], STEEL, 4),
  mason: () => blocks(206, G, 4, 7) + fig({ x: 128, glasses: true, gloves: GL, h1: { o: [30, 6] }, h2: { o: [30, 18] } }) + r(154, 80, 36, 22, '#b6bcc6') + bucket(74, G, '#94a3b8'),
  plasterer: () => wall(230, 90, 0, 176, '#e7dcc6') + p('M230 40 q30 30 10 70 q30 20 80 10 V0 H230 Z', '#cbbd9e', 0) + fig({ x: 158, glasses: true, gloves: GL, h1: { o: [34, -10] }, h2: { o: [14, 24] } }) + r(198, 62, 9, 34, STEEL) + r(156, 112, 32, 6, WOOD) + bucket(80, G, '#94a3b8', 1.3),
  tiler: () => fig({ x: 138, glasses: true, ears: true, gloves: GL, knees: true, h1: { o: [24, 22] }, h2: { o: [28, 18] }, tool: r(158, 78, 36, 36, '#e7c9a0') }) + [0, 1, 2].map((i) => r(220 + i * 3, 168 - i * 8, 60, 8, '#e7c9a0')).join('') + bucket(76, G, '#94a3b8'),
  painter: () => wall(236, 84, 0, 176, '#dbeafe') + p('M236 0 h60 v110 h-60 Z', '#60a5fa', 0) + fig({ x: 152, glasses: true, mask: 'chem', gloves: GL, h1: { o: [32, -12] } }) + tube([[184, 76], [212, 56]], '#374151', 3) + r(212, 36, 12, 34, '#60a5fa', { rx: 4 }) + bucket(92, G, '#60a5fa', 1.2),
  drywall: () => tube([[250, 10], [250, G]], STEEL, 4) + tube([[300, 10], [300, G]], STEEL, 4) + sheet(196, 24, 64, 152, '#f1f5f9') + fig({ x: 140, glasses: true, mask: true, gloves: GL, h1: { o: [28, 0] }, tool: drill(162, 86, { s: 0.8 }) }),
  carpenter: () => r(182, 128, 120, 10, STEEL) + line([[192, 138], [186, G]], '#1f2937', 5) + line([[290, 138], [296, G]], '#1f2937', 5) + p('M226 120 Q228 98 250 98 Q272 98 272 120 Z', YEL) + r(196, 120, 96, 8, WOOD) + fig({ x: 124, ...PPE, h1: { o: [30, 16] }, h2: { o: [26, 22] } }) + tube([[154, 102], [196, 122]], '#dc2626', 3.6),
  waterproofing: () => r(206, 150, 90, 26, '#1f2937', { rx: 12 }) + c(284, 163, 6, '#64748b') + fig({ x: 126, lean: 6, glasses: true, gloves: '#92400e', shirt: '#92400e', h1: { o: [30, 14] } }) + tube([[164, 102], [196, 130]], STEEL, 3) + at(198, 132, flame(0, 0, 0.8), { rot: 110 }) + cyl(66, G, '#2563eb'),
  electrician: () => board(206, 44, { w: 76, h: 96 }) + fig({ x: 136, glasses: true, gloves: '#dc2626', h1: { o: [30, -2] }, h2: { o: [22, 20] } }) + r(164, 74, 12, 24, YEL) + line([[176, 78], [204, 74]], '#1f2937', 2.4) + tube([[244, 140], [244, G]], STEEL, 4),
  plumber: () => tube([[210, 0], [210, 110], [290, 110], [290, G]], '#94a3b8', 12) + c(210, 60, 12, '#dc2626') + fig({ x: 138, glasses: true, gloves: GL, h1: { o: [32, -4] }, h2: { o: [20, 22] } }) + at(170, 80, tube([[0, 0], [30, -10]], '#dc2626', 5) + p('M28 -18 l14 -4 l2 8 l-8 4 l6 6 l-10 4 Z', STEEL)),
  welder: () => r(200, 130, 90, 10, '#64748b') + line([[210, 140], [210, G]], '#1f2937', 5) + line([[280, 140], [280, G]], '#1f2937', 5) + fig({ x: 138, weld: true, vest: null, shirt: '#92400e', gloves: '#92400e', h1: { o: [32, 16] }, h2: { o: [28, 24] } }) + line([[172, 102], [206, 126]], '#374151', 4) + sparks(208, 124, 1, 7) + cyl(70, G, '#dc2626') + cyl(90, G, '#2563eb'),
  steel: () => r(276, 20, 18, 156, '#b45309') + beam(180, 60, 100, 16) + fig({ x: 128, glasses: true, gloves: GL, harness: true, h1: { o: [32, -8] }, h2: { o: [22, 20] } }) + tube([[160, 78], [186, 68]], STEEL, 4) + c(274, 68, 3, '#e5e7eb', 1) + c(284, 68, 3, '#e5e7eb', 1),
  glazier: () => sheet(196, 30, 90, 146, '#a5e3f7') + line([[210, 60], [240, 40]], '#fff', 4) + line([[210, 84], [264, 48]], '#fff', 4) + fig({ x: 164, glasses: true, gloves: '#16a34a', harness: true, h1: { o: [32, 4] }, h2: { o: [32, 24] } }) + c(204, 90, 8, '#374151') + c(204, 112, 8, '#374151'),
  roofer: () => p('M0 200 V170 L320 100 V200 Z', '#d08968') + Array.from({ length: 9 }, (_, i) => line([[i * 38, 170 - i * 8.3], [i * 38, 200]], '#9a5b3f', 2)).join('') + fig({ x: 150, y: 86, gloves: GL, lan: [40, 150], h1: { o: [24, 14] }, h2: { o: [28, 8] }, f1: [160, 132], f2: [138, 137] }) + sheet(172, 66, 46, 30, '#b45309', -12),
  earthworks: () => ground(G, EARTH) + soil(196, G, 110, 34) + fig({ x: 134, gloves: GL, h1: { o: [24, 18] }, h2: { o: [18, -4] }, tool: tube([[140, 60], [188, 156]], WOOD, 3.6) + p('M180 154 l16 -6 l6 20 l-10 6 Z', '#6b7280') }),
  pipelayer: () => ground(G, EARTH) + [[214, 156], [254, 156], [294, 156], [234, 122], [274, 122]].map(([a, b]) => extpipe(a, b, 19)).join('') + fig({ x: 132, glasses: true, gloves: GL, h1: { o: [26, 8] }, h2: { o: [18, 24] } }) + r(154, 82, 14, 22, YEL),
  paving: () => ground(G, EARTH) + [0, 1, 2, 3].map((i) => r(190 + i * 30, 168, 28, 8, i % 2 ? '#94a3b8' : '#c08457')).join('') + [0, 1, 2].map((j) => blocks(238, 160 - j * 0, 3, 3, { fill: '#c08457', bw: 20, bh: 10 })).slice(0, 1).join('') + fig({ x: 128, glasses: true, ears: true, gloves: GL, knees: true, h1: { o: [28, 14] }, h2: { o: [24, 20] } }) + r(152, 92, 26, 13, '#c08457'),
  asphalt: () => ground(G, '#374151') + roller(236, G, { s: 0.95 }) + fig({ x: 94, gloves: '#92400e', h1: { o: [22, 20] }, h2: { o: [16, 0] }, tool: tube([[100, 72], [146, 168]], WOOD, 3.6) + r(134, 164, 32, 6, '#475569') }),
  operator: () => ground(G, EARTH) + excavator(182, G, { person: 'ears', arm: [[48, -52], [90, -8]] }) + fig({ x: 62, ears: true, h1: { o: [14, -28] } }),
  piling: () => ground(G, EARTH) + tube([[236, 0], [236, G]], '#64748b', 9) + [20, 48, 76, 104, 132].map((y) => p(`M214 ${y + 10} Q236 ${y + 20} 258 ${y}`, 'none', 7, '#475569')).join('') + barrier(170, 46) + fig({ x: 110, glasses: true, ears: true, gloves: GL, h1: { o: [22, 8] } }),
  crane: () => ground(G, CONC) + mobileCrane(190, G, { len: 130, ang: 66 }) + load(236, 92, 40, r(-20, 0, 40, 22, WOOD), { top: 24 }) + fig({ x: 60, gloves: GL, h1: { o: [24, 6] } }) + paper(90, 90, { ok: true, s: 0.9 }),
  signaller: () => load(232, 60, 80, r(-40, 0, 80, 28, WOOD)) + fig({ x: 122, vest: '#bef264', gloves: GL, h1: { o: [18, -30] }, h2: { o: [-24, -6] } }) + p('M140 56 v-14', 'none', 0),
  driver: () => ground(G, '#4b5563') + truck(206, G, { s: 1.1 }) + fig({ x: 74, gloves: GL, h1: { o: [28, 6] } }),
  concrete_cutting: () => slab(196, 110, 124, 66) + fig({ x: 118, ...PPE, lean: 10, h1: { o: [30, 22] }, h2: { o: [40, 16] }, tool: grinder(150, 104, { s: 1.2 }) }) + drops(200, 98, 5) + hose('M320 40 Q230 30 204 100'),
  demolition: () => p('M214 176 V60 l14 12 l16 -20 l18 16 l20 -14 l38 10 V176 Z', '#d6a08a') + [84, 110, 136].map((y) => line([[214, y + 12], [320, y + 12]], '#9a5b3f', 2)).join('') + fig({ x: 128, ...PPE, h1: { o: [28, 8] }, h2: { o: [22, 16] } }) + hammer(157, 100, 40, 1.8),
  traffic: () => ground(G, '#4b5563') + fig({ x: 128, vest: '#bef264', gloves: '#f8fafc', h1: { o: [32, -14] }, h2: { o: [-6, 32] } }) + tube([[162, 74], [162, 100]], WOOD, 3) + c(162, 58, 18, '#dc2626') + r(151, 54, 22, 8, '#fff', { sw: 0 }) + cone(214) + cone(244) + barrier(264, 50),
  foreman: () => scaf(208, 90, [120, 70], { top: 40 }) + fig({ x: 128, helmet: '#f8fafc', vest: '#bef264', h1: { o: [24, 12] }, h2: { o: [20, 18] } }) + paper(158, 100, { ok: true, s: 1.2 }),
};

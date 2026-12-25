// One long climbing rope, drawn with plain WebGL2. It follows a path given in page pixels and can be pulled along it.
// Two canvases share the path: points with z below -12 are drawn behind the page's words, the rest in front.

const SIDES = 14, STEP = 5;

/** The word "hunch" as one stroke. x runs right, y runs down, the letters stand on 0 and are 100 tall. */
const H = [[18, -34, 0], [52, -92, 0], [84, -168, 0], [96, -224, 4], [84, -258, 14], [60, -256, 22], [44, -214, 26], [38, -150, 27], [36, -80, 25], [37, -28, 18], [46, -4, 10], [59, -12, 4], [66, -52, 0], [86, -92, 0], [112, -95, 0], [127, -64, 0], [130, -26, 0], [146, -2, 0], [168, -10, 0]];
export const WORD = [
  ...H,
  [186, -42, 0], [198, -84, 2], [209, -98, 8], [219, -86, 12], [219, -36, 8], [234, -4, 2], [258, -8, 0], [276, -42, 0], [285, -84, 2], [296, -98, 8], [306, -86, 12], [306, -32, 6], [320, -2, 0], [338, -14, 0], // u
  [350, -48, 0], [360, -84, 2], [371, -98, 8], [381, -84, 13], [381, -28, 11], [391, -5, 6], [403, -18, 2], [410, -58, 0], [430, -93, 0], [456, -94, 0], [470, -62, 0], [472, -24, 0], [486, -3, 0], [505, -20, 0], // n
  [512, -56, 0], [530, -92, 0], [562, -104, 4], [584, -90, 10], [576, -72, 16], [554, -76, 20], [538, -60, 18], [537, -28, 12], [556, -3, 4], [586, -8, 0], // c
  ...H.map(([x, y, z]) => [x + 588, y, z]),
];
export const WORD_WIDTH = 756;

/** A tick, drawn the way a hand does it. */
export const TICK = [[0, -118, 0], [34, -96, 0], [70, -44, 0], [98, -6, 0], [116, -14, 6], [150, -96, 8], [204, -190, 4], [276, -282, 0], [330, -330, 0]];

/** A smooth curve through points, as evenly spaced samples [x, y, z, s]. */
export function curve(points, step = STEP) {
  const out = [], P = i => points[Math.min(points.length - 1, Math.max(0, i))];
  let s = 0, last = null;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const d = (a, b) => Math.max(1e-3, Math.hypot(a[0] - b[0], a[1] - b[1]) ** 0.5);
    const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), n = Math.max(8, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.5));
    for (let k = 0; k < n; k++) {
      const t = t1 + (t2 - t1) * k / n, q = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const a1 = (t1 - t) / t1 * p0[c] + t / t1 * p1[c], a2 = (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c], a3 = (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c];
        const b1 = (t2 - t) / t2 * a1 + t / t2 * a2, b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
        q[c] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
      }
      if (!last) { out.push([...q, 0]); last = q; continue; }
      const l = Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]);
      if (l >= step) { s += l; out.push([...q, s]); last = q; }
    }
  }
  return out;
}

const VERT = `#version 300 es
in vec3 c; in vec3 n; in vec2 sa; in vec2 or;
uniform vec2 view, ends; uniform float scroll, radius, hits; uniform vec3 mouse; uniform vec4 wave;
out vec3 N; out vec2 uv; out float O, Z;
void main(){
  float e = min(sa.x - ends.x, ends.y - sa.x);
  float k = e <= 0. ? 0. : sqrt(1. - pow(1. - min(e / (radius * 1.1), 1.), 2.));
  vec3 p = c;
  vec2 d = p.xy - mouse.xy; float f = mouse.z * exp(-dot(d, d) / 16000.);
  p.xy += normalize(d + .01) * f; p.z += f * .4;
  float w = abs(sa.x - wave.x) - wave.y; p.y += wave.z * sin(w * .045) * exp(-w * w / 9000.);
  p += n * min(radius * k, or.y);
  N = n; uv = vec2(sa.x - ends.y, sa.y); O = or.x; Z = c.z;
  gl_Position = vec4(p.x / view.x * 2. - 1., 1. - (p.y - scroll) / view.y * 2., -p.z / 900., 1.);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec3 N; in vec2 uv; in float O, Z; out vec4 o;
uniform float radius, side; uniform vec2 ends; uniform vec3 base, fleck, light; uniform float night;
void main(){
  if (side * (Z + 12.) < 0.) discard;
  // The woven cover: strands run round the rope both ways and pass over and under each other.
  float turn = uv.y * 16., along = uv.x / (radius * .52);
  vec2 g = vec2(turn + along, turn - along) * .5, id = floor(g), f = fract(g) - .5;
  bool over = mod(id.x + id.y, 2.) < 1.;
  float across = over ? f.x : f.y, lengthw = over ? f.y : f.x, strand = mod(over ? id.x : id.y, 16.);
  float bump = cos(across * 3.14159) * (.72 + .28 * cos(lengthw * 3.14159));
  vec3 col = base;
  if (over ? strand < 2. : strand > 13.) col = fleck;
  else if (over && strand > 7. && strand < 9.) col = light;
  vec3 n = normalize(N);
  vec3 t = normalize(cross(n, vec3(0., 0., 1.)) + vec3(1e-4));
  n = normalize(n + t * across * .62 * (over ? 1. : -1.) + vec3(0., 0., .001));
  vec3 L = normalize(vec3(-.42, -.62, .72));
  float diff = max(dot(n, L), 0.), wrap = .5 + .5 * dot(n, L), edge = pow(clamp(n.z, 0., 1.), .55);
  float spec = pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), 26.);
  float shade = (.24 + .5 * wrap + .52 * diff) * mix(.5, 1., bump) * mix(.42, 1., edge) * (1. - .62 * O);
  vec3 c = col * shade * mix(1., .92, night) + vec3(.09, .1, .13) * spec * bump * (1. - O) + base * .1 * (1. - edge) * night;
  // the cut end shows its white core
  float tip = min(-uv.x, uv.x + (ends.y - ends.x));
  if (tip < radius * .3) c = mix(c, light * (.55 + .5 * wrap), .85);
  o = vec4(pow(c, vec3(.9)), 1.);
}`;
const SHADE_VERT = `#version 300 es
in vec3 c; in vec3 n; in vec2 sa; in vec2 or;
uniform vec2 view, ends; uniform float scroll, radius; uniform vec3 mouse; uniform vec4 wave;
out float q, e, Z;
void main(){
  vec3 p = c; vec2 d = p.xy - mouse.xy; float f = mouse.z * exp(-dot(d, d) / 16000.); p.xy += normalize(d + .01) * f;
  float w = abs(sa.x - wave.x) - wave.y; p.y += wave.z * sin(w * .045) * exp(-w * w / 9000.);
  float h = max(p.z, 0.) + f * .5;
  p.xy += vec2(.42, .78) * (radius * .6 + h * .7) + n.xy * min(radius * 1.75 + h * .35, or.y);
  q = n.z; e = min(sa.x - ends.x, ends.y - sa.x); Z = c.z;
  gl_Position = vec4(p.x / view.x * 2. - 1., 1. - (p.y - scroll) / view.y * 2., 0., 1.);
}`;
const SHADE_FRAG = `#version 300 es
precision highp float; in float q, e, Z; out vec4 o; uniform float radius, side, night;
void main(){ if (side * (Z + 12.) < 0. || q < 0.) discard; float a = q * q * smoothstep(-.2 * radius, radius * 1.4, e) * mix(.3, .6, night) * (1. - smoothstep(0., 160., Z) * .5); o = vec4(vec3(.02, .03, .08) * a, a); }`;

function program(gl, v, f, names) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  names.forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
  const u = {};
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

/** Turn samples into the rope's skin. */
function mesh(line, radius) {
  const n = line.length, skin = new Float32Array(n * (SIDES + 1) * 10), index = new Uint32Array((n - 1) * SIDES * 6);
  // Where one part of the rope lies over another, the lower part is darker.
  const cell = radius * 4, grid = new Map(), key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
  line.forEach((p, i) => { const k = key(p[0], p[1]); grid.has(k) ? grid.get(k).push(i) : grid.set(k, [i]); });
  const shadeAt = i => {
    const [x, y, z, s] = line[i]; let o = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of grid.get(key(x + a * cell, y + b * cell)) || []) {
      const q = line[j];
      if (Math.abs(q[3] - s) < radius * 5 || q[2] - z < radius * 0.35) continue;
      o = Math.max(o, 1 - Math.hypot(q[0] + radius * 0.5 - x, q[1] + radius * 0.8 - y) / (radius * 2.6));
    }
    return Math.max(0, o);
  };
  let u = [0, 0, 1], a = 0, c = 0;
  for (let i = 0; i < n; i++) {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1;
    const t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l], k = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
    u = u.map((v, j) => v - k * t[j]); const m = Math.hypot(...u) || 1; u = u.map(v => v / m);
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], [x, y, z, s] = line[i], occ = shadeAt(i);
    const bend = [0, 1, 2].map(j => (p[j] + q[j] - 2 * line[i][j]) / Math.max(1, (l / 2) ** 2));
    for (let j = 0; j <= SIDES; j++) {
      const g = j / SIDES * Math.PI * 2, cs = Math.cos(g), sn = Math.sin(g);
      const N = [0, 1, 2].map(m => u[m] * cs + w[m] * sn), into = N[0] * bend[0] + N[1] * bend[1] + N[2] * bend[2];
      skin.set([x, y, z, ...N, s, j / SIDES, occ, into > 1e-4 ? 0.92 / into : 1e4], a); a += 10;
      if (i < n - 1 && j < SIDES) { const v = i * (SIDES + 1) + j; index.set([v, v + 1, v + SIDES + 1, v + 1, v + SIDES + 2, v + SIDES + 1], c); c += 6; }
    }
  }
  return { skin, index };
}

/** Draws the rope on two canvases. Returns null when the browser has no WebGL2. */
export function createRope(back, front) {
  const layers = [];
  for (const [canvas, side] of [[back, -1], [front, 1]]) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return null;
    layers.push({ canvas, gl, side, skin: program(gl, VERT, FRAG, ['c', 'n', 'sa', 'or']), shade: program(gl, SHADE_VERT, SHADE_FRAG, ['c', 'n', 'sa', 'or']) });
  }
  const it = { radius: 12, ends: [0, 0], scroll: 0, mouse: [0, 0, 0], wave: [0, 0, 0, 0], colors: { base: [0.1, 0.2, 1], fleck: [1, 0.35, 0.12], light: [0.95, 0.96, 1] }, night: 0, length: 0 };
  let w = 0, h = 0, line = [];
  it.setPath = (points, radius) => {
    line = curve(points, Math.max(3, radius * 0.36)); it.radius = radius; it.length = line.at(-1)[3]; it.line = line;
    const m = mesh(line, radius);
    for (const L of layers) {
      const { gl } = L;
      gl.deleteVertexArray(L.vao); L.bufs?.forEach(b => gl.deleteBuffer(b));
      const buf = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
      L.vao = gl.createVertexArray(); gl.bindVertexArray(L.vao);
      L.bufs = [buf(gl.ARRAY_BUFFER, m.skin), buf(gl.ELEMENT_ARRAY_BUFFER, m.index)];
      [3, 3, 2, 2].reduce((at, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, at * 4); return at + n; }, 0);
      gl.bindVertexArray(null);
    }
  };
  it.resize = (width, height, dpr) => { w = width; h = height; for (const { canvas } of layers) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } };
  it.draw = () => {
    if (!line.length || !w) return;
    // Only the rings near the screen are sent to be drawn.
    const top = it.scroll - 200, bottom = it.scroll + h + 200, runs = [];
    let from = -1;
    for (let i = 0; i <= line.length; i++) {
      const p = line[i], on = p && p[1] > top && p[1] < bottom && p[3] >= it.ends[0] - 20 && p[3] <= it.ends[1] + 20;
      if (on && from < 0) from = i;
      if (!on && from >= 0) { if (i - from > 1) runs.push([from, i]); from = -1; }
    }
    for (const L of layers) {
      const { gl, side } = L;
      gl.viewport(0, 0, L.canvas.width, L.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (const [k, { p, u }] of [L.shade, L.skin].entries()) {
        gl.useProgram(p); gl.bindVertexArray(L.vao);
        gl.uniform2f(u.view, w, h); gl.uniform2f(u.ends, ...it.ends); gl.uniform1f(u.scroll, it.scroll); gl.uniform1f(u.radius, it.radius); gl.uniform3f(u.mouse, ...it.mouse); gl.uniform4f(u.wave, ...it.wave); gl.uniform1f(u.side, side); gl.uniform1f(u.night, it.night);
        if (k) { gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); for (const n of ['base', 'fleck', 'light']) gl.uniform3f(u[n], ...it.colors[n]); }
        else { gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); }
        for (const [a, b] of runs) gl.drawElements(gl.TRIANGLES, (b - a - 1) * SIDES * 6, gl.UNSIGNED_INT, a * SIDES * 6 * 4);
      }
    }
  };
  /** Where along the rope a page point is closest: { s, d }. */
  it.nearest = (x, y) => { let best = { s: 0, d: Infinity }; for (const p of line) { if (p[3] < it.ends[0] || p[3] > it.ends[1]) continue; const d = Math.hypot(p[0] - x, p[1] - y); if (d < best.d) best = { s: p[3], d }; } return best; };
  return it;
}

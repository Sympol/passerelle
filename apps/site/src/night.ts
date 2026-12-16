// The night at the end of the home page: the symbol's two banks on the horizon, lit from behind.
// The line the reader followed from the first step comes down from the page, touches the wide bank
// and lights it; the light then goes down to the golden point and up the narrow bank, at the pace
// of the scroll. Below the horizon the water gives it back, dimmer.
// One hue, cobalt, from the tokens. The CSS gradient behind the canvas stays when WebGL is missing.

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform vec4 bank; // left edge, horizon (from the top), radius of the wide bank, radius of the narrow one
uniform float time, lit;
uniform vec3 c0, c1, c2, c3, c4, c5;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// d: distance outside the edge. along: how far the payment has gone, 0 to 1 over both banks.
float edge(float d, float along, float r) {
  float flow = noise(vec2(along * 5.0 - time * 0.13, time * 0.05));
  float rays = noise(vec2(along * 55.0 - time * 0.34, d / r * 0.8 + time * 0.08)) * 0.618 + noise(vec2(along * 144.0 - time * 0.55, 3.0)) * 0.382;
  float reach = r * (0.04 + 0.3 * flow * flow + 0.21 * flow * rays);
  float on = smoothstep(-0.1, 0.1, lit * 1.2 - 0.1 - clamp(along, 0.0, 1.0));
  float glow = d > 0.0 ? exp(-d / reach) : exp(d / (r * 0.021));
  return on * glow * (0.34 + 0.5 * flow + 0.16 * rays);
}
vec3 ramp(float v) {
  v = clamp(v, 0.0, 1.0) * 5.0;
  vec3 c = mix(c0, c1, smoothstep(0.0, 1.0, v));
  c = mix(c, c2, smoothstep(1.0, 2.0, v));
  c = mix(c, c3, smoothstep(2.0, 3.0, v));
  c = mix(c, c4, smoothstep(3.0, 4.0, v));
  return mix(c, c5, smoothstep(4.0, 5.0, v));
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  float R = bank.z, r = bank.w, h = bank.y - px.y, water = step(h, 0.0);
  vec2 p = vec2(px.x - bank.x, h);
  if (h < 0.0) {
    float deep = -h;
    p.y = deep * 1.618;
    p.x += (noise(vec2(p.x * 0.005, deep * 0.089 - time * 0.34)) - 0.5) * (8.0 + deep * 0.34);
  }
  // Past the top of its quarter disc each bank runs level to the edge of the screen.
  vec2 a = p, b = vec2(p.x - R - r, p.y);
  float da = length(vec2(max(a.x, 0.0), a.y)) - R, db = length(vec2(min(b.x, 0.0), b.y)) - r;
  float half_pi = 1.5708, total = R + r;
  float along_a = R / total * atan(a.x, max(a.y, 0.001)) / half_pi;
  float along_b = R / total + r / total * (1.0 - atan(-b.x, max(b.y, 0.001)) / half_pi);
  float light = max(edge(da, along_a, R), edge(db, along_b, r * 1.272));

  // The sky: night at the top, light gathering over the horizon, one slow drift across it.
  float outside = smoothstep(-0.02 * R, 0.2 * R, min(da, db));
  float drift = noise(vec2(p.x / R * 1.6 - time * 0.06, p.y / R * 1.3 + time * 0.04));
  float low = exp(-max(p.y, 0.0) / (R * 0.618));
  float v = 0.04 + lit * (low * 0.13 + outside * (0.05 + 0.3 * low * low) * (0.4 + 1.2 * drift)) + light * 0.89;
  float glint = 0.72 + 0.56 * noise(vec2(p.x * 0.013, h * 0.144 + time * 0.55));
  v = mix(v, 0.03 + v * 0.5 * glint * exp(h / (R * 0.5)), water);

  // Film grain: an even tooth, and a few specks that catch the light.
  float g = hash(gl_FragCoord.xy + 7.0);
  v += (g - 0.5) * (0.04 + 0.1 * v);
  v += smoothstep(0.965, 1.0, hash(gl_FragCoord.yx + 89.0)) * (0.03 + 0.26 * v);
  gl_FragColor = vec4(ramp(v), 1.0);
}`;

export function night(el: HTMLElement, motion: boolean) {
  const canvas = el.querySelector('canvas');
  const horizon = el.querySelector<HTMLElement>('[data-horizon]');
  const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!canvas || !horizon || !gl) return;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = { size: at('size'), bank: at('bank'), time: at('time'), lit: at('lit') };

  const style = getComputedStyle(el);
  for (const i of [0, 1, 2, 3, 4, 5]) {
    const hex = Number.parseInt(style.getPropertyValue(`--night-${i}`).trim().slice(1), 16);
    gl.uniform3f(at(`c${i}`), (hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  }

  const way = document.querySelector<SVGSVGElement>('[data-way]');
  const line = way?.querySelector('path');
  let drawn = 0; // the line, then the light: how far the reader has brought each, 0 to 1
  let lit = motion ? 0 : 1;
  let goal = 0;
  let clock = 34; // a moment when both banks are lit: the still frame under reduced motion
  let last = 0;
  let frame = 0;
  const draw = () => {
    gl.uniform1f(uniforms.time, clock);
    gl.uniform1f(uniforms.lit, lit);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  // 1 pixel of light per CSS pixel: soft shapes need no more, and the grain keeps its size on every screen.
  const layout = () => {
    const box = el.getBoundingClientRect();
    const h = horizon.getBoundingClientRect();
    canvas.width = Math.round(box.width);
    canvas.height = Math.round(box.height);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.size, canvas.width, canvas.height);
    gl.uniform4f(uniforms.bank, h.left - box.left, h.bottom - box.top, h.width * 0.618, h.width * 0.382);
    draw();
  };
  new ResizeObserver(layout).observe(el);
  if (!motion) return;

  // Where the reader is: the same height as on the path above, 66% down the screen. Both the line and
  // the light only go forward, and the light is whole before the page ends.
  const follow = () => {
    const reader = innerHeight * 0.66;
    const box = horizon.getBoundingClientRect();
    const top = box.bottom - box.width * 0.618; // the wide bank's
    if (way && line && way.clientHeight) {
      const start = way.getBoundingClientRect().top;
      const sky = top - el.getBoundingClientRect().top;
      const length = line.getTotalLength() - 89; // the last 89 run behind the night's corner
      drawn = Math.max(drawn, Math.min(1, (reader - start) / (top - start)));
      const at = drawn * (length + sky);
      line.style.strokeDashoffset = String(1 - Math.min(1, at / (length + 89)));
      el.style.setProperty('--fall', String(Math.min(1, Math.max(0, (at - length) / sky))));
    }
    const left = document.documentElement.scrollHeight - innerHeight - scrollY; // what remains to scroll
    const rest = Math.min(box.bottom - innerHeight * 0.5, left - 21);
    goal = Math.max(goal, Math.min(1, (reader - top) / Math.max(1, reader - top + rest)));
  };

  // 30 images a second are enough for a light this slow, and only while it is on screen.
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    follow();
    if (now - last < 32) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    lit += (goal - lit) * (1 - Math.exp(-dt * 3.4)); // catches up gently after a jump
    draw();
  };
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry?.isIntersecting) frame = requestAnimationFrame(tick);
  }, { rootMargin: '34% 0px' }).observe(el);
}

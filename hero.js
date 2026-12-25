// Le décor de la carte « Journée » : des plis de chrome irisé dessinés par la carte graphique.
// L'image est fixe (batterie) et ne s'écoule qu'un instant, à chaque case cochée.

const VERTEX = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
const FRAGMENT = `
precision highp float;
uniform vec2 size; uniform float t; uniform vec4 one; uniform vec3 two;
float height(vec2 p) {
  p += .32 * vec2(sin(p.y * 1.9 + t), sin(p.x * 1.6 - t * .8));
  p += .16 * vec2(sin(p.y * 3.7 - t * .6 + 1.7), sin(p.x * 3.1 + 2.3));
  float fold = sin(p.x * 4.2 + .9 * sin(p.y * 1.3 + 1.));
  return fold + .28 * sin(p.x * 9.5 + p.y * 2.2 + t);
}
void main() {
  vec2 q = (gl_FragCoord.xy - .5 * size) / min(size.x, size.y * 1.5);
  vec2 p = mat2(.77, -.64, .64, .77) * q * vec2(1.55, 1.55) + vec2(.35, .1);
  float e = .004, h = height(p);
  vec2 g = vec2(height(p + vec2(e, 0.)) - h, height(p + vec2(0., e)) - h) / e;
  vec3 n = normalize(vec3(-g * .34, 1.));
  float a = n.x * 2.6 + n.y * 1.7 + h * .35;
  float sheen = pow(.5 + .5 * sin(a * 3.1 + .4), 7.);
  float edge  = pow(.5 + .5 * sin(a * 6.3 + 2.1), 26.);
  float rim   = pow(1. - n.z, 2.4);
  vec3 film = .5 + .5 * cos(6.2832 * (a * .62 + h * .3 + vec3(.02, .36, .64)));
  film = mix(vec3(dot(film, vec3(.33))), film, .62) * vec3(.94, .92, 1.08);
  // Un jour de fête, deux couleurs remplacent l'irisé ; one.a dit à quel point.
  film = mix(film, mix(one.rgb, two, smoothstep(.25, .75, .5 + .5 * sin(a * 2.4 + h * 1.3 + p.x))) * 1.25, one.a);
  float zone = smoothstep(-.35, .9, sin(p.y * 2.1 + p.x * .8 + 1.2 + t * .5));
  vec3 color = vec3(.52, .55, .64) * sheen * .5;
  color += film * sheen * zone * 1.05;
  color += mix(vec3(.85, .88, 1.), film, .35) * edge * (.25 + .75 * zone) * .8;
  color += vec3(.30, .33, .46) * rim * .28;
  gl_FragColor = vec4(pow(color, vec3(1.15)), 1.);
}`;

export function createHero() {
  const canvas = document.createElement('canvas');
  canvas.className = 'art';
  canvas.setAttribute('aria-hidden', 'true');
  let gl = null, asked = false, drawn = '';
  // Le décor se prépare après le premier affichage, pour ne pas retarder l'ouverture. Sans WebGL, le dégradé CSS de .hero suffit.
  const prepare = () => {
    if (asked) return;
    asked = true;
    requestAnimationFrame(() => setTimeout(() => {
      gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
      if (!gl) return;
      setup();
      draw();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) canvas.animate([{ opacity: 0 }, { opacity: 1 }], 350);
    }));
  };

  let size, time, one, two, tones = null;
  const setup = () => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
    size = gl.getUniformLocation(program, 'size');
    time = gl.getUniformLocation(program, 't');
    [one, two] = ['one', 'two'].map(name => gl.getUniformLocation(program, name));
  };

  let phase = 0.6, frame = 0;
  const draw = () => {
    if (!gl) return prepare();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (!w || !h || gl.isContextLost()) return;
    const now = [w, h, phase, tones].join(); // déjà dessiné à l'identique : rien à refaire
    if (now === drawn) return;
    drawn = now;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(size, w, h);
    gl.uniform1f(time, phase);
    gl.uniform4f(one, ...(tones?.[0] ?? [0, 0, 0]), tones ? .88 : 0);
    gl.uniform3f(two, ...(tones?.[1] ?? [0, 0, 0]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const flow = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cancelAnimationFrame(frame);
    const from = phase, start = performance.now();
    const step = now => {
      const k = Math.min((now - start) / 1400, 1);
      phase = from + 0.55 * (1 - (1 - k) ** 3);
      draw();
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { drawn = ''; setup(); draw(); });
  new ResizeObserver(draw).observe(canvas);
  const tone = colors => { tones = colors?.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)) ?? null; };
  return { canvas, draw, flow, tone };
}

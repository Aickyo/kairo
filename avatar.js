// Le bonhomme en 3D de l'onglet Santé. Chargé seulement à l'ouverture de l'onglet ; arrêté dès qu'on en sort.
import * as THREE from './3d/three.module.min.js';
import { GLTFLoader } from './3d/GLTFLoader.js';

const GOING = ['#7df0d0', '#6ea8ff', '#b98cff', '#ff8fc4'];

export async function createAvatar(calm) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'avatar', tabIndex: 0 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Ton bonhomme. Fais glisser pour le tourner, ou utilise les flèches gauche et droite.');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = THREE.LinearToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .1, 30);

  // Lumières : une principale qui porte l'ombre, deux douces qui détachent la silhouette du fond.
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8494, 2.3));
  const light = (color, power, ...at) => { const l = new THREE.DirectionalLight(color, power); l.position.set(...at); scene.add(l); return l; };
  const main = light(0xfff4ea, 2.1, 1.6, 3, 3);
  main.castShadow = true;
  main.shadow.mapSize.set(1024, 1024);
  Object.assign(main.shadow.camera, { left: -1.2, right: 1.2, top: 2.2, bottom: -.6 });
  main.shadow.bias = -.0006;
  main.shadow.normalBias = .02;
  const rim = light(0xc9c2ff, 1.2, -2.5, 2, -2.2);
  light(0xfff0e0, .7, 2.8, 1.2, -2);

  // Le sol et l'anneau, qui se remplit depuis l'avant.
  const flat = (geometry, material, y) => { const m = new THREE.Mesh(geometry, material); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); return m; };
  flat(new THREE.CircleGeometry(.6, 64), new THREE.MeshStandardMaterial({ color: 0x15151b, roughness: .9 }), 0).receiveShadow = true;
  const level = { value: 0 };
  flat(new THREE.RingGeometry(.62, .69, 160, 1), new THREE.ShaderMaterial({
    uniforms: { p: level, c: { value: GOING.map(c => new THREE.Color(c)) } },
    vertexShader: 'varying vec2 u; void main() { u = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 u; uniform float p; uniform vec3 c[4];
      void main() {
        float a = fract(atan(u.x, -u.y) / 6.2831853 + 1.), t = a * 3.;
        vec3 k = t < 1. ? mix(c[0], c[1], t) : t < 2. ? mix(c[1], c[2], t - 1.) : mix(c[2], c[3], t - 2.);
        gl_FragColor = vec4(a < p ? k : vec3(.045, .045, .06), 1.);
        #include <colorspace_fragment>
      }`,
  }), .002);

  const { scene: me, animations } = await new GLTFLoader().loadAsync(new URL('3d/bonhomme.glb?2', import.meta.url).href);
  const faces = [];
  me.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = true;
    o.receiveShadow = o.material.name !== 'details';
    if (o.morphTargetInfluences) faces.push(o);
  });
  scene.add(me);
  const mixer = new THREE.AnimationMixer(me), moves = Object.fromEntries(animations.map(a => [a.name, mixer.clipAction(a)]));
  let move = null;
  function play(name) {
    if (move === moves[name]) return;
    moves[name].reset().fadeIn(move ? .45 : 0).play();
    move?.fadeOut(.45);
    move = moves[name];
  }

  let turn = -.35, spin = 0, finger = null, goal = 0, smile = .7, blink = 3, last = 0, running = false;
  canvas.addEventListener('pointerdown', e => { if (!e.isPrimary) return; finger = e.clientX; spin = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (finger === null || !e.isPrimary) return;
    const by = (e.clientX - finger) * .011;
    turn += by;
    spin = Math.max(-.1, Math.min(.1, by));
    finger = e.clientX;
  });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { finger = null; });
  canvas.addEventListener('keydown', e => { const by = { ArrowLeft: -.3, ArrowRight: .3 }[e.key]; if (by) { turn += by; e.preventDefault(); } });

  // La place libre sous l'anneau sert à descendre le bonhomme ; renvoie de combien, en pixels.
  let low = 0, wide = 0, high = 0;
  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (w === wide && h === high) return renderer.render(scene, camera);
    [wide, high] = [w, h];
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 1.3, Math.max(4.75, 1.42 / (2 * Math.tan(13 * Math.PI / 180) * camera.aspect) + .5));
    camera.lookAt(0, .81, 0);
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const free = (new THREE.Vector3(0, 0, .69).project(camera).y + 1) / 2 * h;
    low = Math.max(0, Math.round((free - 8) * .65));
    camera.setViewOffset(w, h, 0, -low, w, h);
    renderer.render(scene, camera);
  }
  new ResizeObserver(fit).observe(canvas);

  function frame(now) {
    if (!canvas.isConnected || document.hidden) return stop();
    // Une feuille est ouverte par-dessus : le bonhomme attend, elle glisse mieux.
    if (!canvas.closest('dialog') && document.querySelector('dialog[open]')) { last = now; return; }
    const dt = Math.min(.05, (now - last) / 1000), still = calm.matches;
    last = now;
    if (finger === null) { turn += spin; spin = still ? 0 : spin * .94; }
    level.value = still || Math.abs(goal - level.value) < .001 ? goal : level.value + (goal - level.value) * Math.min(1, dt * 3.2);
    smile += ((goal >= 1 ? 1 : .7) - smile) * dt * 2;
    blink -= dt;
    if (blink < -.16) blink = 2.5 + Math.random() * 3;
    for (const f of faces) { f.morphTargetInfluences[0] = smile; f.morphTargetInfluences[1] = blink < 0 && !still ? Math.sin(-blink / .16 * Math.PI) : 0; }
    me.rotation.y = turn;
    mixer.update(still ? 0 : dt);
    renderer.render(scene, camera);
  }
  function stop() { running = false; renderer.setAnimationLoop(null); }
  function start() {
    if (running || !canvas.isConnected || document.hidden) return;
    running = true;
    last = performance.now();
    renderer.setAnimationLoop(frame);
  }
  document.addEventListener('visibilitychange', start);
  await renderer.compileAsync?.(scene, camera).catch(() => {}); // sans figer l'écran

  return {
    canvas, start,
    drop() { fit(); return low; },
    light(front, back) { main.color.set(front); rim.color.set(back); },
    // part : 1 quand l'objectif est atteint. Il attend, marche, accélère, puis fête l'objectif.
    set(part) { goal = Math.min(1, part); play(part >= 1 ? 'victoire' : part >= .8 ? 'vite' : part >= .25 ? 'marche' : 'repos'); },
  };
}

// Le bonhomme en 3D de l'onglet Santé. Chargé seulement à l'ouverture de l'onglet ; arrêté dès qu'on en sort.
import * as THREE from './3d/three.module.min.js';
import { GLTFLoader } from './3d/GLTFLoader.js';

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
  light(0xc9c2ff, 1.2, -2.5, 2, -2.2);
  light(0xfff0e0, .7, 2.8, 1.2, -2);

  const { scene: me, animations } = await new GLTFLoader().loadAsync(new URL('3d/bonhomme.glb', import.meta.url).href);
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

  const SIDE = 1.3, FRONT = .3; // de profil quand il marche, presque de face à l'arrivée
  let turn = SIDE, face = SIDE, spin = 0, calmFor = 0, finger = null, goal = 0, smile = .7, blink = 3, last = 0, running = false;
  canvas.addEventListener('pointerdown', e => { if (!e.isPrimary) return; finger = e.clientX; spin = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (finger === null || !e.isPrimary) return;
    const by = (e.clientX - finger) * .011;
    turn += by;
    spin = Math.max(-.1, Math.min(.1, by));
    finger = e.clientX;
  });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { finger = null; });
  canvas.addEventListener('keydown', e => { const by = { ArrowLeft: -.3, ArrowRight: .3 }[e.key]; if (by) { turn += by; calmFor = 0; e.preventDefault(); } });

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Cadre serré : deux mètres de haut, le sol à 5 % du bas (voir .avatar dans style.css).
    camera.position.set(0, 1, 1 / Math.tan(13 * Math.PI / 180));
    camera.lookAt(0, .9, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  new ResizeObserver(fit).observe(canvas);

  function frame(now) {
    if (!canvas.isConnected || document.hidden) return stop();
    const dt = Math.min(.05, (now - last) / 1000), still = calm.matches;
    last = now;
    if (finger === null) { turn += spin; spin = still ? 0 : spin * .94; calmFor += dt; } else calmFor = 0;
    // Laissé tranquille, il se remet dans le sens de la marche.
    if (calmFor > 3) turn += Math.atan2(Math.sin(face - turn), Math.cos(face - turn)) * (still ? 1 : Math.min(1, dt * 4));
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

  return {
    canvas, start,
    // part : 1 quand l'objectif est atteint. Il attend, marche, accélère, puis fête l'objectif.
    set(part) { goal = Math.min(1, part); if (face !== (part >= 1 ? FRONT : SIDE)) { face = part >= 1 ? FRONT : SIDE; calmFor = 3; } play(part >= 1 ? 'victoire' : part >= .8 ? 'vite' : part >= .25 ? 'marche' : 'repos'); },
  };
}

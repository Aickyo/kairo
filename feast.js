// Les fêtes : ce que l'accueil dit et porte ce jour-là. Dates calculées, sans réseau.
import { addDays, dayKey, weekday, daysSince } from './logic.js';

const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: true };

/* ---------- Le calendrier ---------- */

// tones : les couleurs du bandeau ; hang : ce qui pend à la guirlande ; fall : ce qui tombe.
export const THEMES = {
  noel: { name: 'Noël', tones: ['#ff3b3b', '#12a35c'], colors: ['#ff4d4d', '#ffd36b', '#35c978', '#fff4dc'], hang: 'bulb', fall: 'snow' },
  an: { name: 'Nouvel An', tones: ['#ffc94d', '#8c6bff'], colors: ['#ffd76a', '#fff3cf', '#c9b6ff'], hang: 'star', fall: 'fireworks' },
  rois: { name: 'Épiphanie', tones: ['#ffbe3d', '#c2562b'], colors: ['#ffd15c', '#ff8f6b', '#fff0c2'], hang: 'star', fall: 'sparks' },
  valentin: { name: 'Saint-Valentin', tones: ['#ff4f86', '#a8327f'], colors: ['#ff5c8d', '#ffb3cb', '#ff2f64'], hang: 'heart', fall: 'hearts' },
  avril: { name: "Poisson d'avril", tones: ['#2fb4ff', '#ff9150'], colors: ['#5cc8f2', '#ffb347', '#ff7f9f'], hang: 'fish', fall: 'bubbles' },
  paques: { name: 'Pâques', tones: ['#8fdc8a', '#ffb0d5'], colors: ['#ffc2dc', '#ffe48a', '#a8e6c1', '#b9d6ff'], hang: 'egg', fall: 'petals' },
  mai: { name: '1er mai', tones: ['#3fae5a', '#d9f5cf'], colors: ['#ffffff', '#e9fbe6'], hang: 'bell', fall: 'petals' },
  musique: { name: 'Fête de la musique', tones: ['#ff5fa2', '#4b7bff'], colors: ['#ff8ab8', '#7ecdf5', '#ffd45e', '#bea8f5'], hang: 'note', fall: 'confetti' },
  juillet: { name: '14 juillet', tones: ['#2f5dff', '#ff3a4a'], colors: ['#3f6bff', '#ffffff', '#ff4454'], hang: 'flag', fall: 'fireworks' },
  halloween: { name: 'Halloween', tones: ['#ff7a1a', '#6a2bd1'], colors: ['#ff8a2b', '#8d5cff', '#ff8a2b'], hang: 'pumpkin', fall: 'bats' },
};

export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return dayKey(new Date(year, Math.floor(n / 31) - 1, n % 31 + 1, 12));
}
const sunday = (from, nth) => addDays(from, (7 - weekday(from)) % 7 + (nth - 1) * 7);

// theme : l'habit ; wish : remplace « Bonjour » ; off : jour férié ; before et after : jours où l'habit est déjà ou encore là ; count : jours de compte à rebours.
export function feastsOf(year) {
  const on = (md, more) => ({ day: `${year}-${md}`, ...more }), egg = easter(year), pentecost = addDays(egg, 49), lastMay = sunday(`${year}-05-25`, 1);
  return [
    on('01-01', { theme: 'an', wish: 'Bonne année', name: 'Jour de l\'An', off: true }),
    { day: sunday(`${year}-01-02`, 1), theme: 'rois', wish: 'Bonne Épiphanie', name: 'Épiphanie' },
    on('02-02', { name: 'Chandeleur' }),
    on('02-14', { theme: 'valentin', wish: 'Joyeuse Saint-Valentin', name: 'Saint-Valentin' }),
    on('04-01', { theme: 'avril', wish: 'Poisson d\'avril', name: "1er avril" }),
    { day: egg, theme: 'paques', wish: 'Joyeuses Pâques', name: 'Pâques', before: 1, after: 1, count: 3 },
    { day: addDays(egg, 1), name: 'Lundi de Pâques', off: true },
    on('05-01', { theme: 'mai', wish: 'Bon 1er mai', name: 'Fête du Travail', off: true }),
    on('05-08', { name: 'Victoire de 1945', off: true }),
    { day: addDays(egg, 39), name: 'Ascension', off: true },
    { day: addDays(egg, 50), name: 'Lundi de Pentecôte', off: true },
    { day: lastMay === pentecost ? sunday(`${year}-06-01`, 1) : lastMay, name: 'Fête des mères' },
    { day: sunday(`${year}-06-01`, 3), name: 'Fête des pères' },
    on('06-21', { theme: 'musique', wish: 'Bonne fête de la musique', name: 'Fête de la musique' }),
    on('07-14', { theme: 'juillet', wish: 'Bon 14 juillet', name: '14 juillet', off: true, before: 1 }),
    on('08-15', { name: 'Assomption', off: true }),
    on('10-31', { theme: 'halloween', wish: 'Joyeux Halloween', name: 'Halloween', before: 3, count: 3 }),
    on('11-01', { name: 'Toussaint', off: true }),
    on('11-11', { name: 'Armistice de 1918', off: true }),
    on('12-24', { theme: 'noel', wish: 'Joyeux réveillon', name: 'Réveillon de Noël' }),
    on('12-25', { theme: 'noel', wish: 'Joyeux Noël', name: 'Noël', off: true, before: 10, after: 1, count: 24 }),
    on('12-31', { theme: 'an', wish: 'Bon réveillon', name: 'Réveillon du Nouvel An' }),
  ].sort((a, b) => a.day.localeCompare(b.day));
}

// Ce jour-là : { theme, wish, line }, vide le reste de l'année.
export function feastOn(day) {
  const year = Number(day.slice(0, 4)), all = [...feastsOf(year), ...feastsOf(year + 1).slice(0, 1).map(f => ({ ...f, name: 'Nouvel An', count: 5 }))];
  const here = all.filter(f => f.day === day), wished = here.find(f => f.wish), off = here.find(f => f.off);
  const away = f => daysSince(day, f.day), near = all.find(f => f.theme && ((away(f) >= 0 && away(f) <= (f.before ?? 0)) || (away(f) < 0 && -away(f) <= (f.after ?? 0))));
  const coming = all.find(f => away(f) > 0 && away(f) <= (f.count ?? 0));
  const line = off ? (wished ? 'jour férié' : `${off.name}, férié`) : here.find(f => !f.wish)?.name ?? (coming ? `${coming.name} ${away(coming) === 1 ? 'demain' : `dans ${away(coming)} jours`}` : '');
  return { theme: wished?.theme ?? near?.theme ?? '', wish: wished?.wish ?? '', line };
}
export function nextFeasts(today) {
  const year = Number(today.slice(0, 4)), seen = new Set();
  return [...feastsOf(year), ...feastsOf(year + 1)].filter(f => f.theme && f.day >= today && !/^Réveillon/.test(f.name) && !seen.has(f.theme) && seen.add(f.theme));
}

/* ---------- La guirlande ---------- */

const HANG = {
  bulb: (c, i) => `<circle r="13" cy="11" fill="${c}" opacity=".22"/><path d="M-2.500 0h5v4h-5z" fill="#4a4a50"/><path d="M0 19c-3.600-2.800-5-5.300-5-8a5 5 0 0 1 10 0c0 2.700-1.400 5.200-5 8z" fill="${c}"/><path d="M-2 9.500a2.600 2.600 0 0 1 2-2" stroke="#fff" stroke-opacity=".8" fill="none"/>`,
  star: c => `<path d="M0 0v5" stroke="${c}" stroke-opacity=".6"/><circle r="12" cy="13" fill="${c}" opacity=".16"/><path d="m0 5 2.400 5.200 5.600.6-4.200 3.800 1.200 5.600L0 17.400l-5 2.800 1.200-5.600L-8 10.800l5.600-.6z" fill="${c}"/>`,
  heart: c => `<path d="M0 0v6" stroke="${c}" stroke-opacity=".6"/><path d="M0 20C-6 15.500-8 13-8 10a4.200 4.200 0 0 1 8-1.900A4.200 4.200 0 0 1 8 10c0 3-2 5.500-8 10z" fill="${c}"/>`,
  egg: (c, i) => `<path d="M0 0v4" stroke="${c}" stroke-opacity=".6"/><path d="M0 4c4 0 7 6 7 10a7 7 0 0 1-14 0C-7 10-4 4 0 4z" fill="${c}"/><path d="${i % 2 ? 'm-6.500 12 2.200 2 2.200-2 2.200 2 2.200-2 2.200 2 2-2' : 'M-6.500 12.500h13M-6.500 16h13'}" stroke="#fff" stroke-width="1.700" fill="none"/>`,
  bell: () => '<path d="M0 0v5" stroke="#6fbf73"/><path d="M0 4c4 0 6 3.500 6 7 0 2.200.8 3.500 1.600 4.600-1.500 1.200-2.600-.3-3.800 1C2.600 15.500 1.400 17.400 0 17.400s-2.600-1.900-3.800-.8c-1.200-1.300-2.300.2-3.800-1C-6.800 14.500-6 13.200-6 11c0-3.500 2-7 6-7z" fill="#fff"/><path d="M0 4c2 0 3 1 3.500 2h-7C-3 5-2 4 0 4z" fill="#9ad79c"/>',
  fish: c => `<path d="M0 0v6" stroke="${c}" stroke-opacity=".6"/><path d="M0 5c5 3 5.500 8.500 1.800 12L5 21.500h-10L-1.800 17C-5.500 13.500-5 8 0 5z" fill="${c}"/><circle cx="1.500" cy="9" r="1.200" fill="#111"/>`,
  note: c => `<path d="M0 0v3" stroke="${c}" stroke-opacity=".6"/><path d="M-4 17V6l9-2v11" stroke="${c}" stroke-width="2.200" fill="none"/><ellipse cx="-6" cy="17" rx="3.200" ry="2.500" fill="${c}"/><ellipse cx="3" cy="15" rx="3.200" ry="2.500" fill="${c}"/>`,
  flag: c => `<path d="M-10 0h20L0 20z" fill="${c}"/>`,
  pumpkin: (c, i) => i % 2 ? '<path d="M0 0v5" stroke="#777"/><path d="M0 13c-1.500-2-3-2.500-4-1.500C-5.500 9.500-8 9-11 9.500c1 1.500 1 3 .5 5 2-1 3.500-.5 4 1.200C-5 14.500-3.500 15 0 18.500 3.500 15 5 14.500 6.500 15.700c.5-1.700 2-2.200 4-1.200-.5-2-.5-3.500.5-5-3-.5-5.500 0-7 2-1-1-2.500-.5-4 1.500l-1-2.500-1 0z" fill="#8d5cff"/>'
    : `<path d="M0 0v6" stroke="#5c8a3a" stroke-width="2"/><circle r="14" cy="13" fill="${c}" opacity=".2"/><ellipse cx="-4.500" cy="13" rx="4.500" ry="6.500" fill="${c}"/><ellipse cx="4.500" cy="13" rx="4.500" ry="6.500" fill="${c}"/><ellipse cy="13" rx="4.500" ry="7" fill="#ffa04d"/><path d="m-5 11.500 1.800-2.500 1.700 2.500zM1.500 11.500 3.300 9 5 11.500zM-5 14.500c3 2.500 7 2.500 10 0-1 4-9 4-10 0z" fill="#3a1500"/>`,
};
export function garland(id) {
  const { hang, colors } = THEMES[id], swags = [[-6, 122, 20], [122, 244, 23], [244, 366, 20]];
  const wire = hang === 'bell' ? '#5fae66' : hang === 'flag' ? '#ffffff80' : '#3a4a40', per = 4;
  const items = swags.flatMap(([a, b, sag], s) => Array.from({ length: per }, (_, n) => { const t = (n + .5) / per, i = s * per + n; return `<g transform="translate(${(a + (b - a) * t).toFixed(1)} ${(3 + sag * 2 * t * (1 - t)).toFixed(1)})"><g class="hang" style="animation-delay:-${(i * .37 % 2).toFixed(2)}s">${HANG[hang](colors[i % colors.length], i)}</g></g>`; }));
  return `<svg class="garland" viewBox="0 0 360 40" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="${swags.map(([a, b, sag]) => `M${a} 3Q${(a + b) / 2} ${3 + sag} ${b} 3`).join('')}" stroke="${wire}" stroke-width="1.600" fill="none"/>${items.join('')}</svg>`;
}

/* ---------- Ce qui tombe ---------- */

const LAST = 14000; // le mouvement s'arrête seul, pour la batterie ; le décor reste posé
export function createFlurry() {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.className = 'flurry';
  canvas.setAttribute('aria-hidden', 'true');
  let theme = null, bits = [], bursts = [], frame = 0, start = 0, before = 0, w = 0, h = 0;
  const any = (a, b) => a + Math.random() * (b - a), pick = list => list[Math.floor(Math.random() * list.length)];
  const COUNT = { snow: 70, sparks: 34, hearts: 18, bubbles: 22, petals: 24, confetti: 40, bats: 7, fireworks: 0 };
  const UP = ['hearts', 'bubbles'];
  const make = () => ({ x: any(0, w), y: any(-10, h), z: any(.4, 1), turn: any(0, 6.28), spin: any(-1.5, 1.5), sway: any(0, 6.28), color: pick(theme.colors) });
  function size() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.clientWidth === w && canvas.clientHeight === h && canvas.width) return;
    [w, h] = [canvas.clientWidth, canvas.clientHeight];
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    bits = Array.from({ length: COUNT[theme.fall] }, make);
  }
  const SHAPE = {
    snow: b => { c.globalAlpha = .25 + .6 * b.z; c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, .8 + 1.9 * b.z ** 2, 0, 7); c.fill(); },
    sparks: b => { c.globalAlpha = .3 + .5 * Math.abs(Math.sin(b.turn * 2)); c.fillStyle = b.color; c.beginPath(); c.arc(0, 0, .8 + 1.4 * b.z, 0, 7); c.fill(); },
    bubbles: b => { c.globalAlpha = .55 * b.z; c.strokeStyle = '#dff4ff'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, 2 + 5 * b.z, 0, 7); c.stroke(); },
    hearts: b => { c.globalAlpha = .75 * b.z; c.fillStyle = b.color; const s = .35 + .5 * b.z; c.rotate(Math.sin(b.sway) * .3); c.scale(s, s); c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(-13, -1, -8, -10, 0, -4); c.bezierCurveTo(8, -10, 13, -1, 0, 8); c.fill(); },
    petals: b => { c.globalAlpha = .8 * b.z; c.fillStyle = b.color; c.rotate(b.turn); c.scale(1, .35 + .6 * Math.abs(Math.cos(b.turn * 1.3))); c.beginPath(); c.ellipse(0, 0, 2 + 3 * b.z, 1.5 + 2 * b.z, 0, 0, 7); c.fill(); },
    confetti: b => { c.globalAlpha = .9 * b.z; c.fillStyle = b.color; c.rotate(b.turn); c.scale(1, Math.cos(b.turn * 2.1)); c.fillRect(-3, -2, 6, 4); },
    bats: b => { c.globalAlpha = .85; c.fillStyle = '#0d0714'; const s = .5 + .7 * b.z, f = Math.sin(b.turn * 9) * 4; c.scale(s, s); c.beginPath(); c.moveTo(0, 3); c.quadraticCurveTo(-5, -2, -13, -f); c.quadraticCurveTo(-9, 4, -5, 4); c.lineTo(0, 8); c.lineTo(5, 4); c.quadraticCurveTo(9, 4, 13, -f); c.quadraticCurveTo(5, -2, 0, 3); c.fill(); },
  };
  function boom() {
    const color = pick(theme.colors), x = any(w * .3, w * .95), y = any(h * .2, h * .6), n = 34;
    bursts.push({ life: 0, color, parts: Array.from({ length: n }, (_, i) => { const a = i / n * 6.28 + any(-.08, .08), v = any(34, 62); return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v }; }) });
  }
  function move(dt, now) {
    const { fall } = theme;
    for (const b of bits) {
      b.turn += b.spin * dt;
      b.sway += dt * (.6 + b.z);
      if (fall === 'bats') { b.x += (16 + 26 * b.z) * dt; b.y += Math.sin(b.sway * 2) * 12 * dt; b.turn += dt; if (b.x > w + 20) Object.assign(b, make(), { x: -20 }); continue; }
      const up = UP.includes(fall) ? -1 : 1;
      b.y += up * (10 + 22 * b.z) * (fall === 'confetti' ? 1.6 : 1) * dt;
      b.x += Math.sin(b.sway) * 9 * dt;
      if (b.y > h + 12 || b.y < -14) Object.assign(b, make(), { y: up > 0 ? -8 : h + 8 });
    }
    if (fall !== 'fireworks') return;
    if (now - start < LAST - 1800 && Math.random() < dt * 1.5) boom();
    for (const s of bursts) { s.life += dt / 1.5; for (const p of s.parts) { p.vx *= .97; p.vy = p.vy * .97 + 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } }
    bursts = bursts.filter(s => s.life < 1);
  }
  function paint() {
    c.clearRect(0, 0, w, h);
    for (const b of bits) { c.save(); c.translate(b.x, b.y); SHAPE[theme.fall](b); c.restore(); }
    for (const s of bursts) { c.globalAlpha = (1 - s.life) ** 1.4; c.strokeStyle = s.color; c.lineWidth = 1.8; c.lineCap = 'round'; for (const p of s.parts) { c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * .09, p.y - p.vy * .09); c.stroke(); } }
  }
  function step(now) {
    frame = 0;
    if (!canvas.isConnected || !theme) return;
    const dt = Math.min(.05, (now - before) / 1000), left = LAST - (now - start);
    before = now;
    size();
    if (w) { move(dt * Math.min(1, Math.max(0, left / 1500)), now); paint(); }
    if (left > 0) frame = requestAnimationFrame(step);
  }
  // Une image fixe si le téléphone demande moins d'animations.
  function still() { size(); bursts = []; if (theme.fall === 'fireworks') { for (let i = 0; i < 3; i++) boom(); for (const s of bursts) { s.life = .35; for (const p of s.parts) { p.x += p.vx * .5; p.y += p.vy * .5; } } } paint(); }
  return {
    canvas,
    // again : on arrive sur l'accueil, le décor se remet à tomber.
    show(id, again) {
      const next = THEMES[id] ?? null, changed = next !== theme;
      theme = next;
      if (!theme) { cancelAnimationFrame(frame); frame = 0; return; }
      if (changed) { w = 0; bits = []; bursts = []; }
      if (calm.matches) return still();
      if (!changed && !again && start && !frame) return;
      if (changed || again || !start) start = before = performance.now();
      frame ||= requestAnimationFrame(step);
    },
  };
}

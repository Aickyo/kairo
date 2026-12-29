// Les notifications quand Kairo est fermé : un petit programme chez Cloudflare (cloudflare/kairo.js) les envoie à l'heure.
// Les textes sont chiffrés ici, avec les clés de cet appareil : Cloudflare ne voit que les heures.
const STORE = 'kairo:notif';
let data = {}; // { url, jeton, sent, to, trial } : la liste déjà donnée au programme, l'inscription utilisée, l'heure de l'essai
try { data = JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { /* rien d'enregistré */ }
const keep = values => { data = values; if (values.url) localStorage.setItem(STORE, JSON.stringify(values)); else localStorage.removeItem(STORE); };

export const linked = () => !!data.url;
export const address = () => data.url ?? '';
export const possible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export function readAddress(text) {
  const s = text.trim().replace(/^(?!https?:)/i, 'https://');
  try { const u = new URL(s); return u.protocol === 'https:' && u.hostname.includes('.') ? u.origin : ''; } catch { return ''; }
}

const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const code = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const utf = s => new TextEncoder().encode(s), join = (...parts) => Uint8Array.from(parts.flatMap(p => [...p]));
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
async function stretch(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}
// La norme des notifications web (RFC 8291). own et salt ne sont donnés que par les tests.
export async function seal(text, p256dh, auth, own = null, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const pair = own ?? await crypto.subtle.generateKey(CURVE, true, ['deriveBits']), theirs = bytes(p256dh);
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, CURVE, false, []) }, pair.privateKey, 256));
  const secret = await stretch(bytes(auth), shared, join(utf('WebPush: info\0'), theirs, mine), 32);
  const key = await crypto.subtle.importKey('raw', await stretch(salt, secret, utf('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await stretch(salt, secret, utf('Content-Encoding: nonce\0'), 12);
  const closed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(utf(text), [2])));
  return code(join(salt, [0, 0, 16, 0, mine.length], mine, closed));
}

const fail = why => Object.assign(new Error(why), { why });
async function call(url, method, path, jeton, body, keepalive = false) {
  const text = body && JSON.stringify(body);
  let response;
  try { response = await fetch(url + path, { method, cache: 'no-store', headers: { ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: text, keepalive: keepalive && text.length < 60000, signal: AbortSignal.timeout?.(20000) }); } catch { throw fail('net'); }
  const said = await response.json().catch(() => null);
  if (!said) throw fail('other');
  if (!response.ok) throw fail(said.erreur ?? 'other');
  return said;
}

async function subscription(cle) {
  const { pushManager } = await navigator.serviceWorker.ready, old = await pushManager.getSubscription();
  if (old) {
    if (old.options?.applicationServerKey && code(old.options.applicationServerKey) === cle) return old.toJSON();
    await old.unsubscribe();
  }
  try { return (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(cle) })).toJSON(); } catch { throw fail('push'); }
}
const site = () => (location.protocol === 'https:' ? new URL('./', location.href).href : 'https://example.com/');
const note = (title, body, tag, go, fin) => JSON.stringify({ title, body, tag, go, fin }); // go : ce que Kairo ouvre quand on la touche
async function plan(sub, list) {
  const rappels = await Promise.all(list.map(async r => ({ id: r.id, a: r.at, fin: r.until, corps: await seal(note(r.title, r.body, r.id, r.go, r.until), sub.keys.p256dh, sub.keys.auth) })));
  return { adresse: sub.endpoint, site: site(), rappels };
}

// Relie Kairo au programme et envoie une première notification. À appeler juste après un appui : l'iPhone l'exige.
export async function link(url) {
  if (!possible()) throw fail('install');
  if (await Notification.requestPermission() !== 'granted') throw fail('refused');
  const hello = await call(url, 'GET', '/');
  if (!hello.kairo || !/^[\w-]{87}$/.test(hello.cle ?? '')) throw fail('other');
  const jeton = data.jeton ?? code(crypto.getRandomValues(new Uint8Array(32)));
  const sub = await subscription(hello.cle);
  const { envoi } = await call(url, 'POST', '/essai', jeton, { ...await plan(sub, []), corps: await seal(note('Kairo est relié', 'Tes notifications arrivent bien.', 'essai'), sub.keys.p256dh, sub.keys.auth) });
  keep({ url, jeton });
  if (envoi !== 201 && envoi !== 200) throw fail('send');
}
// Donne au programme la liste des rappels, seulement si elle a changé depuis le dernier envoi réussi.
// L'essai qui compte part aussi d'ici : deux minutes plus tard, l'application fermée.
let running = null, again = null, timer = 0, trouble = '';
export const problem = () => trouble;
const line = r => `${r.at}|${r.title}|${r.body}|${JSON.stringify(r.go ?? '')}`;
async function send(list, now, keepalive) {
  if (!possible()) throw fail('install');
  if (Notification.permission !== 'granted') throw fail('refused');
  const { url, jeton, trial: test } = data, all = test > now - 25 * 60000 ? [...list, { id: 'essai-ferme', at: test, until: test + 25 * 60000, title: 'Essai réussi', body: 'Kairo peut te prévenir même quand il est fermé.' }] : list;
  const old = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  const lines = all.map(line), kept = (data.sent ?? []).filter(l => Number(l.split('|')[0]) > now);
  if (old && old.endpoint === data.to && data.sent && kept.join('\n') === lines.filter(l => Number(l.split('|')[0]) > now).join('\n')) return;
  const sub = old ? old.toJSON() : await subscription((await call(url, 'GET', '/')).cle);
  await call(url, 'PUT', '/plan', jeton, await plan(sub, all), keepalive);
  if (data.url === url) keep({ ...data, sent: lines, to: sub.endpoint });
}
export async function sync(list, now = Date.now(), keepalive = false) {
  if (!data.url) return;
  if (running) { again = list; return running; }
  running = send(list, now, keepalive).then(() => { trouble = ''; }, e => { trouble = e.why ?? 'other'; });
  await running;
  running = null;
  if (again) { const next = again; again = null; await sync(next); }
}
// Plusieurs cases cochées à la suite : un seul envoi. Si l'application se ferme entre-temps, il part tout de suite.
let waiting = null;
export function syncSoon(make) {
  if (!data.url) return;
  waiting = make;
  clearTimeout(timer);
  timer = setTimeout(flush, 800);
}
export function flush(closing = false) {
  if (!waiting) return;
  clearTimeout(timer);
  const make = waiting;
  waiting = null;
  sync(make(), Date.now(), closing === true);
}
export async function trial(list, now = Date.now()) {
  keep({ ...data, trial: now + 2 * 60000 });
  await sync(list, now);
  if (trouble) throw fail(trouble);
}
// La notification touchée, laissée par sw.js : lue une seule fois, et oubliée après cinq minutes.
let seen = 0;
export async function takeTap(now = Date.now()) {
  try {
    const box = await caches.open('kairo.tap'), kept = await box.match('tap');
    if (!kept) return null;
    const { at, go } = await kept.json();
    await box.delete('tap');
    if (at === seen || now - at > 5 * 60000) return null;
    seen = at;
    return go;
  } catch { return null; }
}
// Ce qui attend dans la cloche : les notifications reçues, gardées par sw.js, puis les tâches du jour.
// Une notification qui ne parle que de tâches déjà affichées n'y est pas en double. Même règle dans count(), sw.js.
let received = [], chain = Promise.resolve();
export const inbox = () => received;
export function waitingList(all, tasks, cleared, day) {
  const due = tasks.filter(t => t.day <= day), keys = new Set(due.map(t => t.key));
  const twin = n => Array.isArray(n.go?.r) && n.go.r.every(([, k]) => keys.has(k) && !(cleared[k] < n.at));
  return [...all.filter(n => !n.go?.m && !twin(n)), ...due.filter(t => !(t.key in cleared))];
}
const read = async (box, name) => (await box.match(name))?.json();
const notes = async box => Promise.all((await box.keys()).filter(r => r.url.includes('/n/')).map(async r => (await box.match(r)).json()));
async function drop(box, tags) {
  await Promise.all(tags.map(tag => box.delete(`n/${encodeURIComponent(tag)}`)));
  const shown = await (await navigator.serviceWorker?.getRegistration())?.getNotifications?.() ?? [];
  for (const n of shown) if (tags.includes(n.tag)) n.close();
}
const inTurn = work => (chain = chain.then(work).catch(() => {}));
// fresh dit quelles notifications comptent encore ; tasks : L.dueTasks.
export const sweep = (fresh, mute, tasks = [], day = '') => inTurn(async () => {
  const box = await caches.open('kairo.tap'), all = await notes(box), kept = await read(box, 'cleared'), cleared = kept?.day === day ? kept.keys : {};
  const gone = all.filter(n => !fresh(n)).map(n => n.tag);
  if (gone.length) await drop(box, gone);
  if (mute) await box.put('mute', new Response('1')); else await box.delete('mute');
  await box.put('tasks', new Response(JSON.stringify(tasks.map(({ key, day }) => ({ key, day })))));
  received = waitingList(all.filter(n => !gone.includes(n.tag)).sort((a, b) => b.at - a.at), tasks.map(t => ({ ...t, tag: `t-${t.key}`, task: true, go: { r: [[t.day, t.key]] } })), cleared, day);
});
// Effacer une tâche de la cloche ne la supprime pas : elle revient le lendemain si elle n'est pas faite.
export const discard = (tags, day = '') => inTurn(async () => {
  const box = await caches.open('kairo.tap'), done = received.filter(n => n.task && tags.includes(n.tag)).map(n => n.key), out = tags.filter(tag => !received.some(n => n.task && n.tag === tag));
  if (done.length) {
    const kept = await read(box, 'cleared'), keys = { ...(kept?.day === day ? kept.keys : {}), ...Object.fromEntries(done.map(k => [k, Date.now()])) };
    await box.put('cleared', new Response(JSON.stringify({ day, keys })));
    out.push(...(await notes(box)).filter(n => Array.isArray(n.go?.r) && n.go.r.every(([, k]) => k in keys)).map(n => n.tag));
  }
  await drop(box, out);
  received = received.filter(n => !tags.includes(n.tag));
});
export const state = () => call(data.url, 'GET', '/etat', data.jeton);
export async function unlink() {
  const { url, jeton } = data;
  keep({});
  await call(url, 'DELETE', '/plan', jeton).catch(() => {});
  await (await (await navigator.serviceWorker?.ready)?.pushManager?.getSubscription())?.unsubscribe();
}

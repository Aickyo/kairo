// Les notifications quand Kairo est fermé : un petit programme chez Cloudflare (cloudflare/kairo.js) les envoie à l'heure.
// Les textes sont chiffrés ici, avec les clés de cet appareil : Cloudflare ne voit que les heures.
const STORE = 'kairo:notif';
let data = {}; // { url, jeton }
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
async function call(url, method, path, jeton, body) {
  let response;
  try { response = await fetch(url + path, { method, cache: 'no-store', headers: { ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(20000) }); } catch { throw fail('net'); }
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
const note = (title, body, tag) => JSON.stringify({ title, body, tag });
async function plan(sub, list) {
  const rappels = await Promise.all(list.map(async r => ({ id: r.id, a: r.at, fin: r.until, corps: await seal(note(r.title, r.body, r.id), sub.keys.p256dh, sub.keys.auth) })));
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
// L'essai qui compte : dans deux minutes, l'application fermée. Il reste valable 25 minutes, le temps que Cloudflare se mette en route.
export async function trial(now = Date.now()) {
  if (!possible()) throw fail('install');
  if (Notification.permission !== 'granted') throw fail('refused');
  const { cle } = await call(data.url, 'GET', '/'), sub = await subscription(cle), at = now + 2 * 60000;
  await call(data.url, 'PUT', '/plan', data.jeton, await plan(sub, [{ id: 'essai-ferme', at, until: at + 25 * 60000, title: 'Essai réussi', body: "Kairo peut te prévenir même quand il est fermé." }]));
}
export const state = () => call(data.url, 'GET', '/etat', data.jeton);
export async function unlink() {
  const { url, jeton } = data;
  keep({});
  await call(url, 'DELETE', '/plan', jeton).catch(() => {});
  await (await (await navigator.serviceWorker?.ready)?.pushManager?.getSubscription())?.unsubscribe();
}

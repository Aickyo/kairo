// Le réveil de Kairo, à coller dans un Worker Cloudflare. Il envoie les notifications quand l'application est fermée.
// Il lui faut : un espace KV relié sous le nom KAIRO, et un déclencheur Cron « * * * * * » (chaque minute).
// Rien de secret ici : la clé d'envoi est créée au premier appel et reste dans l'espace KV.
// Les textes arrivent déjà chiffrés par le téléphone : ce programme ne voit que les heures.

const TETES = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store' };
const dire = (corps, status = 200) => new Response(JSON.stringify(corps), { status, headers: { ...TETES, 'Content-Type': 'application/json' } });
const code = octets => btoa(String.fromCharCode(...new Uint8Array(octets))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const octets = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const texte = s => new TextEncoder().encode(s);
const empreinte = async s => code(await crypto.subtle.digest('SHA-256', texte(s)));
// Seulement les services de notification d'Apple, Google, Mozilla et Microsoft.
const SERVICES = /^https:\/\/([\w-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

async function cles(kv) {
  const gardees = await kv.get('cles', 'json');
  if (gardees) return gardees;
  const paire = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
  const neuves = { privee: await crypto.subtle.exportKey('jwk', paire.privateKey), publique: code(await crypto.subtle.exportKey('raw', paire.publicKey)) };
  await kv.put('cles', JSON.stringify(neuves));
  return neuves;
}

// Un envoi : le texte chiffré, signé avec la clé d'envoi. Renvoie la réponse du service (201 : accepté), ou 0 sans réseau.
async function envoyer(kv, { adresse, site }, corps) {
  const { privee, publique } = await cles(kv);
  const debut = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(adresse).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: site }].map(x => code(texte(JSON.stringify(x)))).join('.');
  const cle = await crypto.subtle.importKey('jwk', privee, EC, false, ['sign']);
  const signature = code(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cle, texte(debut)));
  try {
    const reponse = await fetch(adresse, { method: 'POST', body: octets(corps), headers: { Authorization: `vapid t=${debut}.${signature}, k=${publique}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high' } });
    return reponse.status;
  } catch { return 0; }
}

const corpsValide = s => typeof s === 'string' && /^[\w-]{40,5500}$/.test(s);
function lirePlan(p) {
  if (!SERVICES.test(p?.adresse ?? '') || !/^https:\/\/[^\s]{1,200}$/.test(p.site ?? '') || !Array.isArray(p.rappels) || p.rappels.length > 300) return null;
  const rappels = p.rappels.filter(r => typeof r?.id === 'string' && r.id.length <= 80 && Number.isFinite(r.a) && Number.isFinite(r.fin) && corpsValide(r.corps));
  return rappels.length === p.rappels.length ? { adresse: p.adresse, site: p.site, rappels: rappels.map(({ id, a, fin, corps }) => ({ id, a, fin, corps })) } : null;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: TETES });
    const kv = env.KAIRO, chemin = new URL(request.url).pathname;
    if (!kv?.get) return dire({ kairo: 1, erreur: 'kv' }, 500);
    if (request.method === 'GET' && chemin === '/') return dire({ kairo: 1, cle: (await cles(kv)).publique });

    // Le premier téléphone qui se présente est le seul accepté. Pour en changer : effacer « appareil » dans l'espace KV.
    const jeton = /^Bearer ([\w-]{43})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
    if (!jeton) return dire({ erreur: 'jeton' }, 401);
    const connu = await kv.get('appareil'), lui = await empreinte(jeton);
    if (connu && connu !== lui) return dire({ erreur: 'appareil' }, 403);

    if (request.method === 'GET' && chemin === '/etat') return dire({ dernier: await kv.get('dernier', 'json'), reveil: await kv.get('reveil', 'json') });
    if (request.method === 'DELETE' && chemin === '/plan') {
      await Promise.all(['plan', 'dernier', 'appareil'].map(k => kv.delete(k)));
      return dire({ fait: true });
    }
    if (chemin !== '/plan' && chemin !== '/essai') return dire({ erreur: 'adresse' }, 404);
    const recu = await request.json().catch(() => null), plan = lirePlan(recu);
    if (!plan) return dire({ erreur: 'plan' }, 400);
    if (!connu) await kv.put('appareil', lui);
    if (request.method === 'PUT' && chemin === '/plan') {
      await kv.put('plan', JSON.stringify(plan));
      return dire({ fait: true, rappels: plan.rappels.length });
    }
    if (request.method === 'POST' && chemin === '/essai' && corpsValide(recu.corps)) return dire({ envoi: await envoyer(kv, plan, recu.corps) });
    return dire({ erreur: 'adresse' }, 404);
  },

  // Chaque minute : ce qui est dû et pas encore parti.
  async scheduled(evenement, env) {
    const kv = env.KAIRO, maintenant = Date.now();
    if (!await kv.get('reveil')) await kv.put('reveil', String(maintenant));
    const plan = await kv.get('plan', 'json');
    if (!plan) return;
    const dernier = await kv.get('dernier', 'json'), partis = dernier?.partis ?? {};
    const dus = plan.rappels.filter(r => r.a <= maintenant && maintenant < r.fin && partis[r.id] !== r.a).slice(0, 20);
    if (!dus.length) return;
    const envois = await Promise.all(dus.map(async r => ({ r, status: await envoyer(kv, plan, r.corps) })));
    const gardes = Object.fromEntries(Object.entries(partis).filter(([, a]) => maintenant - a < 86400000));
    // Sans réseau ou service en panne : on réessaie à la minute suivante.
    for (const { r, status } of envois) if (status && status < 500 && status !== 429) gardes[r.id] = r.a;
    await kv.put('dernier', JSON.stringify({ quand: maintenant, envoi: envois.at(-1).status, partis: gardes }));
  },
};

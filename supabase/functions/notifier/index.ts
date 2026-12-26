// Fonction Supabase « notifier » : envoie les notifications de l'appli SCSP sur les téléphones (Vince, 26/12).
//
// L'appli l'appelle juste après avoir posté un message : { "message": <numéro> }.
// La base décide qui prévenir et quoi dire (fonction notifications_a_envoyer de schema.sql) : les personnes citées
// avec @, l'autre personne d'un privé, et ceux qui lisent la discussion (club ou groupe) sans l'avoir coupée.
// Un message n'est annoncé qu'une fois : appeler la fonction deux fois, ou pour le message d'un autre, n'envoie rien de plus.
// Autres appels : { "cle": true } rend la clé publique de l'appli (pour abonner un téléphone),
// { "essai": <numéro> } envoie la notification d'essai demandée depuis « Mon profil ».
//
// Envoi : norme Web Push (RFC 8291 pour le chiffrement, RFC 8292 « VAPID » pour signer), avec les seules fonctions
// de chiffrement standard (Web Crypto) : aucune bibliothèque. Les clés VAPID sont créées au premier appel et gardées
// dans la table notif_cles : personne n'a à les saisir.
// Déploiement : tableau de bord Supabase > Edge Functions > « Deploy a new function » > Via Editor, nom « notifier »,
// coller ce fichier, puis couper « Verify JWT » (la fonction ne fait confiance qu'à la base, pas à l'appelant).

import postgres from 'npm:postgres@3.4.5';

const SUJET = 'https://vincentbalestrieri.github.io/scsp-app/';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/* ---------- Web Push ---------- */
const utf8 = new TextEncoder();
export function b64u(octets: Uint8Array): string {
  let s = '';
  for (const o of octets) s += String.fromCharCode(o);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function deB64u(texte: string): Uint8Array {
  const b = texte.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const s = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function joindre(...morceaux: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(morceaux.reduce((n, m) => n + m.length, 0));
  let i = 0;
  for (const m of morceaux) { out.set(m, i); i += m.length; }
  return out;
}
async function hkdf(sel: Uint8Array, ikm: Uint8Array, info: Uint8Array, octets: number): Promise<Uint8Array> {
  const cle = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sel, info }, cle, octets * 8));
}

export type Cles = { publique: string; privee: JsonWebKey };
export async function nouvellesCles(): Promise<Cles> {
  const paire = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const publique = new Uint8Array(await crypto.subtle.exportKey('raw', paire.publicKey));
  const privee = await crypto.subtle.exportKey('jwk', paire.privateKey);
  return { publique: b64u(publique), privee };
}

// Jeton VAPID : prouve au service de notifications (Apple, Google…) que c'est bien l'appli qui envoie.
export async function jetonVapid(endpoint: string, cles: Cles): Promise<string> {
  const json = (o: unknown) => b64u(utf8.encode(JSON.stringify(o)));
  const debut = `${json({ typ: 'JWT', alg: 'ES256' })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUJET })}`;
  const cle = await crypto.subtle.importKey('jwk', { ...cles.privee, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cle, utf8.encode(debut)));
  return `${debut}.${b64u(signature)}`;
}

// Chiffrement « aes128gcm » (RFC 8291) : seul le téléphone destinataire peut lire le contenu.
// (sel et clesServeur ne servent qu'aux tests : sinon tirés au hasard à chaque envoi.)
export async function chiffrer(contenu: Uint8Array, p256dh: string, secret: string,
  essai?: { sel: Uint8Array; clesServeur: CryptoKeyPair }): Promise<Uint8Array> {
  const uaPublique = deB64u(p256dh);
  const auth = deB64u(secret);
  const serveur = essai?.clesServeur
    || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPublique = new Uint8Array(await crypto.subtle.exportKey('raw', serveur.publicKey));
  const cleUa = await crypto.subtle.importKey('raw', uaPublique, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const partage = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: cleUa }, serveur.privateKey, 256));
  const ikm = await hkdf(auth, partage, joindre(utf8.encode('WebPush: info\0'), uaPublique, asPublique), 32);
  const sel = essai?.sel || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sel, ikm, utf8.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sel, ikm, utf8.encode('Content-Encoding: nonce\0'), 12);
  const cleAes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, cleAes, joindre(contenu, new Uint8Array([2]))));
  const taille = new Uint8Array(4);
  new DataView(taille.buffer).setUint32(0, 4096);
  return joindre(sel, taille, new Uint8Array([asPublique.length]), asPublique, chiffre);
}

export type Envoi = { endpoint: string; p256dh: string; auth: string; titre: string; texte: string; fil: string | null };
// Rend le code de réponse du service : 201 = remis ; 404 ou 410 = ce téléphone ne veut plus de notifications.
export async function envoyer(e: Envoi, cles: Cles): Promise<number> {
  const contenu = utf8.encode(JSON.stringify({ titre: e.titre, texte: e.texte, fil: e.fil }));
  const corps = await chiffrer(contenu, e.p256dh, e.auth);
  const res = await fetch(e.endpoint, {
    method: 'POST',
    headers: {
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(24 * 3600),
      Urgency: 'high',
      Authorization: `vapid t=${await jetonVapid(e.endpoint, cles)}, k=${cles.publique}`,
    },
    body: corps,
  });
  if (res.status >= 400) console.error('notifier : refus', res.status, new URL(e.endpoint).host, (await res.text()).slice(0, 200));
  else await res.body?.cancel();
  return res.status;
}

/* ---------- Base de données ---------- */
// deno-lint-ignore no-explicit-any
let sql: any = null;
function base() {
  if (!sql) sql = postgres(Deno.env.get('SUPABASE_DB_URL'), { max: 2, prepare: false, idle_timeout: 20 });
  return sql;
}
async function clesAppli(): Promise<Cles> {
  const db = base();
  let [cles] = await db`select publique, privee from public.notif_cles where id = 1`;
  if (!cles) {
    const neuves = await nouvellesCles();
    await db`insert into public.notif_cles (id, publique, privee) values (1, ${neuves.publique}, ${db.json(neuves.privee)}) on conflict (id) do nothing`;
    [cles] = await db`select publique, privee from public.notif_cles where id = 1`;
  }
  return cles;
}

const repondre = (corps: unknown, statut = 200) => new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, 'Content-Type': 'application/json' } });

if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return repondre({ erreur: 'POST seulement' }, 405);
    let demande: { cle?: boolean; message?: number; essai?: number } = {};
    try { demande = await req.json(); } catch (_) { /* corps vide */ }
    try {
      if (demande.cle) return repondre({ cle: (await clesAppli()).publique });
      const db = base();
      let envois: Envoi[] = [];
      if (Number.isSafeInteger(demande.message) && demande.message! > 0) {
        envois = await db`select * from public.notifications_a_envoyer (${demande.message})`;
      } else if (Number.isSafeInteger(demande.essai) && demande.essai! > 0) {
        envois = await db`select * from public.essai_a_envoyer (${demande.essai})`;
      } else {
        return repondre({ erreur: 'Demande inconnue' }, 400);
      }
      if (!envois.length) return repondre({ envoyes: 0 });
      const cles = await clesAppli();
      const codes = await Promise.all(envois.map((e) => envoyer(e, cles).catch((err) => { console.error('notifier : envoi', err); return 0; })));
      const partis = envois.filter((_, i) => codes[i] === 404 || codes[i] === 410).map((e) => e.endpoint);
      if (partis.length) await db`delete from public.push_abonnements where endpoint in ${db(partis)}`;
      return repondre({ envoyes: codes.filter((c) => c >= 200 && c < 300).length, retires: partis.length });
    } catch (err) {
      console.error('notifier', err);
      return repondre({ erreur: 'Envoi impossible pour le moment' }, 500);
    }
  });
}

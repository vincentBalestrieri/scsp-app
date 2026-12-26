// Test du chiffrement et de la signature de la fonction « notifier », hors Supabase (Node 22+).
// Usage : node test-webpush.mjs [dossier contenant node_modules/http_ece et web-push, facultatif]
// Vérifie : le vecteur d'essai officiel de la RFC 8291, un aller-retour déchiffré par du code indépendant (node:crypto),
// le déchiffrement par la bibliothèque de référence http_ece si elle est là, la signature VAPID, et la requête envoyée.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import * as nc from 'node:crypto';
import http from 'node:http';

const ici = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(ici, 'index.ts'), 'utf8');
// Seule la partie Web Push (sans la base ni Deno.serve) est chargée ici.
const debut = source.indexOf('/* ---------- Web Push ---------- */');
const fin = source.indexOf('/* ---------- Base de données ---------- */');
const sujet = /const SUJET = [^\n]+/.exec(source)[0];
const tmp = mkdtempSync(join(tmpdir(), 'wp-'));
writeFileSync(join(tmp, 'webpush.ts'), `${sujet}\n${source.slice(debut, fin)}`);
const W = await import(pathToFileURL(join(tmp, 'webpush.ts')).href);

let echecs = 0;
const verif = (nom, ok, detail = '') => { console.log(`${ok ? 'ok    ' : 'ÉCHEC '} ${nom}${detail ? ` (${detail})` : ''}`); if (!ok) echecs++; };
const b64 = (s) => Buffer.from(s, 'base64url');

// 1. Vecteur d'essai de la RFC 8291, annexe A.
{
  const asPub = b64('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const jwk = { kty: 'EC', crv: 'P-256', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    x: asPub.subarray(1, 33).toString('base64url'), y: asPub.subarray(33).toString('base64url') };
  const privateKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  const corps = await W.chiffrer(new TextEncoder().encode('When I grow up, I want to be a watermelon'),
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg',
    { sel: b64('DGv6ra1nlYgDCS1FRnbzlw'), clesServeur: { privateKey, publicKey } });
  const attendu = 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';
  verif('RFC 8291 : message chiffré identique au vecteur officiel', Buffer.from(corps).toString('base64url') === attendu);
}

// Déchiffrement indépendant, avec node:crypto (pas Web Crypto).
function dechiffrer(corps, uaEcdh, auth) {
  const sel = corps.subarray(0, 16);
  const idlen = corps[20];
  const asPub = corps.subarray(21, 21 + idlen);
  const partage = uaEcdh.computeSecret(asPub);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), uaEcdh.getPublicKey(), asPub]);
  const ikm = Buffer.from(nc.hkdfSync('sha256', partage, auth, info, 32));
  const cek = Buffer.from(nc.hkdfSync('sha256', ikm, sel, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(nc.hkdfSync('sha256', ikm, sel, Buffer.from('Content-Encoding: nonce\0'), 12));
  const chiffre = corps.subarray(21 + idlen);
  const d = nc.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(chiffre.subarray(chiffre.length - 16));
  const clair = Buffer.concat([d.update(chiffre.subarray(0, chiffre.length - 16)), d.final()]);
  return clair.subarray(0, clair.lastIndexOf(2)).toString('utf8');
}

// 2. Aller-retour avec un faux téléphone.
const ua = nc.createECDH('prime256v1');
ua.generateKeys();
const auth = nc.randomBytes(16);
const abo = { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') };
const message = JSON.stringify({ titre: 'Julien Martin vous a mentionné', texte: 'U13 : rendez-vous à 9h, @Vincent ✓ é à ç', fil: 'U13' });
{
  const corps = Buffer.from(await W.chiffrer(new TextEncoder().encode(message), abo.p256dh, abo.auth));
  verif('Aller-retour : déchiffré par node:crypto', dechiffrer(corps, ua, auth) === message);
  verif('Aller-retour : en-tête (taille de bloc 4096, clé de 65 octets)', corps.readUInt32BE(16) === 4096 && corps[20] === 65);
  const dossier = process.argv[2];
  if (dossier) {
    const req = createRequire(join(dossier, 'x.js'));
    const ece = req('http_ece');
    const clair = ece.decrypt(corps, { version: 'aes128gcm', privateKey: ua, authSecret: auth }).toString('utf8');
    verif('Aller-retour : déchiffré par http_ece (bibliothèque de référence)', clair === message);
  }
}

// 3. Clés et jeton VAPID.
const cles = await W.nouvellesCles();
verif('Clé publique au format attendu (65 octets, base64url)', b64(cles.publique).length === 65 && /^[A-Za-z0-9_-]+$/.test(cles.publique));
{
  const jwt = await W.jetonVapid('https://web.push.apple.com/QGkL3m?x=1', cles);
  const [h, c, s] = jwt.split('.');
  const entete = JSON.parse(b64(h).toString());
  const corps = JSON.parse(b64(c).toString());
  const pub = b64(cles.publique);
  const cle = nc.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
  const bon = nc.verify('sha256', Buffer.from(`${h}.${c}`), { key: cle, dsaEncoding: 'ieee-p1363' }, b64(s));
  verif('VAPID : signature ES256 vérifiée avec la clé publique', bon);
  verif('VAPID : en-tête, aud, sub et expiration', entete.alg === 'ES256' && entete.typ === 'JWT' && corps.aud === 'https://web.push.apple.com'
    && /^https:\/\//.test(corps.sub) && corps.exp > Date.now() / 1000 + 11 * 3600 && corps.exp <= Date.now() / 1000 + 12 * 3600 + 5);
  // Les clés gardées en base (JSON) servent telles quelles après un aller-retour JSON.
  const relues = JSON.parse(JSON.stringify(cles));
  verif('VAPID : clés relues depuis JSON utilisables', (await W.jetonVapid('https://fcm.googleapis.com/fcm/send/x', relues)).split('.').length === 3);
}

// 4. La requête envoyée au service de notifications (faux service local).
{
  let recu = null;
  const serveur = http.createServer((req, res) => {
    const morceaux = [];
    req.on('data', (m) => morceaux.push(m));
    req.on('end', () => { recu = { headers: req.headers, corps: Buffer.concat(morceaux) }; res.writeHead(201); res.end(); });
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const endpoint = `http://127.0.0.1:${serveur.address().port}/push/abc`;
  const code = await W.envoyer({ endpoint, ...abo, titre: 'Éducateurs', texte: 'Julien : réunion mardi', fil: 'groupe:3' }, cles);
  serveur.close();
  verif('Envoi : réponse 201 rendue', code === 201);
  const h = recu.headers;
  verif('Envoi : en-têtes Content-Encoding, TTL, Urgency', h['content-encoding'] === 'aes128gcm' && h.ttl === '86400' && h.urgency === 'high');
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(h.authorization || '');
  verif('Envoi : autorisation VAPID (jeton + clé publique)', !!m && m[2] === cles.publique && m[1].split('.').length === 3);
  const lu = JSON.parse(dechiffrer(recu.corps, ua, auth));
  verif('Envoi : contenu déchiffré par le téléphone', lu.titre === 'Éducateurs' && lu.texte === 'Julien : réunion mardi' && lu.fil === 'groupe:3');
}

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);

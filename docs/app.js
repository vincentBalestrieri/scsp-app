/* Appli SCSP – Sporting Club Saint-Pourcinois
   Une seule appli pour tout le club : joueurs, parents, coachs et dirigeants.
   Données et droits : Supabase (voir supabase/schema.sql). Aucun framework. */
'use strict';
(function () {
  const VERSION = '1.5.1';
  const CFG = window.SCSP_CONFIG || {};
  const STADE = 'STADE DE LA MOUTTE 1, RUE DE LA MOUTTE, 03500 ST POURCAIN SUR SIOULE';
  const root = document.getElementById('app');
  const toastEl = document.getElementById('toast');

  /* ================= Outils ================= */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const enc = encodeURIComponent;
  const pad = (n) => String(n).padStart(2, '0');
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const d8 = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => dateStr(new Date());
  const addDays = (s, n) => { const d = d8(s); d.setDate(d.getDate() + n); return dateStr(d); };
  // Formats de date de l'écran : refaits quand on change de langue (voir majFormats).
  let fCourt, fLong, fLongAn, fDate, fDateHeure;
  const jourCourt = (s) => fCourt.format(d8(s));
  const jourAbsolu = (s) => { const d = d8(s); return cap((d.getFullYear() === new Date().getFullYear() ? fLong : fLongAn).format(d)); };
  function jourLong(s) {
    const t = today();
    if (s === t) return tr("Aujourd'hui");
    if (s === addDays(t, 1)) return tr('Demain');
    if (s === addDays(t, -1)) return tr('Hier');
    return jourAbsolu(s);
  }
  // 18h30 en français, 18:30 en anglais.
  const hmFr = (t) => { if (!t) return ''; const [h, m] = String(t).split(':'); return `${Number(h)}h${m}`; };
  const hm = (t) => { if (!t || !anglais()) return hmFr(t); const [h, m] = String(t).split(':'); return `${Number(h)}:${m}`; };
  const hhmm = (t) => (t ? String(t).slice(0, 5) : '');
  const heureIso = (iso) => { const d = new Date(iso); return `${pad(d.getHours())}${anglais() ? ':' : 'h'}${pad(d.getMinutes())}`; };
  function quand(iso) {
    const j = dateStr(new Date(iso)), t = today();
    if (j === t) return heureIso(iso);
    if (j === addDays(t, -1)) return tr('hier');
    return jourCourt(j);
  }
  // Les messages postés dans les discussions (convocations, séances) restent en français, quelle que soit la langue de l'écran.
  const fLongFr = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const fLongAnFr = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const jourAbsoluFr = (s) => { const d = d8(s); return cap((d.getFullYear() === new Date().getFullYear() ? fLongFr : fLongAnFr).format(d)); };
  const linkify = (s) => s.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  const opt = (v, label, actuel) => `<option value="${esc(v)}"${String(v) === String(actuel == null ? '' : actuel) ? ' selected' : ''}>${esc(label)}</option>`;
  const parId = (liste, id) => liste.find((x) => x.id === id);
  const fr = (a, b) => String(a || '').localeCompare(String(b || ''), 'fr', { sensitivity: 'base' });
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const x = [...b].map((n) => n.toString(16).padStart(2, '0')).join('');
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
  }
  const stock = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } },
  };

  /* ---------- Langue : français ou anglais (essai demandé par Vince le 23/12, choix gardé sur le téléphone) ----------
     Les textes sont écrits en français dans ce fichier ; en.js donne leur traduction (window.SCSP_EN, clé = texte français).
     tr('Bonjour {p}', { p }) remplace {p}. Un texte sans traduction reste en français.
     Ce que les membres écrivent, les noms venus de la FFF et les messages postés automatiquement restent en français. */
  const CLE_LANGUE = 'scsp.langue';
  const EN = window.SCSP_EN || {};
  let LANGUE = stock.get(CLE_LANGUE) === 'en' ? 'en' : 'fr';
  const anglais = () => LANGUE === 'en';
  const remplir = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (x, k) => (v[k] != null ? v[k] : x)) : s);
  const tr = (s, v) => remplir(anglais() && EN[s] != null ? EN[s] : s, v);
  function majFormats() {
    const loc = anglais() ? 'en-GB' : 'fr-FR';
    fCourt = new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'short' });
    fLong = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long' });
    fLongAn = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    fDate = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric' });
    fDateHeure = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    document.documentElement.lang = LANGUE;
  }
  majFormats();
  // « 3 joueurs » ; en anglais le mot est traduit puis mis au pluriel (« 1 player », « 2 matches »).
  const PLURIEL_EN = { match: 'matches', 'called up': 'called up', coming: 'coming', 'not coming': 'not coming', 'signed up': 'signed up' };
  function pluriel(n, mot) {
    if (!anglais()) return `${n} ${mot}${n > 1 ? 's' : ''}`;
    const m = tr(mot);
    return `${n} ${n === 1 ? m : PLURIEL_EN[m] || `${m}s`}`;
  }
  // Rang au classement : 1er, 2e… ou 1st, 2nd, 3rd, 4th…
  function rangSuffixe(r) {
    if (!anglais()) return r === 1 ? 'er' : 'e';
    const d = r % 100;
    return d >= 11 && d <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][r % 10] || 'th';
  }

  /* ---------- Téléphone ---------- */
  // « 0612345678 » ou « 06.12.34.56.78 » donnent « 06 12 34 56 78 » ; les autres numéros restent tels quels.
  function normTel(v) {
    const t = String(v || '').trim();
    const ch = t.replace(/[\s.\-()]/g, '');
    if (/^0\d{9}$/.test(ch)) return ch.replace(/(\d{2})(?=\d)/g, '$1 ');
    if (/^\+33\d{9}$/.test(ch)) return `+33 ${ch.slice(3, 4)} ${ch.slice(4).replace(/(\d{2})(?=\d)/g, '$1 ')}`;
    return t;
  }
  const telValide = (v) => !v || /^\+?[\d\s.\-()]{6,25}$/.test(v) && (v.match(/\d/g) || []).length >= 6;
  function telLien(uid) {
    const t = S.coord.get(uid);
    return t ? `<a class="tel" href="tel:${esc(t.replace(/[^\d+]/g, ''))}">${IC.tel}${esc(t)}</a>` : '';
  }

  /* ---------- Thème clair ou sombre (une touche en haut, choix gardé sur le téléphone) ---------- */
  const CLE_THEME = 'scsp.theme';
  const themeActuel = () => (stock.get(CLE_THEME) === 'clair' ? 'clair' : 'sombre');
  function appliquerTheme(t) {
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'clair' ? '#ffffff' : '#0f0f10');
    const b = document.getElementById('bouton-theme');
    if (b) {
      const label = tr(t === 'clair' ? 'Passer en thème sombre' : 'Passer en thème clair');
      b.innerHTML = t === 'clair' ? IC.lune : IC.soleil; b.setAttribute('aria-label', label); b.title = label;
    }
  }

  const IC = {
    tel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.5h3.2l1.6 4.2-2.1 1.4a11 11 0 0 0 5.2 5.2l1.4-2.1 4.2 1.6V17a2.5 2.5 0 0 1-2.7 2.5A15.5 15.5 0 0 1 2.5 6.2 2.5 2.5 0 0 1 5 3.5z"/></svg>',
    soleil: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>',
    lune: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z"/></svg>',
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    team: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.3c2.9.3 5 2.6 5 5.7"/></svg>',
    idee: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg>',
    boutique: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 21v-7h3l.5-3.5H14V8.6c0-1 .4-1.6 1.7-1.6h1.9V4c-.4-.1-1.6-.2-2.8-.2-2.7 0-4.3 1.6-4.3 4.5v2.2H7.5V14h3v7"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.2 6.8h.01"/></svg>',
    externe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    desk: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 13h18"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg>',
    photo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    galerie: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.8"/><path d="M3 17l5-5 4 4 3-3 6 6"/></svg>',
    fermer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    cadenas: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    bus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17V6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5V17H5z"/><path d="M5 11.5h14M8 17v2.5M16 17v2.5M8.5 14.5h.01M15.5 14.5h.01"/></svg>',
    annonce: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4a1 1 0 0 0 1 1h2l6 4V5L7 9H5a1 1 0 0 0-1 1z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    prec: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    suiv: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>',
  };

  let toastTimer;
  // Les messages courts (toast) et les questions de confirmation sont traduits ici : tr() rend tel quel un texte déjà traduit.
  function toast(msg, type) {
    toastEl.textContent = tr(msg);
    toastEl.className = `show ${type || ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.className = ''; }, type === 'err' ? 5000 : 2600);
  }

  function errMsg(e) {
    if (!e) return tr('Erreur inconnue.');
    const code = String(e.code || e.error_code || '');
    const m = String(e.message || e.msg || e);
    const t = {
      invalid_credentials: 'Email ou mot de passe incorrect.',
      user_already_exists: 'Un compte existe déjà avec cet email : connectez-vous.',
      email_exists: 'Un compte existe déjà avec cet email : connectez-vous.',
      weak_password: 'Mot de passe trop faible : 8 caractères minimum.',
      over_email_send_rate_limit: "Trop d'emails envoyés. Réessayez dans une heure.",
      over_request_rate_limit: 'Trop de tentatives. Réessayez dans quelques minutes.',
      email_address_invalid: 'Adresse email invalide.',
      email_address_not_authorized: "L'envoi d'emails n'est pas encore activé pour le club : demandez à un dirigeant.",
      email_not_confirmed: "Email pas encore confirmé : ouvrez le lien reçu par email.",
      signup_disabled: 'Les inscriptions sont fermées pour le moment.',
      same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
      session_not_found: 'Session expirée : reconnectez-vous.',
      42501: "Vous n'avez pas les droits pour faire cela.",
      23505: "C'est déjà enregistré.",
      23503: 'Cet élément a été supprimé entre-temps.',
      PGRST116: 'Élément introuvable ou accès refusé.',
    };
    if (t[code]) return tr(t[code]);
    if (/Invalid login credentials/i.test(m)) return tr(t.invalid_credentials);
    if (/already (been )?registered/i.test(m)) return tr(t.user_already_exists);
    if (/row-level security|permission denied/i.test(m)) return tr(t[42501]);
    if (/matchs_postes/.test(m)) return tr('Liste de postes refusée : 12 postes au plus, de 1 à 20 places chacun, avec des noms différents.');
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return tr('Pas de connexion internet. Réessayez.');
    return tr(m);
  }

  const demander = (question) => window.confirm(tr(question));

  async function q(promise) {
    const { data, error } = await promise;
    if (error) throw error;
    return data;
  }
  // Profils : si la base n'a pas encore la colonne pause_droits (schema.sql pas encore relancé),
  // on les lit sans elle : l'appli marche, le mode membre attend la mise à jour de la base.
  async function lireProfils(filtre) {
    const avec = (cols) => filtre(sb.from('profils').select(cols));
    try {
      return await q(avec('id,prenom,nom,role,statut,communication,pause_droits'));
    } catch (e) {
      if (!/pause_droits/.test(String(e && (e.message || e)))) throw e;
      return q(avec('id,prenom,nom,role,statut,communication'));
    }
  }

  async function run(el, fn) {
    if (el && el.dataset && el.dataset.occupe) return;
    if (el && el.dataset) el.dataset.occupe = '1';
    if (el && 'disabled' in el) el.disabled = true;
    try {
      await fn();
    } catch (e) {
      console.error(e);
      toast(errMsg(e), 'err');
    } finally {
      if (el && el.dataset) delete el.dataset.occupe;
      if (el && 'disabled' in el) el.disabled = false;
    }
  }
  const busy = (form, fn) => run(form.querySelector('button:not([type=button])') || form, fn);

  async function copier(texte) {
    try {
      await navigator.clipboard.writeText(texte);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = texte;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast(tr('Texte copié : collez-le où vous voulez'));
  }

  /* ================= État ================= */
  const S = {
    session: null, me: null, started: false,
    cats: [], profils: new Map(), adh: [], matchs: [], benev: [], conv: [], joueurs: [], resp: [], entr: [], pres: [], classements: [], coord: new Map(), annonces: [],
    groupes: [], gm: [], bloques: new Set(), eff: {}, discSection: 'club', priveFiltre: '',
    msgs: {}, plus: {}, last: {}, unread: {}, cites: {}, vus: new Set(),
    notifReg: { mentions: true, prives: true, coupes: [] }, notifEtat: 'inconnu',
    photos: {}, envoi: { fil: null, liste: [] }, galerie: {},
    comptes: null, bureauFiltre: '', importPlan: null, retours: null, retoursVue: 'a-traiter', ideeDepuis: '', postesEdit: null,
    minibus: [], mbReg: { jours: [6, 7] }, mbResas: [], mbCond: [], permis: [], frais: [], mbEdit: null, fraisForm: false, docOuvert: null,
    cal: { mode: 'avenir', filtre: null, type: 'tout' }, eqCat: null,
    authMode: 'login', recovery: false,
    channel: null, loadedAt: 0, pollTimer: null, pendingRender: false, nav: 0,
    installPrompt: null,
  };

  let sb = null;
  if (CFG.url && CFG.cle && window.supabase) {
    sb = window.supabase.createClient(CFG.url, CFG.cle, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'scsp-auth' },
    });
  }

  /* ---------- Règles (les mêmes que dans la base) ---------- */
  const valide = () => !!S.me && S.me.statut === 'valide';
  // Mode membre (Vince, 24/12) : un dirigeant ou un administrateur peut mettre ses droits en pause
  // (pause_droits) pour utiliser l'appli comme un simple membre, puis les reprendre depuis son profil.
  const roleDir = () => valide() && (S.me.role === 'dirigeant' || S.me.role === 'admin');
  const enPause = () => roleDir() && !!S.me.pause_droits;
  const isDir = () => roleDir() && !S.me.pause_droits;
  const isAdmin = () => isDir() && S.me.role === 'admin';
  const adhDe = (uid) => S.adh.filter((a) => a.user_id === uid);
  const ordreCats = (ids) => S.cats.filter((c) => ids.has(c.id)).map((c) => c.id);
  const myCats = () => (isDir() ? S.cats.map((c) => c.id) : ordreCats(new Set(adhDe(S.me.id).map((a) => a.categorie))));
  const coachDe = (cat) => adhDe(S.me.id).some((a) => a.categorie === cat && a.fonction === 'coach');
  const isCoach = (cat) => isDir() || (!!cat && coachDe(cat));
  const coachCats = () => (isDir() ? S.cats.map((c) => c.id) : ordreCats(new Set(adhDe(S.me.id).filter((a) => a.fonction === 'coach').map((a) => a.categorie))));
  const coachStrict = () => ordreCats(new Set(adhDe(S.me.id).filter((a) => a.fonction === 'coach').map((a) => a.categorie)));
  const mesJoueurs = () => S.joueurs.filter((j) => j.compte === S.me.id || S.resp.some((r) => r.joueur_id === j.id && r.user_id === S.me.id));
  const placesPoste = (p) => ({ Buvette: 2, Installation: 3, Rangement: 3 }[p] || 1);
  // Postes de bénévoles d'un match : ceux choisis par son coach ou un dirigeant (m.postes), sinon ceux par défaut.
  const postesDe = (m) => (Array.isArray(m.postes) ? m.postes.map((x) => ({ poste: x.poste, places: x.places }))
    : (m.postes_requis || []).map((p) => ({ poste: p, places: placesPoste(p) })));
  const POSTES_PROPOSES = ['Buvette', 'Arbitre central', 'Arbitre de touche', 'Délégué', 'Installation', 'Rangement', 'Goûter', 'Transport'];
  const MAX_POSTES = 12;
  const MAX_PLACES = 20;
  // Droit communication : discussion Communication (posts, affiches), donné par un dirigeant
  // (être dirigeant ne le donne pas : un dirigeant qui fait la communication se le donne en plus).
  const aDroitComm = (p) => !!p && p.statut === 'valide' && !!p.communication;
  const estComm = () => aDroitComm(S.me);
  // Discussions des catégories : seulement leurs membres (joueurs, parents, coachs). Un dirigeant n'y entre
  // que s'il est membre de la catégorie (Vince, 20/12) ; il a en plus Général et Bureau.
  const catsMembre = () => ordreCats(new Set(adhDe(S.me.id).map((a) => a.categorie)));
  // Le droit communication ne donne pas les discussions des catégories (Vince, 26/12) : seulement Communication en plus.
  const fils = () => ['general', ...(isDir() ? ['bureau'] : []), ...(estComm() ? ['communication'] : []), ...catsMembre()];
  // Groupes (Vince, 26/12) : créés par les administrateurs, qui choisissent les membres. Discussion « groupe:<id> ».
  const filGroupe = (id) => `groupe:${id}`;
  const estGroupe = (f) => /^groupe:\d+$/.test(f || '');
  const groupeDe = (f) => S.groupes.find((g) => filGroupe(g.id) === f) || null;
  const membresGroupe = (id) => S.gm.filter((m) => String(m.groupe_id) === String(id)).map((m) => m.user_id);
  const mesGroupes = () => S.groupes.filter((g) => S.gm.some((m) => String(m.groupe_id) === String(g.id) && m.user_id === S.me.id));
  const filsGroupes = () => mesGroupes().map((g) => filGroupe(g.id));
  // Messages privés (Vince, 26/12) : « prive:<id1>:<id2> », les deux comptes dans l'ordre. Lus par ces deux personnes seulement.
  const estPrive = (f) => /^prive:[^:]+:[^:]+$/.test(f || '');
  const filPrive = (autre) => `prive:${[S.me.id, autre].sort().join(':')}`;
  const autreDuPrive = (f) => { const [, a, b] = f.split(':'); return a === S.me.id ? b : a; };
  const dansPrive = (f) => estPrive(f) && filPrive(autreDuPrive(f)) === f && autreDuPrive(f) !== S.me.id;
  const peutEcrirePrive = (f) => {
    if (!dansPrive(f)) return false;
    const p = S.profils.get(autreDuPrive(f));
    return !!p && p.statut === 'valide' && !S.bloques.has(p.id);
  };
  // Mes discussions privées : celles qui ont au moins un message, la plus récente d'abord.
  const filsPrives = () => Object.keys(S.last).filter(dansPrive).sort((a, b) => S.last[b].id - S.last[a].id);
  const accesFil = (f) => fils().includes(f) || filsGroupes().includes(f) || dansPrive(f);
  const sectionFil = (f) => (estGroupe(f) ? 'groupes' : estPrive(f) ? 'prives' : 'club');
  const peutEcrire = (f) => (estGroupe(f) ? filsGroupes().includes(f) : estPrive(f) ? peutEcrirePrive(f)
    : f === 'general' || (f === 'bureau' ? isDir() : f === 'communication' ? estComm() : catsMembre().includes(f)));

  // Qui lit une discussion (mêmes règles que la base) : les personnes qu'on peut mentionner avec @.
  function lecteursFil(f) {
    const valides = comptesValides();
    if (estPrive(f)) return valides.filter((p) => p.id === autreDuPrive(f));
    if (estGroupe(f)) { const ids = new Set(membresGroupe(f.slice(7))); return valides.filter((p) => ids.has(p.id)); }
    if (f === 'general') return valides;
    if (f === 'bureau') return valides.filter((p) => (p.role === 'dirigeant' || p.role === 'admin') && !p.pause_droits);
    if (f === 'communication') return valides.filter(aDroitComm);
    const ids = new Set(S.adh.filter((a) => a.categorie === f).map((a) => a.user_id));
    return valides.filter((p) => ids.has(p.id));
  }
  // Mentions (Vince, 26/12) : « @Prénom Nom » dans le texte d'un message. L'appli les retrouve à l'envoi
  // parmi les lecteurs de la discussion ; la personne mentionnée reçoit une notification.
  const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const motSuivant = '(?![\\p{L}\\p{N}])';
  function mentionsDans(texte, fil) {
    if (!texte.includes('@') || estPrive(fil)) return [];
    return lecteursFil(fil).filter((p) => p.id !== S.me.id && new RegExp(`@${escRe(nomComplet(p))}${motSuivant}`, 'u').test(texte))
      .map((p) => p.id).slice(0, 20);
  }
  const citeMoi = (m) => !!S.me && (m.mentions || []).includes(S.me.id) && m.user_id !== S.me.id;
  // Texte d'un message, avec les liens et les mentions mises en valeur (la mienne un peu plus).
  function texteMessage(m) {
    let h = linkify(esc(m.texte));
    const noms = [...new Set((m.mentions || []).filter((id) => S.profils.has(id)))]
      .map((id) => ({ id, t: esc(`@${nomDe(id)}`) })).sort((a, b) => b.t.length - a.t.length);
    if (!noms.length) return h;
    const re = new RegExp(`(${noms.map((n) => escRe(n.t)).join('|')})${motSuivant}`, 'gu');
    h = h.replace(re, (x) => `<span class="mention${(noms.find((n) => n.t === x) || {}).id === S.me.id ? ' moi' : ''}">${x}</span>`);
    return h;
  }

  const catNomFr = (id) => (S.cats.find((c) => c.id === id) || {}).nom || id || ''; // pour les messages postés
  const catNom = (id) => tr(catNomFr(id));
  const enVeille = (id) => !!(S.cats.find((c) => c.id === id) || {}).en_veille;
  // Foot Baby (3 à 5 ans) : des enfants, sans numéro ni poste, et sans compte à eux (ce sont les parents qui répondent).
  const PETITS = new Set(['Foot Baby']);
  const petits = (id) => PETITS.has(id);
  const badgeVeille = (id) => (enVeille(id) ? ` <span class="badge gris">${tr('en veille')}</span>` : '');
  const nomComplet = (p) => (p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '') || tr('Sans nom');
  const filNom = (f) => (estGroupe(f) ? (groupeDe(f) || {}).nom || tr('Groupe') : estPrive(f) ? nomDe(autreDuPrive(f))
    : f === 'general' ? tr('Général') : f === 'bureau' ? tr('Bureau') : f === 'communication' ? tr('Communication') : catNom(f));
  // Initiales : « Bénévoles buvette » donne BB, « Tournoi de Pâques » TP, « Nadia Roche » NR.
  const PETITS_MOTS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'd', 'l', 'à', 'au', 'aux', 'en', 'pour', 'the', 'of', 'and']);
  const lettres = (t) => String(t || '').split(/[\s'’-]+/).filter((x) => /\p{L}|\d/u.test(x) && !PETITS_MOTS.has(x.toLowerCase()))
    .slice(0, 2).map((x) => (x.match(/\p{L}|\d/u) || [''])[0]).join('').toUpperCase() || '?';
  const filAbrev = (f) => (estGroupe(f) ? lettres(filNom(f)) : estPrive(f) ? lettres(filNom(f))
    : { general: tr('Tous'), bureau: tr('Bur'), communication: 'Com', Seniors: 'Sen', 'Seniors F': 'SenF', 'Foot Baby': 'Baby' }[f] || f);
  const nomDe = (id) => { const p = S.profils.get(id); return p ? nomComplet(p) : tr('Ancien membre'); };
  const prenomDe = (id) => { const p = S.profils.get(id); return p ? p.prenom || nomComplet(p) : tr('Ancien membre'); };
  const nomJoueur = (j) => `${j.prenom || ''} ${j.nom || ''}`.trim();
  const byNomP = (a, b) => fr(a.nom, b.nom) || fr(a.prenom, b.prenom);
  const byNumNom = (a, b) => (a.numero == null) - (b.numero == null) || (a.numero || 0) - (b.numero || 0) || byNomP(a, b);
  const cmpMatch = (a, b) => a.jour.localeCompare(b.jour) || hhmm(a.heure).localeCompare(hhmm(b.heure));
  const comptesValides = () => [...S.profils.values()].filter((p) => p.statut === 'valide').sort(byNomP);

  function rolesTexte(uid) {
    const p = S.profils.get(uid);
    const morceaux = [];
    if (p && p.role === 'admin') morceaux.push(tr(p.pause_droits ? 'Administrateur (en pause)' : 'Administrateur'));
    else if (p && p.role === 'dirigeant') morceaux.push(tr(p.pause_droits ? 'Dirigeant (en pause)' : 'Dirigeant'));
    if (p && p.communication) morceaux.push(tr('Communication'));
    const a = adhDe(uid);
    for (const [f, label] of [['coach', tr('Coach')], ['joueur', tr('Joueur')], ['parent', tr('Parent')]]) {
      const cats = ordreCats(new Set(a.filter((x) => x.fonction === f).map((x) => x.categorie)));
      if (cats.length) morceaux.push(`${label} ${cats.map(catNom).join(', ')}`);
    }
    return morceaux.join(' · ');
  }

  /* ---------- Matchs : textes ---------- */
  // enFrancais : pour les messages postés dans les discussions, qui restent en français.
  function titreCourt(m, enFrancais) {
    const T = enFrancais ? remplir : tr;
    if (m.type === 'Plateau') return T('Plateau {e}', { e: m.equipe });
    if (m.type === 'Tournoi') return T('Tournoi {e}', { e: m.equipe });
    return m.equipe || T(m.type);
  }
  function adversaireTexte(m, enFrancais) {
    const T = enFrancais ? remplir : tr;
    if (m.type === 'Match') return T(m.domicile ? 'contre {a}' : 'chez {a}', { a: m.adversaire || T('adversaire à préciser') });
    if (m.type === 'Événement') return m.adversaire || (m.domicile ? T('Au stade') : m.lieu || '');
    if (m.domicile) return m.adversaire ? T('à domicile, avec {a}', { a: m.adversaire }) : T('à domicile');
    return m.adversaire ? T('chez {a}', { a: m.adversaire }) : '';
  }
  const badgeLieu = (m) => (m.type === 'Événement' ? `<span class="badge gris">${tr('Club')}</span>` : m.domicile ? `<span class="badge dom">${tr('Domicile')}</span>` : `<span class="badge ext">${tr('Extérieur')}</span>`);
  function scoreHtml(m) {
    if (m.buts_pour == null || m.buts_contre == null) return '';
    const cls = m.buts_pour > m.buts_contre ? 'victoire' : m.buts_pour < m.buts_contre ? 'defaite' : 'nul';
    const txt = m.domicile ? `${m.buts_pour} – ${m.buts_contre}` : `${m.buts_contre} – ${m.buts_pour}`;
    return `<span class="score ${cls}">${txt}</span>`;
  }
  function manqueBenevoles(m) {
    let n = 0;
    for (const { poste, places } of postesDe(m)) n += Math.max(0, places - S.benev.filter((b) => b.match_id === m.id && b.poste === poste).length);
    return n;
  }
  function lienFFF(m) {
    if (!m.fff || !m.fff.startsWith('/competition/')) return '';
    return `<a class="btn sec" href="${esc(`https://epreuves.fff.fr${m.fff}`)}" target="_blank" rel="noopener">${tr('Fiche FFF')}</a>`;
  }
  function equipesListe() {
    const ordre = new Map(S.cats.map((c) => [c.id, c.ordre]));
    const vu = new Map();
    for (const m of S.matchs) if (m.equipe && m.type !== 'Événement' && !vu.has(m.equipe)) vu.set(m.equipe, ordre.get(m.categorie) || 99);
    // Une catégorie active sans match (ex. Foot Baby) compte comme une équipe, pour la retrouver dans les filtres et les formulaires.
    for (const c of S.cats) {
      if (!c.en_veille && !vu.has(c.id) && !S.matchs.some((m) => m.categorie === c.id && m.equipe && m.type !== 'Événement')) vu.set(c.id, c.ordre);
    }
    return [...vu.entries()].sort((a, b) => a[1] - b[1] || fr(a[0], b[0])).map((x) => x[0]);
  }
  function texteConvocation(m) {
    const noms = S.conv.filter((c) => c.match_id === m.id)
      .map((c) => parId(S.joueurs, c.joueur_id)).filter(Boolean).sort(byNomP).map(nomJoueur);
    let quoi = '';
    if (m.type === 'Match') quoi = m.domicile ? `SCSP – ${m.adversaire}` : `${m.adversaire} – SCSP`;
    else quoi = adversaireTexte(m, true);
    return [
      `📣 Convocation ${titreCourt(m, true)}`,
      `${jourAbsoluFr(m.jour)}${m.heure ? ` à ${hmFr(m.heure)}` : ''}${quoi ? ` : ${quoi}` : ''}`,
      m.rdv ? `Rendez-vous à ${hmFr(m.rdv)}` : '',
      m.lieu ? `Lieu : ${m.lieu}` : '',
      `Convoqués (${noms.length}) : ${noms.join(', ')}`,
      m.note || '',
      "Merci de répondre Présent ou Absent dans l'appli SCSP.",
    ].filter(Boolean).join('\n');
  }

  /* ---------- Entraînements : textes ---------- */
  const LIEU_ENTR = 'Stade de la Moutte, Saint-Pourçain-sur-Sioule';
  const horaire = (e) => `${hm(e.heure)}${e.fin ? ` – ${hm(e.fin)}` : ''}`;
  const lieuCourt = (l) => String(l || '').split(',')[0];
  const joueursCat = (cat) => S.joueurs.filter((j) => j.categorie === cat).sort(byNumNom);
  const presDe = (eid, jid) => S.pres.find((p) => p.entrainement_id === eid && p.joueur_id === jid);
  const mesJoueursSeance = (e) => mesJoueurs().filter((j) => j.categorie === e.categorie);
  function comptePresences(e) {
    const js = joueursCat(e.categorie);
    let oui = 0;
    let non = 0;
    for (const j of js) {
      const p = presDe(e.id, j.id);
      if (p && p.reponse === 'present') oui += 1;
      else if (p) non += 1;
    }
    return { total: js.length, oui, non, sans: js.length - oui - non };
  }
  function boutonsPresence(e, j) {
    const p = presDe(e.id, j.id);
    const r = p ? p.reponse : null;
    const d = `data-entr="${e.id}" data-joueur="${j.id}"`;
    return `<span class="rep"><button class="r-oui${r === 'present' ? ' on' : ''}" data-act="presence" ${d} data-rep="present">${tr('Présent')}</button><button class="r-non${r === 'absent' ? ' on' : ''}" data-act="presence" ${d} data-rep="absent">${tr('Absent')}</button></span>`;
  }
  function finSaison() {
    const d = new Date();
    return `${d.getMonth() >= 6 ? d.getFullYear() + 1 : d.getFullYear()}-06-30`;
  }
  function texteSeances(cat, row, pas, jours) {
    const jourSem = (x) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(d8(x));
    const heures = row.fin ? `de ${hmFr(row.heure)} à ${hmFr(row.fin)}` : `à ${hmFr(row.heure)}`;
    const premier = jourAbsoluFr(jours[0]).toLowerCase();
    const quand = jours.length > 1
      ? `${pas === 14 ? `un ${jourSem(jours[0])} sur deux` : `tous les ${jourSem(jours[0])}s`} ${heures}, du ${premier} au ${jourAbsoluFr(jours[jours.length - 1]).toLowerCase()}`
      : `${premier} ${heures}`;
    return [
      `⚽ Entraînement ${catNomFr(cat)} : ${quand}`,
      row.lieu ? `📍 ${row.lieu}` : '',
      row.note || '',
      "Merci d'indiquer présent ou absent dans l'appli (onglet Agenda).",
    ].filter(Boolean).join('\n');
  }

  /* ================= Chargement des données ================= */
  const LOAD = {
    cats: async () => { S.cats = await q(sb.from('categories').select('id,nom,ordre,en_veille').order('ordre')); },
    profils: async () => {
      const rows = await lireProfils((r) => r);
      S.profils = new Map(rows.map((p) => [p.id, p]));
      if (S.me && S.profils.get(S.me.id)) S.me = S.profils.get(S.me.id);
    },
    adh: async () => { S.adh = await q(sb.from('adhesions').select('user_id,categorie,fonction')); },
    matchs: async () => { S.matchs = await q(sb.from('matchs').select('*,postes_requis').order('jour').order('heure', { nullsFirst: true })); },
    benev: async () => { S.benev = await q(sb.from('benevolat').select('id,match_id,poste,user_id')); },
    // Téléphones que j'ai le droit de voir (le mien, et selon mes rôles : voir voit_coordonnees dans schema.sql).
    coord: async () => {
      try { S.coord = new Map((await q(sb.from('coordonnees').select('user_id,telephone'))).map((c) => [c.user_id, c.telephone])); } catch (e) { S.coord = new Map(); }
    },
    // Classements FFF : si la table manque encore dans la base, l'appli marche sans eux.
    classements: async () => {
      try { S.classements = await q(sb.from('classements').select('equipe,categorie,competition,lignes,maj_le')); } catch (e) { S.classements = []; }
    },
    // Annonces à l'ouverture : celles en cours (les administrateurs les voient toutes). Sans la table, l'appli marche sans.
    annonces: async () => {
      try { S.annonces = await q(sb.from('annonces').select('id,type,titre,texte,jusqu_au,active,cree_le').order('cree_le', { ascending: false })); } catch (e) { S.annonces = []; }
    },
    // Groupes de discussion : les miens (tous pour les administrateurs) et leurs membres. Sans les tables, l'appli marche sans.
    groupes: async () => {
      try {
        const [g, m] = await Promise.all([q(sb.from('groupes').select('id,nom,description,cree_le').order('nom')), q(sb.from('groupe_membres').select('groupe_id,user_id'))]);
        S.groupes = g;
        S.gm = m;
      } catch (e) { S.groupes = []; S.gm = []; }
    },
    // Les personnes que j'ai bloquées (messages privés).
    bloques: async () => {
      try { S.bloques = new Set((await q(sb.from('blocages').select('bloque'))).map((b) => b.bloque)); } catch (e) { S.bloques = new Set(); }
    },
    // Discussions privées que j'ai supprimées : leurs messages jusqu'à jusqu_a ne s'affichent plus chez moi.
    eff: async () => {
      try { S.eff = Object.fromEntries((await q(sb.from('effacements').select('fil,jusqu_a'))).map((e) => [e.fil, Number(e.jusqu_a)])); } catch (e) { S.eff = {}; }
    },
    // Mes réglages de notifications (pas de ligne = tout).
    notifReg: async () => {
      try {
        const r = (await q(sb.from('notif_reglages').select('mentions,prives,coupes').eq('user_id', S.me.id)))[0];
        S.notifReg = { mentions: r ? r.mentions : true, prives: r ? r.prives : true, coupes: (r && r.coupes) || [] };
      } catch (e) { S.notifReg = { mentions: true, prives: true, coupes: [] }; }
    },
    conv: async () => { S.conv = await q(sb.from('convocations').select('match_id,joueur_id,reponse,repondu_par,repondu_le')); },
    joueurs: async () => { S.joueurs = await q(sb.from('joueurs').select('id,categorie,prenom,nom,numero,poste,compte')); },
    resp: async () => { S.resp = await q(sb.from('responsables').select('joueur_id,user_id')); },
    // Minibus : véhicules, jours automatiques, choix des dirigeants et conducteurs (sans les tables, l'appli marche sans).
    minibus: async () => {
      try {
        const depuis = addDays(today(), -1);
        const [b, r, re, c] = await Promise.all([
          q(sb.from('minibus').select('id,nom,places,ordre,actif')),
          q(sb.from('minibus_reglages').select('jours').eq('id', 1).limit(1)),
          q(sb.from('minibus_resas').select('jour,minibus,match_id,motif').gte('jour', depuis)),
          q(sb.from('minibus_conducteurs').select('jour,minibus,user_id').gte('jour', depuis)),
        ]);
        S.minibus = b;
        S.mbReg = { jours: (r && r[0] && r[0].jours) || [6, 7] };
        S.mbResas = re;
        S.mbCond = c;
      } catch (e) { S.minibus = []; S.mbReg = { jours: [6, 7] }; S.mbResas = []; S.mbCond = []; }
    },
    // Permis et tickets d'essence : les miens (tous pour les dirigeants).
    mbDocs: async () => {
      try {
        const [p, f] = await Promise.all([
          q(sb.from('permis').select('user_id,fichier,envoye_le,verifie,verifie_par,verifie_le')),
          q(sb.from('frais').select('id,user_id,jour,minibus,montant,fichier,note,statut,reponse,traite_par,traite_le,cree_le').order('cree_le', { ascending: false }).limit(500)),
        ]);
        S.permis = p;
        S.frais = f;
      } catch (e) { S.permis = []; S.frais = []; }
    },
    // Entraînements des 2 semaines passées aux 10 prochaines, avec les réponses (par paquets : 1000 lignes au plus par requête).
    entr: async () => {
      const rows = await q(sb.from('entrainements').select('id,categorie,serie,jour,heure,fin,lieu,note,annule')
        .gte('jour', addDays(today(), -14)).lte('jour', addDays(today(), 70)).order('jour').order('heure'));
      const ids = rows.map((e) => e.id);
      const paquets = [];
      for (let i = 0; i < ids.length; i += 30) {
        paquets.push(q(sb.from('presences').select('entrainement_id,joueur_id,reponse,repondu_par,repondu_le').in('entrainement_id', ids.slice(i, i + 30))));
      }
      const pres = await Promise.all(paquets);
      S.entr = rows;
      S.pres = pres.flat();
    },
  };
  const reload = (...noms) => Promise.all(noms.map((n) => LOAD[n]()));

  const COLS_MSG = 'id,fil,user_id,texte,photo,mentions,cree_le';
  // Message d'une discussion privée que j'ai supprimée (avant la suppression) : il ne s'affiche plus chez moi.
  const efface = (m) => S.eff[m.fil] != null && m.id <= S.eff[m.fil];
  const sansEfface = (req, fil) => (S.eff[fil] != null ? req.gt('id', S.eff[fil]) : req);

  async function loadAll() {
    await reload(...Object.keys(LOAD));
    // Les derniers messages de toutes mes discussions, plus ceux des groupes et des privés (pour ne pas les manquer
    // quand le club est très bavard).
    const derniers = (req) => q(req.order('id', { ascending: false }).limit(300)).catch(() => []);
    const lots = await Promise.all([
      q(sb.from('messages').select(COLS_MSG).order('id', { ascending: false }).limit(300)),
      derniers(sb.from('messages').select(COLS_MSG).like('fil', 'groupe:%')),
      derniers(sb.from('messages').select(COLS_MSG).like('fil', 'prive:%')),
    ]);
    const uniques = new Map(lots.flat().filter((m) => !efface(m)).map((m) => [m.id, m]));
    initNonLus([...uniques.values()].sort((a, b) => b.id - a.id));
    S.msgs = {};
    S.plus = {};
    S.galerie = {};
    S.loadedAt = Date.now();
  }

  /* ---------- Messages lus / non lus ---------- */
  const cleLu = () => `scsp.lu.${S.me.id}`;
  function luGet() { try { return JSON.parse(stock.get(cleLu()) || '{}'); } catch (e) { return {}; } }
  function luSet(v) { stock.set(cleLu(), JSON.stringify(v)); }
  function initNonLus(rows) {
    S.last = {};
    S.unread = {};
    S.cites = {};
    const lu = luGet();
    const premier = !Object.keys(lu).length;
    for (const m of rows) {
      S.vus.add(m.id);
      if (!S.last[m.fil]) S.last[m.fil] = m;
    }
    // Premier lancement : tout est lu. Ensuite, une discussion encore jamais vue (un groupe où l'on vient d'entrer,
    // un premier message privé reçu pendant que l'appli était fermée) a ses messages non lus.
    for (const f of Object.keys(S.last)) if (lu[f] == null) lu[f] = premier ? S.last[f].id : 0;
    for (const m of rows) {
      if (m.id <= (lu[m.fil] || 0) || m.user_id === S.me.id) continue;
      S.unread[m.fil] = (S.unread[m.fil] || 0) + 1;
      if (citeMoi(m)) S.cites[m.fil] = true;
    }
    luSet(lu);
    majPastilles();
  }
  function marquerLu(fil) {
    const lu = luGet();
    const dernier = S.last[fil] ? S.last[fil].id : 0;
    if ((lu[fil] || 0) < dernier) { lu[fil] = dernier; luSet(lu); }
    S.unread[fil] = 0;
    S.cites[fil] = false;
    majPastilles();
  }
  // Messages non lus d'une section des discussions (club, groupes, privés), ou de toutes.
  function nonLus(section) {
    if (!S.me) return 0;
    const mes = new Set([...fils(), ...filsGroupes()]);
    return Object.entries(S.unread).reduce((n, [f, v]) => n + ((mes.has(f) || dansPrive(f)) && (!section || sectionFil(f) === section) ? v : 0), 0);
  }
  function majPastilles() {
    const total = nonLus();
    const p = document.getElementById('pastille');
    if (p) { p.hidden = !total; p.textContent = total > 99 ? '99+' : String(total); }
    try {
      if (navigator.setAppBadge) { if (total) navigator.setAppBadge(total); else navigator.clearAppBadge(); }
    } catch (e) { /* non pris en charge */ }
  }

  function ajouterMessage(m, direct) {
    if (S.vus.has(m.id) || efface(m)) return;
    S.vus.add(m.id);
    const liste = S.msgs[m.fil];
    if (liste) { liste.push(m); liste.sort((a, b) => a.id - b.id); }
    if (!S.last[m.fil] || S.last[m.fil].id < m.id) S.last[m.fil] = m;
    const regarde = filOuvert() === m.fil && !document.hidden;
    if (regarde || m.user_id === S.me.id) marquerLu(m.fil);
    else if (direct) {
      S.unread[m.fil] = (S.unread[m.fil] || 0) + 1;
      if (citeMoi(m)) S.cites[m.fil] = true;
      majPastilles();
      if (citeMoi(m) && !document.hidden && !dansPrive(m.fil)) toast(tr('{p} vous a mentionné dans {f}', { p: prenomDe(m.user_id), f: filNom(m.fil) }));
      else if (dansPrive(m.fil) && !document.hidden) toast(tr('Message privé de {p}', { p: prenomDe(m.user_id) }));
    }
    if (m.photo && S.galerie[m.fil] && !S.galerie[m.fil].liste.some((x) => x.id === m.id)) {
      S.galerie[m.fil].liste.unshift(m);
      if (route().nom === 'photos' && route().a === m.fil) planifierRendu();
    }
    if (filOuvert() === m.fil) majFil(m.user_id === S.me.id);
    else if (route().nom === 'discussions') planifierRendu();
  }
  function retirerMessage(id) {
    for (const f of Object.keys(S.msgs)) {
      const avant = S.msgs[f].length;
      S.msgs[f] = S.msgs[f].filter((m) => m.id !== id);
      if (S.msgs[f].length !== avant) {
        if (S.last[f] && S.last[f].id === id) S.last[f] = S.msgs[f][S.msgs[f].length - 1];
        if (filOuvert() === f) majFil(false);
      }
    }
    for (const f of Object.keys(S.last)) if (S.last[f] && S.last[f].id === id && !S.msgs[f]) delete S.last[f];
    for (const g of Object.values(S.galerie)) g.liste = g.liste.filter((m) => m.id !== id);
    if (['discussions', 'photos'].includes(route().nom)) planifierRendu();
  }

  async function chargerFil(fil) {
    try {
      const rows = await q(sansEfface(sb.from('messages').select(COLS_MSG).eq('fil', fil), fil).order('id', { ascending: false }).limit(50));
      rows.reverse();
      rows.forEach((m) => S.vus.add(m.id));
      S.msgs[fil] = rows;
      S.plus[fil] = rows.length === 50;
      if (rows.length && (!S.last[fil] || S.last[fil].id < rows[rows.length - 1].id)) S.last[fil] = rows[rows.length - 1];
      if (filOuvert() === fil) { majFil(true); marquerLu(fil); }
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }
  async function chargerAnciens(fil, el) {
    const liste = S.msgs[fil];
    if (!liste || !liste.length) return;
    await run(el, async () => {
      const rows = await q(sansEfface(sb.from('messages').select(COLS_MSG).eq('fil', fil).lt('id', liste[0].id), fil).order('id', { ascending: false }).limit(50));
      rows.reverse().forEach((m) => S.vus.add(m.id));
      S.msgs[fil] = rows.concat(liste);
      S.plus[fil] = rows.length === 50;
      const boite = document.getElementById('fil');
      const h = document.documentElement.scrollHeight;
      if (boite) { boite.innerHTML = filHtml(fil); remplirPhotos(boite); }
      window.scrollTo(0, document.documentElement.scrollHeight - h);
    });
  }

  /* ---------- Temps réel ---------- */
  // Recharge quelques tables (regroupé) quand un changement fait référence à une donnée inconnue.
  const aRecharger = new Set();
  let resyncTimer = null;
  function resync(...noms) {
    noms.forEach((n) => aRecharger.add(n));
    clearTimeout(resyncTimer);
    resyncTimer = setTimeout(async () => {
      const liste = [...aRecharger];
      aRecharger.clear();
      try { await reload(...liste); planifierRendu(); } catch (e) { /* réessai au prochain retour sur l'appli */ }
    }, 400);
  }

  function ecouter() {
    if (S.channel) sb.removeChannel(S.channel);
    S.channel = sb.channel('scsp-direct')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matchs' }, () => resync('matchs'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'entrainements' }, () => resync('entr'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'minibus_resas' }, () => resync('minibus'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'minibus_conducteurs' }, () => resync('minibus'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'presences' }, (p) => {
        const cle = (x) => `${x.entrainement_id}|${x.joueur_id}`;
        if (p.eventType === 'DELETE') {
          if (p.old) S.pres = S.pres.filter((x) => cle(x) !== cle(p.old));
        } else {
          S.pres = S.pres.filter((x) => cle(x) !== cle(p.new));
          S.pres.push(p.new);
          if (!parId(S.entr, p.new.entrainement_id) || !parId(S.joueurs, p.new.joueur_id)) resync('entr', 'joueurs');
        }
        planifierRendu();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p) => {
        if (p.eventType === 'INSERT' && !S.profils.has(p.new.user_id)) resync('profils');
        if (p.eventType === 'INSERT') ajouterMessage(p.new, true);
        else if (p.eventType === 'DELETE' && p.old) retirerMessage(p.old.id);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'groupes' }, () => resync('groupes'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'groupe_membres' }, () => resync('groupes'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'convocations' }, (p) => {
        const cle = (c) => `${c.match_id}|${c.joueur_id}`;
        if (p.eventType === 'DELETE') {
          if (p.old) S.conv = S.conv.filter((c) => cle(c) !== cle(p.old));
        } else {
          S.conv = S.conv.filter((c) => cle(c) !== cle(p.new));
          S.conv.push(p.new);
          if (!parId(S.joueurs, p.new.joueur_id) || !parId(S.matchs, p.new.match_id)) resync('joueurs', 'resp', 'matchs');
          else if (p.eventType === 'INSERT' && mesJoueurs().some((j) => j.id === p.new.joueur_id)) {
            const m = parId(S.matchs, p.new.match_id);
            const j = parId(S.joueurs, p.new.joueur_id);
            if (m && j) toast(tr('Nouvelle convocation : {p}, {m} {j}', { p: j.prenom, m: titreCourt(m), j: jourCourt(m.jour) }));
          }
        }
        planifierRendu();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'benevolat' }, (p) => {
        if (p.eventType === 'DELETE') {
          if (p.old) S.benev = S.benev.filter((b) => b.id !== p.old.id);
        } else {
          S.benev = S.benev.filter((b) => b.id !== p.new.id);
          S.benev.push(p.new);
          if (!parId(S.matchs, p.new.match_id)) resync('matchs');
          if (!S.profils.has(p.new.user_id)) resync('profils');
        }
        planifierRendu();
      })
      .subscribe();
  }

  async function actualiser(forcer) {
    if (!valide() || !document.getElementById('vue')) return;
    if (!forcer && Date.now() - S.loadedAt < 60000) return;
    try {
      await loadAll();
      const r = route();
      if (r.nom === 'fil') chargerFil(r.a);
      planifierRendu();
    } catch (e) {
      if (forcer) toast(errMsg(e), 'err');
    }
  }

  /* ================= Connexion ================= */
  function demarrer() {
    if (!sb) { root.innerHTML = ecranConfig(); return; }
    sb.auth.onAuthStateChange((event, session) => { setTimeout(() => surAuth(event, session), 0); });
  }

  async function surAuth(event, session) {
    if (event === 'PASSWORD_RECOVERY') { S.recovery = true; S.session = session; afficherAuth(); return; }
    if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') { if (session) S.session = session; return; }
    if (!session) { arreter(); afficherAuth(); return; }
    const meme = S.started && S.session && S.session.user.id === session.user.id;
    S.session = session;
    if (S.recovery) { afficherAuth(); return; }
    if (!meme) await lancer();
  }

  async function lancer() {
    S.started = true;
    root.innerHTML = `<div class="splash"><img src="icons/logo.png" alt=""><p>${tr('Connexion…')}</p></div>`;
    try {
      const me = await lireProfils((r) => r.eq('id', S.session.user.id).maybeSingle());
      if (!me) throw new Error("Votre profil n'a pas été trouvé. Déconnectez-vous puis réessayez.");
      S.me = me;
      if (me.statut !== 'valide') { afficherAttente(); return; }
      await loadAll();
      ecouter();
      coquille();
      rendu();
      montrerAnnonces();
    } catch (e) {
      console.error(e);
      S.started = false;
      document.body.className = 'auth';
      root.innerHTML = cadreAuth(`<h2>${tr('Oups')}</h2><p>${esc(errMsg(e))}</p>
        <button class="btn plein" data-act="recharger">${tr('Réessayer')}</button>
        <p class="bas"><button class="lien" data-act="deconnexion">${tr('Se déconnecter')}</button></p>`);
    }
  }

  function arreter() {
    S.authMode = 'login';
    const pop = document.getElementById('annonce-pop');
    if (pop) pop.remove();
    if (S.channel) { sb.removeChannel(S.channel); S.channel = null; }
    clearInterval(S.pollTimer);
    Object.assign(S, {
      session: null, me: null, started: false, cats: [], profils: new Map(), adh: [], matchs: [], benev: [], conv: [],
      joueurs: [], resp: [], entr: [], pres: [], msgs: {}, plus: {}, last: {}, unread: {}, vus: new Set(), comptes: null, importPlan: null, retours: null, annonces: [],
      groupes: [], gm: [], bloques: new Set(), eff: {}, discSection: 'club', priveFiltre: '',
      cal: { mode: 'avenir', filtre: null, type: 'tout' }, photos: {}, envoi: { fil: null, liste: [] }, galerie: {}, postesEdit: null,
      minibus: [], mbReg: { jours: [6, 7] }, mbResas: [], mbCond: [], permis: [], frais: [], mbEdit: null, fraisForm: false,
    });
    fermerPhoto();
    try { if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch (e) { /* rien */ }
  }

  // La devise du club reste en français. Sous la carte : passer en anglais ou revenir au français.
  const cadreAuth = (inner) => `<div class="auth-page">
      <div class="auth-logo"><img src="icons/logo.png" alt="${tr('Logo du SCSP')}"><h1>SCSP</h1><p>Sporting Club Saint-Pourcinois</p></div>
      <div class="carte auth-carte">${inner}</div>
      <p class="devise">Ensemble, tout devient possible</p>
      <p class="langue-auth">${anglais() ? '<button type="button" class="lien" data-act="langue" data-langue="fr" lang="fr">Français</button>' : '<button type="button" class="lien" data-act="langue" data-langue="en" lang="en">English</button>'}</p>
    </div>`;

  function ecranConfig() {
    document.body.className = 'auth';
    return cadreAuth(`<h2>${tr('Bientôt prête')}</h2><p>${tr("L'appli n'est pas encore reliée à la base du club (fichier config.js à compléter).")}</p>`);
  }

  function afficherAuth() {
    document.body.className = 'auth';
    if (S.recovery) {
      root.innerHTML = cadreAuth(`<form data-form="nouveau-mdp"><h2>${tr('Nouveau mot de passe')}</h2>
        <label class="champ"><span>${tr('Nouveau mot de passe (8 caractères minimum)')}</span><input type="password" name="mdp" minlength="8" required autocomplete="new-password"></label>
        <label class="champ"><span>${tr('Confirmez')}</span><input type="password" name="mdp2" minlength="8" required autocomplete="new-password"></label>
        <button class="btn plein">${tr('Enregistrer')}</button></form>`);
      return;
    }
    if (S.authMode === 'signup') {
      root.innerHTML = cadreAuth(`<form data-form="signup"><h2>${tr('Créer un compte')}</h2>
        <p class="discret">${tr('Pour les joueurs, parents, coachs et dirigeants du club. Un dirigeant valide chaque compte.')}</p>
        <div class="deux"><label class="champ"><span>${tr('Prénom')}</span><input name="prenom" required maxlength="60" autocomplete="given-name"></label>
        <label class="champ"><span>${tr('Nom')}</span><input name="nom" required maxlength="60" autocomplete="family-name"></label></div>
        <label class="champ"><span>${tr('Email')}</span><input type="email" name="email" required autocomplete="email"></label>
        <label class="champ"><span>${tr('Mot de passe (8 caractères minimum)')}</span><input type="password" name="mdp" minlength="8" required autocomplete="new-password"></label>
        <label class="champ"><span>${tr('Qui êtes-vous au club ?')}</span><textarea name="demande" rows="2" maxlength="300" required placeholder="${tr('ex. Parent de Léo (U13), joueur Seniors 2, coach U11…')}"></textarea></label>
        <label class="coche"><input type="checkbox" name="rgpd" required> <span>${tr("J'accepte que mon nom, mon prénom et mon email servent au club pour organiser les équipes. Données hébergées en Europe, jamais revendues, supprimables à tout moment depuis mon profil.")}</span></label>
        <button class="btn plein">${tr('Créer mon compte')}</button>
        <p class="bas"><button type="button" class="lien" data-act="auth-mode" data-mode="login">${tr("J'ai déjà un compte")}</button></p></form>`);
      return;
    }
    if (S.authMode === 'reset') {
      root.innerHTML = cadreAuth(`<form data-form="reset"><h2>${tr('Mot de passe oublié')}</h2>
        <p class="discret">${tr("Recevez un lien par email pour choisir un nouveau mot de passe. Si rien n'arrive, demandez à un dirigeant.")}</p>
        <label class="champ"><span>${tr('Email')}</span><input type="email" name="email" required autocomplete="email"></label>
        <button class="btn plein">${tr('Recevoir le lien')}</button>
        <p class="bas"><button type="button" class="lien" data-act="auth-mode" data-mode="login">${tr('Retour à la connexion')}</button></p></form>`);
      return;
    }
    root.innerHTML = cadreAuth(`<form data-form="login"><h2>${tr('Connexion')}</h2>
      <label class="champ"><span>${tr('Email')}</span><input type="email" name="email" required autocomplete="email"></label>
      <label class="champ"><span>${tr('Mot de passe')}</span><input type="password" name="mdp" required autocomplete="current-password"></label>
      <button class="btn plein">${tr('Se connecter')}</button>
      <p class="bas"><button type="button" class="lien" data-act="auth-mode" data-mode="signup">${tr('Créer un compte')}</button> · <button type="button" class="lien" data-act="auth-mode" data-mode="reset">${tr('Mot de passe oublié ?')}</button></p></form>`);
  }

  function afficherAttente() {
    document.body.className = 'auth';
    const refuse = S.me.statut === 'refuse';
    root.innerHTML = cadreAuth(refuse
      ? `<h2>${tr('Demande non acceptée')}</h2><p>${tr("Un dirigeant n'a pas validé votre compte. Contactez le club si c'est une erreur.")}</p>
         <p class="bas"><button class="lien" data-act="deconnexion">${tr('Se déconnecter')}</button></p>`
      : `<h2>${tr('Compte en attente')}</h2><p>${tr('Merci {p} ! Un dirigeant du club doit valider votre compte.', { p: esc(S.me.prenom) })}</p>
         <p>${tr('Vous verrez ensuite les discussions, les convocations et le calendrier de vos équipes.')}</p>
         <button class="btn plein" data-act="verifier-statut">${tr('Vérifier maintenant')}</button>
         <p class="bas"><button class="lien" data-act="deconnexion">${tr('Se déconnecter')}</button></p>`);
    clearInterval(S.pollTimer);
    if (!refuse) S.pollTimer = setInterval(() => verifierStatut(false), 30000);
  }

  async function verifierStatut(manuel) {
    try {
      const me = await lireProfils((r) => r.eq('id', S.session.user.id).maybeSingle());
      if (me && me.statut === 'valide') {
        clearInterval(S.pollTimer);
        S.started = false;
        await lancer();
      } else if (me && me.statut === 'refuse') {
        S.me = me;
        afficherAttente();
      } else if (manuel) {
        toast(tr("Pas encore validé. Vous pouvez fermer l'appli, on vous attend !"));
      }
    } catch (e) {
      if (manuel) toast(errMsg(e), 'err');
    }
  }

  /* ================= Navigation ================= */
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const p = h.split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    return { nom: p[0] || 'accueil', a: p[1], b: p[2] };
  }
  const filOuvert = () => { const r = route(); return r.nom === 'fil' && document.getElementById('fil') ? r.a : null; };

  const ROUTES = {
    accueil: { onglet: 'accueil', vue: vueAccueil },
    discussions: { onglet: 'discussions', vue: vueDiscussions },
    fil: { onglet: 'discussions', retour: 'section-fil', vue: vueFil, chat: true },
    'nouveau-prive': { onglet: 'discussions', retour: '#/discussions/prives', vue: vueNouveauPrive },
    groupe: { onglet: 'discussions', retour: 'groupe-fil', vue: vueGroupe },
    'gestion-groupes': { onglet: 'bureau', retour: '#/bureau', vue: vueGestionGroupes },
    'groupe-form': { onglet: 'bureau', retour: '#/gestion-groupes', vue: vueFormGroupe, form: true },
    photos: { onglet: 'discussions', retour: 'fil', vue: vuePhotos },
    calendrier: { onglet: 'calendrier', vue: (r) => ({ ...vueCalendrier(r), action: S.minibus.length ? { href: '#/minibus', label: tr('Minibus'), icone: IC.bus } : null }) },
    minibus: { onglet: 'calendrier', retour: '#/calendrier', vue: vueMinibus },
    seance: { onglet: 'calendrier', retour: '#/calendrier', vue: vueSeance },
    entrainement: { onglet: 'calendrier', retour: '#/calendrier', vue: vueFormSeance, form: true },
    'modif-seance': { onglet: 'calendrier', retour: 'seance', vue: vueFormSeance, form: true },
    match: { onglet: 'calendrier', retour: '#/calendrier', vue: vueMatch },
    classement: { onglet: 'accueil', retour: '#/accueil', vue: vueClassement },
    convoquer: { onglet: 'calendrier', retour: 'match', vue: vueConvoquer, form: true },
    modifier: { onglet: 'calendrier', retour: 'match', vue: vueFormMatch, form: true },
    nouveau: { onglet: 'calendrier', retour: '#/calendrier', vue: vueFormMatch, form: true },
    equipes: { onglet: 'equipes', vue: vueEquipes },
    joueur: { onglet: 'equipes', retour: '#/equipes', vue: vueJoueur, form: true },
    bureau: { onglet: 'bureau', vue: vueBureau },
    compte: { onglet: 'bureau', retour: '#/bureau', vue: vueCompte, form: true },
    import: { onglet: 'bureau', retour: '#/bureau', vue: vueImport, form: true },
    profil: { onglet: '', retour: '#/accueil', vue: vueProfil, form: true },
    idee: { onglet: '', retour: '#/accueil', vue: vueIdee, form: true },
    annonces: { onglet: '', retour: '#/profil', vue: vueAnnonces },
    'gestion-annonces': { onglet: 'bureau', retour: '#/bureau', vue: vueGestionAnnonces },
    annonce: { onglet: 'bureau', retour: '#/gestion-annonces', vue: vueFormAnnonce, form: true },
    retours: { onglet: 'bureau', retour: '#/bureau', vue: vueRetours },
  };

  function initiales() {
    const i = `${(S.me.prenom || '').charAt(0)}${(S.me.nom || '').charAt(0)}`.toUpperCase();
    return i || '?';
  }

  function coquille() {
    document.body.className = '';
    const onglets = [['accueil', tr('Accueil'), IC.home], ['discussions', tr('Discussions'), IC.chat], ['calendrier', tr('Agenda'), IC.cal], ['equipes', tr('Équipes'), IC.team]];
    if (isDir()) onglets.push(['bureau', tr('Bureau'), IC.desk]);
    root.innerHTML = `<header class="top">
        <button class="ic back" data-act="retour" aria-label="${tr('Retour')}" hidden>${IC.back}</button>
        <img class="logo" src="icons/logo.png" alt="">
        <div class="titres"><div class="t1">SCSP</div><div class="t2" id="titre"></div></div>
        <a class="ic action-haut" id="action-haut" hidden></a>
        <button type="button" class="ic theme" id="bouton-theme" data-act="theme"></button>
        <a class="moi" href="#/profil" aria-label="${tr('Mon profil')}" id="moi">${esc(initiales())}</a>
      </header>
      <main id="vue"></main>
      <nav class="onglets" id="onglets">${onglets.map(([id, label, ic]) => `<a href="#/${id}" data-onglet="${id}">${ic}<span>${label}</span>${id === 'discussions' ? '<b class="pastille" id="pastille" hidden></b>' : ''}</a>`).join('')}</nav>
      <a class="bulle-idee" id="bulle-idee" href="#/idee" aria-label="${tr('Une idée ou un problème ? Écrivez aux administrateurs')}" title="${tr('Une idée ou un problème ?')}">${IC.idee}</a>`;
    appliquerTheme(themeActuel());
    majPastilles();
  }

  function rendu() {
    const vue = document.getElementById('vue');
    if (!valide() || !vue) return;
    const r = route();
    const def = ROUTES[r.nom] || ROUTES.accueil;
    let out;
    try {
      out = def.vue(r);
    } catch (e) {
      console.error(e);
      out = { html: `<div class="vide">${tr("Erreur d'affichage : {e}", { e: esc(e.message) })}</div>` };
    }
    document.getElementById('titre').textContent = out.titre || '';
    const back = root.querySelector('.back');
    back.hidden = !def.retour;
    back.dataset.href = def.retour === 'match' ? `#/match/${enc(r.a || '')}` : def.retour === 'seance' ? `#/seance/${enc(r.a || '')}`
      : def.retour === 'fil' ? `#/fil/${enc(r.a || '')}` : def.retour === 'section-fil' ? `#/discussions/${sectionFil(r.a)}`
      : def.retour === 'groupe-fil' ? (filsGroupes().includes(filGroupe(r.a)) ? `#/fil/${enc(filGroupe(r.a))}` : '#/gestion-groupes') : def.retour || '';
    const action = document.getElementById('action-haut');
    action.hidden = !out.action;
    if (out.action) { action.href = out.action.href; action.setAttribute('aria-label', out.action.label); action.title = out.action.label; action.innerHTML = out.action.icone; }
    document.body.classList.toggle('chat', !!def.chat);
    const bulle = document.getElementById('bulle-idee');
    if (bulle) bulle.hidden = !!(def.chat || def.form || r.nom === 'photos');
    root.querySelectorAll('#onglets a').forEach((a) => a.classList.toggle('actif', a.dataset.onglet === def.onglet));
    document.getElementById('moi').textContent = initiales();
    if (visio && visio.hash !== location.hash) fermerPhoto();
    vue.innerHTML = out.html;
    if (out.apres) out.apres(vue);
    remplirPhotos(vue);
    document.body.classList.toggle('envoi-photos', !!document.querySelector('#a-envoyer:not([hidden])'));
    majPastilles();
  }

  let renduTimer = null;
  function planifierRendu() {
    clearTimeout(renduTimer);
    renduTimer = setTimeout(() => {
      const def = ROUTES[route().nom] || ROUTES.accueil;
      if (def.chat || !document.getElementById('vue')) return;
      const a = document.activeElement;
      // Pas de rafraîchissement pendant une saisie, ni quand un formulaire du minibus est ouvert (le choix en cours serait perdu).
      if (def.form || S.mbEdit || S.fraisForm || (a && a.closest && a.closest('#vue') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { S.pendingRender = true; return; }
      const y = window.scrollY;
      rendu();
      window.scrollTo(0, y);
    }, 150);
  }

  window.addEventListener('hashchange', () => {
    S.nav += 1;
    S.postesEdit = null;
    S.mbEdit = null;
    S.fraisForm = false;
    if (S.docOuvert) fermerDocument();
    // La bulle 💡 note l'écran d'où part l'idée ou le problème (titre affiché avant de changer de page).
    if (route().nom === 'idee') { const t = document.getElementById('titre'); S.ideeDepuis = t ? t.textContent.slice(0, 100) : ''; }
    S.pendingRender = false;
    rendu();
    window.scrollTo(0, 0);
  });

  /* ================= Vues ================= */

  /* ---------- Accueil ---------- */
  function vueAccueil() {
    const t = today();
    const dans21 = addDays(t, 21);
    const cats = new Set(myCats());
    // Convocations de mes enfants (ou de moi)
    const ids = new Set(mesJoueurs().map((j) => j.id));
    const toutesConvs = S.conv.filter((c) => ids.has(c.joueur_id))
      .map((c) => ({ c, m: parId(S.matchs, c.match_id), j: parId(S.joueurs, c.joueur_id) }))
      .filter((x) => x.m && x.j && x.m.jour >= t)
      .sort((a, b) => cmpMatch(a.m, b.m));
    // « Soir de match » : le prochain match qui me concerne, en grand sur la photo du stade,
    // puis celui des autres équipes de la même catégorie (équipe 2…), en glissant à gauche ou à droite.
    const pms = prochainsMatchs(t, cats, toutesConvs);
    const idsHero = new Set(pms.map((m) => m.id));
    const roles = esc(rolesTexte(S.me.id) || tr("Bienvenue dans l'appli du club."));
    let h = pms.length
      ? `<section class="salut"><span class="salut-club">SCSP Football</span><h2>${tr('Bonjour {p}', { p: esc(S.me.prenom) })}</h2><p>${roles}</p></section>${carrouselMatchs(pms, toutesConvs)}`
      : `<section class="bonjour avec-photo"><div class="bonjour-photo" role="img" aria-label="${tr('Le stade de la Moutte')}"></div>
      <div class="bonjour-texte"><h2>${tr('Bonjour {p} !', { p: esc(S.me.prenom) })}</h2><p>${roles}</p></div></section>`;
    h += banniereInstall();
    if (!isDir() && !estComm() && !cats.size) {
      h += `<section class="carte info"><p>${tr('Un dirigeant doit encore vous rattacher à une catégorie (joueur, parent ou coach). En attendant, vous avez la discussion Générale et le calendrier du club.')}</p></section>`;
    }

    const convs = toutesConvs.filter((x) => !idsHero.has(x.m.id));
    if (convs.length) {
      h += `<h3 class="titre-section">${tr('Convocations')}</h3>`;
      for (const { c, m, j } of convs) {
        h += `<section class="carte conv-carte ${c.reponse || 'attente'}">
          <a class="cc-haut" href="#/match/${m.id}"><b>${esc(nomJoueur(j))}</b> · ${esc(titreCourt(m))}</a>
          <div class="cc-info">${esc(jourLong(m.jour))}${m.heure ? ` · ${hm(m.heure)}` : ''}${m.rdv ? ` · ${tr('RDV')} ${hm(m.rdv)}` : ''}<br>${esc(adversaireTexte(m))}</div>
          ${boutonsReponse(c)}</section>`;
      }
    }

    // Entraînements des 7 prochains jours : ceux de mes enfants (ou les miens) et ceux que j'encadre
    const catsEntr = new Set([...mesJoueurs().map((j) => j.categorie), ...coachStrict()]);
    const seances = S.entr.filter((e) => catsEntr.has(e.categorie) && e.jour >= t && e.jour <= addDays(t, 7)).slice(0, 6);
    if (seances.length) {
      h += `<h3 class="titre-section">${tr('Cette semaine')} <a class="lien" href="#/calendrier">${tr('Agenda')}</a></h3>
        <section class="semaine" aria-label="${tr('Entraînements des 7 prochains jours')}">${seances.map(carteSeance).join('')}</section>`;
    }

    // Coachs : matchs à convoquer dans les 10 jours
    const mesCoach = new Set(coachStrict());
    if (mesCoach.size) {
      const aConvoquer = S.matchs.filter((m) => m.categorie && mesCoach.has(m.categorie) && m.jour >= t && m.jour <= addDays(t, 10) && !idsHero.has(m.id));
      if (aConvoquer.length) {
        h += `<h3 class="titre-section">${tr('Mes équipes')}</h3><section class="carte">`;
        for (const m of aConvoquer) {
          const cs = S.conv.filter((c) => c.match_id === m.id);
          const oui = cs.filter((c) => c.reponse === 'present').length;
          h += `<div class="besoin-ligne"><div><b>${esc(titreCourt(m))}</b> · ${esc(jourCourt(m.jour))}${m.heure ? ` ${hm(m.heure)}` : ''}<br>
            <span class="discret">${cs.length ? tr('{oui} sur {total}', { oui: pluriel(oui, 'présent'), total: pluriel(cs.length, 'convoqué') }) : tr('Personne de convoqué')}</span></div>
            <a class="btn petit${cs.length ? ' sec' : ''}" href="#/${cs.length ? 'match' : 'convoquer'}/${m.id}">${cs.length ? tr('Voir') : tr('Convoquer')}</a></div>`;
        }
        h += '</section>';
      }
    }

    // Classements FFF de mes équipes (tous pour les dirigeants et la communication), celle du prochain match en tête.
    const cls = classementsTries(pms[0] && pms[0].categorie).filter((c) => isDir() || estComm() || cats.has(c.categorie));
    if (cls.length) {
      h += `<h3 class="titre-section">${tr('Classements')}</h3>
        <section class="cl-defil${cls.length === 1 ? ' seul' : ''}" aria-label="${tr('Classements FFF de nos équipes')}">${cls.map(carteClassement).join('')}</section>`;
    }

    // Prochains rendez-vous
    const prochains = S.matchs.filter((m) => m.jour >= t && (isDir() || estComm() || !m.categorie || cats.has(m.categorie))).slice(0, 6);
    h += `<h3 class="titre-section">${tr('Prochains rendez-vous')} <a class="lien" href="#/calendrier">${tr('Tout voir')}</a></h3>
      <section class="carte liste-matchs">${prochains.map((m) => ligneMatch(m, true)).join('') || `<p class="discret">${tr('Rien de prévu pour le moment.')}</p>`}</section>`;

    // Bénévoles recherchés
    const besoins = [];
    for (const m of S.matchs) {
      if (m.jour < t || m.jour > dans21) continue;
      const maCat = isDir() || !m.categorie || cats.has(m.categorie);
      for (const { poste: p, places } of postesDe(m)) {
        if (!maCat && !(m.domicile && p === 'Buvette')) continue;
        const pris = S.benev.filter((b) => b.match_id === m.id && b.poste === p);
        const reste = places - pris.length;
        if (reste > 0 && !pris.some((b) => b.user_id === S.me.id)) besoins.push({ m, p, reste });
      }
    }
    if (besoins.length) {
      h += `<h3 class="titre-section">${tr('On a besoin de vous')}</h3><section class="carte">`;
      h += besoins.slice(0, 12).map(({ m, p, reste }) => `<div class="besoin-ligne"><div><b>${esc(tr(p))}</b> · ${esc(jourCourt(m.jour))}${m.heure ? ` ${hm(m.heure)}` : ''}${reste > 1 ? ` · ${pluriel(reste, 'place')}` : ''}<br>
        <a class="discret" href="#/match/${m.id}">${esc(titreCourt(m))} ${esc(adversaireTexte(m))}</a></div>
        <button class="btn petit" data-act="inscrire" data-match="${m.id}" data-poste="${esc(p)}">${tr("Je m'inscris")}</button></div>`).join('');
      if (besoins.length > 12) h += `<p class="discret">${tr('Et {n} autres dans le calendrier.', { n: besoins.length - 12 })}</p>`;
      h += '</section>';
    }

    h += carteMinibusAccueil();

    // Mes coups de main
    const miens = S.benev.filter((b) => b.user_id === S.me.id)
      .map((b) => ({ b, m: parId(S.matchs, b.match_id) })).filter((x) => x.m && x.m.jour >= t).sort((a, b) => cmpMatch(a.m, b.m));
    if (miens.length) {
      h += `<h3 class="titre-section">${tr('Mes coups de main')}</h3><section class="carte">${miens.map(({ b, m }) => `<a class="besoin-ligne" href="#/match/${m.id}"><div><b>${esc(tr(b.poste))}</b> · ${esc(jourCourt(m.jour))}${m.heure ? ` ${hm(m.heure)}` : ''}<br>
        <span class="discret">${esc(titreCourt(m))} ${esc(adversaireTexte(m))}</span></div></a>`).join('')}</section>`;
    }
    h += carteLiensClub();
    return { titre: tr('Accueil'), html: h, apres: activerCarrousel };
  }

  // Le prochain match à mettre en avant : celui d'une convocation, sinon d'une équipe que j'encadre, sinon de mes catégories.
  function prochainMatch(t, cats, convs) {
    const horizon = addDays(t, 45);
    const avenir = S.matchs.filter((m) => m.type === 'Match' && m.jour >= t && m.jour <= horizon);
    const conv = convs.find((x) => x.m.type === 'Match' && x.m.jour <= horizon);
    if (conv) return conv.m;
    const mesCoach = new Set(coachStrict());
    const vois = (m) => isDir() || estComm() || cats.has(m.categorie);
    // À défaut, l'équipe 1 passe avant les autres équipes que je vois
    return avenir.find((m) => mesCoach.has(m.categorie))
      || avenir.find((m) => vois(m) && m.equipe === 'Seniors 1')
      || avenir.find(vois) || null;
  }
  // Le match mis en avant, puis le prochain match de chaque autre équipe de sa catégorie (Seniors 2, U13 2, Seniors F8…).
  function prochainsMatchs(t, cats, convs) {
    const pm = prochainMatch(t, cats, convs);
    if (!pm) return [];
    if (!pm.categorie) return [pm];
    const horizon = addDays(t, 90); // plus large que pour le premier bloc : la trêve peut être longue
    const autres = [];
    S.matchs.filter((m) => m.type === 'Match' && m.categorie === pm.categorie && m.equipe !== pm.equipe && m.jour >= t && m.jour <= horizon)
      .sort(cmpMatch).forEach((m) => { if (!autres.some((x) => x.equipe === m.equipe)) autres.push(m); });
    autres.sort((a, b) => String(a.equipe || '').localeCompare(String(b.equipe || ''), 'fr', { numeric: true }));
    return [pm, ...autres];
  }
  // Plusieurs équipes : les blocs défilent à l'horizontale, avec un point par équipe.
  let pmIndex = 0; // bloc affiché, gardé quand l'accueil se redessine
  function carrouselMatchs(pms, convs) {
    const bloc = (m) => blocProchainMatch(m, convs.filter((x) => x.m.id === m.id));
    if (pms.length === 1) return bloc(pms[0]);
    const i0 = Math.min(pmIndex, pms.length - 1);
    return `<div class="pm-carrousel"><div class="pm-piste" tabindex="0" aria-label="${tr('Prochains matchs : faites glisser pour voir les autres équipes')}">${pms.map(bloc).join('')}</div>
      <div class="pm-points">${pms.map((m, i) => `<button type="button" class="pm-point${i === i0 ? ' actif' : ''}" data-act="pm-aller" data-i="${i}" aria-label="${tr('Prochain match {m}', { m: esc(titreCourt(m)) })}"></button>`).join('')}</div></div>`;
  }
  function activerCarrousel(vue) {
    const piste = vue.querySelector('.pm-piste');
    if (!piste) return;
    const n = piste.children.length;
    const pas = () => (n > 1 ? piste.children[1].offsetLeft - piste.children[0].offsetLeft : piste.clientWidth) || 1;
    const i0 = Math.min(pmIndex, n - 1);
    if (i0) piste.scrollLeft = i0 * pas();
    piste.addEventListener('scroll', () => {
      const i = Math.max(0, Math.min(n - 1, Math.round(piste.scrollLeft / pas())));
      if (i === pmIndex) return;
      pmIndex = i;
      vue.querySelectorAll('.pm-point').forEach((b, k) => b.classList.toggle('actif', k === i));
    }, { passive: true });
  }
  // Logos des clubs adverses (docs/logos/<clé>.png, médaillons blancs). La clé est le nom FFF en minuscules,
  // sans accents ni numéro d'équipe (« ST GERMAIN FOSSES 2 » donne st-germain-fosses), ou l'un de ses mots (« BESSAY C.S. 2 » donne bessay).
  const LOGOS_ADV = new Set(['abrest', 'allier-sud-foot', 'av-sud-bourbonnais', 'avermes', 'bellenaves', 'bessay', 'billy', 'bouce-sanssat', 'bouchaud', 'bourbon', 'brethon', 'bruyere', 'chantelle', 'chevagnes', 'commentry', 'fclve', 'gannat', 'gf-bm', 'gj-2m', 'grp-haut-cher', 'jaligny', 'lapalisse', 'lapeyrouse', 'louchy', 'm-y-f-03-auvergne', 'malicorne', 'meaulne', 'mercy', 'monetay', 'moulins-yzeure-et', 'spf', 'sporting', 'st-germain-fosses', 'st-yorre-le-vernet', 'targetois', 'trezelles', 'usvbb', 'vallon', 'varennoise', 'vichy-rc']);
  function logoAdv(nom) {
    const s = String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-\d+$/, '');
    if (LOGOS_ADV.has(s)) return `logos/${s}.png`;
    const mot = s.split('-').find((w) => LOGOS_ADV.has(w));
    return mot ? `logos/${mot}.png` : '';
  }
  // Sans logo connu : trois lettres dans un rond (« GANNAT S.C. » donnerait GAN).
  function initialesAdv(nom) {
    const mot = String(nom || '').split(/\s+/).find((w) => /^[A-Za-zÀ-ÿ'-]{3,}$/.test(w)) || String(nom || '?');
    return mot.replace(/[^A-Za-zÀ-ÿ]/g, '').slice(0, 3).toUpperCase() || '?';
  }
  function blasonAdv(nom, cls) {
    const src = logoAdv(nom);
    return src ? `<img class="${cls} a-logo" src="${src}" alt="">` : `<span class="${cls}" aria-hidden="true">${esc(initialesAdv(nom))}</span>`;
  }
  function blocProchainMatch(m, convsMatch) {
    const nous = '<div class="pm-club"><img src="logos/scsp.png" alt=""><span>SCSP</span></div>';
    const eux = `<div class="pm-club">${blasonAdv(m.adversaire, 'pm-adv')}<span>${esc(m.adversaire || tr('Adversaire à préciser'))}</span></div>`;
    const journee = (String(m.competition || '').match(/journ[ée]e\s*(\d+)/i) || ['', ''])[1];
    const lieu = m.domicile ? tr('À domicile · stade de la Moutte') : `${tr("À l'extérieur")}${m.lieu ? ` · ${lieuCourt(m.lieu)}` : ''}`;
    let bas = '';
    if (convsMatch.length) {
      bas = convsMatch.map(({ c, j }) => `<div class="pm-rep"><span>${j.compte === S.me.id ? tr('Votre convocation') : tr('Convocation de {p}', { p: esc(j.prenom) })}</span>${boutonsReponse(c)}</div>`).join('');
    } else if (isCoach(m.categorie)) {
      const cs = S.conv.filter((c) => c.match_id === m.id);
      if (cs.length) {
        const n = (r) => cs.filter((c) => (r ? c.reponse === r : !c.reponse)).length;
        const mot = (k) => pluriel(n(k), k === 'present' ? 'présent' : 'absent').replace(/^\d+ /, '');
        bas = `<div class="pm-chiffres"><div><b class="ok">${n('present')}</b><span>${mot('present')}</span></div><div><b class="non">${n('absent')}</b><span>${mot('absent')}</span></div><div><b>${n('')}</b><span>${tr('sans réponse')}</span></div></div>
          <a class="btn plein" href="#/match/${m.id}">${tr('Voir la convocation')}</a>`;
      } else bas = `<a class="btn plein" href="#/convoquer/${m.id}">${tr('Convoquer les joueurs')}</a>`;
    } else bas = `<a class="btn sec plein" href="#/match/${m.id}">${tr('Voir le match')}</a>`;
    return `<section class="prochain-match"><div class="pm-voile">
      <div class="pm-haut"><span class="pm-pilule">${tr('Prochain match')} · ${esc(titreCourt(m))}</span>${journee ? `<span class="pm-journee">${tr('Journée {n}', { n: journee })}</span>` : ''}</div>
      <a class="pm-affiche" href="#/match/${m.id}">${m.domicile ? nous : eux}<span class="pm-vs">VS</span>${m.domicile ? eux : nous}</a>
      <div class="pm-date">${esc(jourLong(m.jour))}${m.heure ? ` · <span>${hm(m.heure)}</span>` : ''}</div>
      <div class="pm-lieu">${esc(lieu)}${m.rdv ? ` · ${tr('RDV')} ${hm(m.rdv)}` : ''}</div>
      ${bas}</div></section>`;
  }
  /* ---------- Classements FFF (demande de Vince, 23/12) ---------- */
  // Notre ligne : « ST POURCAIN S.C. », « ST POURCAIN S.C. 2 », « ST POURCAIN S.C. 15 » (U15 féminines)…
  const estNous = (nom) => /^ST[\s.-]+POURCAIN\b/i.test(String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim());
  const ligneNous = (c) => (c.lignes || []).find((l) => estNous(l.equipe));
  const rangTexte = (r) => `${r}<sup>${rangSuffixe(r)}</sup>`;
  const compCourte = (s) => String(s || '').replace(/Départemental\s*(\d)/g, 'D$1');
  const ecartButs = (l) => { const d = (l.bp || 0) - (l.bc || 0); return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0'; };
  const rangEquipe = (e) => (/\s2$|F8$/.test(String(e)) ? 2 : 1); // équipe 1 avant la 2, F11 avant F8
  // Ordre : la catégorie mise en avant, puis mes catégories, puis les autres (ordre du club), équipe 1 d'abord.
  function classementsTries(catEnTete) {
    const miennes = new Set(adhDe(S.me.id).map((a) => a.categorie));
    const ordre = new Map(S.cats.map((c, i) => [c.id, i]));
    const cle = (c) => [c.categorie === catEnTete ? 0 : miennes.has(c.categorie) ? 1 : 2, ordre.has(c.categorie) ? ordre.get(c.categorie) : 99, rangEquipe(c.equipe)];
    return S.classements.filter(ligneNous).sort((a, b) => {
      const x = cle(a), y = cle(b);
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || String(a.equipe).localeCompare(String(b.equipe), 'fr', { numeric: true });
    });
  }
  // Carte de l'accueil : notre place, et l'équipe juste devant et juste derrière nous.
  function carteClassement(c) {
    const lg = c.lignes;
    const nous = ligneNous(c);
    const i = lg.indexOf(nous);
    const debut = Math.max(0, Math.min(i - 1, lg.length - 3));
    return `<a class="cl-carte" href="#/classement/${enc(c.equipe)}" aria-label="${tr('Classement {e} : {r} sur {n}', { e: esc(c.equipe), r: `${nous.rang}${rangSuffixe(nous.rang)}`, n: lg.length })}">
      <div class="cl-haut"><b>${esc(c.equipe)}</b><span class="cl-rang">${rangTexte(nous.rang)}<small>/${lg.length}</small></span></div>
      <div class="cl-comp">${esc(compCourte(c.competition))}</div>
      <ol class="cl-mini">${lg.slice(debut, debut + 3).map((l) => `<li${l === nous ? ' class="nous"' : ''}><span class="r">${l.rang}</span><span class="n">${esc(l.equipe)}</span><span class="p">${l.pts}</span></li>`).join('')}</ol>
      <div class="cl-bas">${pluriel(nous.pts, 'pt')} · ${pluriel(nous.j, 'match')} · ${tr('{g} V {n} N {p} D', { g: nous.g, n: nous.n, p: nous.p })}</div></a>`;
  }
  // Une séance de la semaine, en carte (accueil) : on répond sans ouvrir la fiche.
  function carteSeance(e) {
    const miens = e.jour >= today() && !e.annule ? mesJoueursSeance(e) : [];
    const c = comptePresences(e);
    let bas = '';
    if (e.annule) bas = `<span class="cs-annule">${tr('Annulé')}${e.note ? ` · ${esc(e.note)}` : ''}</span>`;
    else if (miens.length) bas = miens.map((j) => `<div class="cs-pres"><span>${esc(j.prenom)}</span>${boutonsPresence(e, j)}</div>`).join('');
    else if (c.total) bas = `<span class="discret">${tr('{oui} sur {total}', { oui: pluriel(c.oui, 'présent'), total: c.total })}</span>`;
    return `<div class="carte-seance${e.annule ? ' annulee' : ''}"><a href="#/seance/${e.id}"><span class="cs-quand">${esc(jourCourt(e.jour))} · ${hm(e.heure)}</span><b>${tr('Entraînement {c}', { c: esc(catNom(e.categorie)) })}</b></a>${bas}</div>`;
  }

  // Boutique et réseaux du club (demande de Vince, 20/12), en bas de l'accueil pour tout le monde.
  const LIENS_CLUB = [
    { ic: 'boutique', nom: 'Boutique officielle', detail: 'Sur Grinta', url: 'https://app.grinta.eu/sc-saint-pourcain-sur-sioule/adult/official' },
    { ic: 'facebook', nom: 'Facebook', detail: 'SCSP Football', url: 'https://www.facebook.com/rougeetnoiress/' },
    { ic: 'instagram', nom: 'Instagram', detail: '@scsp_foot', url: 'https://www.instagram.com/scsp_foot/' },
  ];
  function carteLiensClub() {
    return `<h3 class="titre-section">${tr('Le club en ligne')}</h3><section class="carte liens-club">${LIENS_CLUB.map((l) => `<a class="lien-club ${l.ic}" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
      <span class="ri">${IC[l.ic]}</span><span class="nom"><b>${esc(tr(l.nom))}</b><small>${esc(tr(l.detail))}</small></span><span class="ext">${IC.externe}</span></a>`).join('')}</section>`;
  }

  function banniereInstall() {
    const autonome = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (autonome || stock.get('scsp.install.ferme')) return '';
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!ios && !S.installPrompt) return '';
    return `<section class="carte installer"><p>${ios ? tr("Installez l'appli : touchez <b>Partager</b> puis <b>Sur l'écran d'accueil</b>.") : tr("Installez l'appli sur votre téléphone pour l'ouvrir en un geste.")}</p>
      ${ios ? '' : `<button class="btn petit" data-act="installer">${tr('Installer')}</button>`}
      <button class="lien" data-act="fermer-install">${tr('Fermer')}</button></section>`;
  }

  function boutonsReponse(c) {
    const d = `data-match="${c.match_id}" data-joueur="${c.joueur_id}"`;
    return `<span class="rep"><button class="r-oui${c.reponse === 'present' ? ' on' : ''}" data-act="repondre" ${d} data-rep="present">${tr('Présent')}</button><button class="r-non${c.reponse === 'absent' ? ' on' : ''}" data-act="repondre" ${d} data-rep="absent">${tr('Absent')}</button></span>`;
  }
  const etatReponse = (r) => tr(r === 'present' ? 'Présent' : r === 'absent' ? 'Absent' : 'Sans réponse');

  /* ---------- Discussions ----------
     Trois sections (Vince, 26/12) : Club (Général, Bureau, Communication, catégories), Groupes (créés par les administrateurs)
     et Privés (une discussion avec la personne de son choix). */
  function ligneFil(f, avatar) {
    const last = S.last[f];
    const n = S.unread[f] || 0;
    const contenu = last && last.photo ? `📷 ${tr('Photo')}${last.texte ? ` · ${last.texte}` : ''}` : last ? last.texte : '';
    const qui = last ? (last.user_id === S.me.id ? tr('Vous') : estPrive(f) ? '' : prenomDe(last.user_id)) : '';
    const apercu = last ? esc(`${qui ? `${qui} : ` : ''}${contenu.slice(0, 90)}`) : `<span class="discret">${tr('Aucun message')}</span>`;
    return `<a class="fil-ligne" href="#/fil/${enc(f)}">
      <div class="fil-avatar${avatar ? ` ${avatar}` : ''}">${esc(filAbrev(f))}</div>
      <div class="fil-corps"><div class="fil-nom">${esc(filNom(f))}${estGroupe(f) || estPrive(f) ? '' : badgeVeille(f)}</div><div class="fil-dernier">${apercu}</div></div>
      <div class="fil-droite">${last ? `<span class="fil-heure">${esc(quand(last.cree_le))}</span>` : ''}<span class="pastilles">${n && S.cites[f] ? `<b class="pastille cite" title="${tr('On vous a mentionné')}">@</b>` : ''}${n ? `<b class="pastille">${n > 99 ? '99+' : n}</b>` : ''}</span></div></a>`;
  }
  const recents = (liste) => liste.slice().sort((a, b) => ((S.last[b] || {}).id || 0) - ((S.last[a] || {}).id || 0) || fr(filNom(a), filNom(b)));

  function vueDiscussions(r) {
    const section = ['club', 'groupes', 'prives'].includes(r.a) ? r.a : S.discSection;
    S.discSection = section;
    const onglet = (id, label) => {
      const n = nonLus(id);
      return `<a href="#/discussions/${id}" class="${section === id ? 'on' : ''}"${section === id ? ' aria-current="page"' : ''}>${label}${n ? ` <b class="pastille">${n > 99 ? '99+' : n}</b>` : ''}</a>`;
    };
    let h = `<nav class="segment sections-disc">${onglet('club', tr('Club'))}${onglet('groupes', tr('Groupes'))}${onglet('prives', tr('Privés'))}</nav>`;
    if (section === 'groupes') {
      const liste = recents(filsGroupes());
      if (isAdmin()) {
        h += `<div class="boutons haut-disc"><a class="btn petit" href="#/groupe-form">${IC.plus} ${tr('Nouveau groupe')}</a><a class="btn petit sec" href="#/gestion-groupes">${tr('Tous les groupes')} (${S.groupes.length})</a></div>`;
      }
      h += liste.length ? `<section class="carte liste-fils">${liste.map((f) => ligneFil(f, 'grp')).join('')}</section>`
        : `<div class="vide">${tr("Vous n'êtes dans aucun groupe pour le moment.")}</div>`;
      h += `<p class="discret centre">${tr('Les administrateurs créent les groupes et choisissent leurs membres. Seuls les membres d\'un groupe lisent sa discussion.')}<br>${tr('Pour quitter un groupe : ouvrez-le, puis « Voir » en haut.')}</p>`;
    } else if (section === 'prives') {
      const liste = filsPrives();
      h += `<div class="boutons haut-disc"><a class="btn petit" href="#/nouveau-prive">${IC.plus} ${tr('Nouveau message')}</a></div>`;
      h += liste.length ? `<section class="carte liste-fils">${liste.map((f) => ligneFil(f, 'prv')).join('')}</section>`
        : `<div class="vide">${tr('Aucune discussion privée pour le moment.')}<br>${tr('Écrivez à la personne de votre choix avec « Nouveau message ».')}</div>`;
      h += `<p class="discret centre">${tr("Une discussion privée n'est lue que par vous deux, pas même par les administrateurs.")}<br>${tr('Pour la supprimer : ouvrez-la, puis « Supprimer » en haut.')}</p>`;
    } else {
      h += `<section class="carte liste-fils">${fils().map((f) => ligneFil(f, f === 'general' ? 'gen' : f === 'bureau' ? 'bur' : f === 'communication' ? 'com' : '')).join('')}</section>
        <p class="discret centre">${tr('Chaque catégorie a sa discussion : seuls ses joueurs, parents et coachs la voient, photos comprises.')}</p>`;
    }
    return { titre: tr('Discussions'), html: h };
  }

  // Nouveau message privé : choisir la personne parmi les membres validés du club.
  function listePriveHtml() {
    const f = S.priveFiltre.trim().toLowerCase();
    const liste = comptesValides().filter((p) => p.id !== S.me.id)
      .map((p) => ({ p, infos: rolesTexte(p.id) }))
      .filter(({ p, infos }) => !f || `${nomComplet(p)} ${infos}`.toLowerCase().includes(f));
    return liste.map(({ p, infos }) => `<li><a href="#/fil/${enc(filPrive(p.id))}"><span class="fil-avatar prv petit">${esc(lettres(nomComplet(p)))}</span>
      <span class="nom">${esc(nomComplet(p))}${S.bloques.has(p.id) ? ` <span class="badge gris">${tr('bloqué')}</span>` : ''}<small>${esc(infos || tr('Membre du club'))}</small></span></a></li>`).join('')
      || `<li><div class="ligne discret">${tr('Aucun membre trouvé.')}</div></li>`;
  }
  function vueNouveauPrive() {
    const h = `<section class="carte"><p class="discret">${tr("Choisissez la personne à qui écrire. Seuls vous deux lirez la discussion.")}</p>
      <input type="search" placeholder="${tr('Rechercher un nom, une catégorie, « coach »…')}" data-input="prive-filtre" value="${esc(S.priveFiltre)}" aria-label="${tr('Rechercher')}">
      <ul class="liste choix-prive" id="liste-prive">${listePriveHtml()}</ul></section>`;
    return { titre: tr('Nouveau message'), html: h };
  }

  // Bandeau en haut d'une discussion de groupe ou privée.
  function enteteFil(fil) {
    if (estGroupe(fil)) {
      const g = groupeDe(fil);
      const n = g ? membresGroupe(g.id).length : 0;
      return `<a class="fil-info" href="#/groupe/${g ? g.id : ''}">${IC.team}<span>${g && g.description ? `${esc(g.description)} · ` : ''}${pluriel(n, 'membre')}</span><b>${tr('Voir')}</b></a>`;
    }
    if (estPrive(fil)) {
      const autre = autreDuPrive(fil);
      const bloque = S.bloques.has(autre);
      return `<div class="fil-info">${IC.cadenas}<span>${tr('Discussion privée : vous deux seulement.')}</span>
        <button type="button" class="lien" data-act="effacer-prive" data-fil="${esc(fil)}">${tr('Supprimer')}</button>
        <button type="button" class="lien" data-act="${bloque ? 'debloquer' : 'bloquer'}" data-id="${esc(autre)}">${tr(bloque ? 'Débloquer' : 'Bloquer')}</button></div>`;
    }
    return '';
  }
  function texteLectureSeule(fil) {
    if (estPrive(fil)) {
      const autre = autreDuPrive(fil);
      const p = S.profils.get(autre);
      if (S.bloques.has(autre)) return tr('Vous avez bloqué {p} : débloquez cette personne pour lui écrire.', { p: esc(nomDe(autre)) });
      if (!p || p.statut !== 'valide') return tr("Cette personne n'a plus accès à l'appli.");
    }
    return tr('Vous ne pouvez pas écrire dans cette discussion.');
  }

  function vueFil(r) {
    const fil = r.a;
    if (!accesFil(fil)) return { titre: tr('Discussion'), html: `<div class="vide">${tr("Vous n'avez pas accès à cette discussion.")}</div>` };
    S.discSection = sectionFil(fil);
    if (!S.msgs[fil]) chargerFil(fil);
    if (S.envoi.fil !== fil) S.envoi = { fil, liste: [] };
    return {
      titre: filNom(fil),
      action: { href: `#/photos/${enc(fil)}`, label: tr('Photos de la discussion'), icone: IC.galerie },
      html: `${enteteFil(fil)}<div class="fil" id="fil" data-fil="${esc(fil)}">${S.msgs[fil] ? filHtml(fil) : `<div class="vide">${tr('Chargement…')}</div>`}</div>
        ${!peutEcrire(fil) ? `<p class="lecture-seule">${texteLectureSeule(fil)}</p>` : `<form class="saisie" data-form="message" autocomplete="off">
          <div class="a-envoyer" id="a-envoyer"${S.envoi.liste.length ? '' : ' hidden'}>${aEnvoyerHtml()}</div>
          <div class="mentions-choix" id="mentions-choix" role="listbox" aria-label="${tr('Mentionner quelqu\'un')}" hidden></div>
          <div class="saisie-ligne">
            <label class="ic joindre" title="${tr('Ajouter des photos')}">${IC.photo}<input type="file" accept="image/*" multiple data-change="photo-choisie" aria-label="${tr('Ajouter des photos')}"></label>
            ${estPrive(fil) ? '' : `<button type="button" class="ic arobase" data-act="mention-ouvrir" title="${tr('Mentionner quelqu\'un')}" aria-label="${tr('Mentionner quelqu\'un')}">@</button>`}
            <textarea name="texte" rows="1" maxlength="2000" placeholder="${tr('Votre message…')}" aria-label="${tr('Votre message')}"></textarea>
            <button class="ic envoyer" aria-label="${tr('Envoyer')}">${IC.send}</button>
          </div>
        </form>`}`,
      apres: () => { window.scrollTo(0, document.documentElement.scrollHeight); if (S.msgs[fil]) marquerLu(fil); },
    };
  }

  function filHtml(fil) {
    const liste = S.msgs[fil] || [];
    let h = S.plus[fil] ? `<button class="lien plus" data-act="plus-anciens" data-fil="${esc(fil)}">${tr('Voir les messages précédents')}</button>` : '';
    if (!liste.length) h += `<div class="vide">${tr("Aucun message pour l'instant. Lancez la discussion !")}</div>`;
    let jour = '';
    for (const m of liste) {
      const j = dateStr(new Date(m.cree_le));
      if (j !== jour) { jour = j; h += `<div class="sep-jour">${esc(jourLong(j))}</div>`; }
      const moi = m.user_id === S.me.id;
      const peut = moi || (isDir() && !estPrive(fil)); // en privé, chacun ne supprime que ses messages
      h += `<div class="bulle${moi ? ' moi' : ''}${m.photo ? ' a-photo' : ''}${citeMoi(m) ? ' cite-moi' : ''}"${peut ? ' data-act="bulle"' : ''}>
        ${moi || estPrive(fil) ? '' : `<div class="auteur">${esc(nomDe(m.user_id))}</div>`}
        ${m.photo ? vignetteHtml(m, 'bulle-photo') : ''}
        ${m.texte ? `<div class="texte">${texteMessage(m)}</div>` : ''}
        <div class="heure">${heureIso(m.cree_le)}</div>
        ${peut ? `<button class="suppr" data-act="suppr-msg" data-id="${m.id}">${tr('Supprimer')}</button>` : ''}</div>`;
    }
    return h;
  }

  function majFil(versLeBas) {
    const boite = document.getElementById('fil');
    if (!boite) return;
    const enBas = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 140;
    boite.innerHTML = filHtml(boite.dataset.fil);
    remplirPhotos(boite);
    if (versLeBas || enBas) window.scrollTo(0, document.documentElement.scrollHeight);
  }

  /* ---------- Photos des discussions ----------
     Rangées dans le stockage « photos » de Supabase, au nom de leur auteur : <id du compte>/<uuid>_<largeur>x<hauteur>.jpg.
     Seuls les membres de la discussion où une photo a été envoyée peuvent l'afficher (règles dans schema.sql). */
  const MAX_PHOTOS = 6;
  const dimsPhoto = (chemin) => { const r = /_(\d+)x(\d+)\.jpg$/.exec(chemin || ''); return r ? [Number(r[1]), Number(r[2])] : [4, 3]; };
  function vignetteHtml(m, classe) {
    const [w, h] = dimsPhoto(m.photo);
    const c = S.photos[m.photo];
    return `<button type="button" class="${classe}" data-act="voir-photo" data-photo="${esc(m.photo)}" data-id="${m.id}" aria-label="${tr('Voir la photo')}">
      <img alt="${tr('Photo de {p}', { p: esc(prenomDe(m.user_id)) })}" width="${w}" height="${h}" data-photo="${esc(m.photo)}"${c ? ` src="${esc(c.url)}"` : ''}></button>`;
  }
  // Adresses temporaires (1 heure) des photos affichées, demandées par paquets.
  async function urlsPhotos(chemins) {
    const now = Date.now();
    const manque = [...new Set(chemins)].filter((c) => c && !(S.photos[c] && S.photos[c].exp > now + 60000));
    for (let i = 0; i < manque.length; i += 100) {
      const lot = manque.slice(i, i + 100);
      const data = await q(sb.storage.from('photos').createSignedUrls(lot, 3600));
      for (const d of data || []) if (d && d.signedUrl && !d.error) S.photos[d.path] = { url: d.signedUrl, exp: now + 3500000 };
    }
  }
  async function remplirPhotos(boite) {
    if (!boite) return;
    const imgs = [...boite.querySelectorAll('img[data-photo]:not([src])')];
    if (!imgs.length) return;
    try { await urlsPhotos(imgs.map((i) => i.dataset.photo)); } catch (e) { /* elles resteront grises */ }
    for (const img of imgs) {
      const c = S.photos[img.dataset.photo];
      if (c) img.src = c.url; else img.closest('button').classList.add('indispo');
    }
  }

  // Réduit une photo à 1600 px de côté au plus, en JPEG : légère à envoyer et à stocker.
  async function reduirePhoto(fichier) {
    let src;
    try {
      src = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
    } catch (e) {
      src = await new Promise((ok, ko) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => ko(new Error(tr('« {f} » n\'a pas pu être lue : choisissez une photo JPEG ou PNG.', { f: fichier.name })));
        img.src = URL.createObjectURL(fichier);
      });
    }
    const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
    if (!w0 || !h0) throw new Error(tr("« {f} » n'a pas pu être lue.", { f: fichier.name }));
    const k = Math.min(1, 1600 / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const toile = document.createElement('canvas');
    toile.width = w; toile.height = h;
    const ctx = toile.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    const blob = await new Promise((ok) => toile.toBlob(ok, 'image/jpeg', 0.82));
    if (!blob) throw new Error(tr("« {f} » n'a pas pu être préparée.", { f: fichier.name }));
    const url = await new Promise((ok) => { const l = new FileReader(); l.onload = () => ok(l.result); l.readAsDataURL(blob); });
    return { blob, w, h, url };
  }
  function aEnvoyerHtml() {
    return S.envoi.liste.map((p, i) => `<div class="a-env"><img src="${esc(p.url)}" alt="${tr('Photo {n} à envoyer', { n: i + 1 })}">
      <button type="button" class="retirer" data-act="retirer-photo" data-i="${i}" aria-label="${tr('Retirer cette photo')}">${IC.fermer}</button></div>`).join('')
      + (S.envoi.liste.length ? `<span class="discret">${tr('{n} : ajoutez un mot si vous voulez, puis envoyez.', { n: pluriel(S.envoi.liste.length, 'photo') })}</span>` : '');
  }
  function majAEnvoyer() {
    const box = document.getElementById('a-envoyer');
    if (!box) return;
    box.innerHTML = aEnvoyerHtml();
    box.hidden = !S.envoi.liste.length;
    document.body.classList.toggle('envoi-photos', !box.hidden);
  }

  // Mentions : en tapant @, l'appli propose les personnes qui lisent la discussion (jusqu'à 6, filtrées par ce qui suit le @).
  function requeteMention(ta) {
    const avant = ta.value.slice(0, ta.selectionStart);
    const r = /(^|\s)@([^@\n]{0,40})$/u.exec(avant);
    return r ? { debut: avant.length - r[2].length - 1, q: r[2] } : null;
  }
  const sansAccents = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function majMentions(ta) {
    const box = document.getElementById('mentions-choix');
    if (!box) return;
    const fil = filOuvert();
    const r = fil && !estPrive(fil) && ta ? requeteMention(ta) : null;
    const q = r ? sansAccents(r.q).replace(/\s+/g, ' ').trimStart() : '';
    const gens = !r ? [] : lecteursFil(fil).filter((p) => {
      if (p.id === S.me.id) return false;
      const n = sansAccents(nomComplet(p));
      return !q || n.startsWith(q.trimEnd()) || n.split(' ').some((mot) => mot.startsWith(q.trimEnd()));
    }).slice(0, 6);
    box.hidden = !gens.length;
    box.innerHTML = gens.map((p) => `<button type="button" role="option" data-act="mention-choisir" data-id="${esc(p.id)}">
      <span class="fil-avatar prv petit">${esc(lettres(nomComplet(p)))}</span><span>${esc(nomComplet(p))}</span></button>`).join('');
  }

  // Galerie : toutes les photos d'une discussion.
  async function chargerGalerie(fil, el) {
    const g = S.galerie[fil];
    const avant = g && g.liste.length ? g.liste[g.liste.length - 1].id : null;
    await run(el, async () => {
      let req = sansEfface(sb.from('messages').select(COLS_MSG).eq('fil', fil).not('photo', 'is', null), fil);
      if (avant) req = req.lt('id', avant);
      const rows = await q(req.order('id', { ascending: false }).limit(60));
      S.galerie[fil] = { liste: (avant ? g.liste : []).concat(rows), plus: rows.length === 60, charge: true };
      if (route().nom === 'photos' && route().a === fil) rendu();
    });
  }
  function vuePhotos(r) {
    const fil = r.a;
    if (!accesFil(fil)) return { titre: tr('Photos'), html: `<div class="vide">${tr("Vous n'avez pas accès à ces photos.")}</div>` };
    const g = S.galerie[fil];
    if (!g) { S.galerie[fil] = { liste: [], plus: false, charge: false }; chargerGalerie(fil); }
    let h = `<p class="discret">${tr('Photos envoyées dans la discussion {f}. Seuls ses membres les voient.', { f: esc(filNom(fil)) })}</p>`;
    if (!g || !g.charge) h += `<div class="vide">${tr('Chargement…')}</div>`;
    else if (!g.liste.length) h += `<div class="vide">${tr("Aucune photo pour l'instant.")}<br>${tr('<a href="{lien}">Envoyer la première depuis la discussion</a> avec le bouton 📷.', { lien: `#/fil/${enc(fil)}` })}</div>`;
    else {
      h += `<div class="galerie">${g.liste.map((m) => vignetteHtml(m, 'g-photo')).join('')}</div>`;
      if (g.plus) h += `<button class="lien plus" data-act="galerie-plus" data-fil="${esc(fil)}">${tr('Voir les photos plus anciennes')}</button>`;
    }
    return { titre: `${tr('Photos')} · ${filNom(fil)}`, html: h };
  }

  // Visionneuse plein écran, avec photo précédente / suivante dans la page.
  let visio = null;
  function messageDePhoto(chemin) {
    for (const l of [...Object.values(S.msgs), ...Object.values(S.galerie).map((g) => g.liste)]) {
      const m = l.find((x) => x.photo === chemin);
      if (m) return m;
    }
    return null;
  }
  const messageParId = (id) => [...Object.values(S.msgs), ...Object.values(S.galerie).map((g) => g.liste)].flat().find((x) => x.id === id) || null;
  function ouvrirPhoto(chemin) {
    const liste = [...document.querySelectorAll('#vue [data-act="voir-photo"]')].map((b) => b.dataset.photo);
    visio = { liste, i: Math.max(0, liste.indexOf(chemin)), hash: location.hash };
    let box = document.getElementById('visio');
    if (!box) {
      box = document.createElement('div');
      box.id = 'visio';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', tr('Photo'));
      document.body.appendChild(box);
    }
    afficherPhoto();
  }
  async function afficherPhoto() {
    const box = document.getElementById('visio');
    if (!box || !visio) return;
    const chemin = visio.liste[visio.i];
    const m = messageDePhoto(chemin);
    const [w, h] = dimsPhoto(chemin);
    const n = visio.liste.length;
    const c = S.photos[chemin];
    box.innerHTML = `<div class="visio-haut">
        <div class="visio-info">${m ? `<b>${esc(nomDe(m.user_id))}</b><span>${tr('{j} à {h}', { j: esc(jourLong(dateStr(new Date(m.cree_le)))), h: heureIso(m.cree_le) })}${n > 1 ? ` · ${visio.i + 1}/${n}` : ''}</span>` : ''}</div>
        ${m && (m.user_id === S.me.id || isDir()) ? `<button class="visio-suppr" data-act="suppr-msg" data-id="${m.id}">${tr('Supprimer')}</button>` : ''}
        <button class="ic" data-act="visio-dl" aria-label="${tr('Enregistrer la photo')}">${IC.dl}</button>
        <button class="ic" data-act="visio-fermer" aria-label="${tr('Fermer')}">${IC.fermer}</button>
      </div>
      <div class="visio-image" data-act="visio-fond"><img alt="${tr('Photo')}" width="${w}" height="${h}" data-photo="${esc(chemin)}"${c ? ` src="${esc(c.url)}"` : ''}></div>
      ${m && m.texte ? `<div class="visio-texte">${linkify(esc(m.texte))}</div>` : ''}
      ${n > 1 ? `<button class="ic visio-nav prec" data-act="visio-prec" aria-label="${tr('Photo précédente')}"${visio.i ? '' : ' disabled'}>${IC.prec}</button>
        <button class="ic visio-nav suiv" data-act="visio-suiv" aria-label="${tr('Photo suivante')}"${visio.i < n - 1 ? '' : ' disabled'}>${IC.suiv}</button>` : ''}`;
    document.body.classList.add('visio-ouverte');
    remplirPhotos(box);
    const fermerBtn = box.querySelector('[data-act="visio-fermer"]');
    if (fermerBtn) fermerBtn.focus();
  }
  function fermerPhoto() {
    visio = null;
    const box = document.getElementById('visio');
    if (box) box.remove();
    document.body.classList.remove('visio-ouverte');
  }
  function photoVoisine(sens) {
    if (!visio) return;
    const i = visio.i + sens;
    if (i < 0 || i >= visio.liste.length) return;
    visio.i = i;
    afficherPhoto();
  }

  /* ---------- Calendrier ---------- */
  function vueCalendrier() {
    const t = today();
    const c = S.cal;
    const aDesCats = !isDir() && myCats().length > 0;
    if (!c.filtre) c.filtre = aDesCats ? 'mes' : 'tout';
    const avenir = c.mode === 'avenir';
    let matchs = avenir && c.type === 'entr' ? [] : S.matchs.filter((m) => (avenir ? m.jour >= t : m.jour < t));
    let seances = !avenir || c.type === 'matchs' ? [] : S.entr.filter((e) => e.jour >= t);
    if (c.filtre === 'mes') {
      const set = new Set(myCats());
      matchs = matchs.filter((m) => !m.categorie || set.has(m.categorie));
      seances = seances.filter((e) => set.has(e.categorie));
    } else if (c.filtre.startsWith('cat:')) {
      const cat = c.filtre.slice(4);
      matchs = matchs.filter((m) => m.categorie === cat);
      seances = seances.filter((e) => e.categorie === cat);
    } else if (c.filtre !== 'tout') {
      const cat = (S.matchs.find((m) => m.equipe === c.filtre) || {}).categorie || (S.cats.some((x) => x.id === c.filtre) ? c.filtre : null);
      matchs = matchs.filter((m) => m.equipe === c.filtre);
      seances = seances.filter((e) => e.categorie === cat);
    }
    const items = [
      ...matchs.map((m) => ({ jour: m.jour, heure: hhmm(m.heure), html: () => ligneMatch(m, false) })),
      ...seances.map((e) => ({ jour: e.jour, heure: hhmm(e.heure), html: () => ligneSeance(e, false) })),
    ].sort((a, b) => (avenir ? 1 : -1) * (a.jour.localeCompare(b.jour) || a.heure.localeCompare(b.heure)));

    let h = `<div class="segment"><button class="${avenir ? 'on' : ''}" data-act="cal-mode" data-mode="avenir">${tr('À venir')}</button><button class="${c.mode === 'resultats' ? 'on' : ''}" data-act="cal-mode" data-mode="resultats">${tr('Résultats')}</button></div>`;
    if (avenir) {
      h += `<div class="puces">${[['tout', 'Tout'], ['matchs', 'Matchs'], ['entr', 'Entraînements']]
        .map(([k, l]) => `<button class="puce${c.type === k ? ' on' : ''}" data-act="cal-type" data-type="${k}">${tr(l)}</button>`).join('')}</div>`;
    }
    // Entraînements : par catégorie (Seniors = équipes 1 et 2) ; matchs : par catégorie ou par équipe.
    const optCats = S.cats.filter((x) => !x.en_veille || x.id === c.filtre.slice(4)).map((x) => opt(`cat:${x.id}`, tr(x.nom), c.filtre)).join('');
    const optEquipes = equipesListe().map((e) => opt(e, e, c.filtre)).join('');
    h += `<div class="filtres"><select data-change="cal-filtre" aria-label="${avenir && c.type === 'entr' ? tr('Catégorie') : tr('Catégorie ou équipe')}">
        ${aDesCats ? opt('mes', tr('Mes équipes'), c.filtre) : ''}${opt('tout', tr('Tout le club'), c.filtre)}
        ${avenir && c.type === 'entr' ? optCats : `<optgroup label="${tr('Catégories')}">${optCats}</optgroup><optgroup label="${tr('Équipes')}">${optEquipes}</optgroup>`}</select></div>`;
    if (coachCats().length) {
      h += `<div class="boutons ajout-agenda"><a class="btn sec petit" href="#/entrainement">${tr('+ Entraînement')}</a><a class="btn sec petit" href="#/nouveau">${tr('+ Match ou événement')}</a></div>`;
    }
    if (!items.length) {
      const vide = !avenir ? 'Pas encore de résultat.' : c.type === 'entr' ? "Pas d'entraînement programmé pour le moment." : 'Rien de prévu.';
      return { titre: tr('Agenda'), html: `${h}<div class="vide">${tr(vide)}</div>` };
    }
    let jour = '';
    let ouvert = false;
    for (const it of items) {
      if (it.jour !== jour) {
        if (ouvert) h += '</section>';
        jour = it.jour;
        h += `<div class="jour-titre">${esc(jourLong(it.jour))}</div><section class="carte liste-matchs">`;
        ouvert = true;
      }
      h += it.html();
    }
    if (ouvert) h += '</section>';
    return { titre: tr('Agenda'), html: h };
  }

  function ligneSeance(e, avecDate) {
    const c = comptePresences(e);
    const miens = e.jour >= today() && !e.annule ? mesJoueursSeance(e) : [];
    const droite = e.annule ? `<span class="badge annule">${tr('Annulé')}</span>`
      : (isCoach(e.categorie) || !miens.length) && c.total ? `<span class="conv-mini">${c.oui}/${c.total} ${tr('prés.')}</span>` : '';
    let h = `<div class="ligne-seance${e.annule ? ' annulee' : ''}"><a class="ligne-match" href="#/seance/${e.id}">
      <div class="lm-heure">${hm(e.heure)}${avecDate ? `<small>${esc(jourCourt(e.jour))}</small>` : ''}</div>
      <div class="lm-corps"><div class="lm-haut"><span>${tr('Entraînement {c}', { c: esc(catNom(e.categorie)) })}</span></div>
        <div class="lm-adv">${esc(lieuCourt(e.lieu) || tr('Lieu à préciser'))}</div>
        <div class="lm-comp">${esc(horaire(e))}${e.note ? ` · ${esc(e.note)}` : ''}</div></div>
      <div class="lm-droite">${droite}</div></a>`;
    for (const j of miens) h += `<div class="pres-ligne"><span>${esc(j.prenom)}</span>${boutonsPresence(e, j)}</div>`;
    return `${h}</div>`;
  }

  /* ---------- Fiche entraînement ---------- */
  function vueSeance(r) {
    const e = parId(S.entr, r.a);
    if (!e) return { titre: tr('Entraînement'), html: `<div class="vide">${tr("Cette séance n'existe plus.")}</div>` };
    const gere = isCoach(e.categorie);
    const futur = e.jour >= today();
    let h = `<section class="carte entete-match"><div class="em-type">${tr('Entraînement')} ${e.annule ? `<span class="badge annule">${tr('Annulé')}</span>` : ''}</div>
      <div class="em-affiche petit">${esc(catNom(e.categorie))}</div>
      <div class="em-date">${esc(jourLong(e.jour))} · ${esc(horaire(e))}</div>
      ${e.note ? `<div class="em-note">${linkify(esc(e.note))}</div>` : ''}</section>`;
    h += `<section class="carte"><h3>${tr('Lieu')}</h3>${e.lieu ? `<p>${esc(e.lieu)}</p><div class="boutons"><a class="btn sec" href="https://www.google.com/maps/dir/?api=1&amp;destination=${enc(e.lieu)}" target="_blank" rel="noopener">${tr('Itinéraire')}</a></div>` : `<p class="discret">${tr('Lieu à préciser.')}</p>`}</section>`;

    const miens = futur && !e.annule ? mesJoueursSeance(e) : [];
    if (miens.length && !gere) {
      h += `<section class="carte"><h3>${tr(miens.length > 1 ? 'Mes réponses' : 'Ma réponse')}</h3>${miens.map((j) => `<div class="pres-ligne seule"><span>${esc(nomJoueur(j))}</span>${boutonsPresence(e, j)}</div>`).join('')}</section>`;
    }

    const js = joueursCat(e.categorie);
    if (js.length && (gere || myCats().includes(e.categorie))) {
      const c = comptePresences(e);
      const peut = gere && futur && !e.annule;
      h += `<section class="carte"><h3>${tr('Présences')} <span class="compte">${pluriel(c.total, 'joueur')}</span></h3>
        <div class="resume"><span class="ok">${pluriel(c.oui, 'présent')}</span><span class="non">${pluriel(c.non, 'absent')}</span><span class="att">${tr('{n} sans réponse', { n: c.sans })}</span></div><ul class="conv">`;
      for (const j of js) {
        const p = presDe(e.id, j.id);
        h += `<li class="${p ? p.reponse : 'attente'}"><span class="nom">${esc(nomJoueur(j))}</span>${peut ? boutonsPresence(e, j) : `<span class="etat">${etatReponse(p && p.reponse)}</span>`}</li>`;
      }
      h += '</ul></section>';
    }
    if (gere) {
      h += `<section class="carte"><h3>${tr('Gestion')}</h3><div class="boutons">
        <a class="btn sec" href="#/modif-seance/${e.id}">${tr('Modifier')}</a>
        ${futur ? `<button class="btn sec" data-act="annuler-seance" data-id="${e.id}">${tr(e.annule ? 'Rétablir la séance' : 'Annuler la séance')}</button>` : ''}
        <button class="btn danger" data-act="suppr-seance" data-id="${e.id}" data-portee="une">${tr('Supprimer')}</button>
        ${e.serie ? `<button class="btn danger" data-act="suppr-seance" data-id="${e.id}" data-portee="suite">${tr('Supprimer celle-ci et les suivantes')}</button>` : ''}</div></section>`;
    }
    return { titre: tr('Entraînement {c}', { c: catNom(e.categorie) }), html: h };
  }

  function vueFormSeance(r) {
    const e = r.nom === 'modif-seance' ? parId(S.entr, r.a) : null;
    if (r.nom === 'modif-seance' && !e) return { titre: tr('Entraînement'), html: `<div class="vide">${tr("Cette séance n'existe plus.")}</div>` };
    const cats = coachCats().filter((c) => !enVeille(c));
    if ((e && !isCoach(e.categorie)) || (!e && !cats.length)) return { titre: tr('Entraînement'), html: `<div class="vide">${tr('Réservé aux coachs et aux dirigeants.')}</div>` };
    const v = e || { categorie: cats[0], jour: today(), heure: '18:00', fin: '19:30', lieu: LIEU_ENTR, note: '' };
    let h = `<form class="carte" data-form="seance" data-id="${e ? e.id : ''}">`;
    h += e ? `<p><b>${tr('Entraînement {c}', { c: esc(catNom(e.categorie)) })}</b></p>`
      : `<label class="champ"><span>${tr('Catégorie')}</span><select name="categorie">${S.cats.filter((c) => cats.includes(c.id)).map((c) => opt(c.id, tr(c.nom), v.categorie)).join('')}</select></label>`;
    h += `<label class="champ"><span>${tr(e ? 'Date' : 'Date (première séance)')}</span><input type="date" name="jour" required value="${esc(v.jour)}"></label>
      <div class="deux"><label class="champ"><span>${tr('Début')}</span><input type="time" name="heure" required value="${hhmm(v.heure)}"></label>
      <label class="champ"><span>${tr('Fin')}</span><input type="time" name="fin" value="${hhmm(v.fin)}"></label></div>
      <label class="champ"><span>${tr('Lieu')}</span><input name="lieu" maxlength="200" value="${esc(v.lieu)}"></label>
      <label class="champ"><span>${tr('Infos (facultatif)')}</span><textarea name="note" rows="2" maxlength="500" placeholder="${tr('ex. Prévoir les chaussures stabilisées')}">${esc(v.note)}</textarea></label>`;
    if (!e) {
      h += `<label class="champ"><span>${tr('Répéter')}</span><select name="repetition">${opt('0', tr('Une seule fois'), '7')}${opt('7', tr('Chaque semaine'), '7')}${opt('14', tr('Toutes les 2 semaines'), '7')}</select></label>
        <label class="champ"><span>${tr("Jusqu'au (si répété)")}</span><input type="date" name="jusqua" value="${finSaison()}"></label>
        <label class="coche"><input type="checkbox" name="annoncer" checked> <span>${tr(cats.some((c) => !peutEcrire(c)) ? 'Annoncer dans la discussion de la catégorie (si vous en êtes membre)' : 'Annoncer dans la discussion de la catégorie')}</span></label>`;
    } else if (e.serie) {
      h += `<div class="champ"><span>${tr('Appliquer les changements à')}</span><div class="radios"><label><input type="radio" name="portee" value="une" checked> ${tr('Cette séance')}</label><label><input type="radio" name="portee" value="suite"> ${tr('Celle-ci et les suivantes')}</label></div></div>`;
    }
    h += `<button class="btn plein">${tr(e ? 'Enregistrer' : 'Programmer')}</button></form>`;
    return { titre: tr(e ? 'Modifier la séance' : 'Programmer un entraînement'), html: h };
  }

  function ligneMatch(m, avecDate) {
    const manque = m.jour >= today() ? manqueBenevoles(m) : 0;
    const cs = S.conv.filter((c) => c.match_id === m.id);
    const oui = cs.filter((c) => c.reponse === 'present').length;
    return `<a class="ligne-match" href="#/match/${m.id}">
      <div class="lm-heure">${m.heure ? hm(m.heure) : '–'}${avecDate ? `<small>${esc(jourCourt(m.jour))}</small>` : ''}</div>
      <div class="lm-corps"><div class="lm-haut"><span>${esc(titreCourt(m))}</span>${badgeLieu(m)}</div>
        <div class="lm-adv">${esc(adversaireTexte(m))}</div>
        ${m.competition ? `<div class="lm-comp">${esc(m.competition)}</div>` : ''}</div>
      <div class="lm-droite">${scoreHtml(m)}${manque ? `<span class="besoin">${pluriel(manque, 'bénévole')}</span>` : ''}${cs.length && m.jour >= today() ? `<span class="conv-mini">${oui}/${cs.length} ${tr('prés.')}</span>` : ''}</div></a>`;
  }

  /* ---------- Fiche match ---------- */
  /* ---------- Classement complet d'une équipe ---------- */
  function vueClassement(r) {
    const tous = classementsTries(null);
    const c = tous.find((x) => x.equipe === r.a) || tous[0];
    if (!c) return { titre: tr('Classement'), html: `<div class="vide">${tr('Pas encore de classement pour nos équipes.')}</div>` };
    const lg = c.lignes;
    const nous = ligneNous(c);
    let h = `<div class="puces">${tous.map((x) => `<a class="puce${x === c ? ' on' : ''}" href="#/classement/${enc(x.equipe)}">${esc(x.equipe)}</a>`).join('')}</div>`;
    h += `<section class="carte cl-entete"><div><div class="cl-eq">${esc(c.equipe)}</div><div class="discret">${esc(c.competition)}</div></div>
      <div class="cl-place"><b>${rangTexte(nous.rang)}</b><span>${tr('sur {n}', { n: lg.length })} · ${pluriel(nous.pts, 'pt')}</span></div></section>`;
    const col = (court, long) => `<th scope="col" title="${tr(long)}">${tr(court)}</th>`;
    h += `<section class="carte cl-table"><table>
      <thead><tr><th class="r" scope="col">#</th><th class="n" scope="col">${tr('Équipe')}</th>${col('Pts', 'Points')}${col('J', 'Matchs joués')}${col('V', 'Victoires')}${col('N', 'Nuls')}${col('D', 'Défaites')}${col('Diff', 'Différence de buts')}</tr></thead>
      <tbody>${lg.map((l) => `<tr${l === nous ? ' class="nous"' : ''}><td class="r">${l.rang}</td>
        <td class="n"><span class="cl-club">${l === nous ? '<img class="cl-logo" src="logos/scsp.png" alt="">' : blasonAdv(l.equipe, 'cl-logo')}<span>${esc(l.equipe)}</span></span></td>
        <td class="pts">${l.pts}</td><td>${l.j}</td><td>${l.g}</td><td>${l.n}</td><td>${l.p}</td><td>${ecartButs(l)}</td></tr>`).join('')}</tbody></table></section>`;
    const notes = [
      ...lg.filter((l) => l.f > 0).map((l) => `${esc(l.equipe)} : ${pluriel(l.f, 'forfait')}`),
      ...lg.filter((l) => l.pen > 0).map((l) => `${esc(l.equipe)} : ${tr('{n} de pénalité', { n: pluriel(l.pen, 'point') })}`),
    ];
    const maj = c.maj_le ? tr(' au {d}', { d: fDate.format(new Date(c.maj_le)) }) : '';
    h += `<p class="discret cl-note">${tr("Classement de la FFF{maj}, sous réserve d'homologation.", { maj })}${notes.length ? `<br>${notes.join(' · ')}.` : ''}</p>`;
    return { titre: tr('Classement'), html: h };
  }

  function vueMatch(r) {
    const m = parId(S.matchs, r.a);
    if (!m) return { titre: tr('Match'), html: `<div class="vide">${tr("Ce match n'existe plus.")}</div>` };
    const gere = isCoach(m.categorie);
    let h = '<section class="carte entete-match">';
    h += `<div class="em-type">${esc(m.type === 'Match' ? m.equipe : titreCourt(m))} ${badgeLieu(m)}</div>`;
    if (m.type === 'Match') {
      const nous = '<span class="club nous"><img class="em-logo" src="logos/scsp.png" alt="">SCSP</span>';
      const eux = `<span class="club">${blasonAdv(m.adversaire, 'em-logo')}${esc(m.adversaire)}</span>`;
      const milieu = scoreHtml(m) || '<span class="vs">VS</span>';
      h += `<div class="em-affiche">${m.domicile ? nous + milieu + eux : eux + milieu + nous}</div>`;
    } else {
      h += `<div class="em-affiche petit">${esc(adversaireTexte(m))}</div>`;
    }
    h += `<div class="em-date">${esc(jourLong(m.jour))}${m.heure ? ` · ${hm(m.heure)}` : ''}</div>`;
    if (m.rdv) h += `<div class="em-rdv">${tr('Rendez-vous à {h}', { h: hm(m.rdv) })}</div>`;
    if (m.competition) h += `<div class="em-comp">${esc(m.competition)}</div>`;
    if (m.note) h += `<div class="em-note">${linkify(esc(m.note))}</div>`;
    h += '</section>';

    if (m.lieu || lienFFF(m)) {
      h += `<section class="carte"><h3>${tr('Lieu')}</h3>${m.lieu ? `<p>${esc(m.lieu)}</p>` : `<p class="discret">${tr('Adresse non indiquée.')}</p>`}
        <div class="boutons">${m.lieu ? `<a class="btn sec" href="https://www.google.com/maps/dir/?api=1&amp;destination=${enc(m.lieu)}" target="_blank" rel="noopener">${tr('Itinéraire')}</a>` : ''}${lienFFF(m)}</div></section>`;
    }
    if (m.type === 'Match' && m.jour >= today()) {
      const txt = m.arbitre_designe ? 'Arbitre central désigné par le district.'
        : m.domicile ? "Pas d'arbitre désigné pour l'instant : un bénévole du club peut arbitrer."
          : "Pas d'arbitre désigné pour l'instant.";
      h += `<section class="carte"><h3>${tr('Arbitrage')}</h3><p>${tr(txt)}</p></section>`;
    }
    h += sectionBenevoles(m);
    h += carteMinibusMatch(m);
    h += sectionConvocation(m);
    if (gere) {
      h += `<section class="carte"><h3>${tr('Gestion')}</h3><div class="boutons">
        <a class="btn sec" href="#/modifier/${m.id}">${tr(m.jour < today() ? 'Modifier / score' : 'Modifier')}</a>
        ${m.categorie && m.jour >= today() ? `<a class="btn sec" href="#/convoquer/${m.id}">${tr('Convoquer')}</a>` : ''}
        ${isDir() ? `<button class="btn danger" data-act="suppr-match" data-id="${m.id}">${tr('Supprimer')}</button>` : ''}</div></section>`;
    }
    return { titre: titreCourt(m), html: h };
  }

  function sectionBenevoles(m) {
    const postes = postesDe(m);
    const noms = postes.map((x) => x.poste);
    const inscrits = S.benev.filter((b) => b.match_id === m.id);
    const hors = inscrits.filter((b) => !noms.includes(b.poste));
    const passe = m.jour < today();
    // Le coach de la catégorie ou un dirigeant choisit les postes et le nombre de bénévoles (avant le match).
    const regle = !passe && isCoach(m.categorie);
    if (regle && S.postesEdit === m.id) return reglagePostes(m, postes, inscrits);
    if (!postes.length && !hors.length && !regle) return '';
    if (passe && !inscrits.length) return '';
    let h = `<section class="carte"><h3>${tr(passe ? 'Merci aux bénévoles' : 'Bénévoles')}</h3>`;
    if (!postes.length && !passe) h += `<p class="discret">${tr('Aucun bénévole demandé pour ce match.')}</p>`;
    for (const { poste: p, places } of postes) {
      const liste = inscrits.filter((b) => b.poste === p);
      if (passe && !liste.length) continue;
      const reste = places - liste.length;
      const moi = liste.some((b) => b.user_id === S.me.id);
      const libres = anglais() ? `${pluriel(reste, 'place')} ${tr('libre')}` : `${pluriel(reste, 'place')} libre${reste > 1 ? 's' : ''}`;
      h += `<div class="poste"><div class="p-tete"><b>${esc(tr(p))}</b>${passe ? '' : `<span class="${reste > 0 ? 'manque' : 'ok'}">${reste > 0 ? libres : tr('Complet')}</span>`}</div>`;
      if (liste.length) {
        h += `<ul class="noms">${liste.map((b) => `<li>${esc(nomDe(b.user_id))}${!passe && (b.user_id === S.me.id || isDir()) ? ` <button class="lien" data-act="desinscrire" data-id="${b.id}">${tr('retirer')}</button>` : ''}</li>`).join('')}</ul>`;
      }
      if (!passe && reste > 0 && !moi) h += `<button class="btn petit" data-act="inscrire" data-match="${m.id}" data-poste="${esc(p)}">${tr("Je m'inscris")}</button>`;
      if (!passe && reste > 0 && isDir()) {
        const dispo = comptesValides().filter((c) => !liste.some((b) => b.user_id === c.id));
        h += `<div class="ajout"><select aria-label="${tr('Personne à inscrire')}"><option value="">${tr("Inscrire quelqu'un…")}</option>${dispo.map((c) => opt(c.id, nomComplet(c), '')).join('')}</select>
          <button class="btn sec petit" data-act="inscrire-autre" data-match="${m.id}" data-poste="${esc(p)}">${tr('Inscrire')}</button></div>`;
      }
      h += '</div>';
    }
    if (hors.length) {
      h += `<div class="poste hors-besoin"><p>${tr('Inscriptions qui ne sont plus nécessaires :')}</p><ul class="noms">${hors.map((b) => `<li>${esc(tr(b.poste))} : ${esc(nomDe(b.user_id))}${b.user_id === S.me.id || isDir() ? ` <button class="lien" data-act="desinscrire" data-id="${b.id}">${tr('retirer')}</button>` : ''}</li>`).join('')}</ul></div>`;
    }
    if (regle) h += `<div class="boutons regler-postes"><button class="btn sec petit" data-act="postes-modifier" data-id="${m.id}">${tr(postes.length ? 'Modifier les postes' : 'Demander des bénévoles')}</button></div>`;
    return `${h}</section>`;
  }

  // Réglage des postes : nombre de places (− / +), retrait, ajout d'un poste proposé ou libre, retour aux postes par défaut.
  // Chaque changement est enregistré tout de suite.
  function reglagePostes(m, postes, inscrits) {
    let h = `<section class="carte reglage-postes"><h3>${tr('Bénévoles')}</h3>
      <p class="discret">${tr('Choisissez les postes et le nombre de bénévoles pour ce match. Chaque changement est enregistré tout de suite.')}</p>`;
    if (!postes.length) h += `<p class="discret">${tr('Aucun bénévole demandé pour ce match.')}</p>`;
    postes.forEach(({ poste, places }, i) => {
      const n = inscrits.filter((b) => b.poste === poste).length;
      h += `<div class="poste-reglage"><div class="pr-nom"><b>${esc(tr(poste))}</b>${n ? `<span class="discret">${pluriel(n, 'inscrit')}</span>` : ''}</div>
        <div class="compteur" role="group" aria-label="${esc(tr('Places pour {p}', { p: tr(poste) }))}">
          <button type="button" class="btn sec petit rond" data-act="poste-places" data-id="${m.id}" data-i="${i}" data-pas="-1" aria-label="${tr('Une place de moins')}"${places <= 1 ? ' disabled' : ''}>−</button>
          <span class="nb" aria-live="polite">${places}</span>
          <button type="button" class="btn sec petit rond" data-act="poste-places" data-id="${m.id}" data-i="${i}" data-pas="1" aria-label="${tr('Une place de plus')}"${places >= MAX_PLACES ? ' disabled' : ''}>+</button>
        </div>
        <button type="button" class="lien" data-act="poste-retirer" data-id="${m.id}" data-i="${i}">${tr('retirer')}</button></div>`;
    });
    if (postes.length < MAX_POSTES) {
      const deja = new Set(postes.map((x) => x.poste.toLowerCase()));
      const proposes = POSTES_PROPOSES.filter((p) => !deja.has(p.toLowerCase()));
      h += `<form class="ajout-poste" data-form="poste-ajouter" data-id="${m.id}"><div class="ajout"><select name="choix" data-change="poste-choix" aria-label="${tr('Poste à ajouter')}"><option value="">${tr('Ajouter un poste…')}</option>${proposes.map((p) => `<option value="${esc(p)}">${esc(tr(p))}</option>`).join('')}<option value="autre">${tr('Autre…')}</option></select>
        <button class="btn sec petit">${tr('Ajouter')}</button></div>
        <label class="champ poste-libre" hidden><span>${tr('Nom du poste')}</span><input name="libre" maxlength="40" autocomplete="off" placeholder="${tr('Ex. : Accueil des équipes')}"></label></form>`;
    }
    h += `<div class="boutons"><button type="button" class="btn" data-act="postes-fini">${tr('Terminé')}</button>
      ${Array.isArray(m.postes) ? `<button type="button" class="btn sec" data-act="postes-defaut" data-id="${m.id}">${tr('Revenir aux postes par défaut')}</button>` : ''}</div>
      <p class="discret petit-texte">${tr(m.type === 'Match' ? "Par défaut : buvette (2 places) et arbitre central sans arbitre désigné à domicile, arbitre de touche pour le foot à 11."
        : m.type === 'Événement' ? 'Par défaut : installation (3 places), buvette (2) et rangement (3).' : 'Par défaut : buvette (2 places) à domicile.')}</p></section>`;
    return h;
  }

  function sectionConvocation(m) {
    if (!m.categorie) return '';
    const convs = S.conv.filter((c) => c.match_id === m.id);
    const coach = isCoach(m.categorie);
    const miens = new Set(mesJoueurs().map((j) => j.id));
    const visible = coach || myCats().includes(m.categorie) || convs.some((c) => miens.has(c.joueur_id));
    if (!visible) return '';
    const passe = m.jour < today();
    if (!convs.length) {
      if (passe) return '';
      return `<section class="carte"><h3>${tr('Convocation')}</h3><p class="discret">${tr('Pas encore de convocation.')}</p>${coach ? `<a class="btn" href="#/convoquer/${m.id}">${tr('Convoquer des joueurs')}</a>` : ''}</section>`;
    }
    const rows = convs.map((c) => ({ c, j: parId(S.joueurs, c.joueur_id) })).filter((x) => x.j).sort((a, b) => byNomP(a.j, b.j));
    const n = { present: 0, absent: 0, attente: 0 };
    rows.forEach((x) => { n[x.c.reponse || 'attente'] += 1; });
    let h = `<section class="carte"><h3>${tr('Convocation')} <span class="compte">${pluriel(rows.length, 'joueur')}</span></h3>
      <div class="resume"><span class="ok">${pluriel(n.present, 'présent')}</span><span class="non">${pluriel(n.absent, 'absent')}</span><span class="att">${tr('{n} sans réponse', { n: n.attente })}</span></div><ul class="conv">`;
    for (const { c, j } of rows) {
      const peut = !passe && (coach || miens.has(j.id));
      h += `<li class="${c.reponse || 'attente'}"><span class="nom">${esc(nomJoueur(j))}</span>${peut ? boutonsReponse(c) : `<span class="etat">${etatReponse(c.reponse)}</span>`}</li>`;
    }
    h += '</ul>';
    if (coach && !passe) {
      h += `<div class="boutons"><a class="btn sec" href="#/convoquer/${m.id}">${tr('Modifier la convocation')}</a><button class="btn sec" data-act="copier-conv" data-id="${m.id}">${tr('Copier le texte')}</button></div>`;
    }
    return `${h}</section>`;
  }

  /* ---------- Convoquer ---------- */
  function vueConvoquer(r) {
    const m = parId(S.matchs, r.a);
    if (!m || !m.categorie || !isCoach(m.categorie)) return { titre: tr('Convocation'), html: `<div class="vide">${tr('Réservé aux coachs de la catégorie.')}</div>` };
    const joueurs = S.joueurs.filter((j) => j.categorie === m.categorie).sort(byNumNom);
    const deja = new Set(S.conv.filter((c) => c.match_id === m.id).map((c) => c.joueur_id));
    const h = `<section class="carte"><h3>${esc(titreCourt(m))} · ${esc(jourCourt(m.jour))}${m.heure ? ` ${hm(m.heure)}` : ''}</h3><p class="discret">${esc(adversaireTexte(m))}</p></section>
      <form class="carte" data-form="convoquer" data-id="${m.id}">
        ${joueurs.length ? `<div class="tout"><button type="button" class="lien" data-act="cocher" data-val="1">${tr('Tout cocher')}</button> · <button type="button" class="lien" data-act="cocher" data-val="">${tr('Tout décocher')}</button></div>`
    : `<p class="vide">${tr("Aucun joueur en {c}. Ajoutez-les d'abord dans l'onglet Équipes.", { c: esc(catNom(m.categorie)) })}</p>`}
        <ul class="cases">${joueurs.map((j) => `<li><label><input type="checkbox" name="j" value="${j.id}"${deja.has(j.id) ? ' checked' : ''}> <span>${j.numero != null ? `${j.numero}. ` : ''}${esc(nomJoueur(j))}${j.poste ? ` <span class="discret">${esc(tr(j.poste))}</span>` : ''}</span></label></li>`).join('')}</ul>
        <label class="champ"><span>${tr('Heure de rendez-vous')}</span><input type="time" name="rdv" value="${hhmm(m.rdv)}"></label>
        <label class="champ"><span>${tr('Infos pour les joueurs (facultatif)')}</span><textarea name="note" rows="2" maxlength="1000" placeholder="${tr('ex. Prévoir les chaussures stabilisées')}">${esc(m.note)}</textarea></label>
        ${peutEcrire(m.categorie) ? `<label class="coche"><input type="checkbox" name="annoncer"${deja.size ? '' : ' checked'}> <span>${tr('Annoncer la convocation dans la discussion {c}', { c: esc(catNom(m.categorie)) })}</span></label>` : ''}
        <button class="btn plein">${tr('Enregistrer la convocation')}</button>
      </form>`;
    return { titre: tr('Convocation'), html: h };
  }

  /* ---------- Formulaire match ---------- */
  function vueFormMatch(r) {
    const m = r.nom === 'modifier' ? parId(S.matchs, r.a) : null;
    if (r.nom === 'modifier' && !m) return { titre: tr('Modifier'), html: `<div class="vide">${tr("Ce match n'existe plus.")}</div>` };
    const cats = coachCats();
    if ((m && !isCoach(m.categorie)) || (!m && !cats.length)) return { titre: tr('Match'), html: `<div class="vide">${tr('Réservé aux coachs et aux dirigeants.')}</div>` };
    const v = m || {
      type: 'Match', categorie: cats[0], equipe: '', adversaire: '', domicile: true, competition: '', jour: today(),
      heure: '', rdv: '', lieu: '', arbitre_designe: false, buts_pour: null, buts_contre: null, note: '',
    };
    const h = `<form class="carte" data-form="match" data-id="${m ? m.id : ''}">
      ${m && m.fff && m.fff.startsWith('/competition/') ? `<p class="discret">${tr("Match importé de la FFF : une prochaine mise à jour du calendrier peut changer la date, l'heure, le lieu ou le score.")}</p>` : ''}
      <div class="deux"><label class="champ"><span>${tr('Type')}</span><select name="type">${['Match', 'Plateau', 'Tournoi', 'Événement'].map((x) => opt(x, tr(x), v.type)).join('')}</select></label>
      <label class="champ"><span>${tr('Catégorie')}</span><select name="categorie">${isDir() ? opt('', tr('Tout le club'), v.categorie || '') : ''}${S.cats.filter((c) => cats.includes(c.id) || c.id === v.categorie).map((c) => opt(c.id, tr(c.nom), v.categorie)).join('')}</select></label></div>
      <label class="champ"><span>${tr("Équipe (ou titre d'un événement)")}</span><input name="equipe" required maxlength="80" value="${esc(v.equipe)}" list="liste-equipes" placeholder="${tr('ex. Seniors 1, U13 2, Loto du club')}"></label>
      <datalist id="liste-equipes">${equipesListe().map((e) => `<option value="${esc(e)}">`).join('')}</datalist>
      <label class="champ"><span>${tr('Adversaire (ou club qui reçoit)')}</span><input name="adversaire" maxlength="80" value="${esc(v.adversaire)}"></label>
      <div class="champ"><span>${tr('Terrain')}</span><div class="radios"><label><input type="radio" name="domicile" value="1"${v.domicile ? ' checked' : ''}> ${tr('Domicile')}</label><label><input type="radio" name="domicile" value="0"${v.domicile ? '' : ' checked'}> ${tr('Extérieur')}</label></div></div>
      <label class="champ"><span>${tr('Compétition')}</span><input name="competition" maxlength="150" value="${esc(v.competition)}"></label>
      <div class="deux"><label class="champ"><span>${tr('Date')}</span><input type="date" name="jour" required value="${esc(v.jour)}"></label>
      <label class="champ"><span>${tr('Heure')}</span><input type="time" name="heure" value="${hhmm(v.heure)}"></label></div>
      <label class="champ"><span>${tr('Rendez-vous')}</span><input type="time" name="rdv" value="${hhmm(v.rdv)}"></label>
      <label class="champ"><span>${tr('Lieu (adresse)')}</span><input name="lieu" maxlength="200" value="${esc(v.lieu)}" placeholder="${tr('À domicile : Stade de la Moutte')}"></label>
      <label class="champ"><span>${tr('Distance depuis le stade, en km (déplacements)')}</span><input type="number" name="km" min="0" max="2000" inputmode="numeric" value="${v.km == null ? '' : v.km}" placeholder="${tr("Calculée d'après l'adresse si vide")}"></label>
      <label class="coche"><input type="checkbox" name="arbitre_designe"${v.arbitre_designe ? ' checked' : ''}> <span>${tr('Arbitre central désigné par le district')}</span></label>
      <div class="deux"><label class="champ"><span>${tr('Buts SCSP')}</span><input type="number" min="0" max="99" inputmode="numeric" name="buts_pour" value="${v.buts_pour == null ? '' : v.buts_pour}"></label>
      <label class="champ"><span>${tr('Buts adversaire')}</span><input type="number" min="0" max="99" inputmode="numeric" name="buts_contre" value="${v.buts_contre == null ? '' : v.buts_contre}"></label></div>
      <label class="champ"><span>${tr('Infos (facultatif)')}</span><textarea name="note" rows="3" maxlength="1000">${esc(v.note)}</textarea></label>
      <button class="btn plein">${tr('Enregistrer')}</button></form>`;
    return { titre: tr(m ? 'Modifier le match' : 'Nouveau rendez-vous'), html: h };
  }

  /* ---------- Minibus (Vince, 28/12) ----------
     Les minibus du club partent automatiquement avec les déplacements les plus lointains des jours choisis
     (samedi et dimanche par défaut) : le plus lointain prend le premier minibus, le suivant le deuxième.
     Un dirigeant change l'attribution d'un jour, réserve un minibus pour autre chose ou le déclare indisponible.
     Un conducteur doit avoir envoyé la photo de son permis, vérifiée par un dirigeant ; il envoie ses tickets
     d'essence pour être remboursé. Permis et tickets : vus seulement par la personne et les dirigeants. */
  const STADE_GPS = [46.308808, 3.292176];
  const MB_TYPES = ['Match', 'Plateau', 'Tournoi'];
  const MB_INDISPO = 'Indisponible';
  const JOURS_SEMAINE = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const isoJour = (j) => d8(j).getDay() || 7;
  const busActifs = () => S.minibus.filter((b) => b.actif).sort((a, b) => a.ordre - b.ordre || a.id.localeCompare(b.id));
  const nomBus = (id) => { const b = S.minibus.find((x) => x.id === id); return b ? b.nom || b.id : id; };
  const deplacement = (m) => !m.domicile && MB_TYPES.includes(m.type) && !!m.categorie;
  const kmTexte = (m) => (m.km != null ? tr('≈ {n} km', { n: m.km }) : '');
  const monPermis = () => S.permis.find((p) => p.user_id === S.me.id) || null;
  const permisOk = (uid) => S.permis.some((p) => p.user_id === uid && p.verifie);
  const euros = (n) => new Intl.NumberFormat(anglais() ? 'en-GB' : 'fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);

  // Qui part avec quel minibus ce jour-là : les choix des dirigeants d'abord, puis, les jours automatiques,
  // les déplacements restants du plus lointain au plus proche (sans distance connue : en dernier).
  function attributionMinibus(jour) {
    const out = new Map();
    const pris = new Set();
    for (const b of busActifs()) {
      const r = S.mbResas.find((x) => x.jour === jour && x.minibus === b.id);
      if (!r) continue;
      const m = r.match_id ? parId(S.matchs, r.match_id) : null;
      if (r.match_id && !(m && m.jour === jour)) continue;
      out.set(b.id, { m, motif: m ? '' : r.motif, choisi: true });
      if (m) pris.add(m.id);
    }
    const auto = S.mbReg.jours.includes(isoJour(jour));
    const cands = auto ? S.matchs.filter((m) => m.jour === jour && deplacement(m) && !pris.has(m.id))
      .sort((a, b) => (b.km == null ? -1 : b.km) - (a.km == null ? -1 : a.km) || cmpMatch(a, b)) : [];
    for (const b of busActifs()) {
      if (out.has(b.id)) continue;
      const m = cands.shift() || null;
      out.set(b.id, { m, motif: '', choisi: false, auto });
    }
    return out;
  }
  // Jours à montrer : les jours automatiques des 6 prochaines semaines où il y a un déplacement,
  // et tout jour avec un choix de dirigeant ou un conducteur.
  function joursMinibus(semaines) {
    const t = today();
    const fin = addDays(t, 7 * semaines);
    const jours = new Set();
    for (const m of S.matchs) if (m.jour >= t && m.jour <= fin && deplacement(m) && S.mbReg.jours.includes(isoJour(m.jour))) jours.add(m.jour);
    for (const r of S.mbResas) if (r.jour >= t) jours.add(r.jour);
    for (const c of S.mbCond) if (c.jour >= t) jours.add(c.jour);
    return [...jours].sort();
  }
  const conducteurDe = (jour, bus) => S.mbCond.find((c) => c.jour === jour && c.minibus === bus) || null;
  const aConduire = (a) => !!(a.m || (a.motif && a.motif !== MB_INDISPO));
  // Le minibus qui part avec ce match, s'il y en a un.
  function minibusDuMatch(m) {
    const res = [];
    for (const [bus, a] of attributionMinibus(m.jour)) if (a.m && a.m.id === m.id) res.push(bus);
    return res;
  }

  function trajetHtml(a) {
    if (a.m) {
      const m = a.m;
      return `<a href="#/match/${m.id}"><b>${esc(titreCourt(m))}</b> ${esc(adversaireTexte(m))}</a><span class="discret">${[m.heure ? hm(m.heure) : '', kmTexte(m)].filter(Boolean).map(esc).join(' · ')}</span>`;
    }
    if (a.motif === MB_INDISPO) return `<span class="discret">${tr('Indisponible')}</span>`;
    if (a.motif) return `<span>${esc(a.motif)}</span>`;
    return `<span class="discret">${tr(a.auto ? 'Pas de déplacement ce jour-là' : 'Libre')}</span>`;
  }
  function ligneBus(jour, b, a) {
    const cle = `${jour}|${b.id}`;
    if (isDir() && S.mbEdit === cle) return formResaBus(jour, b, a);
    const c = conducteurDe(jour, b.id);
    let h = `<div class="bus"><div class="bus-tete"><b class="bus-nom">${IC.bus}${esc(b.nom || b.id)}</b>${a.choisi ? `<span class="badge gris">${tr('choisi par un dirigeant')}</span>` : a.m ? `<span class="tag">${tr('automatique')}</span>` : ''}</div>
      <div class="bus-trajet">${trajetHtml(a)}</div>`;
    if (aConduire(a) || c) {
      if (c) {
        h += `<p class="bus-cond">${tr('Conducteur : {p}', { p: esc(nomDe(c.user_id)) })}${c.user_id === S.me.id || isDir() ? ` <button class="lien" data-act="mb-retirer" data-jour="${jour}" data-bus="${esc(b.id)}">${tr('retirer')}</button>` : ''}</p>`;
      } else {
        h += `<p class="bus-cond manque">${tr('Conducteur recherché')}</p><div class="boutons">`;
        if (permisOk(S.me.id)) h += `<button class="btn petit" data-act="mb-conduire" data-jour="${jour}" data-bus="${esc(b.id)}">${tr('Je conduis')}</button>`;
        else h += `<a class="btn sec petit" href="#/minibus/permis">${tr(monPermis() ? 'Permis en attente de vérification' : 'Envoyer mon permis pour conduire')}</a>`;
        h += '</div>';
        if (isDir()) {
          const dispo = comptesValides().filter((p) => permisOk(p.id));
          h += dispo.length ? `<div class="ajout"><select aria-label="${tr('Conducteur')}"><option value="">${tr('Choisir un conducteur…')}</option>${dispo.map((p) => opt(p.id, nomComplet(p), '')).join('')}</select>
            <button class="btn sec petit" data-act="mb-conduire-autre" data-jour="${jour}" data-bus="${esc(b.id)}">${tr('Ajouter')}</button></div>`
            : `<p class="discret petit-texte">${tr("Personne n'a encore de permis vérifié.")}</p>`;
        }
      }
    }
    if (isDir()) h += `<div class="boutons"><button class="lien" data-act="mb-changer" data-cle="${esc(cle)}">${tr('Changer')}</button></div>`;
    return `${h}</div>`;
  }
  function formResaBus(jour, b, a) {
    const r = S.mbResas.find((x) => x.jour === jour && x.minibus === b.id);
    const matchs = S.matchs.filter((m) => m.jour === jour).sort(cmpMatch);
    const actuel = !r ? 'auto' : r.match_id ? `m:${r.match_id}` : r.motif === MB_INDISPO ? 'indispo' : 'autre';
    return `<form class="bus bus-edit" data-form="mb-resa" data-jour="${jour}" data-bus="${esc(b.id)}"><div class="bus-tete"><b class="bus-nom">${IC.bus}${esc(b.nom || b.id)}</b></div>
      <label class="champ"><span>${tr('Ce jour-là, le minibus part avec')}</span><select name="choix" data-change="mb-choix">
        ${opt('auto', tr(S.mbReg.jours.includes(isoJour(jour)) ? 'Automatique (le plus lointain)' : 'Personne (libre)'), actuel)}
        ${matchs.length ? `<optgroup label="${tr('Matchs et rendez-vous du jour')}">${matchs.map((m) => opt(`m:${m.id}`, `${titreCourt(m)} ${adversaireTexte(m)}${m.km != null ? ` (${tr('≈ {n} km', { n: m.km })})` : ''}`, actuel)).join('')}</optgroup>` : ''}
        ${opt('autre', tr('Réservé pour autre chose…'), actuel)}${opt('indispo', tr('Indisponible (garage, panne…)'), actuel)}</select></label>
      <label class="champ mb-motif"${actuel === 'autre' ? '' : ' hidden'}><span>${tr('Pour quoi ?')}</span><input name="motif" maxlength="80" value="${esc(r && actuel === 'autre' ? r.motif : '')}" placeholder="${tr('Ex. : tournoi des U11 à Vichy')}"></label>
      <div class="boutons"><button class="btn petit">${tr('Enregistrer')}</button><button type="button" class="btn sec petit" data-act="mb-changer" data-cle="">${tr('Annuler')}</button></div></form>`;
  }

  function vueMinibus(r) {
    // #/minibus/permis : ma carte Permis ; #/minibus/<jour> (depuis un match ou l'accueil) : les minibus de ce jour.
    const cible = r.a === 'permis' ? 'mb-permis' : /^\d{4}-\d{2}-\d{2}$/.test(r.a || '') ? `mb-${r.a}` : '';
    if (cible) {
      setTimeout(() => {
        const c = document.getElementById(cible);
        if (!c) return;
        c.scrollIntoView({ block: 'start' });
        if (cible !== 'mb-permis' && c.nextElementSibling) c.nextElementSibling.classList.add('mb-cible');
      }, 0);
    }
    const bus = busActifs();
    const jours = S.mbReg.jours.slice().sort();
    const nomsJours = jours.map((j) => (anglais() ? tr(JOURS_SEMAINE[j - 1]) : tr(JOURS_SEMAINE[j - 1]).toLowerCase()));
    let h = `<section class="carte"><p class="discret">${bus.length > 1
      ? tr('Les minibus partent automatiquement avec les deux déplacements les plus lointains du jour ({j}). Un dirigeant peut changer.', { j: nomsJours.join(', ') || tr('aucun jour') })
      : tr('Le minibus part automatiquement avec le déplacement le plus lointain du jour ({j}). Un dirigeant peut changer.', { j: nomsJours.join(', ') || tr('aucun jour') })}</p></section>`;
    const liste = joursMinibus(6);
    // Un jour visé au-delà des six semaines (match lointain) est montré aussi.
    if (cible && cible !== 'mb-permis' && r.a >= today() && !liste.includes(r.a)) { liste.push(r.a); liste.sort(); }
    if (!liste.length) h += `<div class="vide">${tr('Aucun déplacement prévu dans les six prochaines semaines.')}</div>`;
    for (const j of liste) {
      const att = attributionMinibus(j);
      h += `<h3 class="titre-section mb-jour" id="mb-${j}">${esc(jourLong(j))}</h3><section class="carte">${bus.map((b) => ligneBus(j, b, att.get(b.id))).join('')}</section>`;
    }
    if (isDir()) {
      h += `<form class="carte" data-form="mb-autre-date"><h3>${tr('Réserver un minibus pour une autre date')}</h3>
        <div class="deux"><label class="champ"><span>${tr('Date')}</span><input type="date" name="jour" required min="${today()}" value="${today()}"></label>
        <label class="champ"><span>${tr('Minibus')}</span><select name="minibus">${bus.map((b) => opt(b.id, b.nom || b.id, '')).join('')}</select></label></div>
        <label class="champ"><span>${tr('Pour quoi ?')}</span><input name="motif" required maxlength="80" placeholder="${tr('Ex. : tournoi des U11 à Vichy')}"></label>
        <button class="btn sec">${tr('Réserver')}</button></form>`;
    }
    h += carteMonPermis();
    h += carteMesFrais();
    if (isDir()) h += cartesMinibusDirigeants();
    return { titre: tr('Minibus'), html: h, apres: () => { completerKm(); } };
  }

  function carteMonPermis() {
    const p = monPermis();
    let h = `<section class="carte" id="mb-permis"><h3>${tr('Mon permis de conduire')}</h3>`;
    if (!p) h += `<p>${tr('Pour conduire un minibus, envoyez une photo de votre permis. Un dirigeant la vérifie ; seuls vous et les dirigeants la voyez.')}</p>`;
    else if (!p.verifie) h += `<p>${tr('Envoyé le {d}, en attente de vérification par un dirigeant.', { d: esc(fDate.format(new Date(p.envoye_le))) })}</p>`;
    else h += `<p class="ok-permis">${tr('Vérifié le {d} : vous pouvez conduire les minibus.', { d: esc(fDate.format(new Date(p.verifie_le))) })}</p>`;
    h += `<div class="boutons"><label class="btn${p ? ' sec' : ''} petit fichier">${tr(p ? 'Remplacer la photo' : 'Envoyer la photo du permis')}<input type="file" accept="image/*" data-change="permis-fichier" hidden></label>
      ${p ? `<button class="btn sec petit" data-act="voir-doc" data-chemin="${esc(p.fichier)}" data-titre="${esc(tr('Permis de conduire'))}">${tr('Voir')}</button>
      <button class="btn danger petit" data-act="permis-suppr">${tr('Supprimer')}</button>` : ''}</div></section>`;
    return h;
  }

  function carteMesFrais() {
    const miens = S.frais.filter((f) => f.user_id === S.me.id).sort((a, b) => b.cree_le.localeCompare(a.cree_le));
    let h = `<section class="carte"><h3>${tr("Mes tickets d'essence")}</h3>`;
    if (S.fraisForm) {
      h += `<form data-form="frais" class="frais-form">
        <label class="champ"><span>${tr('Photo du ticket')}</span><input type="file" name="photo" accept="image/*" required></label>
        <div class="deux"><label class="champ"><span>${tr('Montant (€)')}</span><input type="number" name="montant" required min="0.01" max="1000" step="0.01" inputmode="decimal"></label>
        <label class="champ"><span>${tr('Date du ticket')}</span><input type="date" name="jour" required max="${today()}" value="${today()}"></label></div>
        <label class="champ"><span>${tr('Minibus')}</span><select name="minibus">${opt('', tr('Autre véhicule ou non précisé'), '')}${busActifs().map((b) => opt(b.id, b.nom || b.id, '')).join('')}</select></label>
        <label class="champ"><span>${tr('Infos (facultatif)')}</span><input name="note" maxlength="300" placeholder="${tr('Ex. : plein avant le déplacement à Moulins')}"></label>
        <div class="boutons"><button class="btn">${tr('Demander le remboursement')}</button><button type="button" class="btn sec" data-act="frais-form" data-val="">${tr('Annuler')}</button></div></form>`;
    } else {
      h += `<p class="discret">${tr("Envoyez la photo de votre ticket : un dirigeant vous rembourse et vous voyez ici où en est votre demande.")}</p>
        <button class="btn petit" data-act="frais-form" data-val="1">${tr('Demander un remboursement')}</button>`;
    }
    if (miens.length) h += `<ul class="liste frais-liste">${miens.map((f) => ligneFrais(f, false)).join('')}</ul>`;
    return `${h}</section>`;
  }
  function etatFrais(f) {
    if (f.statut === 'rembourse') return `<span class="tag">${tr('Remboursé le {d}', { d: esc(fDate.format(new Date(f.traite_le))) })}</span>`;
    if (f.statut === 'refuse') return `<span class="badge ext">${tr('Refusé')}</span>`;
    return `<span class="badge gris">${tr('En attente')}</span>`;
  }
  function ligneFrais(f, pourDir) {
    return `<li><div class="ligne frais-ligne"><span class="nom"><b>${esc(euros(f.montant))}</b> · ${esc(jourCourt(f.jour))}${f.minibus ? ` · ${esc(nomBus(f.minibus))}` : ''}
      ${pourDir ? `<small>${esc(nomDe(f.user_id))}</small>` : ''}${f.note ? `<small>${esc(f.note)}</small>` : ''}${f.reponse ? `<small>${tr('Réponse : {r}', { r: esc(f.reponse) })}</small>` : ''}</span>
      <span class="frais-droite">${etatFrais(f)}
      <button class="lien" data-act="voir-doc" data-chemin="${esc(f.fichier)}" data-titre="${esc(tr('Ticket de {p}', { p: nomDe(f.user_id) }))}">${tr('ticket')}</button>
      ${!pourDir && f.statut === 'demande' ? `<button class="lien" data-act="frais-suppr" data-id="${f.id}">${tr('annuler')}</button>` : ''}</span></div>
      ${pourDir && f.statut === 'demande' ? `<form class="frais-traiter" data-form="frais-traiter" data-id="${f.id}"><input name="reponse" maxlength="300" placeholder="${tr('Message (facultatif)')}" aria-label="${tr('Message (facultatif)')}">
        <button class="btn petit" name="statut" value="rembourse">${tr('Remboursé')}</button><button class="btn sec petit" name="statut" value="refuse">${tr('Refuser')}</button></form>` : ''}</li>`;
  }

  function cartesMinibusDirigeants() {
    const attente = S.permis.filter((p) => !p.verifie);
    const verifies = S.permis.filter((p) => p.verifie).map((p) => nomDe(p.user_id)).sort((a, b) => a.localeCompare(b, 'fr'));
    let h = `<h3 class="titre-section">${tr('Gestion des minibus')}</h3>`;
    h += `<section class="carte"><h3>${tr('Permis à vérifier')}${attente.length ? ` <span class="compte">${attente.length}</span>` : ''}</h3>`;
    h += attente.length ? `<ul class="liste">${attente.map((p) => `<li><div class="ligne"><span class="nom">${esc(nomDe(p.user_id))}<small>${tr('Envoyé le {d}', { d: esc(fDate.format(new Date(p.envoye_le))) })}</small></span>
        <button class="btn sec petit" data-act="voir-doc" data-chemin="${esc(p.fichier)}" data-titre="${esc(tr('Permis de {p}', { p: nomDe(p.user_id) }))}">${tr('Voir')}</button>
        <button class="btn petit" data-act="permis-verifier" data-id="${p.user_id}" data-val="1">${tr('Vérifié')}</button></div></li>`).join('')}</ul>`
      : `<p class="discret">${tr('Aucun permis en attente.')}</p>`;
    h += `<p class="discret petit-texte">${verifies.length ? tr('Permis vérifiés : {n}.', { n: esc(verifies.join(', ')) }) : tr("Aucun permis vérifié pour l'instant.")}</p>`;
    if (S.permis.some((p) => p.verifie)) {
      h += `<details class="mb-details"><summary>${tr('Revoir un permis vérifié')}</summary><ul class="liste">${S.permis.filter((p) => p.verifie).map((p) => `<li><div class="ligne"><span class="nom">${esc(nomDe(p.user_id))}<small>${tr('Vérifié le {d} par {p}', { d: esc(fDate.format(new Date(p.verifie_le))), p: esc(nomDe(p.verifie_par)) })}</small></span>
        <button class="btn sec petit" data-act="voir-doc" data-chemin="${esc(p.fichier)}" data-titre="${esc(tr('Permis de {p}', { p: nomDe(p.user_id) }))}">${tr('Voir')}</button>
        <button class="lien" data-act="permis-verifier" data-id="${p.user_id}" data-val="">${tr('retirer la vérification')}</button></div></li>`).join('')}</ul></details>`;
    }
    h += '</section>';
    const enAttente = S.frais.filter((f) => f.statut === 'demande').sort((a, b) => a.cree_le.localeCompare(b.cree_le));
    const debutSaison = `${new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1}-07-01`;
    const rembourse = S.frais.filter((f) => f.statut === 'rembourse' && f.jour >= debutSaison).reduce((s, f) => s + Number(f.montant), 0);
    h += `<section class="carte"><h3>${tr("Remboursements d'essence")}${enAttente.length ? ` <span class="compte">${enAttente.length}</span>` : ''}</h3>
      <p class="discret">${tr('En attente : {a}. Remboursé depuis le 1er juillet : {r}.', { a: esc(euros(enAttente.reduce((s, f) => s + Number(f.montant), 0))), r: esc(euros(rembourse)) })}</p>`;
    h += enAttente.length ? `<ul class="liste frais-liste">${enAttente.map((f) => ligneFrais(f, true)).join('')}</ul>` : `<p class="discret">${tr('Aucune demande en attente.')}</p>`;
    const traites = S.frais.filter((f) => f.statut !== 'demande').sort((a, b) => (b.traite_le || '').localeCompare(a.traite_le || '')).slice(0, 30);
    if (traites.length) h += `<details class="mb-details"><summary>${tr('Demandes traitées')}</summary><ul class="liste frais-liste">${traites.map((f) => ligneFrais(f, true)).join('')}</ul></details>`;
    h += '</section>';
    h += `<section class="carte"><h3>${tr('Attribution automatique')}</h3><p class="discret">${tr('Les jours où les minibus partent tout seuls avec les déplacements les plus lointains :')}</p>
      <div class="jours-mb">${JOURS_SEMAINE.map((nom, i) => `<label class="coche"><input type="checkbox" data-change="mb-jour" value="${i + 1}"${S.mbReg.jours.includes(i + 1) ? ' checked' : ''}> <span>${tr(nom)}</span></label>`).join('')}</div></section>`;
    return h;
  }

  // Résumé pour l'accueil : les minibus des 7 prochains jours.
  function carteMinibusAccueil() {
    const t = today();
    const lignes = [];
    for (const j of joursMinibus(1).filter((x) => x <= addDays(t, 7))) {
      for (const [bus, a] of attributionMinibus(j)) {
        if (!aConduire(a)) continue;
        const c = conducteurDe(j, bus);
        lignes.push(`<a class="besoin-ligne" href="#/minibus/${j}"><div><b>${esc(nomBus(bus))}</b> · ${esc(jourCourt(j))}<br>
          <span class="discret">${a.m ? `${esc(titreCourt(a.m))} ${esc(adversaireTexte(a.m))}` : esc(a.motif)}</span></div>
          <span class="${c ? 'ok' : 'manque'} petit-etat">${c ? esc(prenomDe(c.user_id)) : tr('Conducteur recherché')}</span></a>`);
      }
    }
    if (!lignes.length) return '';
    return `<h3 class="titre-section">${tr('Minibus')}<a class="lien" href="#/minibus">${tr('Tout voir')}</a></h3><section class="carte">${lignes.join('')}</section>`;
  }
  function carteMinibusMatch(m) {
    if (m.jour < today() || !deplacement(m)) return '';
    const bus = minibusDuMatch(m);
    if (!bus.length) return '';
    return `<section class="carte"><h3>${tr('Minibus')}</h3>${bus.map((b) => {
      const c = conducteurDe(m.jour, b);
      return `<p><b>${esc(nomBus(b))}</b> ${tr('part avec cette équipe.')} ${c ? tr('Conducteur : {p}', { p: esc(nomDe(c.user_id)) }) : `<span class="manque">${tr('Conducteur recherché')}</span>`}</p>`;
    }).join('')}<a class="btn sec petit" href="#/minibus/${m.jour}">${tr('Voir les minibus')}</a></section>`;
  }

  // Distance des déplacements : calculée depuis l'adresse du lieu (Géoplateforme de l'IGN, service public gratuit),
  // à vol d'oiseau depuis le stade de la Moutte, et enregistrée sur le match par un coach ou un dirigeant.
  const kmEntre = (a, b) => {
    const r = Math.PI / 180;
    const h = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2;
    return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
  };
  async function kmDuLieu(lieu) {
    const parts = String(lieu || '').split(',').map((x) => x.trim()).filter(Boolean);
    const cp = /\b(\d{5})\s+(.+)$/.exec(parts[parts.length - 1] || '');
    if (!cp) return null;
    const essais = [];
    if (parts.length >= 3) essais.push(`q=${enc(parts.slice(1).join(' '))}&postcode=${cp[1]}`);
    essais.push(`q=${enc(`${cp[1]} ${cp[2]}`)}&postcode=${cp[1]}&type=municipality`);
    for (const e of essais) {
      const rep = await fetch(`https://data.geopf.fr/geocodage/search?${e}&limit=1`);
      if (!rep.ok) continue;
      const f = ((await rep.json()).features || [])[0];
      if (f && f.properties && f.properties.score >= 0.4) {
        const [lon, lat] = f.geometry.coordinates;
        return kmEntre(STADE_GPS, [lat, lon]);
      }
    }
    return null;
  }
  let kmEnCours = false;
  async function completerKm() {
    if (kmEnCours || CFG.demo) return;
    const t = today();
    const aFaire = S.matchs.filter((m) => m.km == null && deplacement(m) && m.jour >= t && /\b\d{5}\s/.test(m.lieu || '') && isCoach(m.categorie)).slice(0, 25);
    if (!aFaire.length) return;
    kmEnCours = true;
    let cache = {};
    try { cache = JSON.parse(stock.get('scsp.km') || '{}'); } catch (e) { cache = {}; }
    let change = false;
    try {
      for (const m of aFaire) {
        let km = cache[m.lieu];
        if (km === undefined) {
          try { km = await kmDuLieu(m.lieu); } catch (e) { km = undefined; }
          if (km === undefined) continue;
          cache[m.lieu] = km;
        }
        if (km == null) continue;
        try {
          await q(sb.from('matchs').update({ km }).eq('id', m.id).select('id').single());
          m.km = km;
          change = true;
        } catch (e) { /* un autre l'a peut-être fait : on verra au prochain chargement */ }
      }
    } finally {
      stock.set('scsp.km', JSON.stringify(cache));
      kmEnCours = false;
    }
    if (change && route().nom === 'minibus') rendu();
  }

  // Permis et tickets : photos dans le stockage privé « documents », vues dans une visionneuse simple.
  async function envoyerDocument(sorte, fichier) {
    const { blob } = await reduirePhoto(fichier);
    const chemin = `${S.me.id}/${sorte}/${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.jpg`;
    await q(sb.storage.from('documents').upload(chemin, blob, { contentType: 'image/jpeg', upsert: false }));
    return chemin;
  }
  async function voirDocument(chemin, titre) {
    const d = await q(sb.storage.from('documents').createSignedUrl(chemin, 120));
    let box = document.getElementById('doc-visio');
    if (!box) {
      box = document.createElement('div');
      box.id = 'doc-visio';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      document.body.appendChild(box);
    }
    box.setAttribute('aria-label', titre || tr('Document'));
    box.innerHTML = `<div class="visio-haut"><div class="visio-info"><b>${esc(titre || '')}</b><span>${tr('Visible de la personne et des dirigeants seulement')}</span></div>
      <button class="ic" data-act="doc-fermer" aria-label="${tr('Fermer')}">${IC.fermer}</button></div>
      <div class="visio-image" data-act="doc-fermer"><img alt="${esc(titre || tr('Document'))}" src="${esc(d.signedUrl)}"></div>`;
    document.body.classList.add('visio-ouverte');
    S.docOuvert = location.hash;
  }
  function fermerDocument() {
    const box = document.getElementById('doc-visio');
    if (box) box.remove();
    S.docOuvert = null;
    if (!document.getElementById('visio')) document.body.classList.remove('visio-ouverte');
  }
  // Mes documents, effacés avec mon compte.
  async function effacerMesDocuments() {
    const chemins = [];
    for (const sorte of ['permis', 'frais']) {
      const l = await q(sb.storage.from('documents').list(`${S.me.id}/${sorte}`, { limit: 1000 })).catch(() => []);
      for (const f of l || []) if (f && f.name) chemins.push(`${S.me.id}/${sorte}/${f.name}`);
    }
    for (let i = 0; i < chemins.length; i += 100) await q(sb.storage.from('documents').remove(chemins.slice(i, i + 100)));
  }

  /* ---------- Équipes ---------- */
  function vueEquipes(r) {
    const cats = myCats();
    if (!cats.length) return { titre: tr('Équipes'), html: `<div class="vide">${tr("Vous n'êtes rattaché à aucune catégorie pour l'instant. Un dirigeant doit vous ajouter.")}</div>` };
    const cat = r.a && cats.includes(r.a) ? r.a : S.eqCat && cats.includes(S.eqCat) ? S.eqCat : cats[0];
    S.eqCat = cat;
    const coach = isCoach(cat);
    const joueurs = S.joueurs.filter((j) => j.categorie === cat).sort(byNumNom);
    const membres = S.adh.filter((a) => a.categorie === cat);
    const coachs = membres.filter((a) => a.fonction === 'coach').map((a) => a.user_id);
    let h = `<div class="puces">${cats.map((c) => `<a class="puce${c === cat ? ' on' : ''}${enVeille(c) ? ' veille' : ''}" href="#/equipes/${enc(c)}">${esc(catNom(c))}</a>`).join('')}</div>`;
    if (enVeille(cat)) {
      h += `<section class="carte info"><p>${tr("<b>{c} en veille</b> : pas d'équipe engagée pour le moment. La catégorie reste prête : discussion, joueurs et calendrier fonctionnent dès qu'elle redémarre.", { c: esc(catNom(cat)) })}</p>
        ${isAdmin() ? `<button class="btn sec petit" data-act="veille" data-cat="${esc(cat)}" data-val="">Réactiver ${esc(catNom(cat))}</button>` : ''}</section>`;
    }
    h += `<section class="carte"><h3>${tr('Encadrement')}</h3>${coachs.length ? `<ul class="liste">${coachs.map((u) => `<li><div class="ligne"><span class="nom">${esc(nomDe(u))}</span>${telLien(u)}</div></li>`).join('')}</ul>` : `<p class="discret">${tr('Aucun coach indiqué.')}</p>`}</section>`;
    const enfants = petits(cat);
    h += `<section class="carte"><h3>${tr(enfants ? 'Enfants' : 'Joueurs')} <span class="compte">${joueurs.length}</span></h3>`;
    if (enfants) h += `<p class="discret">${tr('Foot Baby, de 3 à 5 ans : pas de numéro ni de poste, ce sont les parents qui répondent aux séances.')}</p>`;
    if (coach) h += `<a class="btn sec petit" href="#/joueur/nouveau/${enc(cat)}">${tr(enfants ? 'Ajouter un enfant' : 'Ajouter un joueur')}</a>`;
    h += `<ul class="liste">${joueurs.map((j) => {
      const parents = S.resp.filter((x) => x.joueur_id === j.id).map((x) => nomDe(x.user_id));
      const inner = `<span class="num">${j.numero == null ? '' : j.numero}</span><span class="nom">${esc(nomJoueur(j))}${j.poste ? ` <span class="discret">${esc(tr(j.poste))}</span>` : ''}${parents.length ? `<small>${tr('Parents : {p}', { p: esc(parents.join(', ')) })}</small>` : ''}</span>${j.compte ? `<span class="tag">${tr('appli')}</span>` : ''}`;
      return coach ? `<li><a href="#/joueur/${j.id}">${inner}</a></li>` : `<li><div class="ligne">${inner}</div></li>`;
    }).join('') || `<li><div class="ligne discret">${tr(enfants ? 'Aucun enfant enregistré.' : 'Aucun joueur enregistré.')}</div></li>`}</ul></section>`;
    if (coach) {
      const groupes = [['parent', tr('Parents')], ['joueur', tr('Joueurs avec un compte')], ['coach', tr('Coachs')]];
      h += `<section class="carte"><h3>${tr("Membres de l'appli en {c}", { c: esc(catNom(cat)) })}</h3><p class="discret">${tr('Ils voient la discussion et les convocations de la catégorie.')}</p>`;
      for (const [f, label] of groupes) {
        const liste = membres.filter((a) => a.fonction === f).map((a) => ({ a, p: S.profils.get(a.user_id) })).sort((x, y) => byNomP(x.p || {}, y.p || {}));
        if (!liste.length) continue;
        h += `<p><b>${label}</b></p><ul class="liste">${liste.map(({ a }) => `<li><div class="ligne"><span class="nom">${esc(nomDe(a.user_id))}</span>${telLien(a.user_id)}${f !== 'coach' || isDir() ? `<button class="lien" data-act="retirer-membre" data-user="${a.user_id}" data-cat="${esc(cat)}" data-fonction="${f}">${tr('retirer')}</button>` : ''}</div></li>`).join('')}</ul>`;
      }
      const dispo = comptesValides();
      h += `<div class="ajout"><select aria-label="${tr('Compte à ajouter')}" class="ajout-compte"><option value="">${tr('Ajouter un membre…')}</option>${dispo.map((p) => opt(p.id, nomComplet(p), '')).join('')}</select>
        <select aria-label="${tr('En tant que')}" class="ajout-fonction">${opt('parent', tr('Parent'), '')}${enfants ? '' : opt('joueur', tr('Joueur'), '')}${isDir() ? opt('coach', tr('Coach'), '') : ''}</select></div>
        <div class="boutons"><button class="btn sec" data-act="ajouter-membre" data-cat="${esc(cat)}">${tr('Ajouter')}</button></div></section>`;
    }
    return { titre: tr('Équipes'), html: h };
  }

  function vueJoueur(r) {
    const nouveau = r.a === 'nouveau';
    const j = nouveau ? { id: '', categorie: r.b, prenom: '', nom: '', numero: null, poste: '', compte: null } : parId(S.joueurs, r.a);
    if (!j) return { titre: tr('Joueur'), html: `<div class="vide">${tr("Ce joueur n'existe plus.")}</div>` };
    if (!isCoach(j.categorie)) return { titre: tr('Joueur'), html: `<div class="vide">${tr('Réservé aux coachs de la catégorie.')}</div>` };
    const cats = coachCats();
    const comptes = comptesValides();
    const enfant = petits(j.categorie);
    let h = `<form class="carte" data-form="joueur" data-id="${j.id}">
      <div class="deux"><label class="champ"><span>${tr('Prénom')}</span><input name="prenom" required maxlength="60" value="${esc(j.prenom)}"></label>
      <label class="champ"><span>${tr('Nom')}</span><input name="nom" maxlength="60" value="${esc(j.nom)}"></label></div>
      ${enfant ? '' : `<div class="deux"><label class="champ"><span>${tr('Numéro')}</span><input type="number" name="numero" min="0" max="99" inputmode="numeric" value="${j.numero == null ? '' : j.numero}"></label>
      <label class="champ"><span>${tr('Poste')}</span><input name="poste" maxlength="40" list="liste-postes" value="${esc(j.poste)}"></label></div>
      <datalist id="liste-postes">${['Gardien', 'Défenseur', 'Milieu', 'Attaquant'].map((x) => `<option value="${x}">${anglais() ? tr(x) : ''}</option>`).join('')}</datalist>`}
      <label class="champ"><span>${tr('Catégorie')}</span><select name="categorie">${S.cats.filter((c) => cats.includes(c.id)).map((c) => opt(c.id, tr(c.nom), j.categorie)).join('')}</select></label>
      ${enfant ? '' : `<label class="champ"><span>${tr("Compte du joueur dans l'appli (s'il en a un)")}</span><select name="compte"><option value="">${tr('Aucun')}</option>${comptes.map((p) => opt(p.id, nomComplet(p), j.compte || '')).join('')}</select></label>`}
      <button class="btn plein">${tr('Enregistrer')}</button></form>`;
    if (!nouveau) {
      const parents = S.resp.filter((x) => x.joueur_id === j.id);
      h += `<section class="carte"><h3>${tr('Parents')}</h3><ul class="liste">${parents.map((x) => `<li><div class="ligne"><span class="nom">${esc(nomDe(x.user_id))}</span>${telLien(x.user_id)}<button class="lien" data-act="delier" data-joueur="${j.id}" data-user="${x.user_id}">${tr('retirer')}</button></div></li>`).join('') || `<li><div class="ligne discret">${tr('Aucun parent lié.')}</div></li>`}</ul>
        <div class="ajout"><select aria-label="${tr('Compte du parent')}"><option value="">${tr('Choisir un compte…')}</option>${comptes.filter((p) => !parents.some((x) => x.user_id === p.id)).map((p) => opt(p.id, nomComplet(p), '')).join('')}</select>
        <button class="btn sec" data-act="lier-parent" data-joueur="${j.id}">${tr('Lier')}</button></div>
        <p class="discret">${tr('Le parent pourra répondre aux convocations et verra la discussion {c}.', { c: esc(catNom(j.categorie)) })}</p></section>
        <section class="carte"><button class="btn danger" data-act="suppr-joueur" data-id="${j.id}">${tr('Retirer ce joueur')}</button></section>`;
    }
    return { titre: nouveau ? tr(petits(j.categorie) ? 'Nouvel enfant' : 'Nouveau joueur') : nomJoueur(j), html: h };
  }

  /* ---------- Bureau ---------- */
  async function chargerComptes(silencieux) {
    try {
      S.comptes = await q(sb.rpc('liste_comptes'));
      if (!silencieux) planifierRendu();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }

  function vueBureau() {
    if (!isDir()) return { titre: tr('Bureau'), html: `<div class="vide">${tr('Réservé aux dirigeants.')}</div>` };
    if (!S.comptes) { chargerComptes(false); return { titre: tr('Bureau'), html: `<div class="vide">${tr('Chargement…')}</div>` }; }
    const attente = S.comptes.filter((c) => c.statut === 'en_attente');
    let h = '';
    if (isAdmin()) {
      if (!S.retours) chargerRetours();
      const n = (S.retours || []).filter((x) => !x.traite).length;
      h += `<a class="carte retours-lien" href="#/retours"><span class="ri">${IC.idee}</span><span class="nom"><b>${tr('Idées et problèmes')}</b><small>${S.retours ? (n ? tr('{n} à traiter', { n: pluriel(n, 'message') }) : tr('Rien de nouveau')) : tr('Chargement…')} · ${tr('visibles des administrateurs seulement')}</small></span>${n ? `<b class="pastille-n">${n}</b>` : ''}</a>`;
    }
    if (isAdmin()) {
      const n = annoncesEnCours().length;
      h += `<a class="carte retours-lien" href="#/gestion-annonces"><span class="ri ri-annonce">${IC.annonce}</span><span class="nom"><b>${tr("Annonces à l'ouverture")}</b><small>${n ? tr('{n} en cours', { n: pluriel(n, 'annonce') }) : tr('Aucune en cours')}</small></span></a>`;
      h += `<a class="carte retours-lien" href="#/gestion-groupes"><span class="ri ri-groupe">${IC.team}</span><span class="nom"><b>${tr('Groupes de discussion')}</b><small>${S.groupes.length ? pluriel(S.groupes.length, 'groupe') : tr('Aucun groupe')} · ${tr('créer un groupe et choisir ses membres')}</small></span></a>`;
    }
    if (S.minibus.length) {
      const np = S.permis.filter((p) => !p.verifie).length;
      const nf = S.frais.filter((f) => f.statut === 'demande').length;
      const quoi = [np ? tr('{n} permis à vérifier', { n: np }) : '', nf ? tr('{n} à traiter', { n: pluriel(nf, 'remboursement') }) : ''].filter(Boolean);
      h += `<a class="carte retours-lien" href="#/minibus"><span class="ri ri-bus">${IC.bus}</span><span class="nom"><b>${tr('Minibus')}</b><small>${quoi.length ? esc(quoi.join(' · ')) : tr('réservations, permis et remboursements')}</small></span>${np + nf ? `<b class="pastille-n">${np + nf}</b>` : ''}</a>`;
    }
    if (attente.length) {
      h += `<h3 class="titre-section">${tr('Comptes à valider')} (${attente.length})</h3>`;
      h += attente.map((c) => `<section class="carte attente-carte"><b>${esc(nomComplet(c))}</b><p class="discret">${esc(c.email)} · ${esc(fDate.format(new Date(c.cree_le)))}</p>
        ${c.demande ? `<blockquote>${esc(c.demande)}</blockquote>` : ''}
        <div class="boutons"><button class="btn" data-act="valider" data-id="${c.id}">${tr('Valider')}</button><button class="btn danger" data-act="refuser" data-id="${c.id}">${tr('Refuser')}</button></div></section>`).join('');
    }
    h += `<h3 class="titre-section">${tr('Le club')}</h3><section class="carte"><div class="boutons">
        <a class="btn sec" href="#/nouveau">${tr('Ajouter un match ou un événement')}</a>
        <a class="btn sec" href="#/import">${tr('Mettre à jour le calendrier FFF')}</a>
        <button class="btn sec" data-act="actualiser">${tr('Actualiser')}</button></div></section>`;
    h += `<h3 class="titre-section">${tr('Catégories')}</h3><section class="carte"><ul class="liste">${S.cats.map((c) => `<li><div class="ligne">
        <span class="nom">${esc(tr(c.nom))}<small>${tr(c.en_veille ? "En veille : pas d'équipe engagée" : 'Active')}</small></span>
        ${isAdmin() ? `<button class="lien" data-act="veille" data-cat="${esc(c.id)}" data-val="${c.en_veille ? '' : '1'}">${tr(c.en_veille ? 'Réactiver' : 'Mettre en veille')}</button>` : ''}</div></li>`).join('')}</ul></section>`;
    h += `<h3 class="titre-section">${tr('Membres')} (${S.comptes.length - attente.length})</h3>
      <section class="carte"><input type="search" placeholder="${tr('Rechercher un nom ou un email')}" data-input="bureau-filtre" value="${esc(S.bureauFiltre)}" aria-label="${tr('Rechercher')}">
      <ul class="liste" id="liste-comptes">${listeComptesHtml()}</ul></section>`;
    return { titre: tr('Bureau'), html: h };
  }

  /* ---------- Annonces à l'ouverture (Vince, 24/12) : une info importante ou les nouveautés de l'appli ----------
     Écrites par les administrateurs. Chacun voit une fois celles en cours en ouvrant l'appli (vu = gardé sur le téléphone),
     et peut les revoir depuis son profil. Le texte reste tel qu'il a été écrit (pas traduit). */
  const enCours = (a) => !!a.active && (!a.jusqu_au || a.jusqu_au >= today());
  const annoncesEnCours = () => S.annonces.filter(enCours);
  const cleAnnonces = () => `scsp.annonces.${S.me.id}`;
  function annoncesVues() { try { return new Set(JSON.parse(stock.get(cleAnnonces()) || '[]').map(String)); } catch (e) { return new Set(); } }
  function marquerAnnoncesVues(ids) {
    const v = annoncesVues();
    ids.forEach((id) => v.add(String(id)));
    stock.set(cleAnnonces(), JSON.stringify([...v].slice(-200)));
  }
  const typeAnnonce = (t) => tr(t === 'nouveautes' ? "Nouveautés de l'appli" : 'Info importante');
  // Une ligne qui commence par « - » devient un point de liste ; les liens deviennent cliquables.
  function texteAnnonce(t) {
    const out = [];
    let liste = [];
    const fin = () => { if (liste.length) { out.push(`<ul>${liste.join('')}</ul>`); liste = []; } };
    for (const ligne of String(t || '').split('\n')) {
      const m = ligne.match(/^\s*[-•*]\s+(.*)$/);
      if (m) liste.push(`<li>${linkify(esc(m[1]))}</li>`);
      else { fin(); if (ligne.trim()) out.push(`<p>${linkify(esc(ligne))}</p>`); }
    }
    fin();
    return out.join('');
  }
  const annonceHtml = (a, id) => `<div class="annonce ${a.type === 'nouveautes' ? 'nouveautes' : 'info'}">
      <div class="annonce-tete"><span class="badge ${a.type === 'nouveautes' ? 'nouv' : 'dom'}">${typeAnnonce(a.type)}</span><span class="discret">${esc(fDate.format(new Date(a.cree_le)))}</span></div>
      <h3${id ? ` id="${id}"` : ''}>${esc(a.titre)}</h3><div class="annonce-texte">${texteAnnonce(a.texte)}</div></div>`;

  function montrerAnnonces(liste) {
    // Pas encore vues, les infos importantes d'abord, puis les nouveautés de l'appli.
    const l = liste || annoncesEnCours().filter((a) => !annoncesVues().has(String(a.id)))
      .sort((a, b) => (a.type === 'nouveautes') - (b.type === 'nouveautes'));
    if (!l.length || document.getElementById('annonce-pop')) return;
    S.annoncesOuvertes = l.map((a) => a.id);
    const box = document.createElement('div');
    box.id = 'annonce-pop';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'annonce-titre-0');
    box.innerHTML = `<div class="annonce-boite">${l.map((a, i) => annonceHtml(a, `annonce-titre-${i}`)).join('')}
      <button type="button" class="btn plein" data-act="annonce-ok">${tr("J'ai compris")}</button></div>`;
    document.body.appendChild(box);
    box.querySelector('[data-act="annonce-ok"]').focus();
  }
  function fermerAnnonces() {
    const box = document.getElementById('annonce-pop');
    if (!box) return;
    marquerAnnoncesVues(S.annoncesOuvertes || []);
    S.annoncesOuvertes = null;
    box.remove();
  }

  // Lecture des annonces en cours, pour tous (depuis le profil). La gestion se fait seulement depuis le Bureau (Vince, 25/12).
  function vueAnnonces() {
    const h = annoncesEnCours().map((a) => `<section class="carte annonce-carte">${annonceHtml(a)}</section>`).join('')
      || `<div class="vide">${tr('Aucune annonce pour le moment.')}</div>`;
    return { titre: tr('Annonces'), html: h };
  }

  function vueGestionAnnonces() {
    if (!isAdmin()) return { titre: tr("Annonces à l'ouverture"), html: `<div class="vide">${tr('Réservé aux administrateurs.')}</div>` };
    let h = `<section class="carte"><p class="discret">${tr("Une annonce s'affiche une fois à chaque membre, quand il ouvre l'appli : une info importante, ou les nouveautés de l'appli. Seuls les administrateurs les écrivent.")}</p>
      <a class="btn" href="#/annonce">${tr('Nouvelle annonce')}</a></section>`;
    h += S.annonces.map((a) => {
      const etat = !a.active ? tr('Arrêtée') : !enCours(a) ? tr('Terminée') : a.jusqu_au ? tr("En cours jusqu'au {d}", { d: esc(fDate.format(new Date(`${a.jusqu_au}T12:00:00`))) }) : tr('En cours');
      return `<section class="carte annonce-carte${enCours(a) ? '' : ' finie'}">${annonceHtml(a)}
        <p class="discret annonce-etat">${etat}</p><div class="boutons">
          <button type="button" class="btn petit sec" data-act="annonce-apercu" data-id="${a.id}">${tr('Aperçu')}</button>
          <a class="btn petit sec" href="#/annonce/${a.id}">${tr('Modifier')}</a>
          <button type="button" class="btn petit sec" data-act="annonce-active" data-id="${a.id}" data-val="${a.active ? '' : '1'}">${tr(a.active ? 'Arrêter' : 'Remettre')}</button>
          <button type="button" class="btn petit danger" data-act="annonce-suppr" data-id="${a.id}">${tr('Supprimer')}</button></div></section>`;
    }).join('') || `<div class="vide">${tr('Aucune annonce pour le moment.')}</div>`;
    return { titre: tr("Annonces à l'ouverture"), html: h };
  }

  function vueFormAnnonce(r) {
    if (!isAdmin()) return { titre: tr('Annonce'), html: `<div class="vide">${tr('Réservé aux administrateurs.')}</div>` };
    const a = r.a ? S.annonces.find((x) => String(x.id) === r.a) : null;
    if (r.a && !a) return { titre: tr('Annonce'), html: `<div class="vide">${tr('Annonce introuvable.')}</div>` };
    const v = a || { type: 'info', titre: '', texte: '', jusqu_au: '' };
    const h = `<form class="carte" data-form="annonce" data-id="${a ? a.id : ''}">
      <div class="champ"><span>${tr("C'est…")}</span><div class="radios"><label><input type="radio" name="type" value="info"${v.type !== 'nouveautes' ? ' checked' : ''}> ${tr('Une info importante')}</label><label><input type="radio" name="type" value="nouveautes"${v.type === 'nouveautes' ? ' checked' : ''}> ${tr("Les nouveautés de l'appli")}</label></div></div>
      <label class="champ"><span>${tr('Titre')}</span><input name="titre" required maxlength="120" value="${esc(v.titre)}" placeholder="${tr('Ex. : Pas d\'entraînement mercredi')}"></label>
      <label class="champ"><span>${tr('Texte')}</span><textarea name="texte" rows="8" required maxlength="3000" aria-describedby="aide-annonce">${esc(v.texte)}</textarea></label>
      <p class="discret petit-aide" id="aide-annonce">${tr('Une ligne qui commence par « - » devient un point de liste. Les liens deviennent cliquables.')}</p>
      <label class="champ"><span>${tr("Afficher jusqu'au (facultatif)")}</span><input type="date" name="jusqu_au" value="${esc(v.jusqu_au || '')}"></label>
      <p class="discret petit-aide">${tr(a ? "Ceux qui l'ont déjà vue ne la reverront pas à l'ouverture : elle reste dans « Annonces » de leur profil." : "Elle s'affichera une fois à chaque membre, à sa prochaine ouverture de l'appli.")}</p>
      <button class="btn plein">${tr(a ? 'Enregistrer' : "Publier l'annonce")}</button></form>`;
    return { titre: tr(a ? "Modifier l'annonce" : 'Nouvelle annonce'), html: h };
  }

  /* ---------- Groupes de discussion (Vince, 26/12) ----------
     Créés par les administrateurs (onglet Discussions > Groupes, ou Bureau). Les membres d'un groupe voient qui en fait partie ;
     un administrateur qui n'en est pas membre gère le groupe mais ne lit pas sa discussion. */
  const membresTries = (id) => membresGroupe(id).map((u) => ({ id: u, nom: nomDe(u) })).sort((a, b) => fr(a.nom, b.nom));

  function vueGroupe(r) {
    const g = S.groupes.find((x) => String(x.id) === String(r.a));
    if (!g) return { titre: tr('Groupe'), html: `<div class="vide">${tr('Groupe introuvable.')}</div>` };
    const membres = membresTries(g.id);
    const dedans = filsGroupes().includes(filGroupe(g.id));
    let h = `<section class="carte">${g.description ? `<p>${esc(g.description)}</p>` : ''}
      <p class="discret">${tr('Créé le {d}', { d: esc(fDate.format(new Date(g.cree_le))) })} · ${pluriel(membres.length, 'membre')}</p>
      <div class="boutons">${dedans ? `<a class="btn" href="#/fil/${enc(filGroupe(g.id))}">${tr('Ouvrir la discussion')}</a>` : ''}
      ${isAdmin() ? `<a class="btn sec" href="#/groupe-form/${g.id}">${tr('Modifier le groupe')}</a>` : ''}</div>
      <div class="boutons">${dedans ? `<button type="button" class="btn petit sec" data-act="quitter-groupe" data-id="${g.id}">${tr('Quitter le groupe')}</button>` : ''}
      ${isAdmin() ? `<button type="button" class="btn petit danger" data-act="groupe-suppr" data-id="${g.id}">${tr('Supprimer le groupe pour tous')}</button>` : ''}</div>
      ${!dedans && isAdmin() ? `<p class="discret">${tr("Vous n'êtes pas membre de ce groupe : vous le gérez, mais vous ne lisez pas sa discussion.")}</p>` : ''}</section>`;
    h += `<h3 class="titre-section">${tr('Membres')} (${membres.length})</h3><section class="carte"><ul class="liste">${membres.map((m) => `<li><div class="ligne">
      <span class="fil-avatar prv petit">${esc(lettres(m.nom))}</span><span class="nom">${esc(m.nom)}${m.id === S.me.id ? ` <span class="badge gris">${tr('vous')}</span>` : ''}<small>${esc(rolesTexte(m.id))}</small></span>
      ${m.id !== S.me.id && S.profils.has(m.id) ? `<a class="lien" href="#/fil/${enc(filPrive(m.id))}">${tr('Écrire')}</a>` : ''}</div></li>`).join('')
      || `<li><div class="ligne discret">${tr('Aucun membre.')}</div></li>`}</ul></section>`;
    return { titre: g.nom, html: h };
  }

  function vueGestionGroupes() {
    if (!isAdmin()) return { titre: tr('Groupes de discussion'), html: `<div class="vide">${tr('Réservé aux administrateurs.')}</div>` };
    let h = `<section class="carte"><p class="discret">${tr("Un groupe a sa propre discussion, en plus de celles du club : bénévoles, éducateurs, organisation d'un tournoi… Vous choisissez ses membres ; eux seuls la lisent.")}</p>
      <a class="btn" href="#/groupe-form">${IC.plus} ${tr('Nouveau groupe')}</a></section>`;
    h += S.groupes.length ? `<section class="carte"><ul class="liste">${S.groupes.slice().sort((a, b) => fr(a.nom, b.nom)).map((g) => {
      const n = membresGroupe(g.id).length;
      const dedans = filsGroupes().includes(filGroupe(g.id));
      return `<li><div class="ligne"><span class="fil-avatar grp petit">${esc(lettres(g.nom))}</span>
        <a class="nom" href="#/groupe/${g.id}">${esc(g.nom)}<small>${pluriel(n, 'membre')}${dedans ? '' : ` · ${tr('vous n\'en êtes pas membre')}`}</small></a>
        <a class="lien" href="#/groupe-form/${g.id}">${tr('Modifier')}</a>
        <button type="button" class="lien danger" data-act="groupe-suppr" data-id="${g.id}">${tr('Supprimer')}</button></div></li>`;
    }).join('')}</ul></section>` : `<div class="vide">${tr('Aucun groupe pour le moment.')}</div>`;
    return { titre: tr('Groupes de discussion'), html: h };
  }

  function vueFormGroupe(r) {
    if (!isAdmin()) return { titre: tr('Groupe'), html: `<div class="vide">${tr('Réservé aux administrateurs.')}</div>` };
    const g = r.a ? S.groupes.find((x) => String(x.id) === String(r.a)) : null;
    if (r.a && !g) return { titre: tr('Groupe'), html: `<div class="vide">${tr('Groupe introuvable.')}</div>` };
    const dedans = new Set(g ? membresGroupe(g.id) : [S.me.id]);
    const gens = comptesValides();
    // Les anciens membres dont le compte n'est plus validé restent dans la liste, pour pouvoir les retirer.
    for (const u of dedans) if (!gens.some((p) => p.id === u) && S.profils.has(u)) gens.push(S.profils.get(u));
    const h = `<form class="carte" data-form="groupe" data-id="${g ? g.id : ''}">
      <label class="champ"><span>${tr('Nom du groupe')}</span><input name="nom" required maxlength="60" value="${esc(g ? g.nom : '')}" placeholder="${tr('Ex. : Bénévoles buvette')}"></label>
      <label class="champ"><span>${tr('Description (facultatif)')}</span><input name="description" maxlength="300" value="${esc(g ? g.description : '')}" placeholder="${tr('Ex. : Organisation de la buvette les jours de match')}"></label>
      <div class="champ"><span>${tr('Membres')} · <b id="groupe-compte">${pluriel(dedans.size, 'membre')}</b></span>
        <input type="search" placeholder="${tr('Rechercher un nom, une catégorie, « coach »…')}" data-input="groupe-filtre" aria-label="${tr('Rechercher')}">
        <div class="boutons"><button type="button" class="btn petit sec" data-act="groupe-cocher" data-val="1">${tr('Cocher les personnes affichées')}</button><button type="button" class="btn petit sec" data-act="groupe-cocher" data-val="">${tr('Décocher les personnes affichées')}</button></div>
        <ul class="liste choix-membres" id="choix-membres">${gens.map((p) => {
          const infos = rolesTexte(p.id);
          return `<li data-cherche="${esc(`${nomComplet(p)} ${infos}`.toLowerCase())}"><label class="coche"><input type="checkbox" name="membre" value="${esc(p.id)}"${dedans.has(p.id) ? ' checked' : ''} data-change="groupe-membre">
            <span>${esc(nomComplet(p))}${p.id === S.me.id ? ` <span class="badge gris">${tr('vous')}</span>` : ''}<small>${esc(infos || tr('Membre du club'))}</small></span></label></li>`;
        }).join('')}</ul></div>
      <button class="btn plein">${tr(g ? 'Enregistrer' : 'Créer le groupe')}</button></form>`;
    return { titre: tr(g ? 'Modifier le groupe' : 'Nouveau groupe'), html: h };
  }
  function majCompteGroupe() {
    const n = document.querySelectorAll('#choix-membres input[name="membre"]:checked').length;
    const b = document.getElementById('groupe-compte');
    if (b) b.textContent = pluriel(n, 'membre');
  }

  /* ---------- Idées et problèmes (bulle 💡) ---------- */
  function vueIdee() {
    const h = `<form class="carte" data-form="idee">
      <p>${tr("Une idée pour l'appli ou le club, un problème rencontré ? Écrivez-le ici : <b>seuls les administrateurs le liront.</b>")}</p>
      <div class="champ"><span>${tr("C'est…")}</span><div class="radios"><label><input type="radio" name="type" value="idee" checked> ${tr('Une idée')}</label><label><input type="radio" name="type" value="probleme"> ${tr('Un problème')}</label></div></div>
      <label class="champ"><span>${tr('Votre message')}</span><textarea name="texte" rows="6" required maxlength="2000" placeholder="${tr('Décrivez votre idée, ou ce qui ne marche pas et sur quel écran.')}"></textarea></label>
      ${S.ideeDepuis ? `<p class="discret">${tr("Envoyé depuis l'écran «&nbsp;{e}&nbsp;».", { e: esc(S.ideeDepuis) })}</p>` : ''}
      <button class="btn plein">${tr('Envoyer aux administrateurs')}</button></form>`;
    return { titre: tr('Une idée, un problème ?'), html: h };
  }

  async function chargerRetours() {
    if (S.chargeRetours) return;
    S.chargeRetours = true;
    try {
      S.retours = await q(sb.from('retours').select('id,user_id,type,texte,page,traite,cree_le').order('cree_le', { ascending: false }));
      planifierRendu();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      S.chargeRetours = false;
    }
  }

  function vueRetours() {
    if (!isAdmin()) return { titre: tr('Idées et problèmes'), html: `<div class="vide">${tr('Réservé aux administrateurs.')}</div>` };
    if (!S.retours) { chargerRetours(); return { titre: tr('Idées et problèmes'), html: `<div class="vide">${tr('Chargement…')}</div>` }; }
    const traites = S.retoursVue === 'traites';
    const liste = S.retours.filter((x) => !!x.traite === traites);
    const nA = S.retours.filter((x) => !x.traite).length;
    let h = `<div class="segment"><button class="${traites ? '' : 'on'}" data-act="retours-vue" data-vue="a-traiter">${tr('À traiter')} (${nA})</button><button class="${traites ? 'on' : ''}" data-act="retours-vue" data-vue="traites">${tr('Traités')} (${S.retours.length - nA})</button></div>`;
    h += `<p class="discret">${tr('Envoyés par les membres avec la bulle 💡. Seuls les administrateurs les voient.')}</p>`;
    h += liste.map((x) => `<section class="carte retour-carte ${x.type}">
        <div class="retour-tete"><span class="badge ${x.type === 'probleme' ? 'dom' : 'gris'}">${tr(x.type === 'probleme' ? 'Problème' : 'Idée')}</span>
        <span class="discret">${x.user_id ? `<a href="#/compte/${x.user_id}">${esc(nomDe(x.user_id))}</a>` : tr('Ancien membre')} · ${esc(fDateHeure.format(new Date(x.cree_le)))}${x.page ? ` · ${tr('écran «&nbsp;{e}&nbsp;»', { e: esc(x.page) })}` : ''}</span></div>
        <p class="retour-texte">${linkify(esc(x.texte))}</p>
        <div class="boutons"><button class="btn petit${traites ? ' sec' : ''}" data-act="retour-traite" data-id="${x.id}" data-val="${traites ? '' : '1'}">${tr(traites ? 'Remettre à traiter' : 'Marquer comme traité')}</button>
        <button class="btn petit danger" data-act="retour-suppr" data-id="${x.id}">${tr('Supprimer')}</button></div></section>`).join('')
      || `<div class="vide">${tr(traites ? 'Aucun message traité.' : 'Rien à traiter pour le moment.')}</div>`;
    return { titre: tr('Idées et problèmes'), html: h };
  }

  function listeComptesHtml() {
    const f = S.bureauFiltre.trim().toLowerCase();
    const liste = (S.comptes || []).filter((c) => c.statut !== 'en_attente' && (!f || `${c.prenom} ${c.nom} ${c.email}`.toLowerCase().includes(f)));
    return liste.map((c) => {
      const role = c.role === 'admin' ? tr('Admin') : c.role === 'dirigeant' ? tr('Dirigeant') : '';
      const tete = c.role === 'admin' ? tr('Administrateur') : c.role === 'dirigeant' ? tr('Dirigeant') : '';
      const infos = tete && rolesTexte(c.id).startsWith(tete) ? rolesTexte(c.id).slice(tete.length).replace(/^ · /, '') : rolesTexte(c.id);
      return `<li><a href="#/compte/${c.id}"><span class="nom">${esc(nomComplet(c))}${c.statut === 'refuse' ? ` <span class="badge gris">${tr('refusé')}</span>` : ''}<small>${esc(infos || c.email)}</small></span>${role ? `<span class="tag">${role}</span>` : ''}</a></li>`;
    }).join('') || `<li><div class="ligne discret">${tr('Aucun membre trouvé.')}</div></li>`;
  }

  function vueCompte(r) {
    if (!isDir()) return { titre: tr('Membre'), html: `<div class="vide">${tr('Réservé aux dirigeants.')}</div>` };
    if (!S.comptes) { chargerComptes(false); return { titre: tr('Membre'), html: `<div class="vide">${tr('Chargement…')}</div>` }; }
    const c = S.comptes.find((x) => x.id === r.a);
    if (!c) return { titre: tr('Membre'), html: `<div class="vide">${tr('Compte introuvable.')}</div>` };
    const adh = adhDe(c.id);
    const a = (cat, f) => adh.some((x) => x.categorie === cat && x.fonction === f);
    const moi = c.id === S.me.id;
    const gereStatut = !moi && (isAdmin() || c.role === 'membre');
    const gereRole = !moi && isAdmin();
    const roles = rolesTexte(c.id);
    let h = `<section class="carte"><h3>${esc(nomComplet(c))}</h3><p>${esc(c.email)}${S.coord.get(c.id) ? `<br>${telLien(c.id)}` : ''}</p>
      ${c.demande ? `<blockquote>${esc(c.demande)}</blockquote>` : ''}<p class="discret">${tr('Inscrit le {d}', { d: esc(fDate.format(new Date(c.cree_le))) })}</p>
      <p class="roles-resume"><b>${tr('Rôles :')}</b> ${roles ? roles.split(' · ').map((x) => `<span class="tag">${esc(x)}</span>`).join(' ') : `<span class="discret">${tr("aucun pour l'instant")}</span>`}</p></section>
      <form class="carte" data-form="compte" data-id="${c.id}">
      <h3>${tr("Accès à l'appli")}</h3>
      <div class="deux"><label class="champ"><span>${tr('Statut du compte')}</span><select name="statut"${gereStatut ? '' : ' disabled'}>${opt('valide', tr('Validé'), c.statut)}${opt('en_attente', tr('En attente'), c.statut)}${opt('refuse', tr('Refusé'), c.statut)}</select></label>
      <label class="champ"><span>${tr('Dirigeant')}</span><select name="role"${gereRole ? '' : ' disabled'}>${opt('membre', tr('Non'), c.role)}${opt('dirigeant', tr('Oui'), c.role)}${opt('admin', tr('Oui, administrateur'), c.role)}</select></label></div>
      <p class="discret">${tr("Un dirigeant gère les comptes, les équipes et l'agenda de toutes les catégories et a la discussion Bureau ; il n'entre dans la discussion d'une catégorie que s'il en est membre. Un administrateur peut en plus nommer les dirigeants et lit les idées et problèmes.")}${isAdmin() ? '' : tr(' Seul un administrateur peut changer ce choix.')}</p>
      <label class="coche"><input type="checkbox" name="communication"${(S.profils.get(c.id) || {}).communication ? ' checked' : ''}> <span>${tr("Droit communication : accès à la discussion Communication, où l'on prépare les posts Facebook et Instagram et les affiches, et tous les matchs et classements du club à l'accueil.")}</span></label>
      <h3>${tr('Rôles dans les équipes')}</h3>
      <p class="discret">${tr("Cochez tout ce qui s'applique : une même personne peut être à la fois joueur, parent et coach, dans plusieurs catégories, et dirigeant en plus.")}</p>
      <div class="champ"><table class="grille"><thead><tr><th></th><th>${tr('Joueur')}</th><th>${tr('Parent')}</th><th>${tr('Coach')}</th></tr></thead><tbody>
      ${S.cats.map((cat) => `<tr><th>${esc(tr(cat.nom))}</th>${['joueur', 'parent', 'coach'].map((f) => (f === 'joueur' && petits(cat.id) && !a(cat.id, f) ? '<td></td>' : `<td><input type="checkbox" name="adh" value="${esc(`${cat.id}|${f}`)}"${a(cat.id, f) ? ' checked' : ''} aria-label="${esc(`${tr(cap(f))} ${tr(cat.nom)}`)}"></td>`)).join('')}</tr>`).join('')}
      </tbody></table></div>
      <p class="discret">${tr("Joueur : une fiche joueur est créée s'il n'en a pas. Parent : liez ensuite ses enfants ci-dessous.")}</p>
      <button class="btn plein">${tr('Enregistrer')}</button></form>`;
    const catsParent = adh.filter((x) => x.fonction === 'parent').map((x) => x.categorie);
    if (catsParent.length) {
      const liens = S.resp.filter((x) => x.user_id === c.id);
      const dispo = S.joueurs.filter((j) => catsParent.includes(j.categorie) && !liens.some((x) => x.joueur_id === j.id)).sort(byNomP);
      h += `<section class="carte"><h3>${tr('Ses enfants')}</h3><ul class="liste">${liens.map((x) => { const j = parId(S.joueurs, x.joueur_id); return j ? `<li><div class="ligne"><span class="nom">${esc(nomJoueur(j))} <span class="discret">${esc(catNom(j.categorie))}</span></span><button class="lien" data-act="delier" data-joueur="${j.id}" data-user="${c.id}">${tr('retirer')}</button></div></li>` : ''; }).join('') || `<li><div class="ligne discret">${tr('Aucun enfant lié.')}</div></li>`}</ul>
        <div class="ajout"><select aria-label="${tr('Enfant')}"><option value="">${tr('Choisir un joueur…')}</option>${dispo.map((j) => opt(j.id, `${nomJoueur(j)} (${catNom(j.categorie)})`, '')).join('')}</select>
        <button class="btn sec" data-act="lier-enfant" data-user="${c.id}">${tr('Lier')}</button></div>
        ${dispo.length ? '' : `<p class="discret">${tr("L'enfant n'est pas dans la liste ? Le coach doit d'abord l'ajouter dans Équipes.")}</p>`}</section>`;
    }
    return { titre: nomComplet(c), html: h };
  }

  /* ---------- Import du calendrier FFF ---------- */
  function vueImport() {
    if (!isDir()) return { titre: tr('Calendrier FFF'), html: `<div class="vide">${tr('Réservé aux dirigeants.')}</div>` };
    return {
      titre: tr('Calendrier FFF'),
      html: `<section class="carte"><h3>${tr('Mettre à jour le calendrier')}</h3>
        <p>${tr('Choisissez le fichier CSV du calendrier FFF, avec les colonnes :')}</p>
        <p class="cols">date;heure;equipe;type;terrain;adversaire;competition;lieu;arbitre_designe;buts_scsp;buts_adv;fff</p>
        <p class="discret">${tr('Les nouveaux matchs sont ajoutés. Les matchs connus sont mis à jour sans effacer ce que le club a saisi (rendez-vous, infos, adresse ou score déjà entrés).')}</p>
        <input type="file" accept=".csv,text/csv,text/plain" data-change="import-fichier" aria-label="${tr('Fichier CSV')}">
        <div id="import-apercu" class="apercu-import"></div></section>`,
    };
  }

  function lireCSV(texte) {
    const rows = [];
    let row = [];
    let cur = '';
    let guill = false;
    const s = texte.replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (guill) {
        if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i += 1; } else guill = false; } else cur += ch;
      } else if (ch === '"') guill = true;
      else if (ch === ';') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && s[i + 1] === '\n') i += 1;
        row.push(cur); rows.push(row); row = []; cur = '';
      } else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  }

  function categorieDeEquipe(e) {
    let c = null;
    if (/^seniors\s*f/i.test(e)) c = 'Seniors F';
    else if (/^seniors/i.test(e)) c = 'Seniors';
    else { const m = e.match(/^(U\d+F?)/i); if (m) c = m[1].toUpperCase(); }
    return S.cats.some((x) => x.id === c) ? c : null;
  }

  function preparerImport(texte) {
    const rows = lireCSV(texte);
    if (!rows.length) throw new Error(tr('Fichier vide.'));
    const tete = rows[0].map((x) => x.trim().toLowerCase());
    const col = (n) => tete.indexOf(n);
    for (const n of ['date', 'heure', 'equipe', 'type', 'terrain', 'adversaire']) if (col(n) < 0) throw new Error(tr("Colonne « {n} » absente : ce n'est pas le bon fichier.", { n }));
    const plan = { nouveaux: [], maj: [], inchanges: 0, erreurs: [] };
    rows.slice(1).forEach((r, i) => {
      const v = (n) => (col(n) >= 0 ? String(r[col(n)] || '').trim() : '');
      const jour = v('date');
      const equipe = v('equipe');
      const type = ['Match', 'Plateau', 'Tournoi', 'Événement'].includes(v('type')) ? v('type') : 'Match';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !equipe) { plan.erreurs.push(tr('Ligne {n} ignorée', { n: i + 2 })); return; }
      const fff = v('fff') || `${type === 'Match' ? 'match' : 'plateau'}:${jour}:${equipe}`;
      const domicile = /^dom/i.test(v('terrain'));
      const complet = {
        fff, type, categorie: categorieDeEquipe(equipe), equipe, adversaire: v('adversaire'), domicile,
        competition: v('competition'), jour, heure: /^\d{1,2}:\d{2}/.test(v('heure')) ? v('heure') : null, lieu: v('lieu'),
        arbitre_designe: /^oui$/i.test(v('arbitre_designe')),
      };
      const bp = v('buts_scsp');
      const bc = v('buts_adv');
      if (/^\d+$/.test(bp) && /^\d+$/.test(bc)) { complet.buts_pour = Number(bp); complet.buts_contre = Number(bc); }
      const existant = S.matchs.find((m) => m.fff === fff);
      if (!existant) { plan.nouveaux.push(complet); return; }
      const patch = {};
      const champ = (k, val) => { if (val !== '' && val != null && String(val) !== String(existant[k] == null ? '' : existant[k])) patch[k] = val; };
      champ('type', complet.type); champ('equipe', equipe); champ('adversaire', complet.adversaire); champ('competition', complet.competition);
      champ('jour', jour); champ('lieu', complet.lieu);
      if (complet.categorie) champ('categorie', complet.categorie);
      if (complet.heure && hhmm(complet.heure) !== hhmm(existant.heure)) patch.heure = complet.heure;
      if (domicile !== existant.domicile) patch.domicile = domicile;
      if (/^(oui|non)$/i.test(v('arbitre_designe')) && complet.arbitre_designe !== existant.arbitre_designe) patch.arbitre_designe = complet.arbitre_designe;
      if ('buts_pour' in complet) { champ('buts_pour', complet.buts_pour); champ('buts_contre', complet.buts_contre); }
      if ('lieu' in patch) patch.km = null;
      if (Object.keys(patch).length) plan.maj.push({ id: existant.id, nom: `${titreCourt(existant)} ${jourCourt(existant.jour)}`, patch });
      else plan.inchanges += 1;
    });
    return plan;
  }

  function apercuImport() {
    const p = S.importPlan;
    const box = document.getElementById('import-apercu');
    if (!box || !p) return;
    const libelles = { jour: 'date', heure: 'heure', lieu: 'lieu', buts_pour: 'score', buts_contre: 'score', arbitre_designe: 'arbitre', adversaire: 'adversaire', competition: 'compétition', domicile: 'terrain', type: 'type', categorie: 'catégorie', equipe: 'équipe' };
    const resume = anglais()
      ? `<b>${pluriel(p.nouveaux.length, 'new fixture')}</b>, <b>${pluriel(p.maj.length, 'update')}</b>, ${p.inchanges} unchanged`
      : `<b>${p.nouveaux.length} nouveau${p.nouveaux.length > 1 ? 'x' : ''} rendez-vous</b>, <b>${p.maj.length} mise${p.maj.length > 1 ? 's' : ''} à jour</b>, ${p.inchanges} inchangé${p.inchanges > 1 ? 's' : ''}`;
    box.innerHTML = `<p>${resume}.</p>
      ${p.maj.length ? `<ul>${p.maj.slice(0, 30).map((x) => `<li>${esc(x.nom)} : ${esc([...new Set(Object.keys(x.patch).map((k) => tr(libelles[k] || k)))].join(', '))}</li>`).join('')}</ul>` : ''}
      ${p.erreurs.length ? `<p class="discret">${esc(p.erreurs.join(' · '))}</p>` : ''}
      ${p.nouveaux.length || p.maj.length ? `<button class="btn plein" data-act="import-go">${tr('Importer')}</button>` : `<p class="discret">${tr('Rien à changer : le calendrier est déjà à jour.')}</p>`}`;
  }

  /* ---------- Profil ---------- */
  // Carte « Mode membre » du profil, pour les dirigeants et administrateurs (pas de rappel sur l'accueil : Vince, 24/12).
  function cartePause() {
    const admin = S.me.role === 'admin';
    if (enPause()) {
      const texte = tr(admin ? "Vos droits d'administrateur sont en pause : vous voyez l'appli comme un membre, sans le Bureau ni la gestion du club. Vous seul pouvez les reprendre, ici, quand vous voulez."
        : "Vos droits de dirigeant sont en pause : vous voyez l'appli comme un membre, sans le Bureau ni la gestion du club. Vous seul pouvez les reprendre, ici, quand vous voulez.");
      return `<section class="carte info pause-droits"><h3>${tr('Mode membre activé')}</h3><p>${texte}</p>
        <button type="button" class="btn" data-act="pause-droits" data-actif="0">${tr('Reprendre mes droits')}</button></section>`;
    }
    return `<section class="carte pause-droits"><h3>${tr('Mode membre')}</h3>
      <p class="discret">${tr(admin ? "Mettez vos droits d'administrateur en pause pour utiliser l'appli comme un simple membre (joueur, parent ou coach). Vous les reprenez ici quand vous voulez."
        : "Mettez vos droits de dirigeant en pause pour utiliser l'appli comme un simple membre (joueur, parent ou coach). Vous les reprenez ici quand vous voulez.")}</p>
      <button type="button" class="btn sec" data-act="pause-droits" data-actif="1">${tr('Passer en mode membre')}</button></section>`;
  }

  function vueProfil() {
    const u = S.session.user;
    const tel = S.coord.get(S.me.id) || '';
    let h = `<section class="carte"><h3>${esc(nomComplet(S.me))}</h3><p>${esc(u.email)}${tel ? `<br>${esc(tel)}` : ''}</p><p class="discret">${esc(rolesTexte(S.me.id) || tr('Pas encore rattaché à une catégorie.'))}</p></section>
      ${roleDir() ? cartePause() : ''}
      ${carteNotifs()}
      <section class="carte"><h3>${tr('Langue')}</h3><div class="segment langue"><button type="button" class="${anglais() ? '' : 'on'}" data-act="langue" data-langue="fr" lang="fr">Français</button><button type="button" class="${anglais() ? 'on' : ''}" data-act="langue" data-langue="en" lang="en">English</button></div>
      <p class="discret petit-aide">${tr('Change les textes de l\'appli sur ce téléphone. Les messages des membres et les infos de la FFF restent en français.')}</p></section>
      <form class="carte" data-form="profil"><h3>${tr('Mes coordonnées')}</h3><div class="deux"><label class="champ"><span>${tr('Prénom')}</span><input name="prenom" required maxlength="60" value="${esc(S.me.prenom)}" autocomplete="given-name"></label>
      <label class="champ"><span>${tr('Nom')}</span><input name="nom" maxlength="60" value="${esc(S.me.nom)}" autocomplete="family-name"></label></div>
      <label class="champ"><span>${tr('Email')}</span><input type="email" value="${esc(u.email)}" disabled aria-describedby="aide-email"></label>
      <p class="discret petit-aide" id="aide-email">${tr("L'email sert à se connecter. Pour le changer, demandez à un dirigeant.")}</p>
      <label class="champ"><span>${tr('Téléphone (facultatif)')}</span><input type="tel" name="telephone" maxlength="25" inputmode="tel" autocomplete="tel" placeholder="06 12 34 56 78" value="${esc(tel)}" aria-describedby="aide-tel"></label>
      <p class="discret petit-aide" id="aide-tel">${tr('Visible des dirigeants et des coachs de vos catégories. Si vous êtes coach, les joueurs et les parents de vos équipes le voient aussi.')}</p>
      <button class="btn sec">${tr('Enregistrer')}</button></form>`;
    const nAnn = annoncesEnCours().length;
    if (nAnn) {
      h += `<a class="carte retours-lien" href="#/annonces"><span class="ri ri-annonce">${IC.annonce}</span><span class="nom"><b>${tr('Annonces')}</b><small>${tr('Infos importantes et nouveautés de l\'appli ({n})', { n: nAnn })}</small></span></a>`;
    }
    const autonome = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (!autonome) {
      h += `<section class="carte"><h3>${tr("Installer l'appli")}</h3>
        <p>${tr("<b>iPhone</b> : dans Safari, touchez Partager puis « Sur l'écran d'accueil ».")}</p>
        <p>${tr("<b>Android</b> : dans Chrome, menu ⋮ puis « Installer l'application ».")}</p>
        ${S.installPrompt ? `<button class="btn" data-act="installer">${tr('Installer maintenant')}</button>` : ''}</section>`;
    }
    h += `<form class="carte" data-form="mdp"><h3>${tr('Changer de mot de passe')}</h3>
      <label class="champ"><span>${tr('Nouveau mot de passe (8 caractères minimum)')}</span><input type="password" name="mdp" minlength="8" required autocomplete="new-password"></label>
      <button class="btn sec">${tr('Changer')}</button></form>
      <section class="carte"><h3>${tr('Mes données')}</h3>
      <p class="discret">${tr("Vos nom, prénom et email sont visibles des dirigeants ; votre nom est visible des membres du club. Votre téléphone, si vous le donnez, est visible des dirigeants et des coachs de vos catégories (et des membres de vos équipes si vous êtes coach). Les discussions d'une catégorie ou d'un groupe ne sont lues que par leurs membres, et une discussion privée seulement par vous deux (pas même par les administrateurs). Si vous activez les notifications, l'adresse technique de ce téléphone est gardée pour vous les envoyer ; elle est effacée quand vous les coupez ou vous déconnectez. La photo de votre permis et vos tickets d'essence, si vous les envoyez, ne sont vus que par vous et les dirigeants ; ils sont effacés avec votre compte. Les données sont hébergées en Europe (Supabase, Paris) et ne sont jamais revendues.")}</p>
      <div class="boutons"><button class="btn sec" data-act="deconnexion">${tr('Se déconnecter')}</button><button class="btn danger" data-act="suppr-compte">${tr('Supprimer mon compte')}</button></div></section>
      <p class="version">${tr('Appli SCSP')} v${VERSION} · Ensemble, tout devient possible</p>`;
    return { titre: tr('Mon profil'), html: h, apres: () => { majEtatNotifs(); } };
  }

  /* ---------- Notifications sur le téléphone (Vince, 26/12) ----------
     Après chaque message, l'appli demande à la fonction Supabase « notifier » de l'annoncer : la base décide qui prévenir
     (mentions @, privés, discussions du club et groupes que la personne lit et n'a pas coupés). Chaque téléphone s'abonne
     depuis « Mon profil » (norme Web Push : sur iPhone, l'appli doit être installée sur l'écran d'accueil, iOS 16.4 ou plus). */
  function annoncer(m) {
    if (CFG.demo || !sb || !m || !m.id) return;
    sb.functions.invoke('notifier', { body: { message: m.id } }).catch(() => {});
  }
  const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const estIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const appliInstallee = () => window.matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
  const deB64u = (t) => {
    const b = t.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), (c) => c.charCodeAt(0));
  };
  async function abonnementActuel() {
    if (!pushPossible()) return null;
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
  }
  async function enregistrerAbonnement(abo) {
    const j = abo.toJSON();
    try {
      await q(sb.rpc('enregistrer_abonnement', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_langue: LANGUE }));
    } catch (e) {
      if (String(e && e.code) === '23514') throw new Error(tr("Ce navigateur utilise un service de notifications que l'appli ne connaît pas. Essayez avec Chrome, Safari ou Firefox."));
      throw e;
    }
  }
  async function couperNotifs() {
    const abo = await abonnementActuel();
    if (!abo) return;
    await sb.from('push_abonnements').delete().eq('endpoint', abo.endpoint);
    await abo.unsubscribe();
  }
  // État de ce téléphone : aperçu, à installer d'abord (iPhone), impossible, bloqué, pas activé, activé.
  async function etatNotifs() {
    if (CFG.demo) return 'apercu';
    if (!pushPossible()) return estIOS() && !appliInstallee() ? 'installer' : 'impossible';
    if (Notification.permission === 'denied') return 'bloque';
    try {
      const abo = await abonnementActuel();
      if (!abo || Notification.permission !== 'granted') return 'off';
      // Le téléphone est abonné : on vérifie que la base le connaît encore (sinon on le lui redonne).
      const ici = await q(sb.from('push_abonnements').select('endpoint').eq('endpoint', abo.endpoint));
      if (!ici.length) await enregistrerAbonnement(abo);
      return 'on';
    } catch (e) { return 'off'; }
  }
  function etatNotifsHtml() {
    switch (S.notifEtat) {
      case 'apercu': return `<p class="discret">${tr("Dans l'aperçu, les notifications ne s'activent pas : elles se testent sur le téléphone, avec l'appli installée.")}</p>`;
      case 'installer': return `<p>${tr("Sur iPhone, installez d'abord l'appli : dans Safari, touchez Partager puis « Sur l'écran d'accueil ». Ouvrez-la ensuite depuis son icône et revenez ici.")}</p>`;
      case 'impossible': return `<p>${tr("Ce navigateur ne peut pas recevoir de notifications. Installez l'appli sur votre téléphone (sur iPhone : iOS 16.4 ou plus récent).")}</p>`;
      case 'bloque': return `<p>${tr("Les notifications sont bloquées pour l'appli sur ce téléphone. Autorisez-les dans les réglages du téléphone, puis revenez ici.")}</p>`;
      case 'off': return `<p>${tr('Pas encore activées sur ce téléphone.')}</p><button class="btn" data-act="notifs-activer">${tr('Activer sur ce téléphone')}</button>`;
      case 'on': return `<p class="ok-notifs">✓ ${tr('Activées sur ce téléphone.')}</p>
        <div class="boutons"><button class="btn sec" data-act="notifs-essai">${tr('Envoyer un essai')}</button><button class="btn sec" data-act="notifs-couper">${tr('Couper sur ce téléphone')}</button></div>`;
      default: return `<p class="discret">${tr('Chargement…')}</p>`;
    }
  }
  async function majEtatNotifs() {
    S.notifEtat = await etatNotifs();
    const box = document.getElementById('notif-etat');
    if (box) box.innerHTML = etatNotifsHtml();
  }
  function carteNotifs() {
    const r = S.notifReg;
    const liste = [...fils(), ...filsGroupes()];
    return `<section class="carte" id="carte-notifs"><h3>${tr('Notifications')}</h3>
      <div id="notif-etat">${etatNotifsHtml()}</div>
      <h4 class="sous-titre">${tr('Me prévenir')}</h4>
      <label class="coche"><input type="checkbox" data-change="notif-reglage" data-cle="mentions"${r.mentions ? ' checked' : ''}><span>${tr('Quand on me mentionne avec @')}</span></label>
      <label class="coche"><input type="checkbox" data-change="notif-reglage" data-cle="prives"${r.prives ? ' checked' : ''}><span>${tr('Des messages privés')}</span></label>
      <p class="discret petit-aide">${tr('Des nouveaux messages de ces discussions (décochez celles qui ne doivent pas vous prévenir ; un @ vous prévient quand même) :')}</p>
      <div class="choix-fils">${liste.map((f) => `<label class="coche"><input type="checkbox" data-change="notif-fil" value="${esc(f)}"${r.coupes.includes(f) ? '' : ' checked'}><span>${esc(filNom(f))}</span></label>`).join('')}</div>
      </section>`;
  }
  async function sauverReglagesNotifs(changement) {
    const avant = S.notifReg;
    S.notifReg = { ...avant, ...changement };
    try {
      await q(sb.from('notif_reglages').upsert({ user_id: S.me.id, ...S.notifReg, maj_le: new Date().toISOString() }, { onConflict: 'user_id' }));
      toast('Réglage enregistré');
    } catch (e) {
      S.notifReg = avant;
      toast(errMsg(e), 'err');
      rendu();
    }
  }
  // Changement de langue : les notifications de ce téléphone suivent.
  async function langueNotifs() {
    try { const abo = await abonnementActuel(); if (abo && valide()) await enregistrerAbonnement(abo); } catch (e) { /* plus tard */ }
  }

  /* ================= Actions ================= */
  async function lier(joueurId, userId) {
    const j = parId(S.joueurs, joueurId);
    await q(sb.from('responsables').upsert({ joueur_id: joueurId, user_id: userId }, { onConflict: 'joueur_id,user_id', ignoreDuplicates: true }));
    if (j) await q(sb.from('adhesions').upsert({ user_id: userId, categorie: j.categorie, fonction: 'parent' }, { onConflict: 'user_id,categorie,fonction', ignoreDuplicates: true }));
    await reload('resp', 'adh');
  }

  // Enregistre la liste des postes d'un match (null : postes par défaut) et redessine la fiche.
  function sauverPostes(el, m, liste) {
    run(el, async () => {
      const row = await q(sb.from('matchs').update({ postes: liste, maj_le: new Date().toISOString() }).eq('id', m.id).select('*,postes_requis').single());
      S.matchs = S.matchs.map((x) => (x.id === row.id ? row : x));
      rendu();
    });
  }

  const ACT = {
    theme: () => { const t = themeActuel() === 'clair' ? 'sombre' : 'clair'; stock.set(CLE_THEME, t); appliquerTheme(t); },
    // Français ou anglais : l'écran est redessiné tout de suite, sans recharger la page.
    langue: (el) => {
      LANGUE = el.dataset.langue === 'en' ? 'en' : 'fr';
      stock.set(CLE_LANGUE, LANGUE);
      if (!CFG.demo) langueNotifs();
      majFormats();
      if (valide() && document.getElementById('vue')) { coquille(); rendu(); } else if (S.me && !valide()) afficherAttente(); else if (sb) afficherAuth(); else root.innerHTML = ecranConfig();
      toast(anglais() ? 'App now in English' : 'Appli en français');
    },
    retour: (el) => { if (S.nav > 0 && history.length > 1) history.back(); else location.hash = el.dataset.href || '#/accueil'; },
    recharger: () => location.reload(),
    'pm-aller': (el) => {
      const piste = el.closest('.pm-carrousel')?.querySelector('.pm-piste');
      const i = Number(el.dataset.i) || 0;
      if (!piste || !piste.children[i]) return;
      piste.scrollTo({ left: piste.children[i].offsetLeft - piste.children[0].offsetLeft, behavior: 'smooth' });
    },
    'auth-mode': (el) => { S.authMode = el.dataset.mode; afficherAuth(); },
    'mention-ouvrir': () => {
      const ta = document.querySelector('.saisie textarea');
      if (!ta) return;
      const i = ta.selectionStart ?? ta.value.length;
      const avant = ta.value.slice(0, i);
      const ajout = !avant || /\s$/.test(avant) ? '@' : ' @';
      ta.value = avant + ajout + ta.value.slice(ta.selectionEnd ?? i);
      ta.focus();
      ta.setSelectionRange(i + ajout.length, i + ajout.length);
      hauteurAuto(ta);
      majMentions(ta);
    },
    'mention-choisir': (el) => {
      const ta = document.querySelector('.saisie textarea');
      const p = S.profils.get(el.dataset.id);
      if (!ta || !p) return;
      const r = requeteMention(ta);
      const debut = r ? r.debut : ta.selectionStart;
      const fin = r ? r.debut + 1 + r.q.length : ta.selectionEnd;
      const nom = `@${nomComplet(p)} `;
      ta.value = ta.value.slice(0, debut) + nom + ta.value.slice(fin).replace(/^ /, '');
      const pos = debut + nom.length;
      ta.focus();
      ta.setSelectionRange(pos, pos);
      hauteurAuto(ta);
      majMentions(null);
    },
    // En se déconnectant, ce téléphone ne reçoit plus les notifications de ce compte.
    deconnexion: (el) => run(el, async () => { try { await couperNotifs(); } catch (e) { /* hors ligne */ } await sb.auth.signOut(); arreter(); location.hash = ''; afficherAuth(); }),
    // Le tout premier geste doit être la demande d'autorisation (exigé par l'iPhone) : rien n'est attendu avant.
    'notifs-activer': (el) => run(el, async () => {
      const permis = await Notification.requestPermission();
      if (permis !== 'granted') { await majEtatNotifs(); throw new Error(tr('Notifications refusées sur ce téléphone.')); }
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('sw.js'));
      await navigator.serviceWorker.ready;
      const { data, error } = await sb.functions.invoke('notifier', { body: { cle: true } });
      if (error || !data || !data.cle) throw new Error(tr('Le service de notifications ne répond pas. Réessayez plus tard.'));
      const cle = deB64u(data.cle);
      let abo = await reg.pushManager.getSubscription();
      const ancienne = abo && abo.options && abo.options.applicationServerKey ? new Uint8Array(abo.options.applicationServerKey) : null;
      if (abo && (!ancienne || ancienne.join() !== cle.join())) { await abo.unsubscribe(); abo = null; }
      if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
      await enregistrerAbonnement(abo);
      toast('Notifications activées');
      await majEtatNotifs();
    }),
    'notifs-essai': (el) => run(el, async () => {
      const abo = await abonnementActuel();
      if (!abo) { await majEtatNotifs(); return; }
      const id = await q(sb.rpc('demander_essai', { p_endpoint: abo.endpoint }));
      const { data, error } = await sb.functions.invoke('notifier', { body: { essai: id } });
      if (error || !data || !data.envoyes) throw new Error(tr("L'essai n'est pas parti. Coupez puis réactivez les notifications sur ce téléphone."));
      toast('Essai envoyé : la notification arrive dans quelques secondes');
    }),
    'notifs-couper': (el) => run(el, async () => { await couperNotifs(); toast('Notifications coupées sur ce téléphone'); await majEtatNotifs(); }),
    'verifier-statut': (el) => run(el, () => verifierStatut(true)),
    actualiser: (el) => run(el, async () => { S.comptes = null; await actualiser(true); toast('À jour'); }),
    'cal-mode': (el) => { S.cal.mode = el.dataset.mode; rendu(); },
    'cal-type': (el) => {
      S.cal.type = el.dataset.type;
      const f = S.cal.filtre;
      if (S.cal.type === 'entr' && f && !['mes', 'tout'].includes(f) && !f.startsWith('cat:')) {
        const m = S.matchs.find((x) => x.equipe === f);
        S.cal.filtre = m && m.categorie ? `cat:${m.categorie}` : 'tout';
      }
      rendu();
    },
    presence: (el) => run(el, async () => {
      const eid = el.dataset.entr;
      const jid = el.dataset.joueur;
      const deja = presDe(eid, jid);
      if (deja && deja.reponse === el.dataset.rep) {
        await q(sb.from('presences').delete().eq('entrainement_id', eid).eq('joueur_id', jid));
        S.pres = S.pres.filter((p) => !(p.entrainement_id === eid && p.joueur_id === jid));
        toast('Réponse retirée');
      } else {
        const row = await q(sb.from('presences').upsert({ entrainement_id: eid, joueur_id: jid, reponse: el.dataset.rep }, { onConflict: 'entrainement_id,joueur_id' })
          .select('entrainement_id,joueur_id,reponse,repondu_par,repondu_le').single());
        S.pres = S.pres.filter((p) => !(p.entrainement_id === eid && p.joueur_id === jid)).concat(row);
        toast(row.reponse === 'present' ? 'Présence notée' : 'Absence notée');
      }
      rendu();
    }),
    'annuler-seance': (el) => {
      const e = parId(S.entr, el.dataset.id);
      if (!e) return;
      const annule = !e.annule;
      const quand = `${jourAbsoluFr(e.jour).toLowerCase()} à ${hmFr(e.heure)}`;
      const poste = peutEcrire(e.categorie);
      const avis = poste ? tr(' Un message sera posté dans la discussion {c}.', { c: catNom(e.categorie) }) : '';
      const quandEcran = tr('{j} à {h}', { j: anglais() ? jourAbsolu(e.jour) : jourAbsolu(e.jour).toLowerCase(), h: hm(e.heure) });
      if (!demander(annule ? tr("Annuler l'entraînement {c} du {q} ?", { c: catNom(e.categorie), q: quandEcran }) + avis : tr('Rétablir cette séance ?') + avis)) return;
      run(el, async () => {
        await q(sb.from('entrainements').update({ annule, maj_le: new Date().toISOString() }).eq('id', e.id).select('id').single());
        const texte = annule ? `❌ Entraînement ${catNomFr(e.categorie)} du ${quand} annulé.` : `✅ L'entraînement ${catNomFr(e.categorie)} du ${quand} a bien lieu.`;
        if (poste) {
          const msg = await q(sb.from('messages').insert({ fil: e.categorie, texte }).select('id,fil,user_id,texte,cree_le').single());
          ajouterMessage(msg, false);
          annoncer(msg);
        }
        await reload('entr');
        toast(annule ? 'Séance annulée' : 'Séance rétablie');
        rendu();
      });
    },
    'suppr-seance': (el) => {
      const e = parId(S.entr, el.dataset.id);
      if (!e) return;
      const suite = el.dataset.portee === 'suite' && e.serie;
      if (!demander(suite ? 'Supprimer cette séance et toutes les suivantes de la série ?' : 'Supprimer cette séance ?')) return;
      run(el, async () => {
        if (suite) await q(sb.from('entrainements').delete().eq('serie', e.serie).gte('jour', e.jour));
        else await q(sb.from('entrainements').delete().eq('id', e.id));
        await reload('entr');
        toast(suite ? 'Séances supprimées' : 'Séance supprimée');
        location.hash = '#/calendrier';
      });
    },
    'retours-vue': (el) => { S.retoursVue = el.dataset.vue; rendu(); },
    'annonce-ok': () => fermerAnnonces(),
    'annonce-apercu': (el) => { const a = S.annonces.find((x) => String(x.id) === el.dataset.id); if (a) montrerAnnonces([a]); },
    'annonce-active': (el) => run(el, async () => {
      const active = el.dataset.val === '1';
      await q(sb.from('annonces').update({ active }).eq('id', el.dataset.id).select('id').single());
      await reload('annonces');
      toast(active ? 'Annonce remise en ligne' : 'Annonce arrêtée');
      rendu();
    }),
    'annonce-suppr': (el) => run(el, async () => {
      if (!demander('Supprimer cette annonce ?')) return;
      await q(sb.from('annonces').delete().eq('id', el.dataset.id));
      await reload('annonces');
      toast('Supprimé');
      rendu();
    }),
    // Groupes de discussion (administrateurs).
    'groupe-suppr': (el) => run(el, async () => {
      const g = S.groupes.find((x) => String(x.id) === el.dataset.id);
      if (!g || !demander(tr('Supprimer le groupe « {g} » et toute sa discussion ?', { g: g.nom }))) return;
      await q(sb.from('groupes').delete().eq('id', g.id));
      await reload('groupes');
      toast('Groupe supprimé');
      if (route().nom === 'gestion-groupes') rendu(); else location.hash = '#/discussions/groupes';
    }),
    'groupe-cocher': (el) => {
      const val = el.dataset.val === '1';
      document.querySelectorAll('#choix-membres li:not([hidden]) input[name="membre"]').forEach((c) => { c.checked = val; });
      majCompteGroupe();
    },
    // Supprimer une discussion privée de ma liste (l'autre personne garde la sienne).
    'effacer-prive': (el) => run(el, async () => {
      const fil = el.dataset.fil;
      const ids = [...(S.msgs[fil] || []), S.last[fil]].filter(Boolean).map((m) => m.id);
      if (!demander(tr('Supprimer la discussion avec {p} ? Elle disparaît de vos discussions ; {p} garde la sienne. Si un nouveau message arrive, elle reviendra avec seulement la suite.', { p: nomDe(autreDuPrive(fil)) }))) return;
      if (ids.length) {
        const jusqu_a = Math.max(...ids);
        await q(sb.from('effacements').upsert({ fil, jusqu_a }, { onConflict: 'user_id,fil' }));
        S.eff[fil] = jusqu_a;
      }
      delete S.msgs[fil];
      delete S.last[fil];
      delete S.galerie[fil];
      S.unread[fil] = 0;
      majPastilles();
      toast('Discussion supprimée');
      location.hash = '#/discussions/prives';
    }),
    // Quitter un groupe : il disparaît de mes discussions (un administrateur peut m'y remettre).
    'quitter-groupe': (el) => run(el, async () => {
      const g = S.groupes.find((x) => String(x.id) === el.dataset.id);
      if (!g || !demander(tr('Quitter le groupe « {g} » ? Il disparaît de vos discussions ; un administrateur pourra vous y remettre.', { g: g.nom }))) return;
      await q(sb.from('groupe_membres').delete().eq('groupe_id', g.id).eq('user_id', S.me.id));
      await reload('groupes');
      S.unread[filGroupe(g.id)] = 0;
      majPastilles();
      toast('Vous avez quitté le groupe');
      location.hash = '#/discussions/groupes';
    }),
    // Messages privés : bloquer ou débloquer quelqu'un.
    bloquer: (el) => run(el, async () => {
      if (!demander(tr('Bloquer {p} ? Vous ne pourrez plus vous écrire en privé tant que vous ne la débloquez pas. Cette personne n\'est pas prévenue.', { p: nomDe(el.dataset.id) }))) return;
      await q(sb.from('blocages').insert({ bloque: el.dataset.id }));
      await reload('bloques');
      toast('Personne bloquée');
      rendu();
    }),
    debloquer: (el) => run(el, async () => {
      await q(sb.from('blocages').delete().eq('bloque', el.dataset.id));
      await reload('bloques');
      toast('Personne débloquée');
      rendu();
    }),
    'retour-traite': (el) => run(el, async () => {
      const traite = el.dataset.val === '1';
      await q(sb.from('retours').update({ traite }).eq('id', el.dataset.id));
      const x = (S.retours || []).find((y) => String(y.id) === el.dataset.id);
      if (x) x.traite = traite;
      toast(traite ? 'Marqué comme traité' : 'Remis à traiter');
      rendu();
    }),
    'retour-suppr': (el) => run(el, async () => {
      if (!demander('Supprimer ce message ?')) return;
      await q(sb.from('retours').delete().eq('id', el.dataset.id));
      S.retours = (S.retours || []).filter((y) => String(y.id) !== el.dataset.id);
      toast('Supprimé');
      rendu();
    }),
    veille: (el) => run(el, async () => {
      const veille = el.dataset.val === '1';
      await q(sb.from('categories').update({ en_veille: veille }).eq('id', el.dataset.cat).select('id').single());
      await reload('cats');
      toast(tr(veille ? '{c} mise en veille' : '{c} réactivée', { c: catNom(el.dataset.cat) }));
      rendu();
    }),
    inscrire: (el) => run(el, async () => {
      const b = await q(sb.from('benevolat').insert({ match_id: el.dataset.match, poste: el.dataset.poste }).select('id,match_id,poste,user_id').single());
      S.benev = S.benev.filter((x) => x.id !== b.id).concat(b);
      toast('Merci ! Vous êtes inscrit.');
      rendu();
    }),
    // Minibus
    'mb-changer': (el) => { S.mbEdit = el.dataset.cle || null; rendu(); },
    'mb-conduire': (el) => run(el, async () => {
      const c = await q(sb.from('minibus_conducteurs').insert({ jour: el.dataset.jour, minibus: el.dataset.bus }).select('jour,minibus,user_id').single());
      S.mbCond = S.mbCond.filter((x) => !(x.jour === c.jour && x.minibus === c.minibus)).concat(c);
      toast(tr('Merci ! Vous conduisez {b}.', { b: nomBus(c.minibus) }));
      rendu();
    }),
    'mb-conduire-autre': (el) => {
      const sel = el.parentElement.querySelector('select');
      if (!sel.value) { toast('Choisissez une personne', 'err'); return; }
      run(el, async () => {
        const c = await q(sb.from('minibus_conducteurs').insert({ jour: el.dataset.jour, minibus: el.dataset.bus, user_id: sel.value }).select('jour,minibus,user_id').single());
        S.mbCond = S.mbCond.filter((x) => !(x.jour === c.jour && x.minibus === c.minibus)).concat(c);
        toast('Conducteur inscrit');
        rendu();
      });
    },
    'mb-retirer': (el) => {
      if (!demander('Retirer ce conducteur ?')) return;
      run(el, async () => {
        await q(sb.from('minibus_conducteurs').delete().eq('jour', el.dataset.jour).eq('minibus', el.dataset.bus));
        S.mbCond = S.mbCond.filter((x) => !(x.jour === el.dataset.jour && x.minibus === el.dataset.bus));
        rendu();
      });
    },
    'voir-doc': (el) => run(el, () => voirDocument(el.dataset.chemin, el.dataset.titre)),
    'doc-fermer': () => fermerDocument(),
    'permis-suppr': (el) => {
      const p = monPermis();
      if (!p || !demander("Supprimer la photo de votre permis ? Vous ne pourrez plus conduire les minibus tant qu'un dirigeant n'aura pas vérifié une nouvelle photo.")) return;
      run(el, async () => {
        await q(sb.from('permis').delete().eq('user_id', S.me.id));
        try { await q(sb.storage.from('documents').remove([p.fichier])); } catch (e) { /* déjà effacée */ }
        S.permis = S.permis.filter((x) => x.user_id !== S.me.id);
        toast('Photo du permis supprimée');
        rendu();
      });
    },
    'permis-verifier': (el) => run(el, async () => {
      await q(sb.from('permis').update({ verifie: !!el.dataset.val }).eq('user_id', el.dataset.id).select('user_id').single());
      await reload('mbDocs');
      toast(el.dataset.val ? 'Permis vérifié' : 'Vérification retirée');
      rendu();
    }),
    'frais-form': (el) => { S.fraisForm = !!el.dataset.val; rendu(); },
    'frais-suppr': (el) => {
      const f = S.frais.find((x) => x.id === el.dataset.id);
      if (!f || !demander('Annuler cette demande de remboursement ?')) return;
      run(el, async () => {
        await q(sb.from('frais').delete().eq('id', f.id));
        try { await q(sb.storage.from('documents').remove([f.fichier])); } catch (e) { /* déjà effacé */ }
        S.frais = S.frais.filter((x) => x.id !== f.id);
        toast('Demande annulée');
        rendu();
      });
    },
    'postes-modifier': (el) => { S.postesEdit = el.dataset.id; rendu(); },
    'postes-fini': () => { S.postesEdit = null; rendu(); },
    'poste-places': (el) => {
      const m = parId(S.matchs, el.dataset.id);
      if (!m) return;
      const liste = postesDe(m);
      const x = liste[Number(el.dataset.i)];
      if (!x) return;
      x.places = Math.min(MAX_PLACES, Math.max(1, x.places + Number(el.dataset.pas)));
      sauverPostes(el, m, liste);
    },
    'poste-retirer': (el) => {
      const m = parId(S.matchs, el.dataset.id);
      if (!m) return;
      const liste = postesDe(m);
      const x = liste[Number(el.dataset.i)];
      if (!x) return;
      if (S.benev.some((b) => b.match_id === m.id && b.poste === x.poste)
        && !demander('Des bénévoles sont inscrits à ce poste. Le retirer quand même ? Leurs noms resteront affichés à part.')) return;
      sauverPostes(el, m, liste.filter((y) => y !== x));
    },
    'postes-defaut': (el) => {
      const m = parId(S.matchs, el.dataset.id);
      if (m) sauverPostes(el, m, null);
    },
    'inscrire-autre': (el) => {
      const sel = el.parentElement.querySelector('select');
      if (!sel.value) { toast('Choisissez une personne', 'err'); return; }
      run(el, async () => {
        const b = await q(sb.from('benevolat').insert({ match_id: el.dataset.match, poste: el.dataset.poste, user_id: sel.value }).select('id,match_id,poste,user_id').single());
        S.benev = S.benev.filter((x) => x.id !== b.id).concat(b);
        toast('Inscription ajoutée');
        rendu();
      });
    },
    desinscrire: (el) => {
      if (!demander('Retirer cette inscription ?')) return;
      run(el, async () => {
        await q(sb.from('benevolat').delete().eq('id', el.dataset.id));
        S.benev = S.benev.filter((b) => b.id !== el.dataset.id);
        rendu();
      });
    },
    repondre: (el) => run(el, async () => {
      const row = await q(sb.from('convocations').update({ reponse: el.dataset.rep }).eq('match_id', el.dataset.match).eq('joueur_id', el.dataset.joueur)
        .select('match_id,joueur_id,reponse,repondu_par,repondu_le').single());
      S.conv = S.conv.filter((c) => !(c.match_id === row.match_id && c.joueur_id === row.joueur_id)).concat(row);
      toast(row.reponse === 'present' ? 'Présence confirmée' : 'Absence notée');
      rendu();
    }),
    'copier-conv': (el) => { const m = parId(S.matchs, el.dataset.id); if (m) copier(texteConvocation(m)); },
    cocher: (el) => el.closest('form').querySelectorAll('input[name=j]').forEach((i) => { i.checked = !!el.dataset.val; }),
    'suppr-match': (el) => {
      if (!demander('Supprimer ce rendez-vous ? Les convocations et les inscriptions de bénévoles seront aussi supprimées.')) return;
      run(el, async () => {
        await q(sb.from('matchs').delete().eq('id', el.dataset.id));
        await reload('matchs', 'conv', 'benev');
        toast('Supprimé');
        location.hash = '#/calendrier';
      });
    },
    'plus-anciens': (el) => chargerAnciens(el.dataset.fil, el),
    bulle: (el) => el.classList.toggle('sel'),
    'suppr-msg': (el) => {
      const id = Number(el.dataset.id);
      const m = messageParId(id);
      if (!demander(m && m.photo ? 'Supprimer ce message et sa photo ?' : 'Supprimer ce message ?')) return;
      run(el, async () => {
        // La photo d'abord : une fois le message supprimé, le stockage ne la rattache plus à la discussion.
        if (m && m.photo) { try { await q(sb.storage.from('photos').remove([m.photo])); } catch (e) { /* le message part quand même */ } }
        await q(sb.from('messages').delete().eq('id', id));
        retirerMessage(id);
        if (visio) fermerPhoto();
      });
    },
    'voir-photo': (el) => ouvrirPhoto(el.dataset.photo),
    'visio-fermer': () => fermerPhoto(),
    'visio-fond': (el, e) => { if (e.target === el) fermerPhoto(); },
    'visio-prec': () => photoVoisine(-1),
    'visio-suiv': () => photoVoisine(1),
    'visio-dl': (el) => run(el, async () => {
      const chemin = visio && visio.liste[visio.i];
      if (!chemin) return;
      const nom = `scsp-${chemin.split('/').pop().slice(0, 8)}.jpg`;
      const d = await q(sb.storage.from('photos').createSignedUrl(chemin, 300, { download: nom }));
      const a = document.createElement('a');
      a.href = d.signedUrl;
      a.download = nom;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }),
    'retirer-photo': (el) => {
      S.envoi.liste.splice(Number(el.dataset.i), 1);
      majAEnvoyer();
    },
    'galerie-plus': (el) => chargerGalerie(el.dataset.fil, el),
    valider: (el) => run(el, async () => {
      await q(sb.rpc('gerer_compte', { cible: el.dataset.id, nouveau_statut: 'valide', nouveau_role: null }));
      await Promise.all([chargerComptes(true), reload('profils')]);
      toast('Compte validé : choisissez ses catégories');
      location.hash = `#/compte/${el.dataset.id}`;
    }),
    refuser: (el) => {
      if (!demander('Refuser ce compte ? La personne ne verra rien du club.')) return;
      run(el, async () => {
        await q(sb.rpc('gerer_compte', { cible: el.dataset.id, nouveau_statut: 'refuse', nouveau_role: null }));
        await chargerComptes(true);
        rendu();
      });
    },
    'lier-parent': (el) => {
      const sel = el.parentElement.querySelector('select');
      if (!sel.value) { toast('Choisissez un compte', 'err'); return; }
      run(el, async () => { await lier(el.dataset.joueur, sel.value); toast('Parent lié'); rendu(); });
    },
    'lier-enfant': (el) => {
      const sel = el.parentElement.querySelector('select');
      if (!sel.value) { toast('Choisissez un joueur', 'err'); return; }
      run(el, async () => { await lier(sel.value, el.dataset.user); toast('Enfant lié'); rendu(); });
    },
    delier: (el) => {
      if (!demander('Retirer ce lien parent-enfant ?')) return;
      run(el, async () => {
        await q(sb.from('responsables').delete().eq('joueur_id', el.dataset.joueur).eq('user_id', el.dataset.user));
        await reload('resp');
        rendu();
      });
    },
    'ajouter-membre': (el) => {
      const carte = el.closest('.carte');
      const user = carte.querySelector('.ajout-compte').value;
      const fonction = carte.querySelector('.ajout-fonction').value;
      if (!user) { toast('Choisissez un compte', 'err'); return; }
      run(el, async () => {
        await q(sb.from('adhesions').upsert({ user_id: user, categorie: el.dataset.cat, fonction }, { onConflict: 'user_id,categorie,fonction', ignoreDuplicates: true }));
        if (fonction === 'joueur' && !S.joueurs.some((j) => j.compte === user && j.categorie === el.dataset.cat)) {
          const p = S.profils.get(user) || {};
          await q(sb.from('joueurs').insert({ categorie: el.dataset.cat, prenom: p.prenom || 'Joueur', nom: p.nom || '', compte: user }));
        }
        await reload('adh', 'joueurs');
        toast('Membre ajouté');
        rendu();
      });
    },
    'retirer-membre': (el) => {
      if (!demander(tr('Retirer {p} de {c} ?', { p: nomDe(el.dataset.user), c: catNom(el.dataset.cat) }))) return;
      run(el, async () => {
        await q(sb.from('adhesions').delete().eq('user_id', el.dataset.user).eq('categorie', el.dataset.cat).eq('fonction', el.dataset.fonction));
        await reload('adh');
        rendu();
      });
    },
    'suppr-joueur': (el) => {
      if (!demander('Retirer ce joueur de l\'effectif ? Ses convocations seront aussi supprimées.')) return;
      run(el, async () => {
        const j = parId(S.joueurs, el.dataset.id);
        await q(sb.from('joueurs').delete().eq('id', el.dataset.id));
        await reload('joueurs', 'resp', 'conv');
        toast('Joueur retiré');
        location.hash = `#/equipes/${enc(j ? j.categorie : '')}`;
      });
    },
    'import-go': (el) => run(el, async () => {
      const p = S.importPlan;
      if (!p) return;
      for (let i = 0; i < p.nouveaux.length; i += 100) await q(sb.from('matchs').insert(p.nouveaux.slice(i, i + 100)));
      const maj = p.maj.slice();
      const travail = async () => { while (maj.length) { const x = maj.shift(); await q(sb.from('matchs').update({ ...x.patch, maj_le: new Date().toISOString() }).eq('id', x.id)); } };
      await Promise.all([travail(), travail(), travail(), travail()]);
      await reload('matchs');
      toast(tr('Calendrier mis à jour : {a} ajout(s), {m} mise(s) à jour', { a: p.nouveaux.length, m: p.maj.length }));
      S.importPlan = null;
      location.hash = '#/calendrier';
    }),
    installer: async () => {
      if (!S.installPrompt) return;
      S.installPrompt.prompt();
      S.installPrompt = null;
      rendu();
    },
    'fermer-install': () => { stock.set('scsp.install.ferme', '1'); rendu(); },
    // Mode membre : les droits changent dans la base, donc on recharge tout (ce qu'on voit n'est plus le même).
    'pause-droits': (el) => {
      const actif = el.dataset.actif === '1';
      if (actif && !demander('Passer en mode membre ? Vous ne verrez plus le Bureau ni les outils de gestion. Vous pourrez reprendre vos droits depuis votre profil.')) return;
      run(el, async () => {
        await q(sb.rpc('pause_mes_droits', { actif }));
        if (S.channel) { sb.removeChannel(S.channel); S.channel = null; }
        S.comptes = null;
        S.started = false;
        await lancer();
        toast(actif ? 'Mode membre activé' : 'Droits repris');
      });
    },
    'suppr-compte': (el) => {
      if (!demander('Supprimer définitivement votre compte ? Vos messages et inscriptions seront effacés. Cette action est irréversible.')) return;
      run(el, async () => {
        try { await effacerMesDocuments(); } catch (e) { /* le compte est supprimé quand même */ }
        await q(sb.rpc('supprimer_mon_compte'));
        await sb.auth.signOut();
        arreter();
        location.hash = '';
        afficherAuth();
        toast('Compte supprimé');
      });
    },
  };

  const FORM = {
    'mb-resa': (f) => {
      const { jour, bus } = f.dataset;
      const choix = f.elements.choix.value;
      const motif = String(f.elements.motif.value || '').replace(/\s+/g, ' ').trim();
      if (choix === 'autre' && !motif) { toast('Dites pour quoi le minibus est réservé', 'err'); f.elements.motif.focus(); return; }
      busy(f, async () => {
        if (choix === 'auto') await q(sb.from('minibus_resas').delete().eq('jour', jour).eq('minibus', bus));
        else {
          const row = { jour, minibus: bus, match_id: choix.startsWith('m:') ? choix.slice(2) : null, motif: choix === 'autre' ? motif.slice(0, 80) : choix === 'indispo' ? MB_INDISPO : '' };
          await q(sb.from('minibus_resas').upsert(row, { onConflict: 'jour,minibus' }));
        }
        await reload('minibus');
        S.mbEdit = null;
        toast('Enregistré');
        rendu();
      });
    },
    'mb-autre-date': (f) => {
      const jour = f.elements.jour.value;
      const minibus = f.elements.minibus.value;
      const motif = String(f.elements.motif.value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!jour || !minibus || !motif) return;
      if (jour < today()) { toast('Cette date est passée', 'err'); return; }
      busy(f, async () => {
        await q(sb.from('minibus_resas').upsert({ jour, minibus, match_id: null, motif }, { onConflict: 'jour,minibus' }));
        await reload('minibus');
        toast(tr('{b} réservé le {d}', { b: nomBus(minibus), d: jourCourt(jour) }));
        rendu();
      });
    },
    // Ticket d'essence : la photo d'abord, puis la demande ; si la demande échoue, la photo est effacée.
    frais: (f) => {
      const fichier = f.elements.photo.files && f.elements.photo.files[0];
      const montant = Math.round(parseFloat(String(f.elements.montant.value).replace(',', '.')) * 100) / 100;
      const jour = f.elements.jour.value;
      if (!fichier) { toast('Ajoutez la photo du ticket', 'err'); return; }
      if (!(montant > 0 && montant <= 1000)) { toast('Montant entre 0,01 et 1 000 €', 'err'); return; }
      if (!jour || jour > today()) { toast('Date du ticket invalide', 'err'); return; }
      busy(f, async () => {
        const chemin = await envoyerDocument('frais', fichier);
        try {
          await q(sb.from('frais').insert({ jour, montant, fichier: chemin, minibus: f.elements.minibus.value || null, note: String(f.elements.note.value || '').trim().slice(0, 300) }).select('id').single());
        } catch (e) {
          try { await q(sb.storage.from('documents').remove([chemin])); } catch (e2) { /* tant pis */ }
          throw e;
        }
        await reload('mbDocs');
        S.fraisForm = false;
        toast('Demande envoyée : un dirigeant va la traiter.');
        rendu();
      });
    },
    'frais-traiter': (f, e) => {
      const statut = e && e.submitter && e.submitter.value;
      if (!['rembourse', 'refuse'].includes(statut)) return;
      const reponse = String(f.elements.reponse.value || '').trim().slice(0, 300);
      run(e.submitter, async () => {
        await q(sb.from('frais').update({ statut, reponse }).eq('id', f.dataset.id).select('id').single());
        await reload('mbDocs');
        toast(statut === 'rembourse' ? 'Marqué remboursé' : 'Demande refusée');
        rendu();
      });
    },
    'poste-ajouter': (f) => {
      const m = parId(S.matchs, f.dataset.id);
      if (!m) return;
      const choix = f.elements.choix.value;
      const nom = (choix === 'autre' ? f.elements.libre.value : choix).replace(/\s+/g, ' ').trim().slice(0, 40).trim();
      if (!nom) {
        toast(choix === 'autre' ? 'Écrivez le nom du poste' : 'Choisissez un poste', 'err');
        (choix === 'autre' ? f.elements.libre : f.elements.choix).focus();
        return;
      }
      const liste = postesDe(m);
      if (liste.some((x) => x.poste.toLowerCase() === nom.toLowerCase())) { toast('Ce poste est déjà dans la liste', 'err'); return; }
      if (liste.length >= MAX_POSTES) { toast('12 postes au plus', 'err'); return; }
      liste.push({ poste: nom, places: placesPoste(nom) });
      sauverPostes(f.querySelector('button:not([type=button])'), m, liste);
    },
    annonce: (f) => {
      const e = f.elements;
      const row = { type: e.type.value === 'nouveautes' ? 'nouveautes' : 'info', titre: e.titre.value.trim(), texte: e.texte.value.trim(), jusqu_au: e.jusqu_au.value || null };
      if (!row.titre || !row.texte) { toast('Écrivez un titre et un texte', 'err'); return; }
      busy(f, async () => {
        if (f.dataset.id) {
          await q(sb.from('annonces').update(row).eq('id', f.dataset.id).select('id').single());
        } else {
          const n = await q(sb.from('annonces').insert(row).select('id').single());
          marquerAnnoncesVues([n.id]); // celui qui l'écrit ne la reçoit pas à l'ouverture
        }
        await reload('annonces');
        toast(f.dataset.id ? 'Annonce enregistrée' : 'Annonce publiée : chacun la verra en ouvrant l\'appli');
        location.hash = '#/gestion-annonces';
      });
    },
    groupe: (f) => {
      const e = f.elements;
      const row = { nom: e.nom.value.trim(), description: e.description.value.trim() };
      if (!row.nom) { toast('Donnez un nom au groupe', 'err'); return; }
      const voulus = new Set([...f.querySelectorAll('input[name="membre"]:checked')].map((c) => c.value));
      if (!voulus.size) { toast('Cochez au moins une personne', 'err'); return; }
      busy(f, async () => {
        let id = f.dataset.id;
        if (id) await q(sb.from('groupes').update(row).eq('id', id).select('id').single());
        else id = (await q(sb.from('groupes').insert(row).select('id').single())).id;
        const avant = new Set(membresGroupe(id));
        const partis = [...avant].filter((u) => !voulus.has(u));
        const nouveaux = [...voulus].filter((u) => !avant.has(u));
        if (partis.length) await q(sb.from('groupe_membres').delete().eq('groupe_id', id).in('user_id', partis));
        if (nouveaux.length) await q(sb.from('groupe_membres').insert(nouveaux.map((u) => ({ groupe_id: id, user_id: u }))));
        await reload('groupes');
        toast(f.dataset.id ? 'Groupe enregistré' : 'Groupe créé : ses membres le trouvent dans Discussions > Groupes');
        location.hash = voulus.has(S.me.id) ? `#/fil/${enc(filGroupe(id))}` : '#/gestion-groupes';
      });
    },
    idee: (f) => {
      const texte = f.elements.texte.value.trim();
      if (!texte) { toast('Écrivez votre message', 'err'); return; }
      const type = f.elements.type.value === 'probleme' ? 'probleme' : 'idee';
      busy(f, async () => {
        await q(sb.from('retours').insert({ type, texte, page: S.ideeDepuis || '' }));
        if (isAdmin()) S.retours = null;
        toast('Merci ! C\'est transmis aux administrateurs.');
        if (S.nav > 0 && history.length > 1) history.back(); else location.hash = '#/accueil';
      });
    },
    login: (f) => busy(f, async () => {
      await q(sb.auth.signInWithPassword({ email: f.elements.email.value.trim(), password: f.elements.mdp.value }));
    }),
    signup: (f) => busy(f, async () => {
      const e = f.elements;
      const data = await q(sb.auth.signUp({
        email: e.email.value.trim(),
        password: e.mdp.value,
        options: { data: { prenom: e.prenom.value.trim(), nom: e.nom.value.trim(), demande: e.demande.value.trim() }, emailRedirectTo: location.origin + location.pathname },
      }));
      if (!data.session) {
        root.innerHTML = cadreAuth(`<h2>${tr('Vérifiez vos emails')}</h2><p>${tr('Ouvrez le lien reçu pour confirmer votre adresse, puis revenez vous connecter.')}</p><p class="bas"><button class="lien" data-act="auth-mode" data-mode="login">${tr('Retour à la connexion')}</button></p>`);
      }
    }),
    reset: (f) => busy(f, async () => {
      await q(sb.auth.resetPasswordForEmail(f.elements.email.value.trim(), { redirectTo: location.origin + location.pathname }));
      toast('Si un compte existe, un email vient de partir.');
    }),
    'nouveau-mdp': (f) => {
      if (f.elements.mdp.value !== f.elements.mdp2.value) { toast('Les deux mots de passe sont différents', 'err'); return; }
      busy(f, async () => {
        await q(sb.auth.updateUser({ password: f.elements.mdp.value }));
        S.recovery = false;
        history.replaceState(null, '', location.pathname);
        toast('Mot de passe changé');
        S.started = false;
        await lancer();
      });
    },
    message: (f) => {
      const boite = document.getElementById('fil');
      const ta = f.elements.texte;
      const texte = ta.value.trim();
      const fil = boite && boite.dataset.fil;
      const photos = S.envoi.fil === fil ? S.envoi.liste.slice() : [];
      if (!boite || (!texte && !photos.length)) return;
      // Les personnes mentionnées avec @ (seulement si le message en contient : la colonne reste vide sinon).
      const mentions = mentionsDans(texte, fil);
      const avec = (row) => (mentions.length ? { ...row, mentions } : row);
      busy(f, async () => {
        try { await envoyer(); } catch (e) {
          // Message privé refusé par la base : l'autre personne vous a bloqué ou n'a plus de compte validé.
          if (estPrive(fil) && String(e && e.code) === '42501') throw new Error(tr('Cette personne ne peut pas recevoir vos messages privés.'));
          throw e;
        }
      });
      async function envoyer() {
        if (!photos.length) {
          const m = await q(sb.from('messages').insert(avec({ fil, texte })).select(COLS_MSG).single());
          ta.value = '';
          hauteurAuto(ta);
          majMentions(null);
          ajouterMessage(m, false);
          annoncer(m);
          ta.focus();
          return;
        }
        if (photos.length > 1) toast(tr('Envoi de {n} photos…', { n: photos.length }));
        // Une photo par message ; le texte accompagne la première.
        for (const [i, p] of photos.entries()) {
          const chemin = `${S.me.id}/${uuid()}_${p.w}x${p.h}.jpg`;
          await q(sb.storage.from('photos').upload(chemin, p.blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }));
          let m;
          try {
            m = await q(sb.from('messages').insert(i === 0 ? avec({ fil, texte, photo: chemin }) : { fil, texte: '', photo: chemin }).select(COLS_MSG).single());
          } catch (e) {
            sb.storage.from('photos').remove([chemin]).catch(() => {});
            throw e;
          }
          S.photos[chemin] = { url: p.url, exp: Infinity };
          S.envoi.liste = S.envoi.liste.filter((x) => x !== p);
          if (i === 0) { ta.value = ''; hauteurAuto(ta); majMentions(null); annoncer(m); } // une notification pour l'envoi, pas une par photo
          majAEnvoyer();
          ajouterMessage(m, false);
        }
      }
    },
    convoquer: (f) => {
      const m = parId(S.matchs, f.dataset.id);
      if (!m) return;
      const choisis = new Set([...f.querySelectorAll('input[name=j]:checked')].map((i) => i.value));
      const avant = new Set(S.conv.filter((c) => c.match_id === m.id).map((c) => c.joueur_id));
      const ajout = [...choisis].filter((id) => !avant.has(id));
      const retrait = [...avant].filter((id) => !choisis.has(id));
      busy(f, async () => {
        if (ajout.length) await q(sb.from('convocations').insert(ajout.map((joueur_id) => ({ match_id: m.id, joueur_id }))));
        if (retrait.length) await q(sb.from('convocations').delete().eq('match_id', m.id).in('joueur_id', retrait));
        const rdv = f.elements.rdv.value || null;
        const note = f.elements.note.value.trim();
        if (hhmm(rdv) !== hhmm(m.rdv) || note !== m.note) await q(sb.from('matchs').update({ rdv, note, maj_le: new Date().toISOString() }).eq('id', m.id));
        await reload('matchs', 'conv');
        if (f.elements.annoncer && f.elements.annoncer.checked && choisis.size && peutEcrire(m.categorie)) {
          const texte = texteConvocation(parId(S.matchs, m.id));
          const msg = await q(sb.from('messages').insert({ fil: m.categorie, texte }).select('id,fil,user_id,texte,cree_le').single());
          ajouterMessage(msg, false);
          annoncer(msg);
        }
        toast('Convocation enregistrée');
        location.hash = `#/match/${m.id}`;
      });
    },
    seance: (f) => {
      const e = f.elements;
      const val = (n) => String(e[n] ? e[n].value : '').trim();
      const id = f.dataset.id;
      const row = { jour: val('jour'), heure: val('heure'), fin: val('fin') || null, lieu: val('lieu'), note: val('note'), maj_le: new Date().toISOString() };
      if (!row.jour || !row.heure) { toast("Indiquez la date et l'heure", 'err'); return; }
      if (row.fin && row.fin <= row.heure) { toast("L'heure de fin doit être après le début", 'err'); return; }
      busy(f, async () => {
        if (id) {
          const avant = parId(S.entr, id);
          if (avant && avant.serie && val('portee') === 'suite') {
            const decalage = Math.round((d8(row.jour) - d8(avant.jour)) / 864e5);
            const { jour, ...commun } = row;
            if (!decalage) {
              await q(sb.from('entrainements').update(commun).eq('serie', avant.serie).gte('jour', avant.jour));
            } else {
              const suite = await q(sb.from('entrainements').select('id,jour').eq('serie', avant.serie).gte('jour', avant.jour));
              for (const x of suite) await q(sb.from('entrainements').update({ ...commun, jour: addDays(x.jour, decalage) }).eq('id', x.id));
            }
          } else {
            await q(sb.from('entrainements').update(row).eq('id', id).select('id').single());
          }
          await reload('entr');
          toast('Enregistré');
          location.hash = `#/seance/${id}`;
          return;
        }
        const cat = val('categorie');
        const pas = parseInt(val('repetition'), 10) || 0;
        const jours = [row.jour];
        if (pas) {
          const jusqua = val('jusqua');
          if (!jusqua || jusqua <= row.jour) throw new Error('La date de fin doit être après la première séance.');
          while (jours.length < 60) {
            const suivant = addDays(jours[jours.length - 1], pas);
            if (suivant > jusqua) break;
            jours.push(suivant);
          }
        }
        const serie = jours.length > 1 ? uuid() : null;
        const crees = await q(sb.from('entrainements').insert(jours.map((jour) => ({ ...row, jour, categorie: cat, serie }))).select('id,jour'));
        if (e.annoncer && e.annoncer.checked && peutEcrire(cat)) {
          const msg = await q(sb.from('messages').insert({ fil: cat, texte: texteSeances(cat, row, pas, jours) }).select('id,fil,user_id,texte,cree_le').single());
          ajouterMessage(msg, false);
          annoncer(msg);
        }
        await reload('entr');
        toast(jours.length > 1 ? tr('{n} séances programmées', { n: jours.length }) : 'Séance programmée');
        const premiere = crees.slice().sort((a, b) => a.jour.localeCompare(b.jour))[0];
        location.hash = premiere ? `#/seance/${premiere.id}` : '#/calendrier';
      });
    },
    match: (f) => {
      const e = f.elements;
      const val = (n) => String(e[n].value || '').trim();
      const nb = (n) => { const x = parseInt(val(n), 10); return Number.isFinite(x) && x >= 0 ? x : null; };
      const domicile = e.domicile.value === '1';
      const row = {
        type: val('type'), categorie: val('categorie') || null, equipe: val('equipe'), adversaire: val('adversaire'), domicile,
        competition: val('competition'), jour: val('jour'), heure: val('heure') || null, rdv: val('rdv') || null,
        lieu: val('lieu') || (domicile ? STADE : ''), arbitre_designe: e.arbitre_designe.checked,
        buts_pour: nb('buts_pour'), buts_contre: nb('buts_contre'), note: val('note'), maj_le: new Date().toISOString(),
      };
      if ((row.buts_pour == null) !== (row.buts_contre == null)) { toast('Indiquez les deux scores, ou aucun', 'err'); return; }
      // Distance : celle saisie ; si le lieu change sans nouvelle distance, elle sera recalculée.
      const avant = f.dataset.id ? parId(S.matchs, f.dataset.id) : null;
      row.km = e.km ? nb('km') : null;
      if (avant && row.lieu !== avant.lieu && row.km === avant.km) row.km = null;
      if (row.km != null && row.km > 2000) row.km = 2000;
      busy(f, async () => {
        const id = f.dataset.id;
        const res = id
          ? await q(sb.from('matchs').update(row).eq('id', id).select('id').single())
          : await q(sb.from('matchs').insert(row).select('id').single());
        await reload('matchs');
        toast('Enregistré');
        location.hash = `#/match/${res.id}`;
      });
    },
    joueur: (f) => {
      const e = f.elements;
      const num = e.numero ? parseInt(e.numero.value, 10) : NaN;
      const row = {
        prenom: e.prenom.value.trim(), nom: e.nom.value.trim(), numero: Number.isFinite(num) ? num : null,
        poste: e.poste ? e.poste.value.trim() : '', categorie: e.categorie.value, compte: e.compte ? e.compte.value || null : null,
      };
      if (petits(row.categorie)) Object.assign(row, { numero: null, poste: '', compte: null });
      busy(f, async () => {
        const id = f.dataset.id;
        if (id) await q(sb.from('joueurs').update(row).eq('id', id));
        else await q(sb.from('joueurs').insert(row));
        if (row.compte) await q(sb.from('adhesions').upsert({ user_id: row.compte, categorie: row.categorie, fonction: 'joueur' }, { onConflict: 'user_id,categorie,fonction', ignoreDuplicates: true }));
        await reload('joueurs', 'adh');
        toast('Joueur enregistré');
        location.hash = `#/equipes/${enc(row.categorie)}`;
      });
    },
    compte: (f) => {
      const id = f.dataset.id;
      const c = (S.comptes || []).find((x) => x.id === id);
      if (!c) return;
      const statut = f.elements.statut.value;
      const role = f.elements.role.value;
      const comm = f.elements.communication.checked;
      const commAvant = !!(S.profils.get(id) || {}).communication;
      const voulu = new Set([...f.querySelectorAll('input[name=adh]:checked')].map((i) => i.value));
      const actuel = new Set(adhDe(id).map((a) => `${a.categorie}|${a.fonction}`));
      const ajout = [...voulu].filter((x) => !actuel.has(x));
      const retrait = [...actuel].filter((x) => !voulu.has(x));
      busy(f, async () => {
        if (statut !== c.statut || role !== c.role) {
          await q(sb.rpc('gerer_compte', { cible: id, nouveau_statut: statut !== c.statut ? statut : null, nouveau_role: role !== c.role ? role : null }));
        }
        if (comm !== commAvant) await q(sb.rpc('gerer_communication', { cible: id, actif: comm }));
        if (ajout.length) await q(sb.from('adhesions').insert(ajout.map((x) => { const [categorie, fonction] = x.split('|'); return { user_id: id, categorie, fonction }; })));
        for (const x of retrait) {
          const [categorie, fonction] = x.split('|');
          await q(sb.from('adhesions').delete().eq('user_id', id).eq('categorie', categorie).eq('fonction', fonction));
        }
        for (const x of ajout.filter((y) => y.endsWith('|joueur'))) {
          const cat = x.split('|')[0];
          if (!S.joueurs.some((j) => j.compte === id && j.categorie === cat)) {
            await q(sb.from('joueurs').insert({ categorie: cat, prenom: c.prenom || 'Joueur', nom: c.nom || '', compte: id }));
          }
        }
        await Promise.all([chargerComptes(true), reload('adh', 'joueurs', 'profils')]);
        toast('Compte mis à jour');
        rendu();
      });
    },
    profil: (f) => busy(f, async () => {
      const tel = normTel(f.elements.telephone.value);
      if (!telValide(tel)) { toast('Numéro de téléphone incomplet ou mal écrit.', 'err'); f.elements.telephone.focus(); return; }
      const row = { prenom: f.elements.prenom.value.trim(), nom: f.elements.nom.value.trim() };
      await q(sb.from('profils').update(row).eq('id', S.me.id));
      const avant = S.coord.get(S.me.id) || '';
      if (tel !== avant) {
        if (tel) await q(sb.from('coordonnees').upsert({ user_id: S.me.id, telephone: tel, maj_le: new Date().toISOString() }, { onConflict: 'user_id' }));
        else await q(sb.from('coordonnees').delete().eq('user_id', S.me.id));
      }
      await reload('profils', 'coord');
      toast('Coordonnées enregistrées');
      rendu();
    }),
    mdp: (f) => busy(f, async () => {
      await q(sb.auth.updateUser({ password: f.elements.mdp.value }));
      f.reset();
      toast('Mot de passe changé');
    }),
  };

  const CHG = {
    'mb-choix': (el) => {
      const motif = el.closest('form').querySelector('.mb-motif');
      motif.hidden = el.value !== 'autre';
      if (!motif.hidden) motif.querySelector('input').focus();
    },
    'mb-jour': (el) => {
      const jours = [...document.querySelectorAll('input[data-change=mb-jour]:checked')].map((x) => Number(x.value)).sort();
      run(el, async () => {
        await q(sb.from('minibus_reglages').update({ jours }).eq('id', 1).select('jours').single());
        S.mbReg = { jours };
        toast('Jours enregistrés');
        rendu();
      });
    },
    // Photo du permis : envoyée, puis la fiche pointe vers elle (à vérifier de nouveau) ; l'ancienne est effacée.
    'permis-fichier': async (el) => {
      const fichier = el.files && el.files[0];
      el.value = '';
      if (!fichier) return;
      const bouton = el.closest('label');
      await run(bouton, async () => {
        const avant = monPermis();
        const chemin = await envoyerDocument('permis', fichier);
        try {
          if (avant) await q(sb.from('permis').update({ fichier: chemin }).eq('user_id', S.me.id).select('user_id').single());
          else await q(sb.from('permis').insert({ fichier: chemin }).select('user_id').single());
        } catch (e) {
          try { await q(sb.storage.from('documents').remove([chemin])); } catch (e2) { /* tant pis */ }
          throw e;
        }
        if (avant && avant.fichier !== chemin) { try { await q(sb.storage.from('documents').remove([avant.fichier])); } catch (e) { /* déjà effacée */ } }
        await reload('mbDocs');
        toast('Permis envoyé : un dirigeant va le vérifier.');
        rendu();
      });
    },
    'poste-choix': (el) => {
      const libre = el.closest('form').querySelector('.poste-libre');
      libre.hidden = el.value !== 'autre';
      if (!libre.hidden) libre.querySelector('input').focus();
    },
    'cal-filtre': (el) => { S.cal.filtre = el.value; rendu(); },
    'groupe-membre': () => majCompteGroupe(),
    'notif-reglage': (el) => sauverReglagesNotifs({ [el.dataset.cle]: el.checked }),
    'notif-fil': (el) => {
      const coupes = new Set(S.notifReg.coupes);
      if (el.checked) coupes.delete(el.value); else coupes.add(el.value);
      sauverReglagesNotifs({ coupes: [...coupes] });
    },
    'photo-choisie': async (el) => {
      const fichiers = [...(el.files || [])];
      el.value = '';
      const fil = filOuvert();
      if (!fichiers.length || !fil) return;
      const place = MAX_PHOTOS - S.envoi.liste.length;
      if (fichiers.length > place) toast(tr('{n} photos au plus par envoi.', { n: MAX_PHOTOS }), 'err');
      for (const f of fichiers.slice(0, Math.max(0, place))) {
        try {
          const p = await reduirePhoto(f);
          if (S.envoi.fil !== fil) return;
          S.envoi.liste.push(p);
          majAEnvoyer();
        } catch (e) {
          toast(errMsg(e), 'err');
        }
      }
    },
    'import-fichier': (el) => {
      const fichier = el.files && el.files[0];
      if (!fichier) return;
      const lecteur = new FileReader();
      lecteur.onload = () => {
        try {
          S.importPlan = preparerImport(String(lecteur.result));
          apercuImport();
        } catch (e) {
          S.importPlan = null;
          document.getElementById('import-apercu').innerHTML = `<p class="discret">${esc(errMsg(e))}</p>`;
        }
      };
      lecteur.readAsText(fichier, 'utf-8');
    },
  };

  function hauteurAuto(ta) {
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight + 2, 140)}px`;
  }

  /* ================= Écouteurs ================= */
  document.addEventListener('click', (e) => {
    const lienSimple = e.target.closest('a[href]');
    if (lienSimple && !lienSimple.dataset.act) return;
    const el = e.target.closest('[data-act]');
    if (!el || !ACT[el.dataset.act]) return;
    e.preventDefault();
    ACT[el.dataset.act](el, e);
  });
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (!f.dataset || !FORM[f.dataset.form]) return;
    e.preventDefault();
    FORM[f.dataset.form](f, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && CHG[el.dataset.change]) CHG[el.dataset.change](el, e);
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('.saisie textarea')) { hauteurAuto(t); majMentions(t); }
    if (t.dataset.input === 'bureau-filtre') {
      S.bureauFiltre = t.value;
      const box = document.getElementById('liste-comptes');
      if (box) box.innerHTML = listeComptesHtml();
    }
    if (t.dataset.input === 'prive-filtre') {
      S.priveFiltre = t.value;
      const box = document.getElementById('liste-prive');
      if (box) box.innerHTML = listePriveHtml();
    }
    // Formulaire d'un groupe : on masque les personnes qui ne correspondent pas (les cases cochées restent cochées).
    if (t.dataset.input === 'groupe-filtre') {
      const f = t.value.trim().toLowerCase();
      document.querySelectorAll('#choix-membres li').forEach((li) => { li.hidden = !!f && !li.dataset.cherche.includes(f); });
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('annonce-pop')) { fermerAnnonces(); return; }
    if (e.key === 'Escape' && document.getElementById('doc-visio')) { fermerDocument(); return; }
    const choix = document.getElementById('mentions-choix');
    if (e.key === 'Escape' && choix && !choix.hidden) { majMentions(null); return; }
    if (visio) {
      if (e.key === 'Escape') { fermerPhoto(); return; }
      if (e.key === 'ArrowLeft') { photoVoisine(-1); return; }
      if (e.key === 'ArrowRight') { photoVoisine(1); return; }
    }
    const t = e.target;
    if (e.key === 'Enter' && !e.shiftKey && t.matches && t.matches('.saisie textarea') && !window.matchMedia('(pointer: coarse)').matches) {
      e.preventDefault();
      t.form.requestSubmit();
    }
  });
  document.addEventListener('focusout', () => {
    if (!S.pendingRender) return;
    setTimeout(() => {
      const def = ROUTES[route().nom] || ROUTES.accueil;
      if (def.form) return;
      S.pendingRender = false;
      planifierRendu();
    }, 250);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const f = filOuvert();
    if (f) marquerLu(f);
    actualiser(false);
  });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    S.installPrompt = e;
    if (valide() && ['accueil', 'profil'].includes(route().nom)) planifierRendu();
  });
  if (!CFG.demo && 'serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
    // Notification touchée pendant que l'appli est ouverte : on va à la discussion.
    navigator.serviceWorker.addEventListener('message', (e) => {
      const lien = e.data && e.data.aller;
      if (typeof lien === 'string' && lien.startsWith('#/')) location.hash = lien;
    });
  }

  appliquerTheme(themeActuel());
  demarrer();
}());

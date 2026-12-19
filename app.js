import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot,
  addDoc, setDoc, getDoc, updateDoc, deleteDoc, serverTimestamp, arrayUnion, arrayRemove, increment, runTransaction,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig, ALLOWED_EMAILS } from './config.js';

/* ================= Konstanty ================= */

const STATUS = {
  poptavka: { label: 'Poptávka', cls: 's-poptavka' },
  potvrzeno: { label: 'Potvrzeno', cls: 's-potvrzeno' },
  ceka: { label: 'Čeká na platbu', cls: 's-ceka' },
  zaplaceno: { label: '✓ Zaplaceno', cls: 's-zaplaceno' },
  bezodpovedi: { label: 'Bez reakce', cls: 's-bezodpovedi' },
  zruseno: { label: 'Zrušeno', cls: 's-zruseno' },
};
// Obřad u svatby: církevní bývá delší a mění repertoár.
const CEREMONY = { civilni: 'Civilní obřad', cirkevni: 'Církevní obřad' };
const TYPES = ['Svatba', 'Firemní akce', 'Koncert', 'Soukromá oslava', 'Pohřeb / smuteční obřad', 'Zkouška', 'Jiné'];
const PAY = { faktura: 'Fakturou', prevod: 'Převodem (po akci)', hotove: 'Hotově na místě', qr: 'QR / karta na místě' };
const ONSITE = ['hotove', 'qr'];
const SOURCES = {
  email: 'E-mail', web: 'Web / formulář', instagram: 'Instagram', facebook: 'Facebook', telefon: 'Telefon',
  doporuceni: 'Doporučení', opakovany: 'Stálý klient', jine: 'Jiné',
};
// Co je potřeba vědět (počet hostů jen u firemních akcí; jídlo a pití se neeviduje).
const INFO = [
  ['ozvuceni', 'Ozvučení'], ['elektrina', 'Elektřina'], ['dest', 'Stín / déšť'], ['dresscode', 'Dress code'],
  ['repertoar', 'Repertoár'], ['pokyn', 'Pokyn k nástupu'], ['hoste', 'Počet hostů'],
];
const infoFor = (d) => INFO.filter(([k]) => k !== 'hoste' || d.type === 'Firemní akce');
// Pole, která se porovnávají v historii a která může vyplnit AI z e-mailu.
const FIELDS = [
  ['title', 'Název'], ['type', 'Typ'], ['status', 'Stav'], ['date', 'Datum'], ['dateApprox', 'Přibližný termín'], ['arrive', 'Být na místě'], ['start', 'Začátek'], ['end', 'Konec'],
  ['departure', 'Odjezd'], ['ceremony', 'Obřad'], ['source', 'Odkud přišla'], ['place', 'Místo'], ['address', 'Adresa'], ['spot', 'Kde přesně hraje'],
  ['parking', 'Parkování a vykládka'], ['planB', 'Plán B při dešti'],
  ['fee.honorar', 'Honorář'], ['fee.free', 'Zdarma'], ['fee.cestovne', 'Doprava'], ['fee.zaloha', 'Záloha'], ['fee.zalohaRequired', 'Záloha potřeba'], ['fee.method', 'Způsob platby'],
  ['fee.invoice', 'Číslo faktury'],
  ...INFO.map(([k, l]) => ['info.' + k, l]),
];
const MONEY_KEYS = ['fee.honorar', 'fee.cestovne', 'fee.zaloha'];
const DEFAULT_TASKS = [
  'Potvrdit termín', 'Poslat nabídku / cenu', 'Smlouva podepsaná', 'Záloha zaplacena', 'Harmonogram od klienta',
  'Repertoár domluven', 'Faktura / doplatek odeslán', 'Doplatek přijat',
];
const MODELS = [
  ['claude-sonnet-5-5', 'Sonnet 5.5 – doporučeno'],
  ['claude-haiku-5-5', 'Haiku 5.5 – nejlevnější'],
  ['claude-opus-5-5', 'Opus 5.5 – nejpřesnější'],
];
const APP_VERSION = '0.17 alfa';
// Ceny Claude API v USD za milion tokenů [vstup, výstup].
const PRICES = { 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5], 'claude-opus-5-5': [4, 20] };
const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const WD = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
const WD2 = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];

const I = {
  note: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M20 6 9 17l-5-5"/>', right: '<path d="m9 18 6-6-6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>', back: '<path d="M19 12H5M12 19l-7-7 7-7"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', nav: '<path d="m3 11 19-9-9 19-2-8-8-2z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  rings: '<circle cx="9" cy="14.5" r="5.5"/><circle cx="15" cy="14.5" r="5.5"/><path d="m12 2.5 2 2.2-2 2.3-2-2.3z"/>',
  suit: '<path d="M8 3 4 5.5V21h16V5.5L16 3"/><path d="m8 3 4 6 4-6"/><path d="m12 9-1.3 3.5L12 19l1.3-6.5z"/><path d="M17.5 15.5h-2"/>',
  cake: '<path d="M4 21h16M5 21v-7h14v7"/><path d="M5 17.5c1.5 1 3-1 4.7 0s3 1 4.6 0 3-1 4.7 0"/><path d="M12 14v-3"/><path d="M12 8.5a1.5 1.5 0 0 0 1.5-1.5c0-1.4-1.5-3.5-1.5-3.5S10.5 5.6 10.5 7A1.5 1.5 0 0 0 12 8.5z"/>',
  candle: '<path d="M9 10h6v11H9zM7 21h10M12 10V8"/><path d="M12 8a2 2 0 0 0 2-2c0-1.6-2-3.5-2-3.5S10 4.4 10 6a2 2 0 0 0 2 2z"/>',
  metro: '<path d="M8 21 11 3h2l3 18zM12 15l5-8M6.5 21h11"/>',
  star: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  alert: '<path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18h.01"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>',
};
const TYPE_META = {
  Svatba: { emo: '💍', cls: 't-svatba' },
  'Firemní akce': { emo: '💼', cls: 't-firma' },
  Koncert: { emo: '🎻', cls: 't-koncert' },
  'Soukromá oslava': { emo: '🎉', cls: 't-oslava' },
  'Pohřeb / smuteční obřad': { emo: '🕯️', cls: 't-pohreb' },
  Zkouška: { emo: '🎼', cls: 't-zkouska' },
  Jiné: { emo: '⭐', cls: 't-jine' },
};
const typeMeta = (t) => TYPE_META[t] || TYPE_META['Jiné'];
// Barevné ikony k tlačítkům mapy a kalendáře (vlastní kresba, ne loga).
const ICON_MAP = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 1.5a7.5 7.5 0 0 0-7.5 7.5c0 5.4 7.5 13.5 7.5 13.5S19.5 14.4 19.5 9A7.5 7.5 0 0 0 12 1.5z"/><circle cx="12" cy="9" r="3" fill="#fff"/></svg>';
const ICON_CAL = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="3" fill="#fff"/><path fill="#4285F4" d="M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v3H3z"/><rect x="7" y="2" width="2" height="5" rx="1" fill="#1a73e8"/><rect x="15" y="2" width="2" height="5" rx="1" fill="#1a73e8"/><rect x="6.5" y="13" width="3" height="3" rx=".6" fill="#34A853"/><rect x="10.5" y="13" width="3" height="3" rx=".6" fill="#FBBC04"/><rect x="14.5" y="13" width="3" height="3" rx=".6" fill="#EA4335"/><rect x="6.5" y="17" width="3" height="3" rx=".6" fill="#4285F4"/></svg>';
const icon = (n, s = 18) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;

/* ================= Pomocné funkce ================= */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isTime = (s) => /^\d{2}:\d{2}$/.test(s || '');
const fmtDate = (s) => (isDate(s) ? `${+s.slice(8)}. ${+s.slice(5, 7)}. ${s.slice(0, 4)}` : 'bez data');
const fmtLong = (s) => { if (!isDate(s)) return 'Bez data'; const w = WD[toDate(s).getDay()]; return w[0].toUpperCase() + w.slice(1) + ' ' + fmtDate(s); };
const fmtWhen = (iso) => (iso ? new Date(iso).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const num = (v) => { const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const money = (n) => Math.round(num(n)).toLocaleString('cs-CZ') + ' Kč';
const daysTo = (s) => Math.round((toDate(s) - toDate(today())) / 86400000);
const plural = (n, a, b, c) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
const mapsDir = (q, geo) => 'https://www.google.com/maps/dir/?api=1&destination=' + (geo?.lat ? `${geo.lat},${geo.lon}` : encodeURIComponent(q));
/* ================= Google Kalendář ================= */
// Jedna událost pro kalendář – stejný obsah pro tlačítko „Google Kalendář“ i pro automatické vkládání skriptem.
// Barvy Google: 7 Paví (poptávka), 10 Bazalková (potvrzeno), 8 Grafitová (zrušeno).
const GCAL_COLOR = { poptavka: '7', ok: '10', zruseno: '8' };
const addMin = (t, m) => { const x = (((+t.slice(0, 2) * 60 + +t.slice(3) + m) % 1440) + 1440) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
// Kdy být na místě: zadaný čas, jinak automaticky začátek hraní minus příprava (Nastavení, výchozí 30 min).
const prepMinutes = () => (S.settings.prepMin === undefined || S.settings.prepMin === '' ? 30 : num(S.settings.prepMin));
const autoArrive = (e) => (!isTime(e.arrive) && isTime(e.start) ? addMin(e.start, -prepMinutes()) : '');
const arriveOf = (e) => (isTime(e.arrive) ? e.arrive : autoArrive(e));
function gcalSpec(e) {
  if (!isDate(e.date) || e.status === 'bezodpovedi') return null;
  const town = townOf(e);
  const base = (e.title || 'Akce') + (town && !norm(e.title || '').includes(norm(town)) ? ', ' + town : '');
  const z = e.status === 'zruseno';
  const title = z ? 'ZRUŠENO – ' + base : e.status === 'poptavka' ? 'POUZE POPTÁVKA – ' + base : base;
  // Od odjezdu do konce hraní (bez odjezdu od příjezdu, jinak od začátku hraní).
  // Bez časů orientačně 12:00–20:00 – celodenní událost se v Google Kalendáři snadno přehlédne. Po upřesnění se přepíše.
  const noTime = ![e.departure, arriveOf(e), e.start].some(isTime);
  const from = noTime ? '12:00' : [e.departure, arriveOf(e), e.start].find(isTime);
  let to = noTime ? '20:00' : isTime(e.end) ? e.end : isTime(e.start) ? addMin(e.start, 120) : addMin(from, 180);
  let endDate = e.date;
  if (to <= from) { const n = toDate(e.date); n.setDate(n.getDate() + 1); endDate = ymd(n); }
  const fee = e.fee || {};
  const price = isFree(e) ? 'zdarma' + (num(fee.cestovne) ? ` (doprava ${money(fee.cestovne)})` : '')
    : num(fee.honorar) ? money(fee.honorar) + (num(fee.cestovne) ? ` (z toho doprava ${money(fee.cestovne)})` : '') : '';
  const times = [isTime(e.departure) ? 'odjezd ' + e.departure : '', arriveOf(e) ? 'na místě ' + arriveOf(e) : '', isTime(e.start) ? 'hraní ' + e.start + (isTime(e.end) ? '–' + e.end : '') : ''].filter(Boolean).join(' · ');
  const info = [['Dress code', e.info?.dresscode], ['Kde hraje', e.spot], ['Parkování', e.parking]].filter(([, v]) => v).map(([l, v]) => `${l}: ${v}`);
  const plan = timelineItems(e).filter((x) => !x.main).map((x) => [x.time, x.what, x.music].filter(Boolean).join(' '));
  const desc = [
    z ? 'AKCE JE ZRUŠENÁ.' : e.status === 'poptavka' ? 'Zatím jen poptávka – termín není potvrzený.' : '',
    noTime ? 'Čas zatím není známý – v kalendáři je orientačně 12:00–20:00. Po doplnění času v aplikaci se událost upraví.' : times,
    e.place && e.address ? 'Místo: ' + e.place : '',
    instrOf(e).length ? 'Obsazení: ' + instrOf(e).map((k) => INSTR[k].label).join(', ') : '',
    price ? 'Cena: ' + price : '',
    (e.contacts || []).some((c) => c.name || c.phone) ? 'Kontakt:\n' + (e.contacts || []).filter((c) => c.name || c.phone).map((c) => [c.name, c.role ? `(${c.role})` : '', c.phone].filter(Boolean).join(' ')).join('\n') : '',
    plan.length ? 'Program:\n' + plan.join('\n') : '',
    info.join('\n'),
    'Detail v aplikaci: ' + location.origin + location.pathname + '#/akce/' + e.id,
  ].filter(Boolean).join('\n\n');
  const spec = { title, date: e.date, endDate, from, to, location: e.address || e.place || '', desc,
    color: z ? GCAL_COLOR.zruseno : e.status === 'poptavka' ? GCAL_COLOR.poptavka : GCAL_COLOR.ok, cancel: z };
  let h = 0;
  const js = JSON.stringify(spec);
  for (let i = 0; i < js.length; i++) h = (h * 31 + js.charCodeAt(i)) | 0;
  spec.hash = String(h >>> 0);
  return spec;
}
// Odkaz, který otevře Google Kalendář s předvyplněnou událostí (uživatel ji jen uloží).
function gcalLink(e) {
  const g = gcalSpec(e);
  if (!g) return '#';
  const d = (x) => x.replace(/-/g, '');
  let dates;
  if (g.from) dates = `${d(g.date)}T${g.from.replace(':', '')}00/${d(g.endDate)}T${g.to.replace(':', '')}00`;
  else { const n = toDate(g.date); n.setDate(n.getDate() + 1); dates = `${d(g.date)}/${d(ymd(n))}`; }
  const q = new URLSearchParams({ action: 'TEMPLATE', text: g.title, dates, ctz: 'Europe/Prague', details: g.desc, location: g.location });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
// Podklad pro skript: u každé akce se uloží „gcalSpec“ (jen když se změní, bez updatedAt – nemění to poslední aktivitu).
const gcalSaving = new Set();
let gcalTimer = 0;
// Spouští se nejpozději 2,5 s po každé změně dat (i když změny chodí rychle za sebou – dřív se to mohlo odkládat donekonečna).
function gcalSoon() { if (!gcalTimer) gcalTimer = setTimeout(() => { gcalTimer = 0; syncGcalSpecs(); }, 2500); }
function syncGcalSpecs(force = false) {
  if ((S.settings.gcalOff && !force) || !S.loaded) return 0;
  let n = 0;
  S.events.forEach((e) => {
    try {
      const g = gcalSpec(e);
      const cur = e.gcalSpec || null;
      const key = e.id + (g?.hash || '');
      if ((g?.hash || '') === (cur?.hash || '') || (gcalSaving.has(key) && !force)) return;
      gcalSaving.add(key);
      n++;
      updateDoc(evRef(e.id), { gcalSpec: g ? JSON.parse(JSON.stringify(g)) : null }).catch((err) => { S.gcalErr = err.message || String(err); gcalSaving.delete(key); });
    } catch (err) { S.gcalErr = (e.title || e.id) + ': ' + (err.message || err); }
  });
  return n;
}
const mapsEmbed = (q) => 'https://maps.google.com/maps?q=' + encodeURIComponent(q) + '&output=embed';
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); let t = o; ks.slice(0, -1).forEach((k) => { t[k] = t[k] && typeof t[k] === 'object' ? t[k] : {}; t = t[k]; }); t[ks.at(-1)] = v; };
// Přibližný termín, když přesné datum ještě není: jen rok ('2027') nebo měsíc ('2027-05').
const isApprox = (v) => /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(v || '');
const approxOf = (e) => (!isDate(e.date) && isApprox(e.dateApprox) ? e.dateApprox : '');
const approxStart = (e) => { const a = approxOf(e); return a ? (a.length === 4 ? a + '-01-01' : a + '-01') : ''; };
const approxEnd = (e) => { const a = approxOf(e); if (!a) return ''; if (a.length === 4) return a + '-12-31'; const d = new Date(+a.slice(0, 4), +a.slice(5, 7), 0); return `${a}-${pad(d.getDate())}`; };
const approxText = (a) => (!isApprox(a) ? '' : a.length === 4 ? `rok ${a}` : `${MONTHS[+a.slice(5, 7) - 1]} ${a.slice(0, 4)}`);
const approxInput = (a) => (!isApprox(a) ? '' : a.length === 4 ? a : `${+a.slice(5, 7)}/${a.slice(0, 4)}`);
const MON_RE = ['led', 'únor|unor', 'břez|brez', 'dub', 'květ|kvet', 'červen(?!ec)|cerven(?!ec)|čvn', 'červenec|cervenec|čvc', 'srp', 'září|zari', 'říj|rij', 'listop', 'prosin'];
// „2027“, „5/2027“, „05.2027“, „2027-05“, „květen 2027“ → '2027' nebo '2027-05'. Neplatné → null, prázdné → ''.
function parseApprox(raw) {
  const t = String(raw || '').trim().toLowerCase();
  if (!t) return '';
  let m = t.match(/^(\d{4})$/); if (m) return m[1];
  m = t.match(/^(\d{1,2})\s*[./\-]\s*(\d{4})$/); if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${pad(+m[1])}`;
  m = t.match(/^(\d{4})\s*[./\-]\s*(\d{1,2})$/); if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${pad(+m[2])}`;
  m = t.match(/^([a-zá-ž]+)\s+(\d{4})$/);
  if (m) { const i = MON_RE.findIndex((r) => new RegExp('^(' + r + ')').test(m[1])); if (i >= 0) return `${m[2]}-${pad(i + 1)}`; }
  return null;
}
const sortDate = (e) => (isDate(e.date) ? e.date : approxStart(e));
const byDate = (a, b) => (sortDate(a) || '0000').localeCompare(sortDate(b) || '0000') || (a.start || '').localeCompare(b.start || '');
const FREE_RE = /^\s*(zdarma|free|0{3,})\s*$/i;
const isFree = (e) => !!e.fee?.free;
// Doprava je SOUČÁSTÍ ceny (klient platí honorář, z něj jde doprava řidiči). Akce zdarma: klient neplatí nic.
const neg = (n) => (num(n) ? '−' + money(n) : money(0));
const total = (e) => (isFree(e) ? 0 : num(e.fee?.honorar));
const paid = (e) => (e.status === 'zaplaceno' ? total(e) : e.fee?.zalohaPaid ? num(e.fee?.zaloha) : 0);
const costsSum = (e) => (e.costs || []).reduce((a, c) => a + num(c.amount), 0);
const needsEet = (e) => ONSITE.includes(e.fee?.method) && e.status === 'zaplaceno' && !e.fee?.eet;
// Jiné akce ve stejný den (bez zrušených). Index podle data se staví jednou za překreslení.
let byDay = null;
let gapCache = new WeakMap();
let catCache = new WeakMap();
const resetCaches = () => { byDay = null; gapCache = new WeakMap(); catCache = new WeakMap(); };
function clashes(date, selfId) {
  if (!isDate(date)) return [];
  if (!byDay) {
    byDay = new Map();
    S.events.forEach((x) => { if (x.status !== 'zruseno' && isDate(x.date)) { if (!byDay.has(x.date)) byDay.set(x.date, []); byDay.get(x.date).push(x); } });
  }
  return (byDay.get(date) || []).filter((x) => x.id !== selfId);
}
const clashHtml = (list) => (list.length ? `<p class="warnbox">⚠ Ten den už je: ${list.map((x) => `<a href="#/akce/${x.id}">${esc((x.start ? x.start + ' ' : '') + x.title)}</a>${x.place ? ' (' + esc(x.place) + ')' : ''}`).join(', ')}</p>` : '');
// Úkoly bez zálohy, pokud se u akce záloha neposílá.
const activeTasks = (e) => (e.tasks || []).map((t, i) => ({ ...t, i })).filter((t) => !(e.fee?.zalohaRequired === 'ne' && /z[aá]loh/i.test(t.label)));
const tasksDone = (e) => activeTasks(e).filter((t) => t.done).length;
// Co chybí. Kritické (červené) = bez toho se nedá vyjet. Doplnit (žluté) = vyjet se dá.
// Týká se i poptávek a proběhlých akcí, které ještě nejsou zaplacené.
function gaps(e) {
  if (gapCache.has(e)) return gapCache.get(e);
  const g = gapsCalc(e);
  gapCache.set(e, g);
  return g;
}
function gapsCalc(e) {
  const none = { crit: [], soft: [] };
  if (e.status === 'zruseno') return none;
  // Proběhlá akce: datum je nejdůležitější. Co chybělo, už se neřeší.
  if (isPast(e)) return none;
  // Poptávka a Bez odpovědi: chybějící údaje se nehlídají (hlídají se až od Potvrzeno).
  if (e.status === 'bezodpovedi' || e.status === 'poptavka') return none;
  // Zaplaceno a bez data: hotovo, nic se nehlásí.
  if (e.status === 'zaplaceno' && !isDate(e.date)) return none;
  // Přibližný termín dopředu: zatím se nic nehlásí. Měsíc: ozve se ~2 měsíce předem. Rok: až v tom roce (žlutě), červeně 2 měsíce před koncem roku.
  const ap = approxOf(e);
  if (ap && (ap.length === 4 ? approxStart(e) > today() : daysTo(approxStart(e)) > 60)) return none;
  const crit = [];
  const soft = [];
  if (!isDate(e.date)) crit.push(approxOf(e) && approxEnd(e) >= today() ? 'upřesnit datum' : 'datum');
  if (!e.address) crit.push(e.place ? 'přesná adresa' : 'adresa');
  else if (!isPreciseAddr(e)) crit.push('přesná adresa');
  else if (addrWarn(e)) crit.push('ověřit adresu');
  // Na místě je potřeba hlavně zavolat, takže se počítá jen telefon. E-mail je navíc.
  if (!(e.contacts || []).some((c) => c.phone)) crit.push('telefon');
  if (!e.arrive && !e.start) crit.push('čas příjezdu');
  if (timeIssues(e).length) crit.push('nesedí časy');
  if (clashes(e.date, e.id).length) crit.push('kolize termínu');
  if (!num(e.fee?.honorar) && !isFree(e)) soft.push('cena');
  if (!e.info?.repertoar) soft.push('repertoár');
  return { crit, soft };
}
// Přesná adresa = ulice nebo číslo domu (PSČ se nepočítá), nebo konkrétní místo vybrané z mapy, nebo potvrzená ručně.
const isPreciseAddr = (e) => !!e.address && (!!e.addrPoi || (e.geoCheck?.confirmed && e.geoCheck.q === e.address)
  || /\d/.test(e.address.replace(/\b\d{3}\s?\d{2}\b/g, '')));
const tmin = (t) => (isTime(t) ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null);
// Časy, které nedávají smysl (červený vykřičník v detailu).
function timeIssues(e) {
  if (e.status === 'zruseno' || isPast(e)) return [];
  const out = [];
  const a = tmin(e.arrive); const st = tmin(e.start); const en = tmin(e.end); const dep = tmin(e.departure);
  const target = a ?? st;
  if (a !== null && st !== null && a > st) out.push(`Příjezd (${e.arrive}) je až po začátku hraní (${e.start}).`);
  if (st !== null && en !== null && en <= st && en > 300) out.push(`Konec hraní (${e.end}) je dřív než začátek (${e.start}).`);
  if (dep !== null && target !== null) {
    if (dep >= target) out.push(`Odjezd z domova (${e.departure}) je až po ${a !== null ? 'příjezdu' : 'začátku'} (${a !== null ? e.arrive : e.start}).`);
    else if (e.travel?.min && dep + e.travel.min > target) out.push(`Při odjezdu v ${e.departure} a cestě ${fmtDur(e.travel.min)} na ${a !== null ? e.arrive : e.start} nedojedete.`);
  }
  return out;
}
// Proběhlá akce: den už minul, nebo je dnes a hraní skončilo (konec, jinak 3 h po začátku, jinak 4 h po příjezdu).
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const isPast = (e) => {
  if (!isDate(e.date)) return false;
  const t = today();
  if (e.date < t) return true;
  if (e.date > t) return false;
  const end = tmin(e.end) ?? (tmin(e.start) !== null ? tmin(e.start) + 180 : tmin(e.arrive) !== null ? tmin(e.arrive) + 240 : null);
  return end !== null && end > 300 && nowMin() >= end;
};
// Červeně jen to, co hoří: chybí důležitý údaj a akce je do 30 dní (nebo nemá datum).
const level = (e) => {
  const g = gaps(e);
  if (g.crit.length) {
    const ap = approxOf(e);
    if (ap) return ap.length === 4 ? (daysTo(approxEnd(e)) <= 60 ? 'crit' : 'soft') : (daysTo(approxStart(e)) <= 30 ? 'crit' : 'soft');
    return !isDate(e.date) || daysTo(e.date) <= 30 ? 'crit' : 'soft';
  }
  return g.soft.length ? 'soft' : 'ok';
};
// Každá akce má jednu kategorii a jednu barvu (stejnou v datu na kartě, v kalendáři i na dlaždici v přehledu):
// červená = urgentně doplnit, žlutá = doplnit, modrá = poptávka (údaje kompletní), zelená = potvrzeno a vše v pořádku,
// šedá = odehráno a čeká na peníze, tmavá = hotovo nebo zrušeno.
function cat(e) {
  if (catCache.has(e)) return catCache.get(e);
  const c = catCalc(e);
  catCache.set(e, c);
  return c;
}
// Poslední aktivita u akce (poslední e-mail nebo úprava). „Bez odpovědi“ déle než půl roku → zrušeno.
const tsMs = (v) => (!v ? 0 : typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'string' ? Date.parse(v) || 0 : v.seconds ? v.seconds * 1000 : 0);
const lastActivity = (e) => Math.max(tsMs(e.updatedAt), tsMs(e.createdAt), ...(e.emails || []).map((m) => tsMs(m.at)), 0);
const staleGhost = (e) => { const t = lastActivity(e); return t > 0 && Date.now() - t > 182 * 86400000; };
function catCalc(e) {
  if (e.status === 'zruseno') return 'cancel';
  // Bez odpovědi: eviduje se, ale nesvítí červeně. Když termín proběhl, patří mezi zrušené.
  if (e.status === 'bezodpovedi') return isPast(e) || staleGhost(e) ? 'cancel' : 'ghost';
  // Ručně zvolené „Čeká na platbu“ má přednost – fialová i v den akce nebo předem.
  if (e.status === 'ceka') return 'money';
  // Zaplaceno a den akce už nastal: hotovo. (Zaplaceno předem zůstává v plánu, dokud se neodehraje.)
  if (e.status === 'zaplaceno' && isDate(e.date) && e.date <= today()) return 'done';
  // Zaplaceno bez data (a bez přibližného termínu v budoucnu): hotovo.
  if (e.status === 'zaplaceno' && !isDate(e.date) && !(approxOf(e) && approxEnd(e) >= today())) return 'done';
  if (isPast(e)) return owesMoney(e) && total(e) - paid(e) > 0 ? 'money' : e.status === 'poptavka' ? 'cancel' : 'done';
  if (e.status === 'poptavka') return 'blue';
  const lv = level(e);
  if (lv === 'crit') return 'red';
  if (lv === 'soft') return 'yellow';
  return e.status === 'poptavka' ? 'blue' : 'green';
}
const isCurrent = (e) => ['red', 'yellow', 'blue', 'green', 'ghost', 'money'].includes(cat(e));
const BUCKET = {
  kriticke: (e) => cat(e) === 'red',
  doplnit: (e) => cat(e) === 'yellow',
  poptavky: (e) => cat(e) === 'blue',
  ok: (e) => cat(e) === 'green',
  ghost: (e) => cat(e) === 'ghost',
  penize: (e) => cat(e) === 'money',
  hotovo: (e) => cat(e) === 'done',
  zruseno: (e) => cat(e) === 'cancel',
  vse: () => true,
};
const tone = (e) => ({ red: 'red', yellow: 'yellow', blue: 'blue', green: 'green', ghost: 'orange', money: 'purple', done: 'dkgreen', cancel: 'black' }[cat(e)]);
const shortState = (e) => (e.status === 'zruseno' ? 'zrušeno' : e.status === 'bezodpovedi' ? 'bez reakce' : isPast(e) ? (e.status === 'poptavka' ? 'nepotvrzená poptávka' : e.status === 'zaplaceno' ? 'odehráno, zaplaceno' : 'odehráno') : { poptavka: 'poptávka', potvrzeno: 'potvrzeno', ceka: 'čeká na platbu', zaplaceno: 'zaplaceno' }[e.status] || '');
const fmtDur = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${pad(min % 60)} min` : `${min} min`);
const owesMoney = (e) => isPast(e) && (e.status === 'potvrzeno' || e.status === 'ceka');
const contactsText = (cs) => (cs || []).map((c) => [c.name, c.role, c.phone, c.email, c.social].filter(Boolean).join(', ')).join('; ');
const scheduleText = (ss) => (ss || []).map((s) => `${s.time || ''} ${s.what || ''}${s.music ? ' (' + s.music + ')' : ''}`.trim()).join('; ');

function disp(key, v) {
  if (v === undefined || v === null || v === '') return '—';
  if (key === 'status') return STATUS[v]?.label || v;
  if (key === 'fee.method') return PAY[v] || v;
  if (key === 'source') return SOURCES[v] || v;
  if (key === 'fee.zalohaRequired') return { ano: 'Ano', ne: 'Ne, neposílá se' }[v] || v;
  if (key === 'date') return fmtDate(v);
  if (key === 'dateApprox') return approxText(v) || String(v);
  if (key === 'ceremony') return CEREMONY[v] || String(v);
  if (key === 'fee.free') return v ? 'ano, hraje se zdarma' : 'ne';
  if (MONEY_KEYS.includes(key)) return money(v);
  return String(v);
}

let toastT;
function toast(m) {
  const t = document.getElementById('toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 4500);
}

/* ================= Firebase ================= */

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
// Místní mezipaměť: aplikace se na mobilu otevře hned a funguje i bez signálu.
const db = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const allowed = ALLOWED_EMAILS.map((e) => e.toLowerCase());

const S = {
  user: null, denied: '', loaded: false, events: [], settings: {},
  month: null, selDay: today(), filter: 'vse', search: '', ov: '', ovDay: '',
  mail: { text: '', target: '', busy: false, result: null, error: '' },
  inbox: [], inboxErr: '', year: null, pending: false, quick: null, imp: null, web: null, addrQ: {}, mapyErr: 0, sugOpen: {}, travelBusy: '', travelErr: {}, travelTried: new Set(),
};
let unsubs = [];
const $app = document.getElementById('app');
// Aplikace se nepřibližuje (iPhone ji jinak sám zvětší při klepnutí do pole a pak jde posouvat do stran).
(() => {
  let m = document.querySelector('meta[name="viewport"]');
  if (!m) { m = document.createElement('meta'); m.name = 'viewport'; document.head.appendChild(m); }
  m.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  ['gesturestart', 'gesturechange'].forEach((t) => document.addEventListener(t, (ev) => ev.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', (ev) => { if (ev.touches && ev.touches.length > 1) ev.preventDefault(); }, { passive: false });
})();
const find = (id) => S.events.find((e) => e.id === id);
const evRef = (id) => doc(db, 'events', id);
const who = () => (S.user?.displayName || S.user?.email || '').split(' ')[0];
const taskTemplate = () => (S.settings.tasks?.length ? S.settings.tasks : DEFAULT_TASKS);

onAuthStateChanged(auth, async (u) => {
  unsubs.forEach((f) => f());
  unsubs = [];
  if (u && !allowed.includes((u.email || '').toLowerCase())) {
    S.denied = u.email || '';
    await signOut(auth);
    return;
  }
  S.user = u;
  if (u) {
    S.denied = '';
    unsubs.push(onSnapshot(doc(db, 'settings', 'main'), (d) => { S.settings = d.exists() ? d.data() : {}; render(); }));
    unsubs.push(onSnapshot(collection(db, 'events'), (snap) => {
      S.events = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byDate);
      S.loaded = true;
      autoInbox();
      gcalSoon();
      render();
    }, (err) => toast('Data se nepodařilo načíst: ' + err.message)));
    // „Nové z pošty“: návrhy, které připravil skript v Gmailu.
    unsubs.push(onSnapshot(collection(db, 'inbox'), (snap) => {
      S.inbox = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      S.inboxErr = '';
      autoInbox();
      render();
    }, (err) => { S.inboxErr = err.message; }));
    syncAutoPrompt();
  }
  render(true);
});

/* ================= Směrování ================= */

function route() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const p = path.split('/').filter(Boolean);
  return { name: p[0] || 'prehled', id: p[1], sub: p[2], qs: new URLSearchParams(qs || '') };
}
const isForm = (r) => r.sub === 'upravit' || ['nova', 'email', 'nastaveni', 'import'].includes(r.name);

let lastHash = null;
// Víc změn z databáze těsně po sobě (nastavení + akce) se překreslí jen jednou.
let frame = 0;
function render(force = false) {
  if (force) { cancelAnimationFrame(frame); frame = 0; renderNow(true); return; }
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; renderNow(false); });
}
function renderNow(force = false) {
  if (location.hash !== lastHash) { lastHash = location.hash; force = true; }
  resetCaches();
  if (!S.user) { $app.innerHTML = viewLogin(); return; }
  const r = route();
  // Rozepsaný formulář se při změně dat nepřekresluje, aby se neztratil text.
  if (!force && isForm(r) && S.loaded) return;
  if (!force && (isEditing() || pointerDown)) { S.pending = true; return; }
  S.pending = false;
  let body;
  if (r.name === 'akce' && r.id && r.sub === 'upravit') body = viewEdit(find(r.id), r);
  else if (r.name === 'akce' && r.id) body = viewSplit(r.id);
  else if (r.name === 'nova') body = viewEdit(null, r);
  else if (r.name === 'akce') { location.replace('#/prehled'); return; }
  else if (r.name === 'kalendar') { location.replace('#/prehled'); return; }
  else if (r.name === 'email') body = viewEmail(r);
  else if (r.name === 'nastaveni') body = viewSettings();
  else if (r.name === 'import') body = viewImport();
  else body = viewOverview();
  const side = document.querySelector('.side');
  const sideTop = side ? side.scrollTop : 0;
  $app.innerHTML = layout(r) + `<main class="wrap">${body}</main>`;
  const side2 = document.querySelector('.side');
  if (side2) side2.scrollTop = sideTop;
  mobileFields($app);
  document.querySelectorAll('textarea.auto').forEach(autosize);
  setHeaderHeight();
  if (r.name === 'akce' && r.id && !r.sub) { autoTravel(find(r.id)); suggestAddress(find(r.id)); checkAddress(find(r.id)); autoDeparture(find(r.id)); }
}
// Během kliknutí se nepřekresluje, aby se klik neztratil.
let pointerDown = false;
document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
document.addEventListener('pointerup', () => { setTimeout(() => { pointerDown = false; if (S.pending && !isEditing()) render(true); }, 60); }, true);
document.addEventListener('pointercancel', () => { pointerDown = false; }, true);
// Výška záhlaví pro lepivé lišty (formulář, seznam vpravo).
function setHeaderHeight() {
  const h = document.querySelector('.top')?.offsetHeight;
  if (h) document.documentElement.style.setProperty('--toph', h + 'px');
}
window.addEventListener('resize', setHeaderHeight);
const isEditing = () => { const a = document.activeElement; return !!a && a !== document.body && a.matches('#app input, #app textarea, #app select') && a.type !== 'checkbox'; };
// Výška podle obsahu.
// Na mobilu se jednořádková textová pole nahradí zalamovacími (jako Poznámky): celý text je vidět
// a stránka jde posouvat prstem i přes pole. Enter pole uloží, nový řádek nevkládá.
const MOBILE = window.matchMedia('(max-width: 640px)');
function mobileFields(root) {
  if (!MOBILE.matches || !root) return;
  root.querySelectorAll('input.ix').forEach((i) => {
    const t = (i.getAttribute('type') || 'text').toLowerCase();
    if (!['text', 'tel', 'email', 'url', 'search'].includes(t) || i.classList.contains('one-line') || i.inputMode === 'decimal' || i.inputMode === 'numeric' || i.classList.contains('num')) return;
    const ta = document.createElement('textarea');
    [...i.attributes].forEach((a) => { if (!['type', 'value'].includes(a.name)) ta.setAttribute(a.name, a.value); });
    if (t === 'tel' || t === 'email' || t === 'url') ta.setAttribute('inputmode', t);
    ta.classList.add('auto', 'one');
    ta.rows = 1;
    ta.value = i.value;
    i.replaceWith(ta);
  });
}
const autosize = (t) => {
  t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px';
};

function layout(r) {
  return `<header class="top"><div class="top-in">
    <a class="brand" href="#/prehled" aria-label="Cleo – přehled"><span class="logo-box"><img class="logo-l" src="logo-l.svg" alt="" width="34" height="37"><img class="logo-d" src="logo-d.svg" alt="" width="34" height="37"></span><span class="brand-tx">akce</span></a>
    <div class="top-act">
      ${S.user && inboxList().length ? `<button class="btn mailbtn ${S.inboxOpen ? 'on' : ''}" data-a="inbox-toggle" aria-label="Nové z pošty: ${inboxList().length}" aria-expanded="${!!S.inboxOpen}">${icon('mail', 18)}<span class="mail-n">${inboxList().length}</span></button>` : ''}
      <a class="btn btn-primary add" href="#/nova">${icon('plus')}<span>Nová<span class="long"> akce</span></span></a>
      <a class="btn btn-icon gear" href="#/nastaveni" aria-label="Nastavení" title="Nastavení" ${r.name === 'nastaveni' ? 'aria-current="page"' : ''}>${icon('gear', 20)}</a>
    </div>
  </div></header>`;
}

function viewLogin() {
  return `<div class="login"><div class="card">
    <span class="logo-box big"><img class="logo-l" src="logo-l.svg" alt="Cleo" width="52" height="57"><img class="logo-d" src="logo-d.svg" alt="Cleo" width="52" height="57"></span>
    <p class="muted small">Soukromá aplikace. Přihlaste se Google účtem, který má přístup.</p>
    ${S.denied ? `<p class="small err">Účet ${esc(S.denied)} do aplikace nemá přístup. Klikněte znovu a vyberte jiný Google účet.</p>` : ''}
    ${S.loginMsg ? `<p class="small err">${esc(S.loginMsg)}</p>` : ''}
    ${navigator.standalone ? '<p class="tiny muted">Na iPhonu se z ikony na ploše přihlašuje špatně. Když to nepůjde, otevřete aplikaci v Safari.</p>' : ''}
    <button class="btn btn-primary" data-a="login">Přihlásit přes Google</button>
    <span class="tiny">v${APP_VERSION}</span>
  </div></div>`;
}

/* ================= Karty a přehled ================= */

function dateBox(e) {
  const ap = approxOf(e);
  if (ap) return ap.length === 4 ? `<span class="wd">asi</span><span class="d">${ap}</span><span class="m">termín ?</span>`
    : `<span class="wd">asi</span><span class="d">${MON3[+ap.slice(5, 7) - 1]}</span><span class="m">${ap.slice(0, 4)}</span>`;
  if (!isDate(e.date)) return '<span class="d">?</span><span class="m">bez data</span>';
  const d = toDate(e.date);
  const left = daysTo(e.date);
  const sub = d.getFullYear() !== new Date().getFullYear() ? String(d.getFullYear())
    : left === 0 ? 'dnes' : left === 1 ? 'zítra' : left > 1 ? `za ${left} ${left < 5 ? 'dny' : 'dní'}` : left === -1 ? 'včera' : `před ${-left} dny`;
  return `<span class="wd">${WD2[d.getDay()]}</span><span class="d">${d.getDate()}.${d.getMonth() + 1}.</span><span class="m">${sub}</span>`;
}
// ⚠ urgentní problém, ? něco doplnit. Ikona je vlevo vedle karty.
// Obsazení: podle něj se skládá i seznam věcí, které vzít z domu.
const INSTR = { housle: { emo: '🎻', label: 'Housle' }, zpev: { emo: '🎤🎸', label: 'Zpěv + kytara' } };
const instrOf = (e) => (Array.isArray(e.instruments) ? e.instruments : []).filter((x) => INSTR[x]);
const instrText = (a) => (a || []).filter((x) => INSTR[x]).map((x) => `${INSTR[x].emo} ${INSTR[x].label}`).join(' + ');
const PACK_DEFAULT = {
  vzdy: ['Oblečení na vystoupení', 'Prodlužovačka', 'Nabíječka k telefonu', 'Voda'],
  housle: ['Housle', 'Smyčec', 'Kalafuna', 'Náhradní struny na housle', 'Ladička', 'Snímač k houslím + kabel', 'Stojan na noty', 'Noty / tablet'],
  zpev: ['Kytara', 'TC Helicon Play Acoustic + napájení', 'Kabel jack (kytara)', '2× kabel XLR', 'Mikrofon', 'Trsátka a kapodastr', 'Náhradní struny na kytaru', 'Stojan na kytaru'],
};
const packList = (k) => (Array.isArray(S.settings.pack?.[k]) ? S.settings.pack[k] : PACK_DEFAULT[k]);
function packItems(e) {
  const ins = instrOf(e);
  return [...new Set([...packList('vzdy'), ...(ins.includes('housle') ? packList('housle') : []), ...(ins.includes('zpev') ? packList('zpev') : []), ...(e.packExtra || [])].filter(Boolean))];
}
const MON3 = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
const ICON_CAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5z"/><path d="M3 12h18"/><circle cx="7.5" cy="17" r="1.6"/><circle cx="16.5" cy="17" r="1.6"/></svg>';
const ICON_WARN = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 2.5 1.8 20.5h20.4z" fill="#ff6b5e"/><path d="M12 9v5.5" stroke="#2a1214" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.4" fill="#2a1214"/></svg>';
const ICON_ASK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#f0c96a"/><path d="M9.3 9.4a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2.9-1.2 1.8v.4" stroke="#2b2316" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.3" fill="#2b2316"/></svg>';

// Řádek pod názvem karty: vždy začátek hraní (tučně) · skutečná adresa zkráceně (bez adresy místo).
const shortAddr = (a) => String(a || '').replace(/\b\d{3}\s?\d{2}\b/g, '').replace(/,\s*(Česko|Česká republika|Czechia)\s*$/i, '')
  .replace(/([\p{L}]+)-město\b/gu, '$1').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').replace(/,\s*$/, '').trim();
function cardMeta(e, quiet) {
  const t = isTime(e.start) ? `<b class="ev-time">${esc(e.start)}</b>` : quiet ? '' : '<span class="t-yellow">čas ?</span>';
  const where = e.address ? shortAddr(e.address) : e.place || '';
  // Na mobilu se místo celé adresy ukáže jen město (třeba „Zlín“), aby se vešlo.
  const town = where ? townOf(e) : '';
  const w = !where ? '' : town && town !== where ? `<span class="w-full">${esc(where)}</span><span class="w-town">${esc(town)}</span>` : esc(where);
  return [t, w || (quiet ? '' : '<span class="t-yellow">adresa ?</span>')].filter(Boolean).join('<span class="sep">·</span>') || '';
}
// Doprava jen malou ikonkou auta s částkou (u ceny „z toho“, u akce zdarma navíc).
const carSub = (ces) => (ces ? `<span class="pr-sub pr-car" title="doprava">${ICON_CAR}${money(ces)}</span>` : '');
function evCard(e, active = false) {
  const z = e.status === 'zruseno';
  const c = cat(e);
  const g = gaps(e);
  const lv = level(e);
  const miss = [...g.crit, ...g.soft].filter((x) => x !== 'kolize termínu' && x !== 'nesedí časy');
  const sep = '<span class="sep">·</span>';
  const parts = [
    miss.length ? `<span class="t-${lv === 'crit' ? 'red' : 'yellow'}">chybí ${esc(miss.join(', '))}</span>` : '',
    g.crit.includes('nesedí časy') ? '<span class="t-red">nesedí časy</span>' : '',
    g.crit.includes('kolize termínu') ? '<span class="t-red">kolize termínu</span>' : '',
    c === 'money' ? `<span class="t-purple">${isPast(e) ? 'odehráno, ' : ''}${total(e) - paid(e) > 0 ? 'čeká se na ' + money(total(e) - paid(e)) : 'čeká na platbu'}</span>` : `<span class="t-plain">${shortState(e)}</span>`,
    needsEet(e) ? '<span class="t-yellow">EET!</span>' : '',
  ].filter(Boolean).join(sep);
  const hon = num(e.fee?.honorar);
  const ces = num(e.fee?.cestovne);
  const price = z ? ''
    : isFree(e) ? `<span class="pr-main pr-free">Zdarma</span>${carSub(ces)}`
    : hon ? `<span class="pr-main">${money(hon)}</span>${carSub(ces)}`
    : `<span class="pr-none">cena ?</span>${carSub(ces)}`;
  return `<div class="evrow"><a class="ev c-${tone(e)} ${active ? 'active' : ''}" href="#/akce/${e.id}" ${active ? 'aria-current="true"' : ''}>
    <div class="datebox db-${tone(e)} ${isDate(e.date) ? '' : approxOf(e) ? 'approx' : 'nodate'}">${dateBox(e)}</div>
    <div class="ev-body">
      <span class="ev-title"><span class="${z ? 'strike' : ''}">${typeMeta(e.type).emo} ${esc(e.title || 'Bez názvu')}</span></span>
      <span class="ev-meta">${cardMeta(e, z || c === 'cancel' || c === 'done')}</span>
      <span class="ev-line">${parts}</span>
    </div>
    <span class="price">${price}</span>
  </a></div>`;
}
// Seznam karet s oddělovači měsíců.
function evList(list, activeId) {
  let last = '';
  const grp = !S.search.trim() && !S.ovDay && !S.ov;
  return list.map((e) => {
    const m = grp && cat(e) === 'money' ? 'money' : isDate(e.date) ? e.date.slice(0, 7) : approxOf(e) || 'bez';
    let head = '';
    if (m !== last) {
      last = m;
      head = `<div class="monthsep">${m === 'money' ? 'Čeká na peníze' : m === 'bez' ? 'Bez data' : m.length === 4 ? `rok ${m} · měsíc zatím není` : MONTHS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4)}</div>`;
    }
    return head + evCard(e, e.id === activeId);
  }).join('');
}

function creditInfo() {
  const c = num(S.settings.creditUsd);
  if (!c) return null;
  const used = num(S.settings.usageUsd);
  return { credit: c, used, left: Math.max(c - used, 0), pct: Math.max(0, Math.round(((c - used) / c) * 100)) };
}

const OV = [
  ['kriticke', 'red', 'Urgentně doplnit'],
  ['doplnit', 'yellow', 'Doplnit údaje'],
  ['poptavky', 'blue', 'Poptávky k potvrzení'],
  ['ok', 'green', 'Potvrzeno, vše v pořádku'],
  ['penize', 'purple', 'Čeká na peníze'],
  ['ghost', 'orange', 'Bez reakce'],
  ['hotovo', 'dkgreen', 'Hotovo'],
  ['zruseno', 'black', 'Zrušeno'],
  ['vse', 'all', 'Všechny akce'],
];

// Co se právě ukazuje: hledání (napříč všemi akcemi), vybraný den, dlaždice, nebo nadcházející akce.
function overviewItems() {
  const q = norm(S.search.trim());
  let l;
  let title = 'Nadcházející akce';
  if (q) {
    l = S.events.filter((e) => norm([e.title, e.place, e.address, contactsText(e.contacts), e.notes].join(' ')).includes(q));
    title = `Hledání „${S.search.trim()}“`;
  } else if (S.ovDay) {
    l = S.events.filter((e) => e.date === S.ovDay);
    title = fmtLong(S.ovDay);
  } else if (S.ov) {
    l = S.events.filter(BUCKET[S.ov]);
    title = OV.find((x) => x[0] === S.ov)[2];
  } else l = S.events.filter(isCurrent);
  l = l.slice().sort(byDate);
  if (q || S.ov === 'hotovo' || S.ov === 'penize' || S.ov === 'zruseno') l.reverse();
  // Akce bez data jsou nahoře, ať se na ně nezapomene – kromě „Bez odpovědi“, ty jsou úplně dole.
  const und = (e) => !sortDate(e);
  const gh = (e) => cat(e) === 'ghost';
  l = [...l.filter((e) => und(e) && !gh(e)), ...l.filter((e) => !und(e)), ...l.filter((e) => und(e) && gh(e))];
  // Odehrané a nezaplacené zůstávají v přehledu nahoře (nejstarší první), dokud nepřijdou peníze.
  if (!q && !S.ovDay && !S.ov) l = [...l.filter((e) => cat(e) === 'money'), ...l.filter((e) => cat(e) !== 'money')];
  return { l, title };
}
const searchBox = (ph) => `<div class="search sm">${icon('search', 16)}<label class="sr-only" for="hledat">Hledat</label>
  <input id="hledat" type="search" value="${esc(S.search)}" placeholder="${ph}" autocomplete="off"></div>`;
function listBody(activeId) {
  const { l } = overviewItems();
  return l.length ? `<div class="ev-list">${evList(l, activeId)}</div>`
    : `<p class="empty">${S.search ? 'Nic nenalezeno.' : S.ovDay ? `Volno. <a href="#/nova?date=${S.ovDay}">Přidat akci na tento den</a>` : 'Nic tu není. 🎻'}</p>`;
}
function overviewList() {
  const { l, title } = overviewItems();
  const clear = S.ov || S.ovDay || S.search ? '<button class="btn btn-sm btn-ghost" data-a="ov-clear">Zobrazit vše</button>' : '';
  return `<div class="section-h list-head"><h2 id="list-title">${esc(title)} <span class="tiny">${l.length}</span></h2>${searchBox('')}${clear}</div>
    <div id="list">${listBody()}</div>`;
}


/* ================= Upozornění u nečinných poptávek ================= */
// Poslední komunikace = nejnovější uložený e-mail (jinak založení akce).
const lastMailMs = (e) => { const m = (e.emails || []).map((x) => tsMs(x.at)).filter(Boolean); return m.length ? Math.max(...m) : tsMs(e.createdAt); };
function nudgeOf(e) {
  if (e.status !== 'poptavka' || isPast(e)) return null;
  const t = lastMailMs(e);
  if (!t) return null;
  const days = Math.floor((Date.now() - t) / 86400000);
  const n = (e.emails || []).length;
  const kind = n <= 3 ? (days >= 60 ? 'ghost' : '') : days >= 21 ? 'confirm' : '';
  if (!kind) return null;
  if (e.nudgeAt && Date.now() - tsMs(e.nudgeAt) < (kind === 'ghost' ? 60 : 21) * 86400000) return null;
  return { kind, days };
}
function nudgeText(e, nd) {
  return nd.kind === 'ghost' ? `Neozvali se ${nd.days} dní od poslední zprávy. Přesunout do „Bez reakce“?`
    : `Domluva se táhne a ${nd.days} dní je ticho. Termín držíme – zeptat se, jestli s ním počítají?`;
}
function nudgeBtns(e, nd) {
  return nd.kind === 'ghost'
    ? `<button class="btn btn-sm" data-a="nudge-ghost" data-v="${e.id}">Přesunout</button><button class="btn btn-sm btn-ghost" data-a="nudge-keep" data-v="${e.id}">Nechat</button>`
    : `<button class="btn btn-sm" data-a="nudge-mail" data-v="${e.id}">Připravit e-mail</button><button class="btn btn-sm btn-ghost" data-a="nudge-keep" data-v="${e.id}">Nechat</button>`;
}
function nudgesHtml() {
  const list = S.events.map((e) => ({ e, nd: nudgeOf(e) })).filter((x) => x.nd);
  const stale = S.events.filter((e) => e.status !== 'zruseno' && !isPast(e)).flatMap((e) => staleNotes(e).map((x) => ({ e, x })));
  const n = list.length + stale.length;
  if (!n) return '';
  const head = (e) => `<b><a href="#/akce/${e.id}">${esc(e.title)}</a>${isDate(e.date) ? ` · ${esc(fmtDate(e.date))}` : ''}</b>`;
  return `<section class="card inbox nudges"><div class="rowhead"><h2>Upozornění <span class="count">${n}</span></h2></div><ul class="inbox-list">${list.map(({ e, nd }) => `<li class="inbox-it"><div class="inbox-tx">${head(e)}<span class="small">${esc(nudgeText(e, nd))}</span></div><div class="btn-row tight">${nudgeBtns(e, nd)}</div></li>`).join('')}${stale.map(({ e, x }) => `<li class="inbox-it"><div class="inbox-tx">${head(e)}<span class="small">V poznámce je věta, která už neplatí (${esc(x.why)}): „${esc(x.s)}“</span></div><div class="btn-row tight">${staleBtns(e, x)}</div></li>`).join('')}</ul></section>`;
}

/* ================= Zastaralé věty v poznámkách ================= */
// Poznámka je jen text. Věta o kolizi s jinou akcí („ve stejný den je i …“) zastará, když se ta akce zruší nebo přesune.
const CLASH_RE = /stejn\S* (den|dni|dne|termín|datum)|koliz|souběh|ve stejn|zároveň (je|máme|hraj)|ten den (už )?(je|máme)/i;
// Věty: konec za . ! ? a velkým písmenem dál; zkratky (sv., nám., č. …) větu nekončí.
const sentencesOf = (t) => String(t || '').split(/(?<=[.!?])(?<![\s(](?:sv|nám|ul|č|tzv|např|cca|tj|apod|resp|ing|mgr|bc|dr|pí|p|st|ml|Sv|Nám|Ul)\.)\s+(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ])|\n+/).map((x) => x.trim()).filter(Boolean);
const SKIP_W = /^(svatb|koncert|akce|oslav|firem|vecir|vecirek|narozen|vystoup|hudb|poptav|kultur|restaur|zamek|kostel|obrad|hotel|centrum|namesti|ulice|stejn|termin|aplikac|zaroven|kolize)/;
function staleNotes(e) {
  if (!e.notes || !isDate(e.date)) return [];
  const keep = e.notesKeep || [];
  const others = S.events.filter((x) => x.id !== e.id);
  return sentencesOf(e.notes).filter((s2) => CLASH_RE.test(s2) && !keep.includes(s2)).map((s2) => {
    const w = norm(s2);
    // Jiná akce, kterou věta jmenuje (aspoň jedno výrazné slovo z jejího názvu).
    const hit = others.map((x) => ({ x, n: norm(x.title || '').split(/[^a-z0-9]+/).filter((t) => t.length >= 4 && !SKIP_W.test(t) && w.includes(t)).length }))
      .filter((y) => y.n).sort((a, b) => b.n - a.n)[0]?.x;
    if (hit) {
      if (hit.status === 'zruseno') return { s: s2, why: `akce „${hit.title}“ je zrušená` };
      if (hit.date !== e.date) return { s: s2, why: `akce „${hit.title}“ je ${isDate(hit.date) ? 'přesunutá na ' + fmtDate(hit.date) : 'bez data'}` };
      return null;
    }
    return clashes(e.date, e.id).length ? null : { s: s2, why: 'ten den už žádná jiná akce není' };
  }).filter(Boolean);
}
const staleBtns = (e, x) => `<button class="btn btn-sm" data-a="note-del" data-v="${e.id}" data-s="${esc(x.s)}">Smazat větu</button><button class="btn btn-sm btn-ghost" data-a="note-keep" data-v="${e.id}" data-s="${esc(x.s)}">Nechat</button>`;
const staleNotesHtml = (e) => staleNotes(e).map((x) => `<div class="stale-note"><span class="small">${ICON_WARN} Věta „${esc(x.s)}“ už nejspíš neplatí – ${esc(x.why)}.</span><span class="btn-row tight">${staleBtns(e, x)}</span></div>`).join('');
// Nejbližší potvrzená akce – velký box v přehledu, klik kamkoli otevře detail.
function nextEvent() {
  return S.events.filter((e) => ['potvrzeno', 'ceka', 'zaplaceno'].includes(e.status) && isDate(e.date) && e.date >= today() && !isPast(e)).sort(byDate)[0];
}
function nextBoxHtml() {
  const e = nextEvent();
  if (!e) return '';
  return `<section class="card nextbox" data-href="#/akce/${e.id}" tabindex="0" role="link" aria-label="Nejbližší akce: ${esc(e.title)} – otevřít detail">
    <div class="rowhead"><h2>Nejbližší akce</h2></div>
    ${heroSummary(e, true)}
  </section>`;
}

function viewOverview() {
  if (!S.loaded) return '<p class="loading">Načítám akce…</p>';
  const t = today();
  const y = S.year || +t.slice(0, 4);
  const yearEv = S.events.filter((e) => (e.date || '').startsWith(String(y)) && e.status !== 'zruseno' && e.status !== 'poptavka');
  // Od klientů (doprava je v ceně) → minus doprava řidičům → minus výdaje. U akcí zdarma je doprava náklad.
  const sum = { recv: 0, due: 0, drvPaid: 0, drvDue: 0, freeTravel: 0 };
  yearEv.forEach((e) => {
    const T = total(e);
    const P = Math.min(T, paid(e));
    const C = num(e.fee?.cestovne);
    sum.recv += P; sum.due += T - P;
    if (isFree(e)) sum.freeTravel += C;
    else if (e.status === 'zaplaceno') sum.drvPaid += C;
    else sum.drvDue += C;
  });
  const costs = yearEv.reduce((s2, e) => s2 + costsSum(e), 0) + sum.freeTravel;
  const net = sum.recv + sum.due - sum.drvPaid - sum.drvDue - costs;
  const cr = creditInfo();
  const tiles = OV.map(([k, cls, label]) => {
    const n = S.events.filter(BUCKET[k]).length;
    return `<button class="light ${cls} ${n || k === 'vse' ? '' : 'zero'}" data-a="ov" data-v="${k}" aria-pressed="${S.ov === k}">
      <span class="lamp" aria-hidden="true"></span><b>${n}</b><span>${label}</span></button>`;
  }).join('');
  return `
  <div class="inbox-wrap ${S.inboxOpen ? 'open' : ''}">${inboxHtml()}</div>
  ${nudgesHtml()}
  <div class="lights">${tiles}</div>
  ${cr && cr.pct < 20 ? `<p class="warnbox">Kredit Claude dochází: zbývá asi $${cr.left.toFixed(2)} z $${cr.credit.toFixed(2)} (${cr.pct} %). Dobijte ho na console.anthropic.com a v Nastavení upravte celkový kredit.</p>` : ''}
  <div class="ovgrid">
    ${nextBoxHtml()}
    <label class="ovsel-wrap"><span class="sr-only">Zobrazit</span><select id="ovsel" class="in ovsel" aria-label="Které akce zobrazit">
      <option value="" ${!S.ov ? 'selected' : ''}>Nadcházející akce${!S.ov && !S.search && !S.ovDay ? ` (${overviewItems().l.length})` : ''}</option>
      ${OV.map(([k, , label]) => `<option value="${k}" ${S.ov === k ? 'selected' : ''}>${esc(label)} (${S.events.filter(BUCKET[k]).length})</option>`).join('')}
    </select></label>
    <section class="card" id="ov-list">${overviewList()}</section>
    <div class="ovside">
      ${monthGrid('ovday', S.calDay, true)}
      <section class="card">
        <div class="row"><h2>Peníze</h2>
          <div class="yearsw"><button class="btn btn-icon btn-sm" data-a="year" data-v="-1" aria-label="Předchozí rok">${icon('left', 16)}</button>
          <strong>${y}</strong><button class="btn btn-icon btn-sm" data-a="year" data-v="1" aria-label="Další rok">${icon('right', 16)}</button></div></div>
        <table class="mtable">
          <thead><tr><th></th><th>Přijato</th><th>Ještě přijde</th></tr></thead>
          <tbody>
            <tr><th>Od klientů</th><td><b>${money(sum.recv)}</b></td><td>${money(sum.due)}</td></tr>
            <tr><th>Doprava řidiči</th><td>${neg(sum.drvPaid)}</td><td>${neg(sum.drvDue)}</td></tr>
            <tr><th>Výdaje k akcím</th><td colspan="2">${neg(costs)}${sum.freeTravel ? ` <span class="tiny">(vč. dopravy u akcí zdarma ${money(sum.freeTravel)})</span>` : ''}</td></tr>
            <tr class="tot"><th>Čistě za hraní</th><td colspan="2"><b>${money(net)}</b></td></tr>
          </tbody>
        </table>
        <span class="tiny">Doprava je součástí ceny. Pro daně se do příjmů počítá celá částka od klientů (export pro Evidenci příjmů).</span>
      </section>
    </div>
  </div>`;
}

/* ================= Kalendář ================= */

// Kalendář: v každém dni číslo a barevné tečky (jedna tečka = jedna akce). Klik na den vypíše jeho akce pod kalendářem.
function monthGrid(action, selDay, compact = false) {
  const t = today();
  const n = new Date();
  const m = S.month || { y: n.getFullYear(), m: n.getMonth() };
  const lead = (new Date(m.y, m.m, 1).getDay() + 6) % 7;
  const days = new Date(m.y, m.m + 1, 0).getDate();
  const by = {};
  S.events.forEach((e) => { if (isDate(e.date)) (by[e.date] = by[e.date] || []).push(e); });
  const we = (i) => (i % 7 >= 5 ? ' we' : '');
  let cells = '';
  for (let i = 0; i < lead; i++) cells += `<span class="day blank${we(i)}" aria-hidden="true"></span>`;
  for (let d = 1; d <= days; d++) {
    const ds = `${m.y}-${pad(m.m + 1)}-${pad(d)}`;
    const ev = (by[ds] || []).sort(byDate);
    const live = ev.filter((e) => e.status !== 'zruseno'); // zrušené akce se v kalendáři neukazují
    const cls = ['day', ds === t ? 'today' : '', ds === selDay ? 'sel' : '', live.length ? 'has' : ''].join(' ') + we(lead + d - 1);
    const tip = ev.map((e) => (e.start ? e.start + ' ' : '') + (e.title || 'Bez názvu') + (e.status === 'zruseno' ? ' (zrušeno)' : '')).join('\n');
    cells += `<button class="${cls}" data-a="${action}" data-v="${ds}" aria-pressed="${ds === selDay}" ${tip ? `title="${esc(tip)}"` : ''}
      aria-label="${d}. ${m.m + 1}.${live.length ? ', akcí: ' + live.length : ''}">
      <span class="num">${d}</span><span class="ctimes">${live.slice(0, 2).map((e) => `<span class="ct t-${tone(e)}">${esc(e.start || e.arrive || '•')}</span>`).join('')}${live.length > 2 ? `<span class="more">+${live.length - 2}</span>` : ''}</span>
    </button>`;
  }
  const tail = (7 - ((lead + days) % 7)) % 7;
  for (let i = 0; i < tail; i++) cells += `<span class="day blank${we(lead + days + i)}" aria-hidden="true"></span>`;
  const sel = selDay && selDay.startsWith(`${m.y}-${pad(m.m + 1)}`) ? (by[selDay] || []).sort(byDate) : null;
  const dayList = !sel ? '' : `<div class="daylist"><div class="daylist-h"><b>${esc(fmtLong(selDay))}</b><button class="linkbtn" data-a="${action}" data-v="${selDay}">zavřít</button></div>
    ${sel.length ? sel.map((e) => `<a class="dl-it" href="#/akce/${e.id}"><i class="dot dot-${tone(e)}"></i><span class="dl-t">${esc(e.start || e.arrive || '')}</span><span class="dl-n ${e.status === 'zruseno' ? 'strike' : ''}">${esc(e.title || 'Bez názvu')}${e.place || e.address ? `<span class="dl-p"> · ${esc(e.place || e.address)}</span>` : ''}</span></a>`).join('')
      : `<p class="small">Volno. <a href="#/nova?date=${selDay}">Přidat akci na tento den</a></p>`}</div>`;
  return `<section class="card ${compact ? 'calcard' : ''}" aria-label="Kalendář">
    <div class="cal-head">
      <button class="btn btn-icon ${compact ? 'btn-sm' : ''}" data-a="month" data-v="-1" aria-label="Předchozí měsíc">${icon('left')}</button>
      <h2 class="cal-title">${MONTHS[m.m]} ${m.y}</h2>
      <div class="btn-row tight"><button class="btn ${compact ? 'btn-sm' : ''}" data-a="month" data-v="0">Dnes</button>
      <button class="btn btn-icon ${compact ? 'btn-sm' : ''}" data-a="month" data-v="1" aria-label="Další měsíc">${icon('right')}</button></div>
    </div>
    <div class="weekdays" aria-hidden="true"><span>Po</span><span>Út</span><span>St</span><span>Čt</span><span>Pá</span><span class="we">So</span><span class="we">Ne</span></div>
    <div class="month cal2">${cells}</div>
    ${dayList}
    <div class="legend"><span><i class="dot dot-red"></i>urgentně doplnit</span><span><i class="dot dot-yellow"></i>doplnit</span><span><i class="dot dot-blue"></i>poptávka</span><span><i class="dot dot-green"></i>v pořádku</span><span><i class="dot dot-orange"></i>bez reakce</span><span><i class="dot dot-purple"></i>čeká na peníze</span><span><i class="dot dot-dkgreen"></i>hotovo</span></div>
  </section>`;
}


/* ================= Detail se seznamem ================= */

// Seznam vpravo v detailu ukazuje totéž co přehled (stejná dlaždice, den i hledání).
function viewSplit(id) {
  const { l, title } = overviewItems();
  return `<div class="split">
    <div class="split-main" data-ev="${esc(id)}">${viewDetail(find(id))}</div>
    <aside class="side card" aria-label="Seznam akcí">
      <div class="section-h"><h2 class="small" id="list-title">${esc(title)} <span class="tiny">${l.length}</span></h2></div>
      ${searchBox('Hledat…')}
      <div id="list" class="side-list">${listBody(id)}</div>
    </aside>
  </div>`;
}

/* ================= Detail ================= */

const delBtn = (what) => `<button type="button" class="ic-btn del" data-a="row-del" aria-label="Odebrat ${what}">${icon('trash', 15)}</button>`;

const contactEdit = (c = {}, needPhone = false) => `<div class="irow contact">
  <input class="ix strong" data-k="name" value="${esc(c.name)}" placeholder="Jméno" aria-label="Jméno">
  <input class="ix role" data-k="role" value="${esc(c.role)}" placeholder="role (nevěsta…)" aria-label="Role">
  <span class="wb c-line">${c.phone ? `<a class="ic-btn" href="tel:${esc(c.phone.replace(/\s/g, ''))}" aria-label="Zavolat">${icon('phone', 15)}</a>` : `<span class="ic-btn off" aria-hidden="true">${icon('phone', 15)}</span>`}<input class="ix one-line ${needPhone && !c.phone ? 'need' : ''}" data-k="phone" type="tel" value="${esc(c.phone)}" placeholder="telefon" aria-label="Telefon"></span>
  <span class="wb c-line">${c.email ? `<a class="ic-btn" href="mailto:${esc(c.email)}" aria-label="Napsat e-mail">${icon('mail', 15)}</a>` : `<span class="ic-btn off" aria-hidden="true">${icon('mail', 15)}</span>`}<input class="ix one-line" data-k="email" type="email" value="${esc(c.email)}" placeholder="e-mail" aria-label="E-mail"></span>
  <span class="wb c-line">${/^https?:\/\//.test(c.social || '') ? `<a class="ic-btn" href="${esc(c.social)}" target="_blank" rel="noopener" aria-label="Otevřít profil">${icon('at', 15)}</a>` : `<span class="ic-btn off" aria-hidden="true">${icon('at', 15)}</span>`}<input class="ix one-line" data-k="social" value="${esc(c.social)}" placeholder="FB / IG" aria-label="Facebook nebo Instagram"></span>
  ${delBtn('kontakt')}
</div>`;
const planEdit = (p = {}) => `<div class="irow plan tl-row ${p.auto ? 'auto' : ''}"><span class="tl-dot" aria-hidden="true"></span>
  <input class="ix time" data-k="time" type="time" value="${esc(p.time)}" aria-label="Čas">
  <input class="ix strong" data-k="what" value="${esc(p.what)}" placeholder="Co se děje" aria-label="Co se děje">
  <input class="ix small" data-k="music" value="${esc(p.music)}" placeholder="hudba" aria-label="Hudba">${delBtn('řádek')}</div>`;
const costEdit = (c = {}) => `<div class="irow cost">
  <input class="ix" data-k="label" value="${esc(c.label)}" placeholder="Za co / komu" aria-label="Za co">
  <input class="ix num" data-k="amount" inputmode="decimal" value="${esc(c.amount)}" placeholder="Kč" aria-label="Částka">${delBtn('výdaj')}</div>`;

// Časová osa akce: odjezd → na místě → začátek → (vlastní body harmonogramu) → konec.
const MAIN_TIMES = [['departure', 'Odjezd'], ['arrive', 'Na místě'], ['start', 'Začátek hraní'], ['end', 'Konec hraní']];
const AUTO_WHAT = new Set(['Odjezd', 'Příjezd na místo', 'Na místě', 'Začátek hraní', 'Konec hraní']);
const customPlan = (d) => (d.schedule || []).filter((x) => !AUTO_WHAT.has((x.what || '').trim()));
function timelineItems(d) {
  const tv = (k) => (k === 'arrive' ? arriveOf(d) : d[k]);
  const main = MAIN_TIMES.filter(([k]) => isTime(tv(k))).map(([k, l]) => ({ time: tv(k), what: l, music: '', main: k }));
  return [...main, ...customPlan(d).filter((x) => x.time || x.what)].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}
function timelineHtml(d, F) {
  const rank = { departure: 0, arrive: 1, start: 2, end: 9 };
  // Řadí se podle času; hlavní řádek bez času drží své místo vůči ostatním hlavním.
  let last = '';
  const main = MAIN_TIMES.map(([k, l]) => { const t = isTime(k === 'arrive' ? arriveOf(d) : d[k]) ? (k === 'arrive' ? arriveOf(d) : d[k]) : ''; const key = t || last; if (t) last = t; return { k, l, t, key, r: rank[k] }; });
  const items = [...main.map((m) => ({ ...m, type: 'main' })), ...customPlan(d).map((x) => ({ ...x, type: 'plan', key: x.time || '99', r: 5 }))]
    .sort((a, b) => (a.key || '').localeCompare(b.key || '') || a.r - b.r);
  const dep = d.departureAuto && d.departure ? '<span class="tiny muted">spočítáno z cesty</span>' : '';
  const arr = F.D && autoArrive(d) ? `<span class="tiny muted auto-t" title="${prepMinutes()} min před začátkem hraní">auto</span>` : '';
  return items.map((it) => (it.type === 'main'
    ? `<div class="tl-row main"><span class="tl-dot" aria-hidden="true"></span>${it.k === 'arrive' && arr ? F.input('arrive', autoArrive(d), '', 'time', 'time auto-val') : F.input(it.k, d[it.k], '', 'time', 'time ' + (it.k === 'arrive' ? (d.arrive || d.start ? '' : 'need') : ''))}<span class="tl-lbl">${it.l}${it.k === 'departure' && dep ? ' ' + dep : ''}${it.k === 'arrive' && arr ? ' ' + arr : ''}</span><span></span><span></span></div>`
    : planEdit(it))).join('');
}

// Pole formuláře: v detailu se ukládají hned (data-f), v Nové akci až tlačítkem (name).
function FB(mode) {
  const D = mode === 'detail';
  const attr = (n, v) => (D ? `data-f="${n}" data-v="${esc(v ?? '')}"` : `name="${n}" id="f-${n}"`);
  return {
    D,
    input: (n, v, ph = '', type = 'text', cls = '', extra = '') => `<input class="ix ${cls}" ${attr(n, v)} type="${type}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" aria-label="${esc(LABELS[n] || ph)}" ${extra}>`,
    area: (n, v, ph = '', cls = '') => `<textarea class="ix auto ${cls}" ${attr(n, v)} rows="1" placeholder="${esc(ph)}" aria-label="${esc(LABELS[n] || ph)}">${esc(v ?? '')}</textarea>`,
    select: (n, opts, v, label, cls = '') => `<select class="ix ${cls} ${n === 'status' ? (STATUS[v] || STATUS.poptavka).cls : ''}" ${D ? `data-f="${n}"` : `name="${n}" id="f-${n}"`} aria-label="${esc(label)}">${opts.map(([k, l]) => `<option ${n === 'status' && STATUS[k] ? `class="${STATUS[k].cls}"` : ''} value="${esc(k)}" ${k === (v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`,
  };
}
const cell = (label, html, cls = '') => `<label class="cell ${cls}"><span class="cl">${label}</span>${html}</label>`;
const addBtn = (list, label) => `<button type="button" class="btn btn-sm btn-ghost addrow" data-a="row-add" data-v="${list}">${icon('plus', 14)} ${label}</button>`;

// Řádky akce společné pro detail i Novou akci: Kde, Kdy, Kontakt, Harmonogram, Peníze, Co je potřeba vědět.
function eventRows(d, mode) {
  const F = FB(mode);
  const D = F.D;
  const fee = d.fee || {};
  const z = d.status === 'zruseno';
  const need = (ok) => (ok ? '' : 'need');
  const addr = d.address || d.place || '';
  const cs = d.contacts?.length ? d.contacts : [{}];
  const needPhone = !cs.some((c) => c.phone);
  const ti = D ? timeIssues(d) : [];
  const left = isDate(d.date) ? daysTo(d.date) : null;
  const soon = left === 0 ? 'dnes' : left === 1 ? 'zítra' : left > 1 ? `za ${left} dní` : left < 0 ? 'proběhlo' : '';
  const honVal = isFree(d) ? 'zdarma' : fee.honorar;
  const BS = D ? boxStates(d) : null;
  const extraInfo = [['spot', 'Kde hraje'], ['parking', 'Parkování'], ['planB', 'Plán B']].filter(([k]) => k !== 'planB' || d[k]);
  return `
  <section class="card rowcard ${stCls(BS?.kde)}">
    <div class="rowhead"><h2>Kde</h2></div>
    <div class="kde ${D && addr ? 'withmap' : ''}">
      <div class="kde-f">
        <div class="cells kde-cells">
          ${cell('Vyhledat místo', F.input('place', d.place, 'např. Vila Stiassni, Brno', 'text', need(d.place || d.address), 'autocomplete="off"'))}
          ${cell('Adresa', F.input('address', d.address, 'ulice a číslo, obec', 'text', need(d.address && (!D || isPreciseAddr(d))), 'data-ac="addr" autocomplete="off"'), 'acwrap')}
        </div>
        ${D && d.address && !isPreciseAddr(d) ? `<div class="hint t-red">Tohle je jen obec nebo místo bez čísla. Doplňte ulici a číslo, vyberte místo z návrhů, nebo <button class="linkbtn" data-a="addr-ok">potvrďte, že adresa stačí</button>.</div>` : ''}
        ${D ? `<div id="addr-sug">${addrSugHtml(d)}</div><div id="addr-check">${addrCheckHtml(d)}</div><div id="travel-line" class="small">${travelLine(d)}</div>`
          : `<input type="hidden" name="travelKm" value="${esc(d.travel?.km ?? '')}"><input type="hidden" name="travelMin" value="${esc(d.travel?.min ?? '')}"><input type="hidden" name="travelRate" value="${esc(d.travel?.rate ?? '')}"><input type="hidden" name="travelHr" value="${esc(d.travel?.hr ?? '')}">
            <div class="row" style="justify-content:flex-start"><button type="button" class="btn btn-sm" data-a="travel-form">Spočítat dopravu</button><span class="small" id="travel-out">${d.travel?.km ? travelText(d.travel) : ''}</span></div>`}
      </div>
      ${D && addr ? `<a class="mapthumb" href="${mapsDir(addr, d.geo)}" target="_blank" rel="noopener" title="Otevřít navigaci v Google Maps">
        <iframe title="Mapa" loading="lazy" tabindex="-1" referrerpolicy="no-referrer-when-downgrade" src="${mapsEmbed(d.geo ? `${d.geo.lat},${d.geo.lon}` : addr)}"></iframe>
        <span>${ICON_MAP} Google Maps</span></a>` : ''}
    </div>
  </section>

  <section class="card rowcard ${stCls(BS?.kdy)}">
    <div class="rowhead"><h2>Kdy a harmonogram${soon && !z ? ` <span class="soon">${soon}</span>` : ''}</h2>
      ${D && isDate(d.date) && !z ? `<a class="ic-btn gcal-btn" href="${esc(gcalLink(d))}" target="_blank" rel="noopener" data-a="gcal" aria-label="Přidat do Google Kalendáře" title="Google Kalendář">${ICON_CAL}</a>` : ''}</div>
    <div class="kdy-date">
      ${cell('Datum', F.input('date', d.date, '', 'date', need(isDate(d.date))))}
      ${!isDate(d.date) ? `<label class="approx-row"><span class="small">Přesné datum zatím není? Přibližně:</span>
        <input class="ix approx-in" ${D ? `data-f="dateApprox" data-v="${esc(approxInput(d.dateApprox))}"` : 'name="dateApprox" id="f-dateApprox"'} value="${esc(approxInput(d.dateApprox))}" placeholder="2027 nebo 5/2027" aria-label="Přibližný termín"></label>` : ''}
    </div>
    <div class="timeline ilist" data-list="schedule" id="rows-plan">${timelineHtml(d, F)}</div>
    ${addBtn('schedule', 'Přidat bod harmonogramu')}
    ${ti.map((x) => `<div class="hint t-red">⚠ ${esc(x)}</div>`).join('')}
    ${(d.dateHistory || []).map((h) => `<span class="oldterm"><s>${esc(fmtDate(h.date))}${h.start ? ' ' + esc(h.start) : ''}</s> · ${esc(h.reason || 'bez udání důvodu')}</span>`).join('')}
    ${D ? '' : `<div id="clash">${clashHtml(clashes(d.date, d.id))}</div>`}
  </section>

  <section class="card rowcard ${stCls(BS?.kontakt)}">
    <div class="rowhead"><h2>Kontakt</h2>${needPhone ? '<span class="tiny t-red">chybí telefon</span>' : ''}</div>
    <div class="chead" aria-hidden="true"><span>Jméno</span><span>Role</span><span>Telefon</span><span>E-mail</span><span>FB / IG</span><span></span></div>
    <div class="ilist" data-list="contacts" id="rows-contact">${cs.map((c) => contactEdit(c, needPhone)).join('')}</div>
    ${addBtn('contacts', 'Další kontakt')}
  </section>

  <section class="card rowcard ${stCls(BS?.penize)}">
    <div class="rowhead"><h2>Peníze</h2></div>
    <div class="cells money6">
      ${cell('Honorář', `<span class="wb">${F.input('fee.honorar', honVal, 'doplnit', 'text', 'num ' + (isFree(d) ? 'free' : need(num(fee.honorar))), 'inputmode="text"')}<button type="button" class="chipbtn ${isFree(d) ? 'on' : ''}" data-a="${D ? 'free' : 'free-form'}" aria-pressed="${isFree(d)}">Zdarma</button></span>`)}
      ${cell(`<span title="${d.travel?.km ? esc(travelFormula(d.travel)) : 'Spočítá se z adresy'}">Doprava (v ceně)</span>`, F.input('fee.cestovne', fee.cestovne, '0', 'text', 'num', 'inputmode="decimal"'))}
      ${cell('Záloha', F.select('fee.zalohaRequired', [['', 'zatím nevíme'], ['ano', 'ano, posílá se'], ['ne', 'neposílá se']], fee.zalohaRequired || '', 'Záloha'))}
      ${fee.zalohaRequired === 'ano' ? cell('Výše zálohy', F.input('fee.zaloha', fee.zaloha, '0', 'text', 'num', 'inputmode="decimal"')) : ''}
      ${cell('Platba', F.select('fee.method', Object.entries(PAY), fee.method || 'faktura', 'Způsob platby'))}
    </div>
    ${D ? `<div class="row" style="justify-content:flex-start">
      ${fee.zalohaRequired === 'ano' ? `<label class="check"><input type="checkbox" data-c="zaloha" ${fee.zalohaPaid ? 'checked' : ''}> Záloha přijata</label>` : ''}
      ${ONSITE.includes(fee.method) ? `<label class="check"><input type="checkbox" data-c="eet" ${fee.eet ? 'checked' : ''}> Zaevidováno v EET</label>` : ''}
      ${fee.paidAt ? `<span class="tiny">Zaplaceno ${esc(fmtDate(fee.paidAt))}</span>` : ''}
      ${d.status !== 'zaplaceno' && !z && total(d) ? '<button class="btn btn-sm" data-a="paid">Označit jako zaplaceno</button>' : ''}</div>
` : ''}
    <details class="costs" ${D ? '' : ''}><summary>Výdaje k akci${(d.costs || []).length ? ` · ${(d.costs || []).length} · −${money(costsSum(d))}${D ? ` · čistě zbude ${money(total(d) - num(fee.cestovne) - costsSum(d))}` : ''}` : ''}</summary>
      <div class="ilist" data-list="costs" id="rows-cost">${(d.costs || []).map(costEdit).join('')}</div>
      ${addBtn('costs', 'Přidat výdaj')}
    </details>
  </section>

  <section class="card rowcard ${stCls(BS?.info)}">
    <div class="rowhead"><h2>Co je potřeba vědět</h2></div>
    <div class="infogrid rows"><div class="cell inline"><span class="cl">Obsazení</span><span class="ichips">${instrChips(instrOf(d), D ? 'inst' : 'inst-f')}${D ? '' : `<input type="hidden" name="instruments" value="${esc(instrOf(d).join(','))}">`}</span></div>
      ${!D || d.type === 'Svatba' ? `<div class="cell inline"><span class="cl">Obřad${D ? '' : ' (u svatby)'}</span><span class="ichips">${F.select('ceremony', [['', 'nevíme'], ...Object.entries(CEREMONY)], d.ceremony || '', 'Obřad', 'chipsel')}</span></div>` : ''}
      ${infoFor(d).map(([k, l]) => cell(l, F.area('info.' + k, d.info?.[k], 'doplnit', k === 'repertoar' ? need(d.info?.repertoar) : ''), 'inline')).join('')}
      ${extraInfo.map(([k, l]) => cell(l, F.area(k, d[k], 'doplnit'), 'inline')).join('')}</div>
  </section>`;
}

// Doprava = tam i zpět: km jedna cesta × 2 × sazba (+ čas jízdy × hodinová sazba).
const travelFormula = (t) => `tam i zpět ${t.km * 2} km × ${t.rate || 6} Kč${t.hr ? ` + ${fmtDur(t.min * 2)} jízdy × ${t.hr} Kč/h` : ''}`;
const travelText = (t) => `Doprava: <b>${money(travelCost(t))}</b> <span class="tiny">· ${t.km} km, ${esc(fmtDur(t.min))}</span>`;
// Mapy.com (Seznam): česká místa, podniky i adresy. Bez klíče se použije OpenStreetMap (Photon).
const MAPY = 'https://api.mapy.com/v1/';
const mapyKey = () => (S.settings.mapyKey || '').trim();
const zipFmt = (z) => (/^\d{5}$/.test(z || '') ? z.slice(0, 3) + ' ' + z.slice(3) : z || '');
function mapyItem(i) {
  const rs = i.regionalStructure || [];
  const pick = (t) => rs.find((r) => r.type === t)?.name || '';
  const town = pick('regional.municipality');
  const part = rs.filter((r) => r.type === 'regional.municipality_part').map((r) => r.name);
  const street = pick('regional.street');
  const num = pick('regional.address');
  const line1 = street ? `${street} ${num}`.trim() : num ? `${part[0] || town} ${num}` : '';
  const hasNum = !!num;
  const addr = line1 ? [line1, [zipFmt(i.zip), town].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
  const isPoi = i.type === 'poi';
  return {
    name: isPoi ? i.name : '', label: i.label || '', town, parts: part,
    text: addr || (isPoi ? [i.name, town].filter(Boolean).join(', ') : i.name + (town && town !== i.name ? ', ' + town : '')),
    precise: hasNum, lat: i.position?.lat, lon: i.position?.lon, type: i.type, poi: isPoi && norm(i.name) !== norm(town),
  };
}
async function mapySuggest(q, limit = 6) {
  const lat = S.settings.homeLat || 49.2;
  const lon = S.settings.homeLon || 16.6;
  const u = `${MAPY}suggest?lang=cs&limit=${limit}&type=poi,regional.address,regional.street,regional.municipality&preferNear=${lon},${lat}&query=${encodeURIComponent(q)}&apikey=${encodeURIComponent(mapyKey())}`;
  return (await mapyFetch(u)).map(mapyItem).filter((x) => x.lat);
}
// Volání Mapy.com; když selže (špatný klíč, omezení na doménu…), zapamatuje si chybu, ať ji aplikace může ukázat.
async function mapyFetch(u) {
  const res = await fetch(u);
  if (!res.ok) { S.mapyErr = res.status; throw new Error('Mapy.com: chyba ' + res.status); }
  S.mapyErr = 0;
  return (await res.json()).items || [];
}
async function photonSuggest(q, limit = 6) {
  const lat = S.settings.homeLat || 49.2;
  const lon = S.settings.homeLon || 16.6;
  const res = await fetch(`https://photon.komoot.io/api/?limit=${limit}&lat=${lat}&lon=${lon}&q=${encodeURIComponent(q)}`);
  const data = await res.json();
  return (data.features || []).map((f) => {
    const pr = f.properties || {};
    return { name: pr.name && pr.name !== pr.street && pr.name !== (pr.city || pr.town || pr.village) ? pr.name : '', label: '', town: pr.city || pr.town || pr.village || '', parts: [pr.district, pr.locality].filter(Boolean),
      text: acFormat(pr), precise: !!pr.housenumber, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], street: pr.street || '',
      poi: !!(pr.name && pr.name !== pr.street && pr.osm_key !== 'place' && pr.name !== (pr.city || pr.town || pr.village)) };
  });
}
const placeSearch = (q, limit) => (mapyKey() && !S.mapyErr ? mapySuggest(q, limit).catch(() => photonSuggest(q, limit)) : photonSuggest(q, limit));
// Zastávky a parkoviště nejsou místo, kde se hraje.
const NOT_VENUE = /zast[aá]vka|n[aá]dra[zž][ií]|parkovi[sš]t[eě]|ulice|bankomat/i;

// Když je jen název místa („Utopie Brno“), najde ho na mapě a nabídne až 3 přesné adresy k potvrzení.
// Výsledek musí sedět na obec i na název z dotazu, jinak radši nic.
const addrTried = new Map();
const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stem = (w) => (w.length > 4 ? w.slice(0, w.length - 1) : w);
// Místa, kde se v obci obvykle hraje, když přesný název na mapě není.
const VENUES = ['kulturní', 'kulturní dům', 'sál', 'sokolovna', 'obecní dům', 'hostinec', 'restaurace', 'zámek', 'statek', 'obecní úřad', 'kostel'];
const NOT_PLACE = /studánk|pramen|hřiště|jez|prodej|potravin|bankomat|zastávk|parkovišt|nádraž|lékař|ordinac|kontejner|socha|kříž|pomník/i;
// Slova, podle kterých poznáme, že jde o druh místa (ne o jméno pořadatele).
const VENUE_WORD = /kultur|d[uů]m|s[aá]l|statek|sokol|hosp|hostin|restaur|z[aá]mek|zahrad|park|kostel|kaple|obecn|are[aá]l|hotel|penzion|vina[rř]|sklep|klub|divadl|amfit|n[aá]m[eě]st|trh|tr[zž]n|farm|ml[yý]n|stodol|chr[aá]m|kl[aá][sš]ter|hasi[cč]/i;
// Štítky z mapy, které označují místo, kde se dá hrát.
const VENUE_OK = /bazilik|poutn|restaura|hostin|hospod|pohostin|kultur|s[aá]l|sokol|z[aá]mek|statek|obecn|spr[aá]vn[ií] [uú]řad|kostel|kaple|hotel|penzion|vina[rř]|sklep|klub|bar|divadl|kino|amfit|are[aá]l|farm|ml[yý]n|stodol|zahrad|park|chr[aá]m|kl[aá][sš]ter|spole[cč]ensk|spolkov|hasi[cč]|historick[aá] budova|trh/i;
async function mapyGeocode(q, type, limit) {
  return (await mapyFetch(`${MAPY}geocode?lang=cs&limit=${limit}&type=${type}&query=${encodeURIComponent(q)}&apikey=${encodeURIComponent(mapyKey())}`)).map(mapyItem);
}
const useMapy = () => mapyKey() && !S.mapyErr;
// Hledání v jedné obci. Mapy.com umí omezit na obec, OpenStreetMap dostane obec do dotazu.
async function searchIn(q, town, limit) {
  if (useMapy()) {
    try { return (await mapyFetch(`${MAPY}suggest?lang=cs&limit=${limit}&type=poi&query=${encodeURIComponent(q)}&locality=${encodeURIComponent(town)}&apikey=${encodeURIComponent(mapyKey())}`)).map(mapyItem).filter((x) => x.lat); } catch { /* OpenStreetMap */ }
  }
  return photonSuggest(`${q} ${town}`, limit);
}
// Která slova z dotazu jsou obec (může jich být víc se stejným jménem, pak nabídne obě).
async function findTowns(tokens) {
  for (const w of tokens) {
    let towns = [];
    if (useMapy()) {
      try { towns = (await mapyGeocode(w, 'regional.municipality', 3)).filter((x) => norm(x.text).startsWith(stem(norm(w)))); } catch { /* OpenStreetMap */ }
    }
    if (!towns.length && !useMapy()) {
      towns = (await photonSuggest(w, 5)).filter((x) => !x.precise && norm(x.name || x.text).startsWith(stem(norm(w)))).map((x) => ({ ...x, text: x.name || x.text }));
    }
    if (towns.length) return towns.slice(0, 2).map((t) => ({ ...t, word: w }));
  }
  return [];
}

// Návrh adresy, když je u akce jen místo („Utopie Brno“, „Hostěnice kulturní dům“).
// 1) přesná shoda názvu i obce, 2) podobná místa v obci (sál, hostinec, obecní úřad…), 3) jinak řekne, že nic nenašel, a nabídne hledat jinak.
async function suggestAddress(e, query) {
  if (!e || (e.address && isPreciseAddr(e)) || e.status === 'zruseno') return;
  const q = (query || S.addrQ[e.id] || e.place || e.address || '').trim();
  if (!q) return;
  const k = e.id + '|' + q + '|' + (useMapy() ? 'mapy' : 'osm');
  if (addrTried.has(k)) return;
  sugLast[e.id] = k;
  addrTried.set(k, { state: 'busy', q });
  paintSug(e);
  let out;
  try {
    const tokens = q.split(/[\s,;()/–\-]+/).filter((w) => w.length >= 3);
    const words = tokens.map(norm);
    const items = await placeSearch(q, 10);
    let list = items.filter((x) => {
      if (!x.precise && !x.poi) return false;
      if (NOT_VENUE.test(x.label) || NOT_PLACE.test(x.label)) return false;
      const town = norm([x.town, ...x.parts].join(' '));
      const rest = norm([x.name, x.label, x.street, x.text].join(' '));
      const townHit = words.filter((w) => town.includes(stem(w)));
      const other = words.filter((w) => !townHit.includes(w));
      // Jen obec („Velehrad“) není místo: na to se nabídnou místa v obci níž.
      return townHit.length > 0 && other.length > 0 && other.some((w) => rest.includes(stem(w)));
    }).filter((x, i, a) => a.findIndex((y) => y.text === x.text && y.name === x.name) === i).slice(0, 4);
    let mode = 'exact';
    let townName = '';
    let rest = '';
    // Název bez obce („Pivnice u Vemenače“): když má mapa místo přesně tohoto jména, nabídne ho, ale s obcí a upozorněním.
    if (!list.length && words.length && words.some((w) => w.length >= 4 && !VENUE_WORD.test(w))) {
      const loose = items.filter((x) => x.poi && !NOT_VENUE.test(x.label) && !NOT_PLACE.test(x.label) && words.every((w) => norm(x.name || '').includes(stem(w))))
        .filter((x, i, a) => a.findIndex((y) => y.text === x.text && y.name === x.name) === i).slice(0, 4);
      if (loose.length) { list = loose; mode = 'notown'; }
    }
    if (!list.length) {
      const towns = await findTowns(tokens);
      townName = towns.map((t) => t.text).filter((x, i, a) => a.indexOf(x) === i).join(' / ');
      const found = [];
      for (const t of towns) {
        const restT = tokens.filter((w) => w !== t.word);
        rest = restT.join(' ');
        const venueIntent = !restT.length || restT.some((w) => VENUE_WORD.test(w));
        // U druhu místa („kulturní dům“) nabídne i jiná místa v obci, kde se hraje. U jména člověka („Lutyňský Martin“) ne.
        const queries = (venueIntent ? [rest, ...restT.filter((w) => w.length >= 4).map((w) => stem(norm(w))), ...VENUES] : [rest]).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
        for (const qq of queries) {
          const r = await searchIn(qq, t.text, 8);
          r.filter((x) => norm([x.town, ...x.parts, x.text].join(' ')).includes(stem(norm(t.word))) && (x.precise || x.poi) && !NOT_PLACE.test(x.label) && !NOT_VENUE.test(x.label)
            && (venueIntent ? VENUE_OK.test(x.label + ' ' + x.name) : restT.some((w) => norm(x.name).includes(stem(norm(w))))))
            .forEach((x) => { if (!found.some((y) => y.name === x.name && y.text === x.text)) found.push(x); });
          if (found.length >= 5) break;
        }
      }
      list = found.slice(0, 5);
      mode = list.length ? 'similar' : 'none';
    }
    out = { state: 'done', q, list, mode, town: townName, rest };
  } catch (err) {
    out = { state: 'done', q, list: [], mode: 'none', err: err.message };
  }
  addrTried.set(k, out);
  paintSug(e);
}
// Poslední hledání u akce (klíč se nemění, ani když Mapy.com během hledání selžou a přepne se na OpenStreetMap).
const sugLast = {};
const sugKey = (e) => sugLast[e.id] || '';
function paintSug(e) {
  const box = document.getElementById('addr-sug');
  if (box && route().id === e.id && document.activeElement?.id !== 'addr-q') box.innerHTML = addrSugHtml(e);
}
// Kontrola zadané adresy: najde ji na mapě, uloží přesné souřadnice pro Google Maps a upozorní, když něco nesedí.
const addrCheck = new Map();
const km = (a, b) => { const R = 6371; const r = Math.PI / 180; const dLa = (b.lat - a.lat) * r; const dLo = (b.lon - a.lon) * r;
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2)); };
async function checkAddress(e) {
  if (!e || !e.address || !useMapy() || e.status === 'zruseno') return;
  const k = e.id + '|' + e.address;
  // Každou adresu ověří jen jednou (starší kontrolu místa z v0.14 a dřív jednou zopakuje – měla chybu).
  if (addrCheck.has(k) || (e.geoCheck?.q === e.address && !staleGeoWarn(e))) return;
  addrCheck.set(k, { state: 'busy' });
  let res;
  try {
    const hits = await mapyGeocode(e.address, 'regional.address,regional.street,regional.municipality,poi', 5);
    const addrN = norm(e.address);
    const inAddr = (x) => x.town && (addrN.includes(stem(norm(x.town))) || x.parts.some((p) => addrN.includes(stem(norm(p)))));
    // Přednost má výsledek z obce, která je v adrese napsaná.
    const h = hits.find((x) => inAddr(x) && x.precise) || hits.find(inAddr) || hits[0];
    if (!h) res = { state: 'warn', msg: 'Adresu jsem na mapě nenašel. Zkontrolujte ji, než vyjedete.' };
    else {
      const townInAddr = inAddr(h);
      res = { state: 'ok', found: (h.name && h.type === 'poi' ? h.name + ', ' : '') + h.text, lat: h.lat, lon: h.lon };
      if (!h.precise && h.type !== 'poi') res = { ...res, state: 'warn', msg: `Ulici ani číslo jsem nenašel, na mapě je jen obec ${h.town || h.text}. Zkontrolujte adresu.` };
      else if (!townInAddr) res = { ...res, state: 'warn', msg: `Tuhle adresu jsem v obci, která je v ní napsaná, na mapě nenašel. Nejpodobnější je v obci ${h.town}. Zkontrolujte ji, než vyjedete.` };
      // Sedí obec z adresy s místem akce? (např. místo „Olomouc“ a adresa na druhém konci republiky)
      if (res.state === 'ok' && e.place) {
        const PLACE_W = /^(nam|namesti|pred|nad|pod|pri|kostel|kostelem|kaple|zamek|zamku|ulice|ulici|park|parku|areal|sal|dum|domu|hotel|restaurace|centrum|kulturni|spolecensky|sv|svateho|svate|vila|mlyn|stodola|statek|farma|alternativne)$/;
        const placeN = norm(e.place);
        const ht = stem(norm(h.town || ''));
        // Obec z adresy je v názvu místa → sedí. Jinak hledá obec nejdřív v poslední části („…, Brno“).
        const last = townOfQuery(e.place);
        const tokens = ht && placeN.includes(ht) ? [] : [...(last ? [last] : []), ...e.place.split(/[\s,;()/–\-]+/)]
          .filter((w, i, a) => w.length >= 3 && !PLACE_W.test(norm(w)) && a.indexOf(w) === i);
        const towns = tokens.length ? await findTowns(tokens) : [];
        const same = (t) => norm(t.text) === norm(h.town) || norm(h.town).startsWith(norm(t.text)) || norm(t.text).startsWith(norm(h.town));
        const t = towns.some(same) ? null : towns[0];
        if (t && km(t, h) > 25) res = { ...res, state: 'warn', msg: `U místa je „${e.place}“, ale adresa leží v obci ${h.town}, asi ${Math.round(km(t, h))} km od ${t.text}. Zkontrolujte, která platí.` };
      }
    }
  } catch { addrCheck.set(k, { state: 'fail' }); return; } // bez opakování dokola
  addrCheck.set(k, res);
  const at = new Date().toISOString();
  if (res.state === 'ok') {
    // Adresa sedí: uloží přesné souřadnice, aby Google Maps navigovaly přesně na místo.
    await updateDoc(evRef(e.id), { ...(e.geo ? {} : { geo: { lat: res.lat, lon: res.lon } }), geoCheck: { q: e.address, at, v: 2 }, updatedAt: serverTimestamp() }).catch(() => {});
  } else {
    // Pochybnost se uloží, aby akce svítila červeně i v přehledu, dokud ji nepotvrdíte.
    await updateDoc(evRef(e.id), { geoCheck: { q: e.address, at, v: 2, warn: res.msg, found: res.found || '' }, updatedAt: serverTimestamp() }).catch(() => {});
  }
}
const staleGeoWarn = (e) => !!e.geoCheck?.warn?.startsWith('U místa') && e.geoCheck.v !== 2;
const addrWarn = (e) => (e.address && e.geoCheck?.q === e.address && e.geoCheck.warn && !e.geoCheck.confirmed && !staleGeoWarn(e) ? e.geoCheck : null);
function addrCheckHtml(e) {
  if (!e.address) return '';
  const w = addrWarn(e);
  if (w) return `<div class="warnbox small">⚠ ${esc(w.warn)}${w.found ? `<br>Na mapě: <b>${esc(w.found)}</b>` : ''}
    <div class="btn-row tight" style="margin-top:6px"><a class="btn btn-sm" href="${mapsDir(e.address)}" target="_blank" rel="noopener">${ICON_MAP} Ukázat v Google Maps</a>
    <button class="btn btn-sm" data-a="addr-ok">Adresa je správně</button></div></div>`;
  if (e.geoCheck?.q === e.address && e.geoCheck.confirmed) return '<span class="tiny t-green">✓ Adresu jste potvrdil</span>';
  if (e.geoCheck?.q === e.address && !e.geoCheck.warn) return '<span class="tiny t-green">✓ Adresa ověřená na mapě</span>';
  return '';
}

function addrSugHtml(e) {
  if ((e.address && isPreciseAddr(e)) || e.status === 'zruseno' || (!e.place && !e.address && !S.addrQ[e.id])) return '';
  const R = addrTried.get(sugKey(e));
  if (!R || R.hidden) return '';
  if (R.state === 'busy') return '<div class="sugline small">📍 Hledám místo na mapě…</div>';
  const { list, mode, town, rest, q } = R;
  const open = !!S.sugOpen[e.id];
  const line = list.length ? `📍 ${list.length === 1 ? 'Našel jsem 1 návrh adresy' : `Našel jsem ${list.length} ${list.length < 5 ? 'návrhy' : 'návrhů'} adresy`}` : '📍 Na mapě jsem nic nenašel';
  const head = mode === 'exact' ? 'Na mapě jsem našel:'
    : mode === 'notown' ? `<b class="t-yellow">V názvu chybí obec.</b> Na mapě je místo tohoto jména${list.length > 1 ? ' ve více obcích' : ''} – zkontrolujte obec, než ho vyberete:`
    : mode === 'similar' ? (rest ? `„${esc(rest)}“ v obci ${esc(town)} na mapě není. Nemysleli jste některé z míst v obci?` : `„${esc(q)}“ je jen obec. Kde přesně se hraje? Místa v obci:`)
    : town ? `„${esc(rest || q)}“ v obci ${esc(town)} na mapě není a nic podobného tam není.`
    : `„${esc(q)}“ jsem na mapě nenašel.`;
  const err = S.mapyErr ? `<span class="tiny err">Mapy.com teď nefungují (chyba ${S.mapyErr}), hledám přes OpenStreetMap. Zkontrolujte klíč v Nastavení.</span>` : '';
  return `<div class="sugwrap"><button type="button" class="sugline ${list.length ? '' : 'none'}" data-a="sug-toggle" aria-expanded="${open}">${line} <span aria-hidden="true">${open ? '▴' : '▾'}</span></button>
    ${open ? `<div class="sugpop"><span class="small">${head}</span>${err}
      ${list.map((x, i) => `<button class="sugopt" data-a="addr-use" data-v="${i}"><b>${esc(x.name || x.text)}</b>${x.label ? ` <span class="tiny">${esc(x.label)}</span>` : ''}${mode === 'notown' && x.town ? `<br><span class="t-yellow small">obec: <b>${esc(x.town)}</b></span>` : ''}${x.name ? `<br><span class="small">${esc(x.text)}</span>` : ''}</button>`).join('')}
      <form class="addtask" id="addr-search"><label class="sr-only" for="addr-q">Hledat jinak</label>
        <input class="in" id="addr-q" value="${esc(q)}" placeholder="např. obecní úřad Hostěnice"><button class="btn btn-sm" type="submit">Hledat jinak</button></form>
      <div class="row"><button class="btn btn-sm btn-ghost" data-a="addr-no">${list.length ? 'Nic z toho' : 'Zavřít'}</button>${useMapy() ? mapyLogo() : ''}</div></div>` : ''}</div>`;
}
// Mapy.com vyžadují u výsledků hledání své logo (jejich podmínky).
const mapyLogo = () => '<a class="mapylogo" href="https://mapy.com/" target="_blank" rel="noopener" title="Hledání: Mapy.com"><img src="https://api.mapy.com/img/api/logo.svg" alt="Mapy.com" height="12"></a>';

function travelLine(e) {
  if (S.travelBusy === e.id) return '<span class="tiny">Počítám cestu…</span>';
  const t = e.travel;
  if (t?.km) {
    return `<span class="travel" title="${esc(travelFormula(t))}">Doprava: <b>${money(num(e.fee?.cestovne) || travelCost(t))}</b> <span class="tiny">· ${t.km} km, ${esc(fmtDur(t.min))}${t.approx ? ' · orientačně podle obce' : ''}</span></span>`;
  }
  if (!e.address && !e.place) return '';
  if (!S.settings.homeLat) return '<a class="small" href="#/nastaveni">Vyplňte v Nastavení, odkud jezdíte, a doprava se spočítá sama</a>';
  if (S.travelErr[e.id]) return `<span class="tiny err">${esc(S.travelErr[e.id])}</span> <button class="btn btn-sm btn-ghost" data-a="travel">Zkusit znovu</button>`;
  return '';
}

// Nejdůležitější věci hned nahoře: kdy a kdy vyjet, pak čas na místě, hraní a cesta.
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Město akce z adresy (poslední část bez PSČ; „Brno-město“ → Brno, „Praha 5“ → Praha), jinak z místa.
function townOf(e) {
  let t = townOfQuery(e.address || '') || '';
  if (!t && e.place) { const segs = e.place.split(',').map((x) => x.trim()).filter(Boolean); t = segs.length > 1 ? segs[segs.length - 1] : ''; }
  t = t.replace(/\s*-\s*(město|venkov)$/i, '').replace(/^(Brno|Praha|Ostrava|Plzeň|Olomouc|Liberec|Pardubice)[\s-].*$/i, '$1').replace(/\s+\d+$/, '').trim();
  return t;
}
// Přípona nadpisu: „, Brno – 18:00“ (město, když už v názvu není; čas hraní).
function titleSuffix(e) {
  const town = townOf(e);
  const parts = [];
  if (town && !norm(e.title || '').includes(norm(town))) parts.push(', ' + esc(town));
  if (isTime(e.start)) parts.push(' – ' + esc(e.start));
  return parts.join('');
}
// Souhrn nahoře: kdy, odjezd, kde, co, kontakt – jedna velikost písma, tučně jen datum a čas odjezdu.
function heroSummary(e, full = false) {
  const z = e.status === 'zruseno';
  const past = isPast(e);
  const miss = (t) => `<span class="hs-miss">${t}</span>`;
  const left = isDate(e.date) ? daysTo(e.date) : null;
  const rel = left === null || left < 0 ? '' : left === 0 ? 'dnes' : left === 1 ? 'zítra' : `za ${left} ${left < 5 ? 'dny' : 'dní'}`;
  const date = isDate(e.date) ? `<b>${cap(WD[toDate(e.date).getDay()])} ${toDate(e.date).getDate()}. ${toDate(e.date).getMonth() + 1}. ${toDate(e.date).getFullYear()}</b>${rel ? ` · ${rel}` : ''}`
    : approxOf(e) ? `${cap(approxText(approxOf(e)))} · přesné datum zatím není` : miss('datum chybí');
  const times = [e.start ? `hraní <b>${esc(e.start)}${e.end ? '–' + esc(e.end) : ''}</b>` : miss('čas hraní ?'), arriveOf(e) ? `na místě ${esc(arriveOf(e))}` : ''].filter(Boolean).join(' · ');
  const dep = departureText(e);
  const depWhy = !e.travel?.min ? (e.address || e.place ? 'cesta se počítá' : 'chybí adresa') : 'chybí čas';
  // Kde: tučně adresa (ulice a číslo), pak obec, název místa až nakonec.
  const segs = (e.address || '').split(',').map((x) => x.trim()).filter(Boolean);
  const street = segs[0] || '';
  const town = townOf(e);
  let place = e.place && !norm(e.place).includes(norm(street || '#')) ? e.place : '';
  if (place && town) place = place.replace(new RegExp(',\\s*' + town.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i'), '');
  if (place && town && norm(place) === norm(town)) place = '';
  const where = street ? `<b>${esc(street)}</b>${town ? ', ' + esc(town) : ''}${place ? ` <span class="hs-soft">· ${esc(place)}</span>` : ''}` : e.place ? `${esc(e.place)} · ${miss('adresa ?')}` : miss('místo ?');
  const ins = instrOf(e);
  const what = [esc(e.type || 'Jiné'), e.type === 'Svatba' && e.ceremony ? esc(CEREMONY[e.ceremony].toLowerCase()) : '', ins.length ? `<b>${esc(instrText(ins).replace(/[🎻🎤🎸]/gu, '').trim())}</b>` : miss('obsazení ?')].filter(Boolean).join(' · ');
  const tel = (c) => (c.phone ? `<a class="tel" href="tel:${esc(c.phone.replace(/\s/g, ''))}"><b>${esc(c.phone)}</b></a>` : '');
  const cts = e.contacts || [];
  const c = cts.find((x) => x.phone) || cts[0];
  const who = c ? [tel(c) || miss('telefon ?'), esc(c.name || '')].filter(Boolean).join(' · ') : miss('kontakt ?');
  const ces = num(e.fee?.cestovne);
  const price = isFree(e) ? `<b>Zdarma</b>${ces ? ` · doprava ${money(ces)}` : ''}`
    : num(e.fee?.honorar) ? `<b>${money(num(e.fee.honorar))}</b>${ces ? ` · z toho doprava ${money(ces)}` : ''}` : miss('cena ?');
  const row = (l, v) => `<div class="hrow"><span class="hl">${l}</span><span class="hv">${v}</span></div>`;
  const others = full ? cts.filter((x) => x !== c && (x.phone || x.name)).slice(0, 4) : [];
  const plan = full ? timelineItems(e) : [];
  return `<div class="hsum">
    ${full ? `<div class="hs-title">${esc(e.title)}${titleSuffix(e)}</div>` : ''}
    ${row('Kdy', `${date}${isDate(e.date) || approxOf(e) ? ' · ' + times : ''}`)}
    ${!past && !z ? row('Odjezd', dep ? `<b>${esc(dep)}</b>${e.travel?.min ? ` · cesta ${esc(fmtDur(e.travel.min))}, ${e.travel.km} km` : ''}` : `${miss('?')} · ${depWhy}`) : ''}
    ${row('Kde', where)}
    ${row('Co', what)}
    ${!z ? row('Cena', price) : ''}
    ${row('Kontakt', who)}
    ${others.length ? row('Další', others.map((x) => [tel(x), esc(x.name || '')].filter(Boolean).join(' · ')).join('<br>')) : ''}
    ${plan.length ? row('Program', `<span class="hs-plan">${plan.map((x) => `<span><b>${esc(x.time || '')}</b> ${esc(x.what || '')}${x.music ? ' · ' + esc(x.music) : ''}</span>`).join('')}</span>`) : ''}
    ${e.waitingFor && !past && !z ? row('Čeká se', esc(e.waitingFor)) : ''}
  </div>`;
}
// Stav jednotlivých boxů: ok = vše vyplněno, soft = chybí něco méně důležitého, crit = chybí důležité.
function boxStates(d) {
  if (!d || d.status === 'zruseno' || isPast(d) || cat(d) === 'done') return null;
  const g = gaps(d);
  const kdyCrit = (!isDate(d.date) && !(approxOf(d) && !g.crit.length)) || (!d.arrive && !d.start) || timeIssues(d).length || clashes(d.date, d.id).length;
  const pk = packItems(d);
  return {
    kde: !d.address || !isPreciseAddr(d) || addrWarn(d) ? 'crit' : 'ok',
    kdy: kdyCrit ? 'crit' : !isDate(d.date) || !arriveOf(d) || !d.start || !d.end ? 'soft' : 'ok',
    kontakt: (d.contacts || []).some((c) => c.phone) ? 'ok' : 'crit',
    penize: num(d.fee?.honorar) || isFree(d) ? 'ok' : 'soft',
    info: d.info?.repertoar && d.info?.ozvuceni && instrOf(d).length ? 'ok' : 'soft',
    // (počet hostů a jídlo se nehodnotí)
    vzit: !instrOf(d).length ? 'soft' : pk.every((x) => (d.packDone || []).includes(x)) ? 'ok' : 'soft',
  };
}
// Stav boxu: barevný pruh vlevo (zelená v pořádku, oranžová něco chybí, červená chybí důležité).
const stCls = (st) => (st ? 'st st-' + st : '');

const googleUrl = (e) => 'https://www.google.com/search?q=' + encodeURIComponent([e.title, isDate(e.date) ? fmtDate(e.date) : approxText(approxOf(e)), e.place].filter(Boolean).join(' '));
const instrChips = (sel, a) => Object.entries(INSTR).map(([k, v]) => `<button type="button" class="chiptog ${sel.includes(k) ? 'on' : ''}" data-a="${a}" data-v="${k}" aria-pressed="${sel.includes(k)}">${v.emo} ${v.label}</button>`).join('');
function packHtml(e) {
  if (e.status === 'zruseno' || isPast(e)) return '';
  const items = packItems(e);
  const done = e.packDone || [];
  const n = items.filter((x) => done.includes(x)).length;
  const st = boxStates(e)?.vzit;
  return `<section class="card rowcard ${stCls(st)}"><div class="rowhead"><h2>Co vzít z domu</h2><span class="tiny">${n} z ${items.length}${n ? ` · <button class="linkbtn" data-a="pack-reset">odškrtat znovu</button>` : ''}</span></div>
    ${instrOf(e).length ? '' : '<p class="small t-yellow">Vyberte nahoře obsazení (housle / zpěv + kytara) a seznam se doplní.</p>'}
    <div class="tasks two">${items.map((x, i) => `<button class="task" data-a="pack" data-v="${i}" aria-pressed="${done.includes(x)}"><span class="box">${icon('check', 14)}</span><span>${esc(x)}</span></button>`).join('')}</div>
    <form class="addtask" id="pack-add"><label class="sr-only" for="new-pack">Další věc</label>
      <input class="in" id="new-pack" placeholder="Přidat věc jen k této akci…"><button class="btn btn-sm" type="submit">Přidat</button></form>
    <span class="tiny">Výchozí seznamy upravíte v Nastavení.</span>
  </section>`;
}


/* ================= Nové z pošty (skript v Gmailu) ================= */
// Skript v Gmailu si bere zadání pro Claude odsud, aby četl e-maily stejně jako „Vložit text“.
async function syncAutoPrompt() {
  try {
    const d = await getDoc(doc(db, 'settings', 'auto'));
    if (!d.exists() || d.data().system !== SYSTEM) await setDoc(doc(db, 'settings', 'auto'), { system: SYSTEM, version: APP_VERSION });
  } catch (_) { /* bez práv se nic neděje */ }
}
const inboxRef = (id) => doc(db, 'inbox', id);
const inboxR = (it) => { try { return JSON.parse(it.resultJson || '{}'); } catch (_) { return {}; } };
const inboxBusy = new Set();
// Nové poptávky z pošty se založí samy (dá se vypnout v Nastavení). Změny u existujících akcí čekají na potvrzení.
function autoInbox() {
  if (!S.loaded) return;
  // Akce založená z pošty byla mezitím zrušena → oznámení už nemá smysl, zmizí samo.
  S.inbox.filter((it) => it.status === 'created' && find(it.eventId)?.status === 'zruseno' && !inboxBusy.has(it.id)).forEach((it) => {
    inboxBusy.add(it.id);
    deleteDoc(inboxRef(it.id)).catch(() => inboxBusy.delete(it.id));
  });
  if (S.settings.autoCreate === false) return;
  S.inbox.filter((it) => it.status === 'new' && it.decision === 'nova' && !inboxBusy.has(it.id)).forEach(async (it) => {
    inboxBusy.add(it.id);
    try {
      const mine = await runTransaction(db, async (tx) => {
        const snap = await tx.get(inboxRef(it.id));
        if (!snap.exists() || snap.data().status !== 'new') return false;
        tx.update(inboxRef(it.id), { status: 'creating' });
        return true;
      });
      if (!mine) return;
      const dup = inboxDuplicate(it);
      if (dup) { await updateDoc(inboxRef(it.id), { status: 'new', decision: 'uprava', eventId: dup.id, dupOf: dup.id }); return; }
      const id = await inboxCreate(it);
      await updateDoc(inboxRef(it.id), { status: 'created', eventId: id });
    } catch (err) {
      updateDoc(inboxRef(it.id), { status: 'new' }).catch(() => {});
      console.warn('Založení z pošty se nepovedlo', err);
    }
  });
}
// Než se z pošty založí nová akce: neexistuje už akce se stejným datem a stejným klientem (e-mail, telefon, jméno)
// nebo podobným názvem či místem? Pak se e-mail jen nabídne jako změna / doplnění té akce.
function inboxDuplicate(it) {
  const R = inboxR(it);
  const d = R.pole?.date;
  if (!isDate(d)) return null;
  const words = (x) => new Set(norm(x).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !['svatba', 'firemni', 'akce', 'vecirek', 'oslava', 'koncert', 'poptavka'].includes(w)));
  const digits = (x) => String(x || '').replace(/\D/g, '').slice(-9);
  const kont = R.kontakty || [];
  const mails = new Set(kont.map((c) => (c.email || '').toLowerCase()).filter(Boolean));
  const phones = new Set(kont.map((c) => digits(c.phone)).filter((x) => x.length === 9));
  const wa = words([R.pole?.title, R.pole?.place, ...kont.map((c) => c.name)].filter(Boolean).join(' '));
  return S.events.find((e) => {
    if (e.date !== d) return false;
    if ((e.contacts || []).some((c) => (c.email && mails.has(c.email.toLowerCase())) || phones.has(digits(c.phone)))) return true;
    const wb = words([e.title, e.place, ...(e.contacts || []).map((c) => c.name)].filter(Boolean).join(' '));
    return [...wa].some((w) => wb.has(w));
  }) || null;
}
async function inboxCreate(it) {
  const R = inboxR(it);
  const base = newBase();
  const rows = buildRows(base, R);
  const next = applyRows(base, rows);
  next.title = next.title || it.subject || 'Poptávka z e-mailu';
  next.status = next.status || 'poptavka';
  next.type = next.type || 'Jiné';
  next.fee = { method: 'faktura', ...next.fee };
  next.source = next.source || 'email';
  if (next.fee.zalohaRequired === 'ne') next.tasks = next.tasks.filter((t) => !/z[aá]loh/i.test(t.label));
  const at = new Date().toISOString();
  const email = { at: it.mailAt || at, by: 'automaticky', summary: R.shrnuti || it.subject || 'E-mail', text: clipMail(it.text || '') };
  const ref = await addDoc(collection(db, 'events'), {
    ...next, emails: [email], dateHistory: [],
    history: [{ at, by: 'automaticky', source: 'e-mail', summary: 'Založeno automaticky z e-mailu. ' + (R.shrnuti || ''), changes: rowChanges(rows) }],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return ref.id;
}
const inboxList = () => S.inbox.filter((it) => it.status !== 'done' && !(it.status === 'created' && find(it.eventId)?.status === 'zruseno'));
function inboxHtml() {
  const list = inboxList();
  if (!list.length) return '';
  const fmtAt = (v) => { const d = new Date(v); return isNaN(d) ? '' : `${d.getDate()}. ${d.getMonth() + 1}. ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const row = (it) => {
    const R = inboxR(it);
    const ev = find(it.eventId);
    const chg = it.decision === 'uprava' && it.status !== 'created';
    const dead = ev && ev.status === 'zruseno';
    const stamp = chg && dead ? '<span class="stamp off">Zrušená akce</span>'
      : chg ? `<span class="stamp chg">${it.dupOf ? 'Doplnění' : 'Změna'}</span>` : '<span class="stamp new">Nové</span>';
    const cancelBtn = ev && !dead ? `<button class="btn btn-sm" data-a="inbox-reject" data-v="${it.id}">Zrušeno</button>` : '';
    const when = ev && isDate(ev.date) ? ` · ${esc(fmtDate(ev.date))}` : '';
    const head = it.status === 'created' && ev ? `${esc(ev.title)}${when}`
      : it.status === 'created' ? 'Akce byla mezitím smazána'
      : it.status === 'creating' ? 'Zakládám novou poptávku…'
      : chg && ev ? `${esc(ev.title)}${when}`
      : 'Nová poptávka – čeká na potvrzení';
    const btns = it.status === 'created'
      ? `<button class="btn btn-sm" data-a="inbox-ok" data-v="${it.id}">V pořádku</button>${cancelBtn}${ev ? `<button class="btn btn-sm btn-ghost" data-a="inbox-undo" data-v="${it.id}">Smazat akci</button>` : ''}`
      : it.status === 'creating' ? ''
      : dead ? `<button class="btn btn-sm btn-primary" data-a="inbox-ok" data-v="${it.id}">Zahodit</button><button class="btn btn-sm" data-a="inbox-open" data-v="${it.id}">Zobrazit změny</button>`
      : `<button class="btn btn-sm btn-primary" data-a="inbox-open" data-v="${it.id}">${chg ? 'Zobrazit změny' : 'Zobrazit a založit'}</button>${chg ? cancelBtn : ''}<button class="btn btn-sm btn-ghost" data-a="inbox-ok" data-v="${it.id}">Zahodit</button>`;
    // Klik kamkoli do položky: založená akce → detail, jinak stejně jako hlavní tlačítko.
    const tap = it.status === 'created' && ev ? `data-href="#/akce/${ev.id}" role="link" tabindex="0"` : it.status === 'creating' ? '' : `data-tap="[data-a=inbox-open]"`;
    return `<li class="inbox-it ${tap ? 'tap' : ''}" ${tap}><div class="inbox-tx"><span class="inbox-h">${stamp}<b>${head}</b></span>
      <span class="small inbox-sum">${esc(R.shrnuti || it.summary || '')}</span>
      <span class="tiny muted inbox-from">${esc(String(it.from || '').replace(/<.*>/, '').trim())} · ${esc(fmtAt(it.mailAt || it.createdAt))}</span></div>
      <div class="btn-row tight">${btns}</div></li>`;
  };
  return `<section class="card inbox"><div class="rowhead"><h2>Nové z pošty <span class="count">${list.length}</span></h2></div><ul class="inbox-list">${list.map(row).join('')}</ul></section>`;
}
function autoStatusHtml() {
  const a = S.settings.auto;
  if (!a?.at) return '<p class="small muted">Skript v Gmailu zatím neběžel. Návod na zapnutí je v souboru NAVOD-POSTA.</p>';
  const d = new Date(a.at);
  const mins = Math.round((Date.now() - d) / 60000);
  const stale = mins > 60;
  return `<p class="small">Naposledy: <b>${d.getDate()}. ${d.getMonth() + 1}. ${pad(d.getHours())}:${pad(d.getMinutes())}</b> (před ${mins < 60 ? mins + ' min' : Math.round(mins / 60) + ' h'}) · nových e-mailů ${a.zprav || 0} · akcí ${a.akci || 0} · $${num(a.usd).toFixed(3)}</p>
    ${a.chyba ? `<p class="notebox">${esc(a.chyba)}</p>` : ''}${a.pozn ? `<p class="tiny muted">${esc(a.pozn)}</p>` : ''}
    ${(a.detail || []).length ? `<details class="small"><summary>Co skript naposledy zpracoval (${a.detail.length})</summary><ul class="tiny">${a.detail.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${a.kal ? `<p class="small">Google Kalendář: ${a.kal.chyba ? `<span class="t-red">${esc(a.kal.chyba)}</span>` : `v pořádku${a.kal.zmen ? ` · naposledy změněno ${a.kal.zmen} událostí` : ''}`}</p>` : ''}
    ${stale && !S.settings.autoOff ? '<p class="small t-yellow">Skript víc než hodinu neběžel. Zkontrolujte ho na script.google.com (účet cleohouslistka).</p>' : ''}`;
}


/* ================= Tisk A4 ================= */
function printHtml(e) {
  const row = (l, v) => (v ? `<tr><th>${l}</th><td>${v}</td></tr>` : '');
  const t = (v) => esc(v || '');
  const sch = timelineItems(e);
  const ins = instrOf(e);
  const onsite = ONSITE.includes(e.fee?.method) && !isFree(e);
  const info = [...infoFor(e).map(([k, l]) => [l, e.info?.[k]]), ['Kde přesně hraje', e.spot], ['Parkování', e.parking], ['Plán B', e.planB]].filter(([, v]) => v);
  const items = packItems(e);
  return `<div class="pr">
    <p class="pr-stamp">${(() => { const n = new Date(); return `${n.getDate()}. ${n.getMonth() + 1}. ${n.getFullYear()} ${pad(n.getHours())}:${pad(n.getMinutes())}`; })()}</p>
    <h1>${t(e.title)}</h1>
    <p class="pr-big">${isDate(e.date) ? `${cap(WD[toDate(e.date).getDay()])} ${fmtDate(e.date)}` : t(approxText(approxOf(e)) || 'datum neznámé')}${e.departure ? ` · <b>ODJEZD ${t(e.departure)}</b>` : ''}</p>
    <table>
      ${row('Na místě', t(arriveOf(e)))}${row('Hraní', e.start ? t(e.start) + (e.end ? '–' + t(e.end) : '') : '')}
      ${row('Místo', t(e.place))}${row('Adresa', t(e.address))}${row('Cesta', e.travel?.km ? `${e.travel.km} km, ${t(fmtDur(e.travel.min))}` : '')}
      ${row('Akce', [t(e.type), e.type === 'Svatba' && e.ceremony ? t(CEREMONY[e.ceremony]) : '', t(instrText(ins).replace(/[🎻🎤🎸]/gu, '').trim())].filter(Boolean).join(' · '))}
      ${row('Peníze', isFree(e) ? 'zdarma' : num(e.fee?.honorar) ? `${money(num(e.fee.honorar))}${onsite ? ` – <b>vybrat na místě (${t(PAY[e.fee.method])})</b>` : e.fee?.method ? ' – ' + t(PAY[e.fee.method]) : ''}` : '')}
    </table>
    ${(e.contacts || []).length ? `<h2>Kontakty</h2><table>${e.contacts.map((c) => `<tr><th>${t(c.name)}</th><td>${[t(c.role), c.phone ? '<b>' + t(c.phone) + '</b>' : '', t(c.email)].filter(Boolean).join(' · ')}</td></tr>`).join('')}</table>` : ''}
    ${sch.length ? `<h2>Harmonogram</h2><table>${sch.map((x) => `<tr><th>${t(x.time)}</th><td>${t(x.what)}${x.music ? ' – ' + t(x.music) : ''}</td></tr>`).join('')}</table>` : ''}
    ${info.length ? `<h2>Co je potřeba vědět</h2><table>${info.map(([l, v]) => row(l, t(v))).join('')}</table>` : ''}
    ${e.notes ? `<h2>Poznámky</h2><p class="pr-notes">${t(e.notes.slice(0, 900))}</p>` : ''}
    ${items.length ? `<h2>Co vzít z domu</h2><ul class="pr-pack">${items.map((x) => `<li>☐ ${t(x)}</li>`).join('')}</ul>` : ''}
  </div>`;
}
function printEvent(e) {
  let el = document.getElementById('print-area');
  if (!el) { el = document.createElement('div'); el.id = 'print-area'; document.body.appendChild(el); }
  el.innerHTML = printHtml(e);
  // Musí se vejít na jednu A4: když je obsah delší, zmenší se písmo (nejvýš na 7 pt).
  const PX_MM = 96 / 25.4;
  el.style.cssText = 'display:block;position:absolute;left:-10000px;top:0;width:186mm;background:#fff';
  let size = 10.5;
  el.style.fontSize = size + 'pt';
  while (el.scrollHeight > 271 * PX_MM && size > 7) { size -= 0.25; el.style.fontSize = size + 'pt'; }
  el.style.cssText = `font-size:${size}pt`;
  setTimeout(() => window.print(), 50);
}

/* ================= Na co se čeká + návrh e-mailu ================= */
const DRAFT_SYSTEM = `Jsi asistentka houslistky Cleo (housle, zpěv s kytarou). Dostaneš údaje o akci, co v nich chybí, nevyřízené úkoly a všechny e-maily s klientem (od nejstaršího).
1) Napiš velmi stručně, na co se teď čeká (kdo má co udělat), max 1 věta, např. „Klientka pošle harmonogram a potvrdí zálohu.“
2) Připrav e-mail klientovi jménem Cleo, česky, přátelsky a věcně, v jejím stylu (oslovení „Hezký den,“ … podpis „Cleo“). Krátce zrekapituluj, co je domluveno, a doptej se jen na skutečně chybějící věci důležité pro vystoupení
(přesná adresa, čas příjezdu, harmonogram, kontakt na místě, ozvučení a elektřina, stín/déšť venku, repertoár a přání, u svatby typ obřadu, dress code, parkování, záloha). Když nic důležitého nechybí, napiš krátké potvrzení a rekapitulaci.
Nic si nevymýšlej: ceny, časy a slíbené věci ber jen z e-mailů a údajů. Neopakuj otázky, na které klient už odpověděl (projdi všechny e-maily, i ty první).
Odpověz POUZE JSON: {"cekaSe": "…", "komu": "e-mail klienta nebo prázdné", "predmet": "…", "email": "celý text e-mailu"}`;
async function draftMail(btn, intent = '') {
  const e = find(route().id);
  if (!e || S.drafting) return;
  const key = await apiKey();
  if (!key) return;
  const { history, emails, dateHistory, createdAt, updatedAt, geo, geoCheck, travel, packDone, ...data } = e;
  const g = gaps(e);
  const open = (e.tasks || []).filter((x) => !x.done).map((x) => x.label);
  const mails = (e.emails || []).slice().sort((a, b) => String(a.at || '').localeCompare(String(b.at || ''))).map((m) => `--- ${String(m.at || '').slice(0, 16)} | ${m.summary || ''}\n${m.text || ''}`).join('\n\n');
  const goal = intent === 'confirm' ? 'ÚČEL E-MAILU: klient dlouho neodpověděl. Zdvořile a krátce se zeptej, zda s termínem stále počítají, aby ho Cleo zbytečně neblokovala; připomeň stručně nabídku a požádej o potvrzení.\n\n' : '';
  const user = `${goal}ÚDAJE O AKCI:\n${JSON.stringify(data)}\n\nCHYBÍ: ${[...g.crit, ...g.soft].join(', ') || 'nic'}\nNEVYŘÍZENÉ ÚKOLY: ${open.join(', ') || 'žádné'}\n\nE-MAILY:\n${mails.slice(-40000) || '(žádné uložené e-maily)'}`;
  // Stav je v S, takže „Připravuji…“ přežije překreslení stránky a nejde kliknout podruhé.
  S.drafting = e.id; S.draftErr = null; S.draftIntent = intent; S.draft = null;
  render(true);
  document.getElementById('draft')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const model = S.settings.model || MODELS[0][0];
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: 4000, system: DRAFT_SYSTEM, messages: [{ role: 'user', content: user }] }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error?.message || 'Chyba ' + res.status);
    trackUsage(d.model || model, d.usage);
    const txt = (d.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('');
    const R = parseDraft(txt);
    if (!R) throw new Error(d.stop_reason === 'max_tokens' ? 'odpověď byla moc dlouhá a usekla se' : 'odpovědi jsem nerozuměl');
    const to = R.komu || (e.contacts || []).find((c) => c.email)?.email || '';
    S.draft = { id: e.id, to, subject: R.predmet || 'Re: ' + e.title, body: R.email || '', partial: !!R.partial };
    S.drafting = null;
    if (R.cekaSe) await updateDoc(evRef(e.id), { waitingFor: R.cekaSe, waitingAt: new Date().toISOString() }).catch(() => {});
    render(true);
    toast('Návrh e-mailu je připravený.');
  } catch (err) {
    S.drafting = null;
    S.draftErr = { id: e.id, msg: err.message || String(err) };
    render(true);
  }
  document.getElementById('draft')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
// JSON z odpovědi; když je useknutý, aspoň vytáhne předmět a text.
function parseDraft(txt) {
  const a = txt.indexOf('{');
  if (a < 0) return null;
  try { return JSON.parse(txt.slice(a, txt.lastIndexOf('}') + 1)); } catch { /* níže */ }
  const str = (k) => { const m = txt.match(new RegExp('"' + k + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)', 's')); if (!m) return ''; try { return JSON.parse('"' + m[1] + '"'); } catch { return m[1]; } };
  const R = { komu: str('komu'), predmet: str('predmet'), email: str('email'), cekaSe: str('cekaSe'), partial: true };
  return R.email ? R : null;
}
function draftHtml(e) {
  if (S.drafting === e.id) return `<section class="card" id="draft"><div class="rowhead"><h2>Návrh e-mailu klientovi</h2></div>
    <p class="busy-line"><span class="spin" aria-hidden="true"></span> Claude čte e-maily k akci a píše návrh… obvykle 10–30 s.</p></section>`;
  if (S.draftErr?.id === e.id) return `<section class="card" id="draft"><div class="rowhead"><h2>Návrh e-mailu klientovi</h2><button class="linkbtn" data-a="draft-close">zavřít</button></div>
    <p class="warnbox">Návrh se nepovedl: ${esc(S.draftErr.msg)}.</p>
    <div class="btn-row tight"><button class="btn" data-a="draft-retry">Zkusit znovu</button></div></section>`;
  const D = S.draft?.id === e.id ? S.draft : null;
  if (!D) return '';
  const cut = D.partial ? '<p class="notebox small">Odpověď se na konci usekla – dopište poslední větu, nebo klikněte znovu na Připravit e-mail.</p>' : '';
  return `<section class="card" id="draft"><div class="rowhead"><h2>Návrh e-mailu klientovi</h2><button class="linkbtn" data-a="draft-close">zavřít</button></div>
    ${e.waitingFor ? `<p class="small"><span class="muted">Čeká se na:</span> ${esc(e.waitingFor)}</p>` : ''}
    ${cut}
    <div class="field"><label class="lbl" for="dr-to">Komu</label><input class="in" id="dr-to" value="${esc(D.to)}"></div>
    <div class="field"><label class="lbl" for="dr-sub">Předmět</label><input class="in" id="dr-sub" value="${esc(D.subject)}"></div>
    <div class="field"><label class="lbl" for="dr-body">Text</label><textarea class="in" id="dr-body" rows="14">${esc(D.body)}</textarea></div>
    <div class="btn-row tight"><button class="btn btn-primary" data-a="draft-copy">Kopírovat text</button>
      <button class="btn" data-a="draft-mailto">Otevřít v poště</button></div>
    <span class="tiny">Text si před odesláním přečtěte a upravte. Odeslat ho můžete ze Seznamu (Kopírovat → vložit do odpovědi).</span>
  </section>`;
}

/* ================= Obsazení zpětně ================= */
async function backfillInstr(btn) {
  const key = await apiKey();
  if (!key) return;
  const text = (e) => [e.title, e.type, e.info?.repertoar, e.notes, ...(e.emails || []).map((m) => m.text)].filter(Boolean).join('\n').replace(/\s+/g, ' ').slice(0, 2500);
  const cand = S.events.filter((e) => !instrOf(e).length && e.status !== 'zruseno' && text(e).length > 40);
  if (!cand.length) { toast('Všechny akce s e-maily už obsazení mají.'); return; }
  btn.disabled = true;
  let set = 0;
  try {
    for (let i = 0; i < cand.length; i += 12) {
      const part = cand.slice(i, i + 12);
      btn.textContent = `Zpracovávám ${Math.min(i + 12, cand.length)} z ${cand.length}…`;
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 1500,
          system: 'Hudebnice Cleo hraje na housle, nebo zpívá s kytarou, případně obojí. U každé akce urči z textu, co klient chce: "housle" (housle, houslistka, smyčcová hudba), "zpev" (zpěv, kytara, písničky, zpívat). Když to z textu není jasné, dej prázdné pole. Odpověz POUZE JSON: {"vysledky":[{"id":"…","obsazeni":["housle"|"zpev"]}]}',
          messages: [{ role: 'user', content: part.map((e) => `[${e.id}] ${text(e)}`).join('\n\n') }] }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error?.message || 'Chyba ' + res.status);
      trackUsage(d.model || 'claude-haiku-5-5', d.usage);
      const txt = (d.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('');
      const out = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)).vysledky || [];
      for (const r of out) {
        const ins = (r.obsazeni || []).filter((x) => INSTR[x]);
        if (!ins.length || !find(r.id)) continue;
        await updateDoc(evRef(r.id), { instruments: ins, history: arrayUnion(histEntry('automaticky', [{ label: 'Obsazení', from: '—', to: instrText(ins) }], 'Doplněno ze starých e-mailů')) });
        set++;
      }
    }
    toast(`Obsazení doplněno u ${set} z ${cand.length} akcí.`);
  } catch (err) {
    toast('Doplnění se nepovedlo: ' + err.message);
  }
  btn.disabled = false;
  btn.textContent = 'Doplnit obsazení u starých akcí';
}

function viewDetail(e) {
  if (!e) return S.loaded ? '<p class="empty">Akce nenalezena. <a href="#/prehled">Zpět</a></p>' : '<p class="loading">Načítám…</p>';
  const F = FB('detail');
  const tasks = activeTasks(e);
  const g = gaps(e);
  const lv = level(e);
  const crit = g.crit.filter((x) => x !== 'kolize termínu');
  const soft = lv === 'crit' ? g.soft : [...crit, ...g.soft];
  const hist = (e.history || []).slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const mails = (e.emails || []).slice().sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const z = e.status === 'zruseno';
  return `
  <div class="dhead">
  <div class="row dbar"><a class="btn btn-icon" href="#/prehled" aria-label="Zpět na přehled">${icon('back')}</a>
    <div class="btn-row tight"><a class="btn btn-sm" href="#/email?akce=${e.id}" title="E-mail, zprávu nebo odpověď z Googlu – Claude z ní doplní údaje">${icon('mail', 15)}<span class="bt"> Vložit text</span></a>
    <a class="btn btn-sm" href="${googleUrl(e)}" target="_blank" rel="noopener" title="Zdarma: otevře Google. Odpověď zkopírujte do Vložit text.">${icon('globe', 15)}<span class="bt"> Google</span></a>
    <button class="btn btn-sm" data-a="web-lookup" title="Claude prohledá internet sám">${icon('spark', 15)}<span class="bt"> Vyhledat (1–3 Kč)</span></button>
    <button class="btn btn-sm" data-a="draft" title="Claude projde všechny e-maily akce, napíše, na co se čeká, a připraví e-mail klientovi (asi 1 Kč)" ${S.drafting === e.id ? 'disabled' : ''}>${icon('pen', 15)}<span class="bt"> ${S.drafting === e.id ? 'Připravuji…' : 'Připravit e-mail'}</span></button>
    <button class="btn btn-sm" data-a="print" title="Vytisknout souhrn akce na jednu A4 do auta">${icon('print', 15)}<span class="bt"> Tisk</span></button></div></div>
    <div class="hero-head">
      <div class="title-wrap">${S.editTitle === e.id ? F.area('title', e.title, 'Název akce', 'h1' + (z ? ' strike' : ''))
        : `<h1 class="ev-h1 ${z ? 'strike' : ''}"><span>${esc(e.title || 'Bez názvu')}</span><span class="title-suf">${titleSuffix(e)}</span></h1><button class="btn btn-icon btn-sm edit-title" data-a="edit-title" aria-label="Upravit název" title="Upravit název">✎</button>`}</div>
      <div class="tags">
        ${e.fee?.zalohaPaid ? '<span class="badge s-zaplaceno">✓ Záloha</span>' : ''}
        ${F.select('type', TYPES.map((t) => [t, typeMeta(t).emo + ' ' + t]), e.type || 'Jiné', 'Typ akce', 'chipsel')}
        <select class="ix chipsel ${(STATUS[e.status] || STATUS.poptavka).cls}" data-c="status" aria-label="Stav">${Object.entries(STATUS).map(([k, s2]) => `<option class="${s2.cls}" value="${k}" ${k === e.status ? 'selected' : ''}>${s2.label}</option>`).join('')}</select>
      </div>
    </div>
  </div>

  <section class="card hero">
    ${heroSummary(e)}
    ${(() => { const nd = nudgeOf(e); return nd ? `<div class="nudge-line"><span class="small">${esc(nudgeText(e, nd))}</span><span class="btn-row tight">${nudgeBtns(e, nd)}</span></div>` : ''; })()}
    ${lv === 'crit' && crit.length || soft.length ? `<div class="issues">
      ${lv === 'crit' && crit.length ? `<span class="t-red">${ICON_WARN} <b>Urgentně:</b> ${esc(crit.join(' · '))}</span>` : ''}
      ${soft.length ? `<span class="t-yellow">${ICON_ASK} <b>Doplnit:</b> ${esc(soft.join(' · '))}</span>` : ''}</div>` : ''}
    ${!z ? clashHtml(clashes(e.date, e.id)) : ''}
    <div id="web-out">${webHtml()}</div>
  </section>
  ${draftHtml(e)}

  ${eventRows(e, 'detail')}

  <section class="card rowcard"><label class="rowhead" for="notes"><h2>Poznámky</h2></label>
    <textarea id="notes" class="in auto notes" rows="3">${esc(e.notes)}</textarea>${staleNotesHtml(e)}</section>

  ${packHtml(e)}

  <details class="card fold"><summary><h2>E-maily</h2><span class="tiny">${mails.length}</span></summary>
    ${mails.length ? mails.map((m) => `<details class="mail"><summary>${esc(m.summary || 'E-mail')}<span class="tiny">vloženo ${esc(fmtWhen(m.at))}${m.by ? ' · ' + esc(m.by) : ''}</span></summary><pre>${esc(m.text)}</pre></details>`).join('')
      : '<p class="small muted">Zatím žádné.</p>'}
  </details>

  <section class="card rowcard"><div class="rowhead"><h2>Co je potřeba vyřídit</h2>${tasks.length ? `<span class="tiny">${tasksDone(e)} z ${tasks.length}</span>` : ''}</div>
    <div class="tasks two">${tasks.map((t) => `<button class="task" data-a="task" data-v="${t.i}" aria-pressed="${!!t.done}"><span class="box">${icon('check', 14)}</span><span>${esc(t.label)}</span></button>`).join('')}</div>
    <form class="addtask" id="task-add"><label class="sr-only" for="new-task">Nový úkol</label>
      <input class="in" id="new-task" placeholder="Přidat úkol…"><button class="btn btn-sm" type="submit">Přidat</button></form>
  </section>


  <details class="card fold"><summary><h2>Dokumenty</h2><span class="tiny">${(e.docs || []).length}</span></summary>
    ${(e.docs || []).map((d, i) => `<div class="row" style="flex-wrap:nowrap">
      <a href="${esc(d.url)}" target="_blank" rel="noopener" style="flex:1;min-width:0;overflow-wrap:break-word;font-weight:700">${esc(d.name)}</a>
      <button class="btn btn-icon btn-danger" data-a="doc-del" data-v="${i}" aria-label="Odebrat ${esc(d.name)}">${icon('trash', 16)}</button></div>`).join('')}
    <div class="grid2"><div class="field"><label class="lbl" for="doc-name">Název</label><input class="in" id="doc-name" placeholder="Smlouva, noty…"></div>
      <div class="field"><label class="lbl" for="doc-url">Odkaz (Google Disk)</label><input class="in" id="doc-url" type="url" placeholder="https://drive.google.com/…"></div></div>
    <button class="btn btn-sm" data-a="doc-add">Přidat dokument</button>
  </details>

  <details class="card fold"><summary><h2>Historie změn</h2><span class="tiny">${hist.length}</span></summary>
    ${hist.length ? `<ol class="hist">${hist.map((h) => `<li>
      <span class="tiny">${esc(fmtWhen(h.at))} · ${esc(h.by || '')} · ${esc(h.source || '')}</span>
      ${h.summary ? `<p class="small" style="font-weight:700;margin:2px 0">${esc(h.summary)}</p>` : ''}
      ${(h.changes || []).map((c) => `<div class="ch">${esc(c.label)}: ${c.from && c.from !== '—' ? `<s>${esc(c.from)}</s> → ` : ''}${esc(c.to)}</div>`).join('')}
    </li>`).join('')}</ol>` : '<p class="small muted">Zatím beze změn.</p>'}
  </details>
  <button class="btn btn-ghost btn-sm" data-a="delete" style="align-self:flex-start;color:var(--bad)">${icon('trash', 15)} Smazat akci</button>`;
}

const LABELS = Object.fromEntries(FIELDS);

// Uloží jedno pole z detailu (volá se, když se klikne jinam).
const evOf = (el) => find(el.closest('[data-ev]')?.dataset.ev || route().id);
async function saveField(el) {
  const e = evOf(el);
  if (!e) return;
  const path = el.dataset.f;
  const raw = el.value;
  if (path === 'fee.honorar') {
    const free = FREE_RE.test(raw);
    const val = free ? 0 : raw.trim() === '' ? '' : num(raw);
    if (free === isFree(e) && String(val) === String(e.fee?.honorar ?? '')) return;
    el.dataset.v = raw;
    await updateDoc(evRef(e.id), { 'fee.honorar': val, 'fee.free': free, updatedAt: serverTimestamp(),
      history: arrayUnion(histEntry('ručně', [{ label: 'Honorář', from: isFree(e) ? 'zdarma' : disp('fee.honorar', e.fee?.honorar), to: free ? 'zdarma' : disp('fee.honorar', val) }])) });
    return;
  }
  let v = MONEY_KEYS.includes(path) ? (raw.trim() === '' ? '' : num(raw)) : raw.trim();
  if (path === 'dateApprox') {
    v = parseApprox(raw);
    if (v === null) { toast('Přibližný termín napište jako rok (2027) nebo měsíc (5/2027).'); el.value = approxInput(e.dateApprox); return; }
    el.value = approxInput(v);
  }
  const old = getPath(e, path) ?? '';
  if (String(old) === String(v)) return;
  if (path === 'title' && !v) { el.value = old; return; }
  if (path === 'date' && v && !isDate(v)) return;
  const at = new Date().toISOString();
  const upd = { [path]: v, updatedAt: serverTimestamp() };
  if (path === 'departure') upd.departureAuto = false;
  let summary = '';
  if ((path === 'date' && e.date) || (path === 'start' && e.date && e.start)) {
    const reason = prompt('Proč se mění termín? Původní termín zůstane přeškrtnutý v historii.', '');
    if (reason === null) { el.value = old; el.dataset.v = old; return; }
    upd.dateHistory = arrayUnion({ date: e.date, start: e.start || '', reason: reason.trim() || 'bez udání důvodu', at });
    summary = 'Změna termínu: ' + (reason.trim() || 'bez udání důvodu');
  }
  // Změněné místo má přednost: stará adresa se smaže (zůstane v historii) a hned se hledají nové návrhy.
  const extra = [];
  // Název akce obsahuje staré místo → nahradit novým (např. „Vila Šťastný“ → „Vila Stiassni“).
  if (path === 'place' && old && v) {
    const t2 = retitle(e.title, old, v);
    if (t2 !== e.title) { upd.title = t2; extra.push({ label: 'Název (upraven podle nového místa)', from: e.title, to: t2 }); toast('Název akce jsem upravil podle nového místa.'); }
  }
  if (path === 'place' && e.address && old) {
    upd.address = ''; upd.geo = null; upd.geoCheck = null; upd.addrPoi = false;
    extra.push({ label: 'Adresa (smazána kvůli změně místa)', from: e.address, to: '—' });
    delete S.addrQ[e.id];
    S.sugOpen[e.id] = true;
    toast('Místo se změnilo, starou adresu jsem smazal (je v historii). Vyberte novou z návrhů.');
  }
  if (path === 'address' || path === 'place') {
    const geo = el.dataset.geoFor === raw && el.dataset.lat ? { lat: +el.dataset.lat, lon: +el.dataset.lon } : null;
    if (path === 'address' || !e.address) { upd.geo = geo; upd.geoCheck = null; }
    if (path === 'address') upd.addrPoi = !!(geo && el.dataset.poiFor === raw);
    S.travelErr[e.id] = '';
  }
  upd.history = arrayUnion(histEntry('ručně', [{ label: LABELS[path] || path, from: disp(path, old), to: disp(path, v) }, ...extra], summary));
  el.dataset.v = raw;
  await updateDoc(evRef(e.id), upd);
}

// Uloží celý seznam (kontakty, harmonogram, výdaje).
async function saveList(box) {
  const e = evOf(box);
  if (!e) return;
  const kind = box.dataset.list;
  const rv = (row) => Object.fromEntries([...row.querySelectorAll('[data-k]')].map((x) => [x.dataset.k, x.value.trim()]));
  let list = [...box.querySelectorAll('.irow')].map(rv);
  let text;
  let oldText;
  if (kind === 'contacts') {
    list = list.filter((c) => c.name || c.role || c.phone || c.email || c.social);
    text = contactsText(list); oldText = contactsText(e.contacts);
  }
  if (kind === 'schedule') {
    list = list.filter((x) => x.time || x.what || x.music).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    text = scheduleText(list); oldText = scheduleText(e.schedule);
  }
  if (kind === 'costs') {
    list = list.filter((c) => c.label || c.amount).map((c) => ({ label: c.label, amount: num(c.amount) }));
    const ct = (cs) => (cs || []).map((c) => `${c.label} ${money(c.amount)}`).join('; ');
    text = ct(list); oldText = ct(e.costs);
  }
  if (text === oldText) return;
  const label = { contacts: 'Kontakty', schedule: 'Harmonogram', costs: 'Výdaje' }[kind];
  await updateDoc(evRef(e.id), { [kind]: list, updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label, from: oldText || '—', to: text || '—' }])) });
}

// Doprava se spočítá sama, jakmile je známá obec nebo adresa (stačí třeba „Zlín“).
async function autoTravel(e, force = false) {
  if (!e || e.status === 'zruseno' || !S.settings.homeLat) return;
  // Dříve spočítanou dopravu (na desetikoruny) zaokrouhlit nahoru na stovky – jen když ji nikdo nepřepsal ručně.
  if (!force && e.travel?.v === 2 && e.travel?.km && e.travel.cost && e.travel.cost % 100 && num(e.fee?.cestovne) === e.travel.cost && !S.travelTried.has('r' + e.id)) {
    S.travelTried.add('r' + e.id);
    const c = Math.ceil(e.travel.cost / 100) * 100;
    await updateDoc(evRef(e.id), { 'travel.cost': c, 'fee.cestovne': c, updatedAt: serverTimestamp(),
      history: arrayUnion(histEntry('automaticky', [{ label: 'Doprava (zaokrouhleno na stovky)', from: money(e.travel.cost), to: money(c) }])) });
    return;
  }
  const q = e.geo ? `${e.geo.lat},${e.geo.lon}` : (e.address || e.place || '').trim();
  if (!q) return;
  const src = mapyKey() ? 'mapy' : 'osm';
  const key = `${e.id}|${q}|${S.settings.homeLat}|${S.settings.kmRate}|${S.settings.hourRate}|${src}`;
  if (!force && e.travel?.v === 2 && e.travel?.q === q && e.travel?.home === S.settings.homeLat && e.travel?.rate === (num(S.settings.kmRate) || 6) && (e.travel?.hr || 0) === (num(S.settings.hourRate) || 0) && (e.travel?.src || 'osm') === src) return;
  if (!force && S.travelTried.has(key)) return;
  S.travelTried.add(key);
  S.travelBusy = e.id;
  const line = document.getElementById('travel-line');
  if (line) line.innerHTML = travelLine(e);
  try {
    const t = await computeTravel(e.address, e.place, e.geo);
    const approx = !e.geo && (!e.address || !/\d/.test(e.address));
    const prevAuto = e.travel?.cost ?? (e.travel?.km ? travelCost(e.travel) : null);
    const cur = num(e.fee?.cestovne);
    const upd = { travel: { km: t.km, min: t.min, rate: t.rate, hr: t.hr, cost: t.cost, q, approx, home: S.settings.homeLat, src, v: 2 }, updatedAt: serverTimestamp() };
    const changes = [];
    if (!cur || cur === prevAuto) {
      upd['fee.cestovne'] = t.cost;
      if (cur !== t.cost) changes.push({ label: 'Doprava (spočítána)', from: disp('fee.cestovne', e.fee?.cestovne), to: `${money(t.cost)} (${t.km * 2} km × ${t.rate} Kč${approx ? ', orientačně' : ''})` });
    }
    const dep = (!e.departure || e.departureAuto) && suggestDeparture(e.arrive, e.start, t.min);
    if (dep && dep !== e.departure) { upd.departure = dep; upd.departureAuto = true; changes.push({ label: 'Odjezd (spočítán)', from: e.departure || '', to: dep }); }
    if (changes.length) upd.history = arrayUnion(histEntry('automaticky', changes));
    S.travelErr[e.id] = '';
    S.travelBusy = '';
    await updateDoc(evRef(e.id), upd);
  } catch (err) {
    S.travelBusy = '';
    S.travelErr[e.id] = err.message === 'NOHOME' ? 'Chybí adresa, odkud vyjíždíte. Vyplňte ji v Nastavení → Doprava.'
      : err instanceof TypeError ? 'Mapová služba teď neodpovídá, zkuste to za chvíli.' : err.message;
    const l2 = document.getElementById('travel-line');
    if (l2) l2.innerHTML = travelLine(e);
  }
}

/* ---------- Našeptávač adres (OpenStreetMap / Photon, zdarma bez klíče) ---------- */
let acTimer = null;
let acSeq = 0;
function acFormat(p) {
  const street = [p.street || (p.housenumber ? p.name : ''), p.housenumber].filter(Boolean).join(' ');
  const city = [p.postcode, p.city || p.town || p.village || (p.street ? '' : p.name)].filter(Boolean).join(' ');
  const poi = p.name && p.name !== p.street && p.name !== p.city && !p.housenumber ? p.name : '';
  return [poi, street, city, p.countrycode && p.countrycode !== 'CZ' ? p.country : ''].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ');
}
function acInput(el) {
  clearTimeout(acTimer);
  const q = el.value.trim();
  if (q.length < 3) { acClose(); return; }
  acTimer = setTimeout(async () => {
    const my = ++acSeq;
    try {
      const items = (await placeSearch(q, 6)).filter((x, i, a) => x.text && !NOT_VENUE.test(x.label) && a.findIndex((y) => y.text === x.text && y.name === x.name) === i);
      if (my !== acSeq || document.activeElement !== el) return;
      acShow(el, items);
    } catch { acClose(); }
  }, 280);
}
function acShow(el, items) {
  acClose();
  if (!items.length) return;
  const ul = document.createElement('ul');
  ul.className = 'ac-list';
  ul.setAttribute('role', 'listbox');
  ul.innerHTML = items.map((x, i) => `<li role="option"><button type="button" data-i="${i}">${icon('pin', 14)}<span>${x.name ? `<b>${esc(x.name)}</b>${x.label ? ` <span class="tiny">${esc(x.label)}</span>` : ''}<br>` : ''}${esc(x.text)}${!x.precise && !x.poi ? ' <span class="tiny t-yellow">jen obec / ulice bez čísla</span>' : ''}</span></button></li>`).join('')
    + (mapyKey() ? `<li class="ac-foot">${mapyLogo()}</li>` : '');
  ul.addEventListener('pointerdown', (ev) => ev.preventDefault());
  ul.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const x = items[+b.dataset.i];
    acClose();
    // Samotná obec není adresa: dá se do pole Místo a adresa zůstane prázdná.
    if (!x.precise && !x.poi && x.type !== 'regional.street' && !x.street) {
      const root = el.closest('[data-ev], form') || document;
      const pl = root.querySelector('[data-f="place"], [name="place"]');
      el.value = el.dataset.v || '';
      if (pl && !pl.value.trim()) { pl.value = x.text; if (pl.dataset.f) saveField(pl); }
      toast('To je jen obec, dal jsem ji do pole Místo. Přesná adresa zůstává k doplnění.');
      el.blur();
      return;
    }
    el.value = x.text;
    el.dataset.lat = x.lat; el.dataset.lon = x.lon; el.dataset.geoFor = x.text;
    el.dataset.poiFor = x.poi ? x.text : '';
    el.blur();
  });
  el.parentElement.style.position = 'relative';
  el.insertAdjacentElement('afterend', ul);
}
function acClose() { document.querySelectorAll('.ac-list').forEach((x) => x.remove()); }

/* ================= Úprava / nová ================= */

const inp = (name, label, v, type = 'text', extra = '') =>
  `<div class="field"><label class="lbl" for="f-${name}">${label}</label><input class="in" id="f-${name}" name="${name}" type="${type}" value="${esc(v)}" ${extra}></div>`;
const sel = (name, label, opts, v) =>
  `<div class="field"><label class="lbl" for="f-${name}">${label}</label><select class="in" id="f-${name}" name="${name}">
  ${opts.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;

function viewEdit(e, r) {
  const isNew = r.name === 'nova';
  if (!isNew && !e) return S.loaded ? '<p class="empty">Akce nenalezena.</p>' : '<p class="loading">Načítám…</p>';
  const d = e || { status: 'poptavka', type: 'Svatba', date: r.qs.get('date') || '', contacts: [{}], schedule: [], info: {}, fee: { method: 'faktura' } };
  const F = FB('form');
  const back = isNew ? '#/prehled' : '#/akce/' + e.id;
  return `<div class="formbar"><a class="btn btn-icon" href="${back}" aria-label="Zpět">${icon('back')}</a>
    <h1>${isNew ? 'Nová akce' : 'Upravit akci'}</h1>
    <div class="btn-row tight"><a class="btn" href="${back}">Zrušit</a>
    <button type="submit" form="edit" class="btn btn-primary">${isNew ? 'Vytvořit akci' : 'Uložit'}</button></div></div>
  <div class="${isNew ? 'formsplit' : ''}">
  ${isNew ? `<section class="card quickmail">
    <h2>Rychle z e-mailu</h2>
    <p class="small muted">Vložte komunikaci s klientem. Claude z ní vyplní, co najde (zvýrazní se zeleně). Zbytek doplníte ručně. Co jste napsali sami, Claude nepřepíše.</p>
    <div class="field"><label class="lbl" for="quick-mail">Text e-mailu nebo zprávy</label>
      <textarea id="quick-mail" class="in" placeholder="Vložte e-mail, zprávu z Instagramu, Facebooku…">${esc(S.quick?.text || '')}</textarea></div>
    <button type="button" class="btn btn-primary" data-a="process-new">Vyplnit z e-mailu</button>
    <div id="quick-out"></div>
  </section>` : ''}
  <form id="edit" class="stack" style="gap:12px" data-id="${isNew ? '' : e.id}">
    <section class="card hero">
      ${F.area('title', d.title, 'Název akce, např. Svatba – Petra & Jakub', 'h1')}
      <div class="tags">
        ${F.select('type', TYPES.map((t) => [t, typeMeta(t).emo + ' ' + t]), d.type || 'Jiné', 'Typ akce', 'chipsel')}
        ${F.select('status', Object.entries(STATUS).map(([k, s2]) => [k, s2.label]), d.status, 'Stav', 'chipsel')}
        ${F.select('source', [['', 'Odkud přišla?'], ...Object.entries(SOURCES)], d.source || '', 'Odkud přišla', 'chipsel')}
      </div>
      ${isNew ? '' : `<div class="reason" id="reason" hidden>
        <div class="field"><label class="lbl" for="f-reason">Proč se mění termín? (původní termín zůstane přeškrtnutý v historii)</label>
        <input class="in" id="f-reason" name="reason" placeholder="např. klient přesunul obřad kvůli matrice"></div></div>`}
    </section>
    ${eventRows(d, 'form')}
    <section class="card rowcard"><label class="rowhead" for="f-notes"><h2>Poznámky</h2></label>
      <textarea class="in" id="f-notes" name="notes" rows="3">${esc(d.notes)}</textarea></section>
    ${isNew ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-a="delete" style="align-self:flex-start;color:var(--bad)">${icon('trash', 15)} Smazat akci</button>`}
  </form></div>`;
}

function readForm(f) {
  const fd = new FormData(f);
  const g = (k) => String(fd.get(k) ?? '').trim();
  const o = { fee: {}, info: {} };
  FIELDS.forEach(([k]) => setPath(o, k, MONEY_KEYS.includes(k) ? (g(k) === '' ? '' : num(g(k))) : g(k)));
  o.dateApprox = isDate(o.date) ? '' : parseApprox(o.dateApprox) || '';
  o.fee.free = FREE_RE.test(g('fee.honorar'));
  if (o.fee.free) o.fee.honorar = 0;
  o.title = o.title || 'Akce';
  const adEl = f.querySelector('[name=address]');
  if (adEl?.dataset.lat && adEl.dataset.geoFor === adEl.value) { o.geo = { lat: +adEl.dataset.lat, lon: +adEl.dataset.lon }; o.addrPoi = adEl.dataset.poiFor === adEl.value; }
  o.departureAuto = !!f.departure?.dataset.auto && f.departure.value === suggestDeparture(o.arrive, o.start, num(g('travelMin')));
  o.instruments = g('instruments').split(',').filter((x) => INSTR[x]);
  if (num(g('travelKm'))) { o.travel = { km: num(g('travelKm')), min: num(g('travelMin')), rate: num(g('travelRate')), hr: num(g('travelHr')) }; o.travel.cost = travelCost(o.travel); }
  o.notes = g('notes');
  const rv = (row) => Object.fromEntries([...row.querySelectorAll('[data-k]')].map((x) => [x.dataset.k, x.value.trim()]));
  o.contacts = [...f.querySelectorAll('.contact')].map(rv).filter((c) => c.name || c.phone || c.email || c.social);
  o.costs = [...f.querySelectorAll('.cost')].map(rv).filter((c) => c.label || c.amount).map((c) => ({ label: c.label, amount: num(c.amount) }));
  o.schedule = [...f.querySelectorAll('.plan')].map(rv).filter((s) => s.time || s.what).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  return { data: o, reason: g('reason') };
}

function diffEvents(a, b) {
  const ch = [];
  FIELDS.forEach(([k, l]) => {
    const x = getPath(a, k) ?? '';
    const y = getPath(b, k) ?? '';
    if (String(x) !== String(y)) ch.push({ label: l, from: disp(k, x), to: disp(k, y) });
  });
  if (contactsText(a.contacts) !== contactsText(b.contacts)) ch.push({ label: 'Kontakty', from: contactsText(a.contacts) || '—', to: contactsText(b.contacts) || '—' });
  if (scheduleText(a.schedule) !== scheduleText(b.schedule)) ch.push({ label: 'Harmonogram', from: scheduleText(a.schedule) || '—', to: scheduleText(b.schedule) || '—' });
  const ct = (cs) => (cs || []).map((c) => `${c.label} ${money(c.amount)}`).join('; ');
  if (ct(a.costs) !== ct(b.costs)) ch.push({ label: 'Výdaje', from: ct(a.costs) || '—', to: ct(b.costs) || '—' });
  if ((a.notes || '') !== (b.notes || '')) ch.push({ label: 'Poznámky', from: '', to: 'upraveny' });
  return ch;
}

const MAIL_MAX = 40000;
const clipMail = (t) => (t.length > MAIL_MAX ? t.slice(0, MAIL_MAX) + '\n\n[… zkráceno, celý text byl delší než 40 000 znaků]' : t);
const histEntry = (source, changes, summary = '') => ({ at: new Date().toISOString(), by: who(), source, summary, changes });

async function saveEdit(f) {
  const { data, reason } = readForm(f);
  const id = f.dataset.id;
  const old = id ? find(id) : null;
  const btn = document.querySelector('[form="edit"][type=submit]') || { disabled: false };
  if (old) {
    const dateMoved = !!old.date && (old.date !== data.date || (!!old.start && old.start !== data.start));
    if (dateMoved && !reason) { toast('Napište, proč se mění termín.'); document.getElementById('f-reason')?.focus(); return; }
    const changes = diffEvents(old, data);
    if (!changes.length) { location.hash = '#/akce/' + id; return; }
    btn.disabled = true;
    const upd = { ...data, updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', changes, dateMoved ? 'Změna termínu: ' + reason : '')) };
    if (dateMoved) upd.dateHistory = arrayUnion({ date: old.date, start: old.start || '', reason, at: new Date().toISOString() });
    if (!data.travel && old.travel) upd.travel = old.travel;
    ['zalohaPaid', 'eet', 'paidAt'].forEach((k) => { if (old.fee?.[k]) upd.fee[k] = old.fee[k]; });
    await updateDoc(evRef(id), upd);
    toast('Uloženo');
    location.hash = '#/akce/' + id;
  } else {
    btn.disabled = true;
    const q = S.quick && document.getElementById('quick-mail')?.value.trim() === S.quick.text ? S.quick : null;
    let tasks = taskTemplate().map((label) => ({ label, done: false }));
    if (data.fee?.zalohaRequired === 'ne') tasks = tasks.filter((t) => !/z[aá]loh/i.test(t.label));
    if (!data.source && q) data.source = 'email';
    const at = new Date().toISOString();
    const ref = await addDoc(collection(db, 'events'), {
      ...data, tasks, dateHistory: [],
      emails: q ? [{ at, by: who(), summary: q.summary || 'E-mail', text: clipMail(q.text) }] : [],
      history: [histEntry(q ? 'e-mail' : 'ručně', [], q ? 'Založeno z e-mailu. ' + q.summary : 'Akce založena')], createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    S.quick = null;
    toast('Akce vytvořena');
    location.hash = '#/akce/' + ref.id;
  }
}

/* ================= Vložit e-mail (Claude) ================= */

function viewEmail(r) {
  const M = S.mail;
  const pre = r.qs.get('akce');
  if (pre && !M.target && !M.text) M.target = pre;
  const opts = S.events.filter((e) => e.status !== 'zruseno')
    .map((e) => `<option value="${e.id}" ${M.target === e.id ? 'selected' : ''}>${esc(fmtDate(e.date) + ' – ' + e.title)}</option>`).join('');
  return `<div class="row"><a class="btn btn-icon" href="${M.target ? '#/akce/' + M.target : '#/prehled'}" aria-label="Zpět">${icon('back')}</a><span></span></div>
  <div class="formsplit"><section class="card">
    <h2>Vložit text</h2>
    <p class="small muted">Zkopírujte celou konverzaci s klientem (i s odpověďmi), zprávu z Messengeru nebo odpověď z Googlu a vložte ji sem. Claude z ní založí novou akci, nebo navrhne úpravy existující. Nic se neuloží, dokud změny nepotvrdíte.</p>
    <div class="field"><label class="lbl" for="mail-text">Text (e-mail, zpráva, výsledek hledání)</label>
      <textarea id="mail-text" class="in big" placeholder="Vložte e-mail…">${esc(M.text)}</textarea></div>
    <div class="field"><label class="lbl" for="mail-target">Ke které akci patří?</label>
      <select id="mail-target" class="in"><option value="">Poznat automaticky</option>${opts}</select></div>
    <button class="btn btn-primary" data-a="process" ${M.busy ? 'disabled' : ''}>${M.busy ? 'Claude čte e-mail…' : 'Zpracovat'}</button>
    ${M.error ? `<p class="small err">${esc(M.error)}</p>` : ''}
  </section>
  <div>${M.result ? proposalHtml() : M.busy ? '<section class="card"><p class="loading">Claude čte e-mail…</p></section>'
    : '<section class="card"><h2>Návrh změn</h2><p class="small muted">Tady se objeví, co Claude z e-mailu vyčetl. Každou změnu můžete odškrtnout, než ji uložíte.</p></section>'}</div></div>`;
}

const SYSTEM = `Jsi asistent manažera houslistky (svatby, firemní akce, koncerty, oslavy). Dostaneš zkopírovanou e-mailovou konverzaci a seznam existujících akcí.
Rozhodni:
- "nova": e-mail je poptávka nebo domluva akce, která v seznamu není,
- "uprava": e-mail se týká existující akce (shoda klienta, data, místa nebo pokračování konverzace),
- "neni_akce": nesouvisí s hraním.
Formulář z webu (odesílatel web@…, noreply…, wordpress@…): odesílatel NENÍ klient – klient je jméno, e-mail a telefon uvedené v textu formuláře; adresu formuláře nikdy nedávej do kontaktů. Každý formulář je samostatná poptávka; "uprava" jen když se shoduje klient (jméno, e-mail nebo telefon) a zároveň datum.
Odpověz POUZE platným JSON bez markdownu:
{
 "rozhodnuti": "nova" | "uprava" | "neni_akce",
 "eventId": "id existující akce nebo null",
 "duvod": "jedna věta proč",
 "shrnuti": "1–2 věty, co se v e-mailu domluvilo (pro historii změn)",
 "pole": { klíče jen pro údaje, které e-mail uvádí nebo mění (u nové akce "source": ${Object.keys(SOURCES).join('|')}, výchozí email):
   "title","type"(${TYPES.join('|')}),"status"(poptavka|potvrzeno|ceka|zaplaceno|bezodpovedi|zruseno),
   "date"(YYYY-MM-DD),"dateApprox"(jen když přesné datum není známé: rok "2027" nebo měsíc "2027-05"),"instruments"(pole: "housle" a/nebo "zpev" = zpěv s kytarou; jen když je z textu jasné, co se má hrát),"ceremony"(u svatby: civilni|cirkevni, když je jasné, jaký obřad),"arrive"(HH:MM, kdy má být hudebnice na místě),"start"(začátek hraní),"end","departure"(HH:MM),"place","address","spot","parking","planB",
   "fee.honorar"(celková cena pro klienta – doprava je v ní; když e-mail uvádí dopravu zvlášť navíc, sečti ji do honoráře),"fee.cestovne"(jen část ceny na dopravu, pokud je uvedena),"fee.zaloha"(čísla v Kč),"fee.free"(true, když se hraje zdarma, pak "fee.honorar": 0),"fee.method"(faktura|prevod|hotove|qr),"fee.invoice","fee.zalohaRequired"(ano|ne: jen pokud e-mail říká, zda se platí záloha),
   ${INFO.map(([k]) => `"info.${k}"`).join(',')} },
 "kontakty": [ { "name","role","phone","email" } ] jen nové nebo změněné osoby; telefon je nejdůležitější, hledej ho i v podpisu e-mailu,
 "harmonogram": [ { "time":"HH:MM","what","music" } ] celý aktuální harmonogram; sestav ho i z volně napsaných časů („obřad ve 14, hrát od půl druhé, pak raut“), jinak null,
 "poznamka": "důležitá přání a domluvy, které nepatří do polí, nebo null (nikdy ne kolize s jinými akcemi ani stav jiných akcí – to aplikace hlídá sama)",
 "zmenaTerminu": { "duvod": "proč se termín mění" } nebo null,
 "ukolySplnene": ["názvy úkolů ze seznamu úkolů akce, které e-mail potvrzuje jako hotové"]
}
U "uprava" uveď v "pole" jen to, co se oproti aktuálním údajům akce mění. Nic si nevymýšlej. Rok doplň podle kontextu, dnes je ${today()}.
Do "info.repertoar" napiš, co se má hrát (skladby, styl, přání). Do "fee.honorar" domluvenou cenu za hraní.
Stav: poptávka bez potvrzení = poptavka, potvrzený termín = potvrzeno, zrušení akce klientem = zruseno, Cleo poptávku odmítla (nemá čas, termín je obsazený, kolize, nehraje to) = zruseno a "shrnuti" začni „Cleo odmítla:“; "bezodpovedi" jen když z e-mailů výslovně plyne, že klient přestal komunikovat.
Konverzace: citovaný text (předchozí zprávy pod odpovědí) je její součást. Odpovědi Cleo (cleomusic@cleo-music.eu, cleomusic@seznam.cz, podpis Cleo) jsou její návrhy: co Cleo navrhla nebo potvrdila (cena, program, časy, podmínky), uveď v "shrnuti" větou začínající „Cleo navrhla:“ a odpovídající údaje dej do "pole".
"info.hoste" (počet hostů) vyplňuj jen u firemních akcí; jídlo a pití neeviduj.
Časy: když si časy v e-mailu odporují nebo nedávají smysl (příjezd po začátku, konec před začátkem), napiš to do "poznamka" (začni „Pozor, časy:“).
Adresa: když ji klient v e-mailu napíše, dej ji do "address" přesně tak, jak ji napsal (ulice, číslo, obec, PSČ), nic nedomýšlej a nevyhledávej jinou. Když je adresa neúplná, nejasná nebo si odporuje s místem či obcí v e-mailu, napiš to výslovně do "poznamka" (začni slovy „Pozor, adresa:“).`;

async function apiKey(ask = true) {
  const sec = await getDoc(doc(db, 'secret', 'anthropic'));
  const key = sec.exists() ? sec.data().key : '';
  if (!key) { toast('Nejdřív vložte API klíč v Nastavení.'); location.hash = '#/nastaveni'; return ''; }
  if (ask && overLimit() && !confirm(`Tento měsíc už Claude stál $${monthUsed().toFixed(2)} a váš limit je $${num(S.settings.monthLimitUsd).toFixed(2)}. Přesto pokračovat?`)) return '';
  return key;
}
// Měsíční útrata a limit (Nastavení → Kredit Claude).
const ym = () => today().slice(0, 7);
const monthUsed = () => num(S.settings.usageMonth?.[ym()]);
const overLimit = () => num(S.settings.monthLimitUsd) > 0 && monthUsed() >= num(S.settings.monthLimitUsd);
// Cena odpovědi v USD (mezipaměť: zápis 1,25×, čtení 0,1× ceny vstupu).
function usdOf(model, u) {
  if (!u) return 0;
  const k = Object.keys(PRICES).find((x) => String(model).startsWith(x)) || 'claude-sonnet-5-5';
  const [pin, pout] = PRICES[k];
  const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
  return (inTok * pin + (u.output_tokens || 0) * pout) / 1e6 + (u.server_tool_use?.web_search_requests || 0) * 0.01;
}
// Claudovi se neposílá celý seznam akcí, jen ty, ke kterým text může patřit (shoda data, e-mailu, telefonu, místa, jména).
const CZ_MON_GEN = ['ledna', 'unora', 'brezna', 'dubna', 'kvetna', 'cervna', 'cervence', 'srpna', 'zari', 'rijna', 'listopadu', 'prosince'];
const GENERIC_W = /^(svatb|koncert|akce|oslav|firem|vecir|narozen|vystoup|hudb|poptav|kultur|restaur|zamek|kostel|obrad|hosti|zahrad|centrum|namesti|ulice|brno|praha)/;
function mentionedDays(text) {
  const out = new Set();
  const t = norm(text);
  for (const m of t.matchAll(/\b(\d{1,2})\.\s?(\d{1,2})\./g)) if (+m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12) out.add(`${pad(+m[2])}-${pad(+m[1])}`);
  for (const m of t.matchAll(/\b\d{4}-(\d{2})-(\d{2})\b/g)) out.add(`${m[1]}-${m[2]}`);
  for (const m of t.matchAll(/\b(\d{1,2})\.\s?([a-z]+)/g)) { const i = CZ_MON_GEN.indexOf(m[2]); if (i >= 0 && +m[1] <= 31) out.add(`${pad(i + 1)}-${pad(+m[1])}`); }
  return out;
}
function relevantTo(text) {
  const t = norm(text);
  const days = mentionedDays(text);
  const digits = text.replace(/\D/g, '');
  return (o) => {
    let sc = 0;
    if (isDate(o.date) && days.has(o.date.slice(5))) sc += 2;
    for (const c of o.contacts || []) {
      if (c.email && t.includes(c.email.toLowerCase())) sc += 3;
      const ph = (c.phone || '').replace(/\D/g, '').slice(-9);
      if (ph.length === 9 && digits.includes(ph)) sc += 3;
      if (norm(c.name || '').split(/[^a-z]+/).some((w) => w.length >= 5 && t.includes(w))) sc += 1;
    }
    if (norm([o.title, o.place].join(' ')).split(/[^a-z0-9]+/).some((w) => w.length >= 5 && !GENERIC_W.test(w) && t.includes(w))) sc += 1;
    return sc;
  };
}
function relevantEvents(text, keepIds = [], upcomingDays = 30, limit = 40) {
  const score = relevantTo(text);
  const scored = S.events.map((e) => ({ e, sc: keepIds.includes(e.id) ? 99 : score(e) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).map((x) => x.e).slice(0, limit);
  const soon = upcomingDays ? S.events.filter((e) => e.status !== 'zruseno' && isDate(e.date) && daysTo(e.date) >= 0 && daysTo(e.date) <= upcomingDays) : [];
  return [...new Set([...scored, ...soon])];
}

async function askClaude(key, text, targetId) {
  const list = relevantEvents(text, targetId ? [targetId] : []).map((e) => `${e.id} | ${e.date || '?'} | ${e.title} | ${e.place || ''} | ${STATUS[e.status]?.label || ''} | ${contactsText(e.contacts)}`).join('\n');
  const target = targetId ? find(targetId) : null;
  const strip = (e) => { const { history, emails, dateHistory, createdAt, updatedAt, ...rest } = e; return rest; };
  let user = `EXISTUJÍCÍ AKCE, KTERÉ MŮŽOU S E-MAILEM SOUVISET (id | datum | název | místo | stav | kontakty):\n${list || '(žádné)'}\n\n`;
  if (target) user += `UŽIVATEL URČIL, ŽE E-MAIL PATŘÍ K AKCI ${target.id}. Aktuální údaje:\n${JSON.stringify(strip(target))}\nVrať "uprava" s eventId "${target.id}" (nebo "neni_akce").\n\n`;
  user += `E-MAIL:\n${text.slice(0, 30000)}`;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: S.settings.model || MODELS[0][0], max_tokens: 3000, system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: user }] }),
    });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'Chyba ' + res.status);
  trackUsage(data.model || S.settings.model || MODELS[0][0], data.usage);
  const txt = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
}

async function processMail() {
  const M = S.mail;
  M.text = (document.getElementById('mail-text')?.value ?? M.text).trim();
  M.target = document.getElementById('mail-target')?.value ?? M.target;
  if (M.text.length < 20) { toast('Vložte celý text e-mailu.'); return; }
  const key = await apiKey();
  if (!key) return;
  M.busy = true; M.error = ''; M.result = null; render(true);
  try {
    M.result = await askClaude(key, M.text, M.target);
  } catch (err) {
    M.error = 'Zpracování se nepovedlo: ' + err.message;
  }
  M.busy = false;
  render(true);
}

const WEB_SYSTEM = `Jsi asistent manažera houslistky z Brna. Dostaneš údaje o akci (koncert, svatba, ples, trhy, firemní akce…), na které má houslistka hrát, a seznam chybějících údajů.
Hledej česky a na českých stránkách (akce jsou v Česku). Vyhledej na internetu (stránky obce, pořadatele, místa konání, Facebook akce, kalendáře akcí) a doplň jen to, co opravdu najdeš: přesnou adresu místa konání, kontakt na pořadatele (jméno, role, telefon, e-mail, web nebo Facebook), případně čas začátku.
Nic si nevymýšlej. Když si nejsi jistý, že jde o tutéž akci, údaj vynech. Osobní telefony soukromých osob nehledej, jen kontakty, které pořadatel sám zveřejnil.
Na konci odpověz POUZE JSON objektem:
{"nalezeno": true/false, "shrnuti": "1–2 věty česky, co a kde jsi našel", "pole": {"address": "ulice č., PSČ obec", "place": "název místa", "start": "HH:MM"}, "kontakty": [{"name": "", "role": "pořadatel", "phone": "", "email": "", "social": "odkaz"}], "zdroje": [{"url": "", "title": ""}]}
Klíče v "pole" uveď jen ty, které jsi našel.`;

async function webLookup(btn) {
  const e = find(route().id);
  if (!e) return;
  const key = await apiKey();
  if (!key) return;
  const g = gaps(e);
  const info = [`Název: ${e.title}`, `Typ: ${e.type || ''}`, `Datum: ${e.date || 'neznámé'}`, `Místo: ${e.place || ''}`, `Adresa: ${e.address || 'chybí'}`,
    `Začátek: ${e.start || ''}`, `Poznámky: ${(e.notes || '').slice(0, 500)}`, `Chybí: ${[...g.crit, ...g.soft].join(', ')}`].join('\n');
  btn.disabled = true;
  btn.textContent = 'Hledám na internetu…';
  const out = document.getElementById('web-out');
  try {
    const messages = [{ role: 'user', content: info }];
    let data;
    for (let i = 0; i < 3; i++) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: S.settings.model || MODELS[0][0], max_tokens: 2000, system: WEB_SYSTEM, messages,
          tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }] }),
      });
      data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Chyba ' + res.status);
      trackUsage(data.model || S.settings.model || MODELS[0][0], data.usage);
      if (data.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: data.content });
    }
    const txt = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    const R = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    const cited = (data.content || []).flatMap((b) => b.citations || []).map((c) => ({ url: c.url, title: c.title }));
    const src = [...(R.zdroje || []), ...cited].filter((x, i, a) => x.url && /^https?:\/\//.test(x.url) && a.findIndex((y) => y.url === x.url) === i).slice(0, 6);
    const rows = buildRows(e, { pole: R.pole || {}, kontakty: R.kontakty || [], harmonogram: null, poznamka: '', ukolySplnene: [] });
    if (src.length) rows.push({ kind: 'note', label: 'Poznámka (zdroje z internetu)', from: '', to: 'Z internetu: ' + src.map((x) => x.url).join(', '), value: 'Dohledáno na internetu (' + fmtDate(today()) + '): ' + src.map((x) => x.url).join(' , ') });
    S.web = { id: e.id, R, rows, src };
    out.innerHTML = webHtml();
  } catch (err) {
    out.innerHTML = `<p class="small err">Hledání se nepovedlo: ${esc(err.message)}</p>`;
  } finally {
    btn.disabled = false;
    btn.textContent = '🔎 Vyhledat (1 Kč)';
  }
}

function webHtml() {
  const W = S.web;
  if (!W || W.id !== route().id) return '';
  const real = W.rows.filter((r) => r.kind !== 'note');
  return `<div class="sugbox web">
    <strong class="small">Z internetu${W.R.nalezeno === false || !real.length ? ': nic spolehlivého jsem nenašel' : ' (zkontrolujte, než uložíte)'}</strong>
    ${W.R.shrnuti ? `<p class="small muted">${esc(W.R.shrnuti)}</p>` : ''}
    ${real.length ? `<ul class="changes">${W.rows.map((r, j) => `<li><label class="chg"><input type="checkbox" checked data-webrow="${j}">
      <span class="chg-body"><span class="chg-label">${esc(r.label)}</span><span class="chg-val">${r.from && r.from !== '—' ? `<s>${esc(r.from)}</s><span class="arrow"> → </span>` : ''}<strong>${esc(r.to)}</strong></span></span></label></li>`).join('')}</ul>` : ''}
    ${W.src.length ? `<p class="tiny">Zdroje: ${W.src.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || x.url)}</a>`).join(' · ')}</p>` : ''}
    <div class="btn-row tight">${real.length ? '<button class="btn btn-sm btn-primary" data-a="web-apply">Uložit vybrané</button>' : ''}<button class="btn btn-sm btn-ghost" data-a="web-close">Zavřít</button></div>
  </div>`;
}

async function webApply() {
  const W = S.web;
  const e = find(W.id);
  if (!e) return;
  const on = new Set([...document.querySelectorAll('[data-webrow]')].filter((c) => c.checked).map((c) => +c.dataset.webrow));
  const use = W.rows.filter((_, j) => on.has(j));
  if (!use.length) { S.web = null; render(true); return; }
  const next = applyRows(e, use);
  const { id, history, emails, dateHistory, createdAt, importIds, ...data } = next;
  const upd = { ...data, updatedAt: serverTimestamp(), history: arrayUnion({ at: new Date().toISOString(), by: who(), source: 'internet', summary: 'Dohledáno na internetu. ' + (W.R.shrnuti || ''), changes: rowChanges(use) }) };
  if (use.some((r) => r.key === 'address')) { upd.geo = null; upd.geoCheck = null; }
  await updateDoc(evRef(e.id), upd);
  S.web = null;
  toast('Uloženo');
  render(true);
}

// Útrata za Claude se počítá z počtu tokenů v každé odpovědi (zůstatek z konzole aplikace číst nemůže).
function trackUsage(model, u) {
  if (!u) return 0;
  const usd = usdOf(model, u);
  setDoc(doc(db, 'settings', 'main'), { usageUsd: increment(usd), usageCalls: increment(1), usageMonth: { [ym()]: increment(usd) } }, { merge: true }).catch(() => {});
  return usd;
}

// Vyplní formulář Nové akce tím, co Claude v e-mailu našel. Co uživatel napsal sám, se nepřepisuje.
async function quickFill(btn) {
  const f = document.getElementById('edit');
  const text = document.getElementById('quick-mail').value.trim();
  const out = document.getElementById('quick-out');
  if (text.length < 20) { toast('Vložte celý text e-mailu.'); return; }
  const key = await apiKey();
  if (!key) return;
  btn.disabled = true; btn.textContent = 'Claude čte e-mail…';
  out.innerHTML = '';
  try {
    const R = await askClaude(key, text, '');
    if (R.rozhodnuti === 'neni_akce') {
      out.innerHTML = `<p class="notebox">Tohle nevypadá na poptávku hraní: ${esc(R.duvod || '')}</p>`;
      return;
    }
    const ex = R.rozhodnuti === 'uprava' ? find(R.eventId) : null;
    if (ex) {
      S.mail = { text, target: ex.id, busy: false, result: null, error: '' };
      out.innerHTML = `<p class="notebox">Tenhle e-mail asi patří k akci, která už existuje: <a href="#/akce/${ex.id}">${esc(ex.title)}</a> (${esc(fmtDate(ex.date))}).<br>
        <a href="#/email?akce=${ex.id}">Zpracovat jako úpravu té akce</a>, nebo pokračujte a založte novou.</p>`;
    }
    const rows = buildRows({ fee: {}, info: {}, contacts: [], schedule: [] }, { ...R, ukolySplnene: [] });
    let n = 0;
    const mark = (el) => { el.dataset.ai = '1'; el.classList.add('aifill'); n++; };
    const setVal = (el, v) => {
      if (!el || v === undefined || v === null || v === '') return;
      if (el.value && !el.dataset.ai && !(el.tagName === 'SELECT' && !el.dataset.touched)) return;
      if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === String(v))) return;
      el.value = v;
      mark(el);
    };
    rows.forEach((r) => {
      if (r.kind === 'field') setVal(f.elements[r.key], r.value);
      if (r.kind === 'contact') {
        const boxes = [...f.querySelectorAll('.contact')];
        let row = boxes.find((b) => [...b.querySelectorAll('[data-k]')].every((x) => !x.value || x.dataset.ai));
        if (!row) { document.getElementById('rows-contact').insertAdjacentHTML('beforeend', contactEdit()); row = document.getElementById('rows-contact').lastElementChild; }
        row.querySelectorAll('[data-k]').forEach((x) => setVal(x, r.value[x.dataset.k]));
      }
      if (r.kind === 'schedule') {
        const box = document.getElementById('rows-plan');
        const userRows = [...box.querySelectorAll('.plan')].filter((b) => [...b.querySelectorAll('[data-k]')].some((x) => x.value && !x.dataset.ai));
        if (!userRows.length) {
          // Hlavní časy (odjezd, příjezd, začátek, konec) v ose zůstávají, nahradí se jen body harmonogramu.
          box.querySelectorAll('.irow.plan').forEach((x) => x.remove());
          box.insertAdjacentHTML('beforeend', r.value.filter((x) => !AUTO_WHAT.has((x.what || '').trim())).map(planEdit).join(''));
          box.querySelectorAll('.irow.plan [data-k]').forEach((x) => { if (x.value) mark(x); });
        }
      }
      if (r.kind === 'instr') {
        const h = f.elements.instruments;
        const cur = h.value.split(',').filter(Boolean);
        const next = [...new Set([...cur, ...r.value])];
        h.value = next.join(',');
        f.querySelectorAll('[data-a=inst-f]').forEach((b) => { const on = next.includes(b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (on) b.classList.add('ai'); });
      }
      if (r.kind === 'note') {
        const nt = f.elements.notes;
        if (!nt.value.includes(r.value)) { nt.value = [nt.value, r.value].filter(Boolean).join('\n'); mark(nt); }
      }
    });
    if (rows.some((r) => r.key === 'fee.free')) { const h = f.elements['fee.honorar']; if (!h.value || h.dataset.ai || h.value === '0') { h.value = 'zdarma'; mark(h); } }
    S.quick = { text, summary: R.shrnuti || '' };
    const c = document.getElementById('clash');
    if (c) c.innerHTML = clashHtml(clashes(f.date.value));
    out.innerHTML += `<p class="okbox">Vyplněno ${plural(n, 'pole', 'pole', 'polí')} (zvýrazněná). ${esc(R.shrnuti || '')}<br>Zkontrolujte, doplňte zbytek a klikněte na <b>Vytvořit akci</b>.</p>`;
    f.querySelectorAll('textarea.auto').forEach(autosize);
    if (S.settings.homeLat && (f.address.value || f.place.value) && !f.travelKm.value) f.querySelector('[data-a="travel-form"]')?.click();
  } catch (err) {
    out.innerHTML = `<p class="small err">Zpracování se nepovedlo: ${esc(err.message)}</p>`;
  } finally {
    btn.disabled = false; btn.textContent = 'Vyplnit z e-mailu';
  }
}

// Z odpovědi Claude sestaví řádky změn, které uživatel potvrdí.
function buildRows(base, R) {
  const rows = [];
  const pole = R.pole || {};
  FIELDS.forEach(([k, l]) => {
    if (!(k in pole) || pole[k] === null || pole[k] === '') return;
    let v = pole[k];
    if (k === 'date' && !isDate(v)) return;
    if (k === 'dateApprox' && !isApprox(v)) return;
    if (k === 'ceremony' && !CEREMONY[v]) return;
    if (['start', 'end', 'departure', 'arrive'].includes(k) && !isTime(v)) return;
    if (k === 'fee.zalohaRequired' && !['ano', 'ne'].includes(v)) return;
    if (k === 'status' && !STATUS[v]) return;
    if (k === 'fee.method' && !PAY[v]) return;
    if (k === 'fee.free') { v = !!v; if (!v) return; }
    if (MONEY_KEYS.includes(k)) v = num(v);
    const old = getPath(base, k) ?? '';
    if (String(old) === String(v)) return;
    rows.push({ kind: 'field', key: k, label: l, from: disp(k, old), to: disp(k, v), value: v });
  });
  (R.kontakty || []).forEach((c) => {
    if (!c || !(c.name || c.email || c.phone)) return;
    const ex = (base.contacts || []).find((x) => (c.email && x.email?.toLowerCase() === c.email.toLowerCase()) || (c.name && x.name?.toLowerCase() === c.name.toLowerCase()));
    const merged = { ...(ex || {}), ...Object.fromEntries(Object.entries(c).filter(([, v]) => v)) };
    if (ex && contactsText([ex]) === contactsText([merged])) return;
    rows.push({ kind: 'contact', label: ex ? 'Kontakt (změna)' : 'Nový kontakt', from: ex ? contactsText([ex]) : '—', to: contactsText([merged]), value: merged, match: ex });
  });
  if (Array.isArray(R.harmonogram) && R.harmonogram.length) {
    const s = R.harmonogram.map((h) => ({ time: isTime(h.time) ? h.time : '', what: h.what || '', music: h.music || '' }));
    if (scheduleText(s) !== scheduleText(base.schedule)) rows.push({ kind: 'schedule', label: 'Harmonogram', from: scheduleText(base.schedule) || '—', to: scheduleText(s), value: s });
  }
  const insNew = (Array.isArray(pole.instruments) ? pole.instruments : []).filter((x) => INSTR[x]);
  if (insNew.length) {
    const cur = instrOf(base);
    const merged = [...new Set([...cur, ...insNew])];
    if (merged.length !== cur.length) rows.push({ kind: 'instr', label: 'Obsazení', from: instrText(cur) || '—', to: instrText(merged), value: merged });
  }
  if (R.poznamka) rows.push({ kind: 'note', label: 'Poznámka (doplní se)', from: '', to: R.poznamka, value: R.poznamka });
  (R.ukolySplnene || []).forEach((t) => {
    const i = (base.tasks || []).findIndex((x) => !x.done && x.label.toLowerCase() === String(t).toLowerCase());
    if (i >= 0) rows.push({ kind: 'task', label: 'Úkol', from: base.tasks[i].label, to: 'vyřízeno', value: i });
  });
  return rows;
}

function proposal() {
  const R = S.mail.result;
  let ev = R.rozhodnuti === 'uprava' ? find(R.eventId) : null;
  const mode = R.rozhodnuti === 'neni_akce' ? 'none' : ev ? 'update' : 'new';
  const base = ev || { fee: {}, info: {}, contacts: [], schedule: [], tasks: taskTemplate().map((label) => ({ label, done: false })) };
  return { R, ev, mode, base, rows: mode === 'none' ? [] : buildRows(base, R) };
}

function proposalHtml() {
  const { R, ev, mode, rows } = proposal();
  if (mode === 'none') {
    return `<section class="card"><h2>Tohle nevypadá na akci</h2><p class="small">${esc(R.duvod || '')}</p>
      <div class="btn-row"><a class="btn" href="#/nova">Přesto založit ručně</a><button class="btn" data-a="mail-clear">Vložit jiný e-mail</button></div></section>`;
  }
  const dateRow = rows.find((r) => r.key === 'date' || (r.key === 'start' && ev?.start));
  return `<section class="card">
    <h2>${mode === 'update' ? 'Úprava akce' : 'Nová akce'}</h2>
    ${mode === 'update' ? `<p class="small">Patří k: <a href="#/akce/${ev.id}">${esc(ev.title)}</a> (${esc(fmtDate(ev.date))})</p>` : ''}
    ${R.rozhodnuti === 'uprava' && !ev ? '<p class="small err">Claude akci přiřadil, ale v seznamu ji nenacházím, proto ji zakládám jako novou.</p>' : ''}
    <p class="small muted">${esc(R.shrnuti || R.duvod || '')}</p>
    ${clashHtml(clashes(dateRow ? R.pole.date || ev?.date : ev?.date || R.pole?.date, ev?.id))}
    ${rows.length ? `<ul class="changes">
      ${rows.map((r, i) => `<li><label class="chg">
        <input type="checkbox" checked data-row="${i}">
        <span class="chg-body"><span class="chg-label">${esc(r.label)}</span>
          <span class="chg-val">${r.from && r.from !== '—' ? `<s>${esc(r.from)}</s><span class="arrow" aria-label="změní se na"> → </span>` : ''}<strong>${esc(r.to)}</strong></span></span>
      </label></li>`).join('')}
    </ul>` : '<p class="empty">E-mail nepřináší žádnou změnu údajů. Uložit ho můžete do historie akce.</p>'}
    ${mode === 'update' && dateRow ? `<div class="reason"><div class="field"><label class="lbl" for="mv-reason">Důvod změny termínu</label>
      <input class="in" id="mv-reason" value="${esc(R.zmenaTerminu?.duvod || '')}" placeholder="proč se termín mění"></div></div>` : ''}
    <div class="btn-row">
      <button class="btn btn-primary" data-a="apply">${mode === 'update' ? 'Uložit změny' : 'Založit akci'}</button>
      <button class="btn" data-a="mail-clear">Zahodit</button>
    </div>
    <span class="tiny">Celý e-mail se uloží k akci a změny se zapíšou do historie.</span>
  </section>`;
}

// Použije odsouhlasené řádky změn na kopii akce.
// Nahradí v názvu staré místo novým (bez ohledu na velikost písmen a diakritiku). Když tam není, nic nemění.
function retitle(title, oldPlace, newPlace) {
  const t = String(title || ''), o = String(oldPlace || '').trim();
  if (!t || !o || !newPlace) return t;
  const nt = norm(t), no = norm(o);
  let i = nt.indexOf(no);
  let len = o.length;
  if (i < 0) { const head = o.split(',')[0].trim(); if (head.length >= 4) { i = nt.indexOf(norm(head)); len = head.length; } }
  if (i < 0) return t;
  return t.slice(0, i) + String(newPlace).split(',')[0].trim() + t.slice(i + len);
}
function applyRows(base, use) {
  const next = JSON.parse(JSON.stringify(base));
  use.forEach((r) => {
    if (r.kind === 'field') setPath(next, r.key, r.value);
    if (r.kind === 'contact') {
      next.contacts = next.contacts || [];
      const i = r.match ? next.contacts.findIndex((c) => contactsText([c]) === contactsText([r.match])) : -1;
      if (i >= 0) next.contacts[i] = r.value; else next.contacts.push(r.value);
    }
    if (r.kind === 'schedule') next.schedule = r.value;
    if (r.kind === 'instr') next.instruments = r.value;
    if (r.kind === 'note') next.notes = [next.notes, r.value].filter(Boolean).join('\n');
    if (r.kind === 'task') next.tasks[r.value].done = true;
    if (r.kind === 'field' && r.key === 'place' && base.place && !use.some((x) => x.kind === 'field' && x.key === 'title')) next.title = retitle(next.title, base.place, r.value);
  });
  return next;
}
const rowChanges = (use) => use.map((r) => ({ label: r.kind === 'task' ? 'Úkol vyřízen' : r.label, from: r.kind === 'task' ? '' : r.from, to: r.kind === 'task' ? r.from : r.to }));

async function applyProposal(btn) {
  const { R, ev, mode, base, rows } = proposal();
  const inboxId = S.mail.inboxId;
  const on = new Set([...document.querySelectorAll('[data-row]')].filter((c) => c.checked).map((c) => +c.dataset.row));
  const use = rows.filter((_, i) => on.has(i));
  const next = applyRows(base, use);
  const changes = rowChanges(use);
  const at = new Date().toISOString();
  const email = { at, by: who(), summary: R.shrnuti || 'E-mail', text: clipMail(S.mail.text) };
  const entry = { at, by: who(), source: 'e-mail', summary: R.shrnuti || '', changes };
  btn.disabled = true;
  try {
    if (mode === 'update') {
      const dateRow = use.find((r) => r.key === 'date' || (r.key === 'start' && ev.start));
      const reason = document.getElementById('mv-reason')?.value.trim() || '';
      const { id, history, emails, dateHistory, createdAt, ...data } = next;
      if (use.some((r) => r.key === 'address')) { data.geo = null; data.geoCheck = null; }
      const upd = { ...data, emails: arrayUnion(email), history: arrayUnion(entry), updatedAt: serverTimestamp() };
      if (dateRow && ev.date) upd.dateHistory = arrayUnion({ date: ev.date, start: ev.start || '', reason: reason || 'změna z e-mailu', at });
      await updateDoc(evRef(ev.id), upd);
      if (inboxId) deleteDoc(inboxRef(inboxId)).catch(() => {});
      S.mail = { text: '', target: '', busy: false, result: null, error: '' };
      toast('Akce upravena');
      location.hash = '#/akce/' + ev.id;
    } else {
      next.title = next.title || 'Nová akce';
      next.status = next.status || 'poptavka';
      next.type = next.type || 'Jiné';
      next.fee = { method: 'faktura', ...next.fee };
      next.source = next.source || 'email';
      if (next.fee.zalohaRequired === 'ne') next.tasks = next.tasks.filter((t) => !/z[aá]loh/i.test(t.label));
      const ref = await addDoc(collection(db, 'events'), {
        ...next, emails: [email], dateHistory: [], history: [{ ...entry, summary: 'Založeno z e-mailu. ' + (R.shrnuti || '') }],
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      if (inboxId) deleteDoc(inboxRef(inboxId)).catch(() => {});
      S.mail = { text: '', target: '', busy: false, result: null, error: '' };
      toast('Akce založena');
      location.hash = '#/akce/' + ref.id;
    }
  } catch (err) {
    btn.disabled = false;
    toast('Uložení se nepovedlo: ' + err.message);
  }
}

/* ================= Import z e-mailů ================= */
// Soubor typu „cleo-import“: seznam navržených nových akcí a úprav existujících, každá s e-maily, ze kterých vychází.
const newBase = () => ({ fee: { method: 'faktura' }, info: {}, contacts: [], schedule: [], tasks: taskTemplate().map((label) => ({ label, done: false })) });

function prepareImport(data) {
  if (data?.type !== 'cleo-import' || !Array.isArray(data.items)) throw new Error('Tohle není importní soubor pro Cleo.');
  const done = new Set(S.events.flatMap((e) => e.importIds || []));
  const items = data.items.map((it, i) => {
    const ev = it.action === 'update' ? find(it.eventId) : null;
    const base = ev || newBase();
    const R = { pole: it.fields || {}, kontakty: it.contacts || [], harmonogram: it.schedule || null, poznamka: it.note || '', ukolySplnene: it.tasksDone || [] };
    const rows = buildRows(base, R);
    if (!ev) {
      if (!rows.some((r) => r.key === 'title')) rows.unshift({ kind: 'field', key: 'title', label: 'Název', from: '', to: it.title || 'Akce z e-mailu', value: it.title || 'Akce z e-mailu' });
      if (!rows.some((r) => r.key === 'status')) rows.push({ kind: 'field', key: 'status', label: 'Stav', from: '', to: STATUS.poptavka.label, value: 'poptavka' });
    }
    return { ...it, id: it.id || 'imp' + i, ev, missingTarget: it.action === 'update' && !ev, base, rows, done: done.has(it.id), on: !done.has(it.id) && (rows.length > 0 || (it.emails || []).length > 0) };
  });
  return { note: data.note || '', items };
}


/* ================= Zpracování e-mailů z nástroje (cleo-emaily.txt) ================= */
// Konverzace se posílají Claudovi po dávkách přes API klíč uživatele. Rozpracovaný stav se ukládá do prohlížeče,
// takže když se stránka zavře, dá se pokračovat. Texty e-mailů k akcím doplňuje aplikace sama (šetří výstupní tokeny).
const MI_KEY = 'cleo-mailimp-v1';
const MI_BATCH = 45000;
const MI_SYSTEM = `Jsi asistent manažera houslistky Cleo (svatby, firemní akce, koncerty, oslavy, trhy). Dostaneš dávku e-mailových konverzací z exportu schránky, seznam akcí, které už jsou v aplikaci, a seznam akcí nalezených v předchozích dávkách.
Najdi v dávce všechny akce (vystoupení Cleo). Jedna akce = jeden záznam; více konverzací o stejném termínu spoj. Ber NEJNOVĚJŠÍ domluvený stav (přesun termínu, změna ceny).
Když konverzace patří k akci, která už je v aplikaci nebo byla nalezena dříve (shoda data, klienta, místa nebo pokračování konverzace), vrať "uprava" s jejím id a v "pole" uveď jen to, co se mění nebo doplňuje.
Konverzace, které s vystoupením nesouvisí, vynech.
Odpověz POUZE platným JSON bez markdownu:
{"akce":[{
 "rozhodnuti":"nova"|"uprava",
 "eventId":"id existující nebo dříve nalezené akce, jinak null",
 "konverzace":[čísla konverzací z této dávky, ze kterých akce vychází],
 "shrnuti":"1–2 věty: co je domluveno a co chybí",
 "pole":{ jen známé údaje: "title","type"(${TYPES.join('|')}),"status"(poptavka|potvrzeno|ceka|zaplaceno|bezodpovedi|zruseno),"source"(${Object.keys(SOURCES).join('|')}),
   "date"(YYYY-MM-DD),"dateApprox"(jen bez přesného data: rok "2027" nebo měsíc "2027-05"),"instruments"(pole "housle"/"zpev" = zpěv s kytarou, jen když je to jasné),"ceremony"(u svatby civilni|cirkevni),"arrive"(HH:MM být na místě),"start"(začátek hraní),"end","place","address","spot","parking","planB",
   "fee.honorar","fee.cestovne","fee.zaloha"(čísla v Kč),"fee.free"(true když se hraje zdarma),"fee.method"(faktura|prevod|hotove|qr),"fee.zalohaRequired"(ano|ne),
   ${INFO.map(([k]) => `"info.${k}"`).join(',')} },
 "kontakty":[{"name","role","phone","email"}] jen lidé za klienta, ne Cleo ani manažer; telefon hledej i v podpisech,
 "harmonogram":[{"time":"HH:MM","what","music"}] nebo null,
 "poznamka":"důležité domluvy, které nepatří do polí, nebo null (nikdy ne kolize ani stav jiných akcí)"
}]}
Pravidla: nic si nevymýšlej, neznámé údaje vynech. Adresu ber přesně z e-mailu. Rok doplň podle data e-mailů; dnes je ${today()}.
Stav: nedomluvená budoucí poptávka = poptavka; domluveno (i odehrané bez zmínky o platbě) = potvrzeno; výslovně se čeká na platbu = ceka; zaplaceno jen když to z e-mailů plyne; zrušeno nebo neuskutečněná poptávka v minulosti = zruseno.
U "uprava" nikdy neměň stav "zaplaceno" na nižší. ODESLÁNO = odpověď Cleo nebo manažera, PŘIJATO = zpráva od klienta.`;

function miSave() {
  try {
    if (!S.mi) { localStorage.removeItem(MI_KEY); return; }
    const { running, stop, ...keep } = S.mi;
    localStorage.setItem(MI_KEY, JSON.stringify(keep));
  } catch (_) { /* úložiště nemusí být k dispozici */ }
}
function miLoad() {
  if (S.mi !== undefined) return;
  S.mi = null;
  try { const v = JSON.parse(localStorage.getItem(MI_KEY) || 'null'); if (v?.convs?.length) S.mi = { ...v, running: false }; } catch (_) {}
}
function miParse(texts) {
  const seen = new Set();
  const convs = [];
  texts.forEach((t) => {
    t.replace(/\r\n?/g, '\n').split(/^(?==== KONVERZACE )/m).forEach((blk) => {
      if (!blk.startsWith('=== KONVERZACE')) return;
      const head = blk.slice(0, blk.indexOf('\n') > 0 ? blk.indexOf('\n') : 200).replace(/^=== KONVERZACE \d+:\s*/, '');
      const key = head + '|' + blk.length;
      if (seen.has(key)) return;
      seen.add(key);
      convs.push({ head, text: blk.length > 60000 ? blk.slice(0, 60000) + '\n[… zkráceno]' : blk.trim() });
    });
  });
  const batches = [];
  let cur = [], size = 0;
  convs.forEach((c, i) => {
    if (cur.length && size + c.text.length > MI_BATCH) { batches.push(cur); cur = []; size = 0; }
    cur.push(i); size += c.text.length;
  });
  if (cur.length) batches.push(cur);
  return { convs, batches };
}
function miEstimate(mi) {
  const model = mi.model || S.settings.model || MODELS[0][0];
  const [pin, pout] = PRICES[Object.keys(PRICES).find((k) => model.startsWith(k)) || 'claude-sonnet-5-5'];
  const chars = mi.convs.reduce((s, c) => s + c.text.length, 0);
  // Čeština ~2,6 znaku na token; na dávku zadání + související akce; výstup ~2 000 tokenů na dávku (podle skutečného importu).
  const inTok = chars / 2.6 + mi.batches.length * 3000;
  const outTok = mi.batches.length * 2000;
  const usd = (inTok * pin + outTok * pout) / 1e6;
  // Během běhu se odhad zpřesní podle skutečné ceny dosavadních dávek.
  const live = mi.next >= 3 && mi.usd ? (mi.usd / mi.next) * mi.batches.length : 0;
  return { usd: live || usd, min: Math.max(1, Math.round(mi.batches.length * 0.3)) };
}
// Rozdělí konverzaci na jednotlivé e-maily, aby se uložily k akci do historie.
function miEmails(text) {
  return text.split(/^--- /m).slice(1).map((blk) => {
    const nl = blk.indexOf('\n');
    const head = nl > 0 ? blk.slice(0, nl) : blk;
    const body = nl > 0 ? blk.slice(nl + 1).trim() : '';
    const parts = head.split(' | ');
    const m = (parts[0] || '').match(/(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/);
    const get = (lbl) => (parts.find((x) => x.startsWith(lbl)) || '').slice(lbl.length).trim();
    const subject = get('Předmět:');
    const sent = /ODESLÁNO/.test(parts[1] || '');
    return { at: m ? `${m[1]}T${m[2]}:00` : '', from: get('Od:'), subject, summary: (sent ? 'Odesláno: ' : '') + (subject || 'E-mail'), text: body.slice(0, 15000) };
  });
}
function miHash(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

async function miCall(key, batch) {
  const mi = S.mi;
  const btxt = batch.map((i) => mi.convs[i].text).join('\n');
  const existing = relevantEvents(btxt, [], 0, 50).map((e) => `${e.id} | ${e.date || '?'} | ${e.title} | ${e.place || ''} | ${STATUS[e.status]?.label || ''} | ${contactsText(e.contacts)}`).join('\n');
  const rel = relevantTo(btxt);
  const found = mi.found.map((f, i) => ({ f, i })).filter(({ f }) => rel({ date: f.fields.date, contacts: f.contacts, title: f.title, place: f.fields.place }) > 0).slice(0, 50)
    .map(({ f, i }) => `F${i} | ${f.fields.date || f.fields.dateApprox || '?'} | ${f.title} | ${f.fields.place || ''} | ${(f.contacts || []).map((c) => c.email || c.name).join(', ')}`).join('\n');
  const user = `AKCE V APLIKACI, KTERÉ MŮŽOU S DÁVKOU SOUVISET (id | datum | název | místo | stav | kontakty):\n${existing || '(žádné)'}\n\nAKCE Z PŘEDCHOZÍCH DÁVEK, KTERÉ MŮŽOU SOUVISET (id | datum | název | místo | kontakty):\n${found || '(žádné)'}\n\nKONVERZACE V TÉTO DÁVCE:\n` +
    batch.map((i) => mi.convs[i].text.replace(/^=== KONVERZACE \d+:/, `=== KONVERZACE ${i + 1}:`)).join('\n\n');
  const model = mi.model || S.settings.model || MODELS[0][0];
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: 12000, system: [{ type: 'text', text: MI_SYSTEM, cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: user }] }),
    });
    const data = await res.json().catch(() => ({}));
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 6) {
      const wait = Math.min(90, 20 * (attempt + 1));
      mi.wait = `API je vytížené nebo jste narazil na limit, čekám ${wait} s…`; if (location.hash === '#/import') render(true);
      await new Promise((r) => setTimeout(r, wait * 1000));
      mi.wait = '';
      if (mi.stop) throw new Error('zastaveno');
      continue;
    }
    if (!res.ok) throw new Error(data.error?.message || 'Chyba ' + res.status);
    mi.usd = (mi.usd || 0) + trackUsage(data.model || model, data.usage);
    const txt = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (data.stop_reason === 'max_tokens') return { split: true };
    try { return { akce: JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1)).akce || [] }; } catch (_) { return { split: true }; }
  }
}
function miMergeInto(t, a, convIdx) {
  const f = a.pole || {};
  Object.entries(f).forEach(([k, v]) => { if (v !== null && v !== '' && v !== undefined) t.fields[k] = v; });
  if (f.title) t.title = f.title;
  (a.kontakty || []).forEach((c) => {
    const ex = t.contacts.find((x) => (c.email && x.email?.toLowerCase() === c.email.toLowerCase()) || (c.name && x.name?.toLowerCase() === c.name.toLowerCase()));
    if (ex) Object.entries(c).forEach(([k, v]) => { if (v) ex[k] = v; }); else if (c.name || c.email || c.phone) t.contacts.push({ ...c });
  });
  if (Array.isArray(a.harmonogram) && a.harmonogram.length) t.schedule = a.harmonogram;
  if (a.poznamka) t.note = t.note ? t.note + '\n' + a.poznamka : a.poznamka;
  if (a.shrnuti) t.summary = a.shrnuti;
  convIdx.forEach((i) => { if (!t.convs.includes(i)) t.convs.push(i); });
}
function miAdd(a, batch) {
  const mi = S.mi;
  const convIdx = (a.konverzace || []).map((n) => n - 1).filter((i) => batch.includes(i));
  const fm = String(a.eventId || '').match(/^F(\d+)$/);
  if (a.rozhodnuti === 'uprava' && fm && mi.found[+fm[1]]) { miMergeInto(mi.found[+fm[1]], a, convIdx); return; }
  const ev = a.rozhodnuti === 'uprava' && a.eventId ? find(a.eventId) : null;
  if (ev) {
    const same = mi.found.find((x) => x.eventId === ev.id);
    if (same) { miMergeInto(same, a, convIdx); return; }
  }
  const t = { eventId: ev ? ev.id : null, title: a.pole?.title || '', summary: '', fields: {}, contacts: [], schedule: null, note: '', convs: [] };
  miMergeInto(t, a, convIdx);
  if (!t.title) t.title = ev ? ev.title : 'Akce z e-mailu';
  mi.found.push(t);
}
// Akce se stejným datem a podobným místem, klientem nebo názvem se spojí / spárují s existující akcí.
function miSimilar(a, b) {
  const words = (x) => new Set(norm([x.title, x.place, x.fields?.title, x.fields?.place].filter(Boolean).join(' ')).split(/[^a-z0-9]+/).filter((w) => w.length > 3));
  const wa = words(a), wb = words(b);
  if ([...wa].some((w) => wb.has(w))) return true;
  const ma = new Set((a.contacts || []).map((c) => (c.email || '').toLowerCase()).filter(Boolean));
  return (b.contacts || []).some((c) => c.email && ma.has(c.email.toLowerCase()));
}
function miFinish() {
  const mi = S.mi;
  const list = [];
  mi.found.forEach((t) => {
    const d = t.fields.date;
    if (!t.eventId && isDate(d)) {
      const ev = S.events.find((e) => e.date === d && miSimilar(t, e));
      if (ev && !mi.found.some((x) => x.eventId === ev.id)) { t.eventId = ev.id; t.paired = true; }
      const twin = list.find((x) => x.fields.date === d && (x.eventId || null) === (t.eventId || null) && miSimilar(t, x));
      if (twin) { miMergeInto(twin, { pole: t.fields, kontakty: t.contacts, harmonogram: t.schedule, poznamka: t.note, shrnuti: t.summary }, t.convs); return; }
    }
    list.push(t);
  });
  const RANK = { poptavka: 0, potvrzeno: 1, ceka: 2, zaplaceno: 3 };
  const items = list.map((t) => {
    const convs = [...t.convs].sort((a, b) => a - b);
    const ev = t.eventId ? find(t.eventId) : null;
    if (ev) {
      // U existující akce neměnit název (při automatickém spárování) a nesnižovat stav.
      if (t.paired) { delete t.fields.title; delete t.fields.type; }
      const st = t.fields.status;
      if (st && st !== 'zruseno' && (RANK[st] ?? 0) < (RANK[ev.status] ?? 0)) delete t.fields.status;
      if (st === 'zruseno' && ev.status === 'zaplaceno') delete t.fields.status;
    }
    return {
      id: 'mi-' + miHash(convs.map((i) => mi.convs[i].head).join('|') + '|' + (t.fields.date || '')),
      action: t.eventId ? 'update' : 'new', eventId: t.eventId || undefined,
      title: t.title, summary: t.summary, fields: t.fields, contacts: t.contacts, schedule: t.schedule, note: t.note,
      emails: convs.flatMap((i) => miEmails(mi.convs[i].text)).sort((a, b) => (a.at || '').localeCompare(b.at || '')),
    };
  }).sort((a, b) => (a.fields.date || '9999').localeCompare(b.fields.date || '9999'));
  S.imp = prepareImport({ type: 'cleo-import', note: `Zpracováno z ${mi.convs.length} konverzací, cena ≈ $${(mi.usd || 0).toFixed(2)}.`, items });
  S.imp.raw = { type: 'cleo-import', note: S.imp.note, items };
}
async function miRun() {
  const mi = S.mi;
  if (!mi || mi.running) return;
  const key = await apiKey(false);
  if (!key) return;
  const lim = num(S.settings.monthLimitUsd);
  if (overLimit() && !confirm(`Tento měsíc už Claude stál $${monthUsed().toFixed(2)} a váš limit je $${lim.toFixed(2)}. Přesto pokračovat?`)) return;
  mi.override = overLimit();
  mi.running = true; mi.stop = false; mi.error = '';
  render(true);
  try {
    while (mi.next < mi.batches.length) {
      if (mi.stop) break;
      if (!mi.override && overLimit()) { mi.error = `Dosažen měsíční limit $${num(S.settings.monthLimitUsd).toFixed(2)}. Zvyšte ho v Nastavení, nebo pokračujte příští měsíc.`; break; }
      const batch = mi.batches[mi.next];
      const r = await miCall(key, batch);
      if (r.split) {
        if (batch.length < 2) { mi.skipped = (mi.skipped || 0) + 1; mi.next++; }
        else { const h = Math.ceil(batch.length / 2); mi.batches.splice(mi.next, 1, batch.slice(0, h), batch.slice(h)); }
      } else {
        r.akce.forEach((a) => miAdd(a, batch));
        mi.next++;
      }
      miSave();
      if (location.hash === '#/import') render(true);
    }
    if (mi.next >= mi.batches.length) { miFinish(); toast('Hotovo – projděte návrhy a potvrďte import.'); }
  } catch (err) {
    mi.error = err.message === 'zastaveno' ? '' : 'Zpracování se zastavilo: ' + err.message + '. Klikněte na Pokračovat.';
  }
  mi.running = false;
  miSave();
  if (location.hash === '#/import') render(true);
}
function miPanel() {
  miLoad();
  const mi = S.mi;
  const pick = `<input type="file" id="mi-file" accept=".txt,text/plain" multiple class="in" style="padding:10px">`;
  if (!mi) {
    return `<section class="card"><h2>Zpracovat e-maily z nástroje</h2>
      <p class="small muted">Nahrajte soubor <b>cleo-emaily.txt</b> (nebo všechny části najednou). Claude je projde po dávkách přes váš API klíč a připraví návrhy akcí. Nic se neuloží, dokud je neprojdete.</p>
      ${pick}</section>`;
  }
  const est = miEstimate(mi);
  const done = mi.next >= mi.batches.length;
  const pct = Math.round((mi.next / mi.batches.length) * 100);
  const models = MODELS.map(([v, l]) => `<option value="${v}" ${(mi.model || S.settings.model || MODELS[0][0]) === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `<section class="card"><h2>Zpracovat e-maily z nástroje</h2>
    <p class="small">${plural(mi.convs.length, 'konverzace', 'konverzace', 'konverzací')} v ${plural(mi.batches.length, 'dávce', 'dávkách', 'dávkách')}.
      ${mi.next >= 3 ? 'Odhad celkové ceny podle dosavadních dávek' : 'Odhad ceny'} <b>≈ $${est.usd.toFixed(2)} (${money(Math.round(est.usd * 23))})</b>, doba asi ${est.min} min.</p>
    ${mi.next === 0 && !mi.running ? `<div class="field"><label class="lbl" for="mi-model">Model</label><select class="in" id="mi-model">${models}</select></div>` : ''}
    ${mi.next > 0 || mi.running ? `<div class="bar"><span style="width:${pct}%"></span></div>
      <p class="small">Dávka ${Math.min(mi.next + (mi.running ? 1 : 0), mi.batches.length)} z ${mi.batches.length} · nalezeno ${plural(mi.found.length, 'akce', 'akce', 'akcí')} · zatím $${(mi.usd || 0).toFixed(2)}${mi.skipped ? ` · přeskočeno ${mi.skipped}` : ''}</p>` : ''}
    ${mi.wait ? `<p class="small t-yellow">${esc(mi.wait)}</p>` : ''}
    ${mi.error ? `<p class="notebox">${esc(mi.error)}</p>` : ''}
    ${mi.running ? '<p class="tiny muted">Nechte stránku otevřenou. Když ji zavřete, příště se bude pokračovat tam, kde se skončilo.</p>' : ''}
    <div class="btn-row tight">
      ${mi.running ? '<button class="btn" data-a="mi-stop">Zastavit</button>'
        : done ? (S.imp ? '' : '<button class="btn btn-primary" data-a="mi-show">Zobrazit návrhy</button>')
        : `<button class="btn btn-primary" data-a="mi-start">${mi.next ? 'Pokračovat' : 'Spustit zpracování'}</button>`}
      ${mi.running ? '' : '<button class="btn btn-ghost" data-a="mi-reset">Zahodit a začít znovu</button>'}
    </div></section>`;
}

function viewImport() {
  const I = S.imp;
  if (!I) {
    return `<div class="formbar"><a class="btn btn-icon" href="#/nastaveni" aria-label="Zpět">${icon('back')}</a><h1>Import z e-mailů</h1></div>
    ${miPanel()}
    <section class="card"><h2>Nahrát importní soubor</h2>
      <p class="small muted">Soubor <b>cleo-import….json</b> vám připraví Claude z exportu e-mailové schránky. Nic se neuloží, dokud změny neprojdete a nepotvrdíte.</p>
      <input type="file" id="imp-file" accept=".json,application/json" class="in" style="padding:10px">
    </section>`;
  }
  const sel = I.items.filter((x) => x.on).length;
  const nNew = I.items.filter((x) => !x.ev).length;
  return `<div class="formbar"><a class="btn btn-icon" href="#/nastaveni" aria-label="Zpět">${icon('back')}</a><h1>Import z e-mailů</h1>
    <div class="btn-row tight"><button class="btn" data-a="imp-clear">Zrušit</button>
    <button class="btn btn-primary" data-a="imp-apply" ${sel ? '' : 'disabled'}>Importovat vybrané (${sel})</button></div></div>
  <section class="card">
    <p class="small">${I.items.length} návrhů: ${nNew} nových akcí, ${I.items.length - nNew} úprav existujících. ${esc(I.note)}</p>
    <div class="btn-row tight"><button class="btn btn-sm" data-a="imp-all" data-v="1">Vybrat vše</button><button class="btn btn-sm" data-a="imp-all" data-v="0">Zrušit výběr</button>${I.raw ? '<button class="btn btn-sm btn-ghost" data-a="imp-save">Uložit návrhy do souboru</button>' : ''}</div>
  </section>
  ${I.items.map((it, i) => `<section class="card imp ${it.on ? '' : 'off'}">
    <label class="check imp-head"><input type="checkbox" data-imp="${i}" ${it.on ? 'checked' : ''} ${it.done ? 'disabled' : ''}>
      <span><span class="t-${it.ev ? 'green' : 'blue'}">${it.ev ? 'Úprava' : 'Nová akce'}</span> · <strong>${esc(it.ev ? it.ev.title : it.title || it.fields?.title || 'Akce')}</strong>
      ${it.ev ? `<span class="tiny"> (${esc(fmtDate(it.ev.date))})</span>` : it.fields?.date ? `<span class="tiny"> (${esc(fmtDate(it.fields.date))})</span>` : ''}</span></label>
    ${it.done ? '<p class="tiny">Už bylo importováno dříve.</p>' : ''}
    ${it.missingTarget ? '<p class="notebox">Akce, ke které úprava patřila, v aplikaci už není. Založí se jako nová.</p>' : ''}
    ${it.summary ? `<p class="small muted">${esc(it.summary)}</p>` : ''}
    ${it.rows.length ? `<ul class="changes">${it.rows.map((r, j) => `<li><label class="chg"><input type="checkbox" checked data-improw="${i}:${j}">
      <span class="chg-body"><span class="chg-label">${esc(r.label)}</span>
      <span class="chg-val">${r.from && r.from !== '—' ? `<s>${esc(r.from)}</s><span class="arrow"> → </span>` : ''}<strong>${esc(r.to)}</strong></span></span></label></li>`).join('')}</ul>`
      : '<p class="tiny">Beze změn údajů, uloží se jen e-maily do historie.</p>'}
    ${(it.emails || []).length ? `<details class="mail"><summary>${plural(it.emails.length, 'e-mail', 'e-maily', 'e-mailů')} k této akci</summary>
      ${it.emails.map((m) => `<p class="tiny">${esc(fmtWhen(m.at))} · ${esc(m.from || '')} · ${esc(m.subject || '')}</p>`).join('')}</details>` : ''}
  </section>`).join('')}`;
}

async function applyImport(btn) {
  const I = S.imp;
  const todo = I.items.map((it, i) => ({ it, i })).filter((x) => x.it.on && !x.it.done);
  btn.disabled = true;
  let n = 0;
  try {
    for (const { it, i } of todo) {
      const on = new Set([...document.querySelectorAll(`[data-improw^="${i}:"]`)].filter((c) => c.checked).map((c) => +c.dataset.improw.split(':')[1]));
      const use = it.rows.filter((_, j) => on.has(j));
      const next = applyRows(it.base, use);
      const at = new Date().toISOString();
      const emails = (it.emails || []).slice(-25).map((m) => ({ at: m.at || at, by: 'import', summary: m.summary || m.subject || 'E-mail', text: clipMail(m.text || '').slice(0, 15000) }));
      const entry = { at, by: who(), source: 'import z e-mailů', summary: it.summary || '', changes: rowChanges(use) };
      if (it.ev) {
        const { id, history, emails: _e, dateHistory, createdAt, importIds, ...data } = next;
        if (use.some((r) => r.key === 'address')) { data.geo = null; data.geoCheck = null; }
        const upd = { ...data, history: arrayUnion(entry), importIds: arrayUnion(it.id), updatedAt: serverTimestamp() };
        if (emails.length) upd.emails = arrayUnion(...emails);
        const moved = use.find((r) => r.key === 'date') && it.ev.date;
        if (moved) upd.dateHistory = arrayUnion({ date: it.ev.date, start: it.ev.start || '', reason: it.dateReason || 'změna podle e-mailu', at });
        await updateDoc(evRef(it.ev.id), upd);
      } else {
        next.title = next.title || 'Akce z e-mailu';
        next.status = next.status || 'poptavka';
        next.type = next.type || 'Jiné';
        next.source = next.source || 'email';
        if (next.fee?.zalohaRequired === 'ne') next.tasks = next.tasks.filter((t) => !/z[aá]loh/i.test(t.label));
        await addDoc(collection(db, 'events'), { ...next, emails, dateHistory: [], importIds: [it.id], history: [{ ...entry, summary: 'Založeno importem z e-mailů. ' + (it.summary || '') }], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      }
      n++;
      btn.textContent = `Ukládám… ${n}/${todo.length}`;
    }
    S.imp = null;
    if (S.mi && S.mi.next >= S.mi.batches.length) { S.mi = null; miSave(); }
    toast(`Importováno ${n} ${n === 1 ? 'položka' : n < 5 ? 'položky' : 'položek'}`);
    location.hash = '#/prehled';
  } catch (err) {
    btn.disabled = false;
    toast(`Uloženo ${n} z ${todo.length}, pak chyba: ${err.message}. Spusťte import znovu, hotové položky se přeskočí.`);
    S.imp = prepareImport({ type: 'cleo-import', items: I.items.map(({ ev, base, rows, done, on, missingTarget, ...raw }) => raw), note: I.note });
  }
}

/* ================= Doprava ================= */

// Adresy se převádějí na souřadnice přes OpenStreetMap (Nominatim) a trasa se počítá přes OSRM. Obojí je zdarma bez klíče.
// Najde místo na mapě. Výsledek musí ležet v obci, která je v dotazu („Hostěnice kulturní dům“ nesmí skončit v Brně).
// Najde souřadnice adresy nebo místa. Výsledek musí ležet v obci z poslední části dotazu
// („…, 602 00 Brno-město“ → Brno) – obecná slova jako „náměstí“ nestačí (dřív kvůli tomu vyšla Jemnice místo Brna).
const townOfQuery = (q) => {
  const segs = String(q).split(',').map((x) => x.replace(/\b\d{3}\s?\d{2}\b/g, '').trim()).filter(Boolean);
  return segs.length > 1 ? segs[segs.length - 1] : '';
};
async function geocode(q) {
  const town = townOfQuery(q);
  const tw = norm(town).split(/[^a-z]+/).filter((w) => w.length >= 3);
  if (mapyKey()) {
    try {
      const get = async (query, type, limit) => {
        const r = await fetch(`${MAPY}geocode?lang=cs&limit=${limit}&type=${type}&query=${encodeURIComponent(query)}&apikey=${encodeURIComponent(mapyKey())}`);
        return ((await r.json()).items || []).map(mapyItem);
      };
      const okTown = (x) => !tw.length || tw.some((w) => norm([x.town, ...x.parts, x.text].join(' ')).includes(stem(w)));
      const hit = (await get(q, 'regional,poi', 5)).find(okTown);
      if (hit) return { lat: hit.lat, lon: hit.lon };
      // Když přesná adresa není, aspoň obec z poslední části (orientačně).
      if (town) {
        const m = (await get(town, 'regional.municipality', 1))[0];
        if (m && tw.length && norm(m.text).startsWith(stem(tw[0]))) return { lat: m.lat, lon: m.lon, approx: true };
      }
      return null;
    } catch { /* zkusí OpenStreetMap */ }
  }
  const res = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=cz&accept-language=cs&q=' + encodeURIComponent(q));
  const data = await res.json();
  const ok = data.find((x) => !tw.length || tw.some((w) => norm(x.display_name).includes(stem(w))));
  return ok ? { lat: +ok.lat, lon: +ok.lon } : null;
}

async function computeTravel(address, place, geo) {
  const st = S.settings;
  if (!st.homeLat) throw new Error('NOHOME');
  let to = geo?.lat ? geo : null;
  // Jen adresa; místo až když adresa chybí nebo se nenajde (nikdy ne obojí spojené do jednoho dotazu).
  for (const q of (to ? [] : [address, place].filter(Boolean))) {
    to = await geocode(q);
    if (to) break;
  }
  if (!to) throw new Error('Místo se nepodařilo najít na mapě. Zkuste napsat obec nebo adresu přesněji.');
  let r = null;
  if (mapyKey()) {
    try {
      const m = await fetch(`${MAPY}routing/route?routeType=car_fast&start=${st.homeLon},${st.homeLat}&end=${to.lon},${to.lat}&apikey=${encodeURIComponent(mapyKey())}`);
      const d = await m.json();
      if (d.length) r = { distance: d.length, duration: d.duration };
    } catch { /* zkusí OSRM */ }
  }
  if (!r) {
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${st.homeLon},${st.homeLat};${to.lon},${to.lat}?overview=false`);
    const data = await res.json();
    r = data.routes?.[0];
  }
  if (!r) throw new Error('Trasu se nepodařilo spočítat, zkuste to za chvíli.');
  const km = Math.round(r.distance / 1000);
  const min = Math.round(r.duration / 60);
  const t = { km, min, rate: num(st.kmRate) || 6, hr: num(st.hourRate) || 0 };
  return { ...t, cost: travelCost(t) };
}
// Doprava = tam i zpět: km × sazba za km + hodiny za volantem × sazba za hodinu, zaokrouhleno NAHORU na stovky.
const travelCost = (t) => Math.ceil((t.km * 2 * (t.rate || 6) + ((t.min * 2) / 60) * (t.hr || 0)) / 100) * 100;

// Odjezd = příjezd (nebo začátek) − čas jízdy − rezerva, zaokrouhleno dolů na 5 minut.
const travelExample = (st) => {
  const a = { km: 200, min: 120, rate: num(st.kmRate) || 6, hr: num(st.hourRate) || 0 };
  const b = { ...a, min: 240 };
  return `Příklad, 200 km jedna cesta: dálnice 2 h = ${money(travelCost(a))}, zapadlá vesnice 4 h = ${money(travelCost(b))}.`;
};
// Rozmezí odjezdu: čas na místě − cesta − rezerva (výchozí 30–60 min). Do pole se zapíše dřívější čas.
const fmtMin = (t) => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
// Odjezd = čas na místě (když chybí: začátek hraní − příprava) − cesta − rezerva, zaokrouhleno dolů na 5 minut.
function suggestDeparture(arrive, start, min) {
  if (!min) return '';
  const prep = S.settings.prepMin === undefined || S.settings.prepMin === '' ? 30 : num(S.settings.prepMin);
  const target = isTime(arrive) ? tmin(arrive) : isTime(start) ? tmin(start) - prep : null;
  if (target === null) return '';
  const buf = S.settings.bufferMin === undefined || S.settings.bufferMin === '' ? 30 : num(S.settings.bufferMin);
  return fmtMin(Math.max(0, Math.floor((target - min - buf) / 5) * 5));
}
const departureText = (e) => e.departure || '';
// Odjezd se přepočítá sám, když se změní adresa, čas nebo cesta. Ručně zadaný odjezd se nepřepisuje.
function autoDeparture(e) {
  if (!e || e.status === 'zruseno' || isPast(e) || (e.departure && !e.departureAuto)) return;
  const dep = suggestDeparture(e.arrive, e.start, e.travel?.min);
  if (!dep || dep === e.departure) return;
  updateDoc(evRef(e.id), { departure: dep, departureAuto: true, updatedAt: serverTimestamp(),
    history: arrayUnion(histEntry('automaticky', [{ label: 'Odjezd (spočítán)', from: e.departure || '', to: dep }])) }).catch(() => {});
}

/* ================= Nastavení ================= */

function viewSettings() {
  const s = S.settings;
  const cr = creditInfo();
  const used = num(s.usageUsd);
  const th = (() => { try { return localStorage.getItem('cleo-theme') || 'auto'; } catch { return 'auto'; } })();
  return `<h1 style="font-size:20px">Nastavení</h1><div class="sgrid">
  <section class="card"><h2>Vzhled</h2>
    <div class="seg" role="radiogroup" aria-label="Vzhled">${[['auto', 'Podle zařízení'], ['light', 'Světlý'], ['dark', 'Tmavý']].map(([k, l]) => `<button class="btn btn-sm ${th === k ? 'on' : ''}" role="radio" aria-checked="${th === k}" data-a="theme" data-v="${k}">${l}</button>`).join('')}</div>
    <span class="tiny">Platí jen pro toto zařízení (telefon a počítač můžou mít každý jiný).</span></section>
  <section class="card"><h2>Claude (zpracování e-mailů)</h2>
    <p class="small muted">API klíč z console.anthropic.com (Billing: dobijte malý kredit, třeba 5 $). Klíč je uložený v databázi, kam mají přístup jen přihlášení správci aplikace.</p>
    <form id="ai" class="stack">
      <div class="field"><label class="lbl" for="f-key">API klíč</label><input class="in" id="f-key" name="key" type="password" autocomplete="off" placeholder="sk-ant-…"></div>
      <span class="tiny">Pole nechte prázdné, pokud klíč neměníte.</span>
      ${sel('model', 'Model', MODELS, s.model || MODELS[0][0])}
      <span class="tiny">Jeden e-mail: Sonnet do 0,50 Kč, Haiku haléře, Opus zhruba dvojnásobek Sonnetu.</span>
      <button class="btn btn-primary" type="submit">Uložit</button>
    </form></section>
  <section class="card" id="kredit"><h2>Kredit Claude</h2>
    ${cr ? `<div class="meter ${cr.pct < 20 ? 'low' : ''}" role="img" aria-label="Zbývá ${cr.pct} procent"><span style="width:${Math.min(100, cr.pct)}%"></span></div>
      <div class="money"><span>Utraceno</span><strong>$${used.toFixed(2)} <span class="tiny">≈ ${money(Math.round(used * 23))}</span></strong></div>
      <div class="money"><span>Zbývá (odhad)</span><strong>$${cr.left.toFixed(2)} · ${cr.pct} %</strong></div>` : ''}
    <span class="tiny">Zpracováno e-mailů: ${num(s.usageCalls)}. Aplikace útratu počítá sama z každé odpovědi Claude. Přesný zůstatek je na console.anthropic.com → Billing.</span>
    <form id="credit" class="stack">
      ${inp('creditUsd', 'Kolik kreditu jste celkem koupili (USD, bez DPH)', s.creditUsd ?? 5, 'text', 'inputmode="decimal"')}
      ${inp('monthLimitUsd', 'Měsíční limit útraty (USD, prázdné = bez limitu)', s.monthLimitUsd || '', 'text', 'inputmode="decimal" placeholder="např. 1"')}
      <span class="tiny">Tento měsíc zatím <b>$${monthUsed().toFixed(2)}</b>${num(s.monthLimitUsd) ? ` z limitu $${num(s.monthLimitUsd).toFixed(2)}` : ''}. Po dosažení limitu se aplikace před každým použitím Claude zeptá a import se zastaví.</span>
      <span class="tiny">Když dobijete, přičtěte částku sem. Pod 20 % se v Přehledu objeví upozornění.</span>
      <div class="btn-row"><button class="btn" type="submit">Uložit</button><button class="btn btn-ghost" type="button" data-a="usage-reset">Vynulovat útratu</button></div>
    </form></section>
  <section class="card"><h2>Automatické čtení pošty (Gmail)</h2>
    ${autoStatusHtml()}
    ${S.gcalErr ? `<p class="notebox small">Podklady pro kalendář se nepovedlo uložit: ${esc(S.gcalErr)}</p>` : ''}
    <div><button class="btn btn-sm" data-a="gcal-sync">Připravit kalendář teď</button>
    <span class="tiny">Přepočítá podklady pro Google Kalendář u všech akcí. Skript je do kalendáře přepíše při příštím běhu (nebo hned funkcí vyzkousetKalendar).</span></div>
    ${S.inboxErr ? '<p class="notebox">Aplikace nemá přístup k „Nové z pošty“. Doplňte pravidla databáze podle návodu (krok 6).</p>' : ''}
    <form id="auto-set" class="stack">
      <label class="chk"><input type="checkbox" name="autoCreate" ${S.settings.autoCreate === false ? '' : 'checked'}> Nové poptávky z e-mailů zakládat rovnou (jinak čekají na potvrzení)</label>
      <label class="chk"><input type="checkbox" name="autoOff" ${S.settings.autoOff ? 'checked' : ''}> Automatiku dočasně vypnout</label>
      <label class="chk"><input type="checkbox" name="gcalOn" ${S.settings.gcalOff ? '' : 'checked'}> Vkládat akce do Google Kalendáře „Cleo – akce“ (poptávky modře s „POUZE POPTÁVKA“, potvrzené zeleně, zrušené šedě)</label>
      <button class="btn" type="submit">Uložit</button>
    </form>
    <span class="tiny">Skript běží v účtu Google cleohouslistka@gmail.com každých 15 minut. Útrata se počítá do měsíčního limitu výše.</span>
    <div><button class="btn btn-sm" data-a="inst-backfill">Doplnit obsazení u starých akcí</button>
    <span class="tiny">Claude Haiku projde e-maily akcí bez obsazení a doplní housle / zpěv + kytaru. Celkem asi 1 Kč.</span></div>
  </section>
  <section class="card"><h2>Mapy.com (hledání míst)</h2>
    <form id="mapy" class="stack">
      ${inp('mapyKey', 'API klíč z developer.mapy.com', s.mapyKey || '', 'text', 'autocomplete="off" spellcheck="false" placeholder="vložte klíč"')}
      <span class="tiny">S klíčem hledá adresy, podniky i místa jako „tržnice Olomouc“ přes Mapy.com a trasu počítá po českých silnicích. Navigace se dál otevírá v Google Maps. Bez klíče se použije OpenStreetMap. Zdarma 250 000 kreditů měsíčně, jedno hledání stojí 4.</span>
      <div class="btn-row tight"><button class="btn" type="submit">Uložit</button><button class="btn btn-ghost" type="button" data-a="mapy-test">Vyzkoušet klíč</button></div>
      <span class="small" id="mapy-status">${S.mapyErr ? `<span class="err">Poslední pokus selhal (chyba ${S.mapyErr}).</span>` : ''}</span>
    </form></section>
  <section class="card"><h2>Co vzít z domu</h2>
    <form id="pack-set" class="stack">
      <span class="tiny">Jedna věc na řádek. U akce se seznam složí podle obsazení: „Vždy“ + housle a/nebo zpěv + kytara.</span>
      ${[['vzdy', 'Vždy'], ['housle', '🎻 Housle'], ['zpev', '🎤🎸 Zpěv + kytara']].map(([k, l]) => `<div class="field"><label class="lbl" for="f-pack-${k}">${l}</label><textarea class="in fit" id="f-pack-${k}" name="${k}" rows="${Math.max(3, packList(k).length + 1)}">${esc(packList(k).join('\n'))}</textarea></div>`).join('')}
      <button class="btn" type="submit">Uložit</button>
    </form></section>
  <section class="card"><h2>Doprava</h2>
    <form id="travel" class="stack">
      ${inp('home', 'Odkud jezdíte (adresa)', s.home || '', 'text', 'placeholder="ulice, obec"')}
      <div class="grid2">${inp('kmRate', 'Za kilometr (Kč)', s.kmRate ?? 6, 'text', 'inputmode="decimal"')}${inp('hourRate', 'Za hodinu za volantem (Kč)', s.hourRate ?? 0, 'text', 'inputmode="decimal"')}
      ${inp('bufferMin', 'Rezerva na cestu (min)', s.bufferMin ?? 30, 'text', 'inputmode="numeric"')}${inp('prepMin', 'Příprava na místě, když chybí čas příjezdu (min)', s.prepMin ?? 30, 'text', 'inputmode="numeric"')}</div>
      <span class="tiny">Odjezd = čas „Na místě“ − cesta − rezerva, zaokrouhleno dolů na 5 min. Např. na místě v 18:00, cesta 2 h, rezerva 30 min → odjezd 15:30. Když čas příjezdu chybí, počítá se od začátku hraní minus příprava.</span>
      <span class="tiny">Doprava = tam i zpět: kilometry × sazba za km + čas jízdy × sazba za hodinu. Díky hodinové sazbě vyjde pomalá cesta do vesnice dráž než stejně dlouhá dálnice do Prahy. Na 0 se čas nepočítá.</span>
      <span class="tiny" id="rate-example">${travelExample(s)}</span>
      <button class="btn" type="submit">Uložit</button>
    </form></section>
  <section class="card"><h2>Šablona úkolů</h2>
    <form id="tpl" class="stack"><div class="field"><label class="lbl" for="f-tasks">Každý úkol na nový řádek. Přidá se ke každé nové akci.</label>
      <textarea class="in fit" id="f-tasks" name="tasks" rows="${Math.max(4, taskTemplate().length + 1)}">${esc(taskTemplate().join('\n'))}</textarea></div>
      <button class="btn" type="submit">Uložit šablonu</button></form></section>
  <section class="card"><h2>Import z e-mailů</h2>
    <p class="small muted">Hromadné doplnění akcí ze staré pošty: nahrajte cleo-emaily.txt z nástroje Příprava e-mailů, Claude ho projde přes váš API klíč.</p>
    <a class="btn" href="#/import">Otevřít import</a>
  </section>
  <section class="card"><h2>Záloha a export</h2>
    <p class="small muted">Bezplatná databáze zálohy nedělá. Stáhněte si zálohu třeba jednou za měsíc a uložte ji na Disk.</p>
    <button class="btn" data-a="export-json">Stáhnout zálohu všech dat</button>
    <p class="small muted">Export příjmů z akcí do tabulky Evidence příjmů (list Příjmy). Zahrnuje zaplacené akce a přijaté zálohy.</p>
    <div class="btn-row"><button class="btn" data-a="export-csv" data-v="${new Date().getFullYear()}">Příjmy ${new Date().getFullYear()} (CSV)</button>
      <button class="btn" data-a="export-csv" data-v="${new Date().getFullYear() - 1}">Příjmy ${new Date().getFullYear() - 1} (CSV)</button></div>
  </section>
  <section class="card"><h2>Účet</h2><p class="small muted">Přihlášen: ${esc(S.user.email)}</p>
    <button class="btn" data-a="logout">Odhlásit se</button><span class="tiny">Verze ${APP_VERSION}</span></section></div>`;
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// Řádky ve stejném tvaru jako list „Příjmy“ v tabulce Evidence příjmů.
function exportIncome(year) {
  const wayOf = (m) => ({ hotove: 'Hotovost', qr: 'QR / karta na místě' }[m] || 'Převod na účet');
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['Datum;Částka;Druh příjmu;Způsob platby;Od koho / za co;Poznámka'];
  const add = (e, date, amount, what) => {
    if (!String(date || '').startsWith(String(year)) || !amount) return;
    lines.push([date, amount, 'Svatby a firemní akce', wayOf(e.fee?.method), e.title, what + (e.fee?.invoice ? ', faktura ' + e.fee.invoice : '')].map(q).join(';'));
  };
  S.events.forEach((e) => {
    const f = e.fee || {};
    const zal = f.zalohaPaid ? num(f.zaloha) : 0;
    add(e, e.date, zal, 'záloha');
    if (e.status === 'zaplaceno') add(e, f.paidAt || e.date, total(e) - zal, zal ? 'doplatek' : 'honorář');
  });
  if (lines.length === 1) { toast('Za rok ' + year + ' nejsou žádné přijaté platby.'); return; }
  download(`prijmy-z-akci-${year}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}

/* ================= Události ================= */

function travelHelp() {
  if (confirm('Chybí adresa, odkud vyjíždíte. Vyplňte ji v Nastavení → Doprava. Otevřít Nastavení teď?')) {
    location.hash = '#/nastaveni';
    setTimeout(() => document.getElementById('f-home')?.focus(), 50);
  }
}

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el) return;
  const a = el.dataset.a;
  const r = route();
  const e = r.id ? find(r.id) : null;
  try {
    if (a === 'login') {
      // Vždy nabídnout výběr účtu, aby se Google nepřihlásil automaticky špatným účtem.
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      S.loginMsg = '';
      try { await signInWithPopup(auth, provider); }
      catch (err) {
        // Přihlášení přes přesměrování na iPhonu (Safari) nefunguje, proto jen srozumitelná rada.
        if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment' || err.code === 'auth/web-storage-unsupported') {
          S.loginMsg = 'Prohlížeč zablokoval přihlašovací okno. Na iPhonu: Nastavení → Safari → vypněte „Blokovat vyskakovací okna“ a aplikaci otevřete přímo v Safari (ne z ikony na ploše). Pak klikněte znovu.';
          render(true);
        } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') throw err;
      }
    }
    if (a === 'logout') { await signOut(auth); location.hash = '#/prehled'; }
    if (a === 'ov') { S.ov = S.ov === el.dataset.v ? '' : el.dataset.v; S.ovDay = ''; render(true); }
    if (a === 'gcal-sync') { S.gcalErr = ''; const n = syncGcalSpecs(true); toast(n ? `Připraveno ${n} změn pro kalendář. Skript je zapíše do 15 minut.` : 'Podklady pro kalendář jsou aktuální – není co měnit.'); setTimeout(() => render(true), 1500); }
    if (a === 'theme') { if (window.cleoTheme) window.cleoTheme(el.dataset.v); render(true); }
    if (a === 'ovday') { S.calDay = S.calDay === el.dataset.v ? '' : el.dataset.v; render(true); }
    if (a === 'ov-clear') { S.ov = ''; S.ovDay = ''; S.search = ''; render(true); }
    if (a === 'year') { S.year = (S.year || +today().slice(0, 4)) + +el.dataset.v; render(true); }
    if (a === 'row-add') {
      const box = el.parentElement.querySelector(`[data-list="${el.dataset.v}"]`);
      box.insertAdjacentHTML('beforeend', { contacts: contactEdit, schedule: planEdit, costs: costEdit }[el.dataset.v]());
      mobileFields(box.lastElementChild);
      box.lastElementChild.querySelectorAll('textarea.auto').forEach(autosize);
      box.lastElementChild.querySelector('input, textarea')?.focus();
    }
    if (a === 'row-del') {
      const box = el.closest('[data-list]');
      el.closest('.irow').remove();
      if (!box.closest('#edit')) await saveList(box);
    }
    if (a === 'usage-reset') {
      if (!confirm('Vynulovat započítanou útratu? Hodí se po dobití kreditu, když zadáte nový celkový kredit.')) return;
      await setDoc(doc(db, 'settings', 'main'), { usageUsd: 0, usageCalls: 0 }, { merge: true });
      toast('Útrata vynulována');
    }
    if (a === 'month') {
      const d = +el.dataset.v;
      const n = new Date();
      const c = S.month || { y: n.getFullYear(), m: n.getMonth() };
      if (!d) { S.month = null; } else { const x = new Date(c.y, c.m + d, 1); S.month = { y: x.getFullYear(), m: x.getMonth() }; }
      render(true);
    }
    if (a === 'inbox-ok') await deleteDoc(inboxRef(el.dataset.v));
    // Akce se ruší (Cleo odmítla, klient zrušil): stav „zrušeno“ (nemaže se) a oznámení zmizí z Nových z pošty.
    if (a === 'inbox-reject') {
      const it = S.inbox.find((x) => x.id === el.dataset.v);
      const ev = it && find(it.eventId);
      if (ev) await updateDoc(evRef(ev.id), { status: 'zruseno', updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'Stav', from: STATUS[ev.status]?.label || '', to: STATUS.zruseno?.label || 'Zrušeno' }], 'Zrušeno z Nových z pošty')) });
      if (it) await deleteDoc(inboxRef(it.id));
      toast('Akce je zrušená');
    }
    if (a === 'print' && e) printEvent(e);
    if (a === 'edit-title' && e) { S.editTitle = e.id; render(true); const t = document.querySelector('.title-wrap textarea'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
    if (a === 'nudge-keep') await updateDoc(evRef(el.dataset.v), { nudgeAt: new Date().toISOString() });
    if (a === 'nudge-ghost') {
      const ev = find(el.dataset.v);
      if (ev) await updateDoc(evRef(ev.id), { status: 'bezodpovedi', updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'Stav', from: STATUS[ev.status]?.label || '', to: 'Bez reakce' }], 'Neozvali se')) });
    }
    if (a === 'nudge-mail') {
      const id = el.dataset.v;
      if (route().id !== id) location.hash = '#/akce/' + id;
      setTimeout(() => { const b = document.querySelector('[data-a=draft]'); if (b) draftMail(b, 'confirm'); }, 350);
    }
    if (a === 'draft') draftMail(el);
    if (a === 'note-del' || a === 'note-keep') {
      const ev = find(el.dataset.v);
      const sen = el.dataset.s || '';
      if (ev && a === 'note-keep') await updateDoc(evRef(ev.id), { notesKeep: arrayUnion(sen), updatedAt: serverTimestamp() });
      if (ev && a === 'note-del') {
        const nn = String(ev.notes || '').replace(sen, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
        await updateDoc(evRef(ev.id), { notes: nn, updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'Poznámky', from: sen, to: '' }], 'Smazána zastaralá věta')) });
      }
    }
    if (a === 'draft-close') { S.draft = null; S.draftErr = null; render(true); }
    if (a === 'draft-retry') { S.draftErr = null; draftMail(el, S.draftIntent || ''); }
    if (a === 'draft-copy' || a === 'draft-mailto') {
      const to = document.getElementById('dr-to').value.trim();
      const sub = document.getElementById('dr-sub').value;
      const body = document.getElementById('dr-body').value;
      if (a === 'draft-copy') { try { await navigator.clipboard.writeText(body); toast('Text zkopírován'); } catch (_) { document.getElementById('dr-body').select(); toast('Označeno – zkopírujte Ctrl+C'); } }
      else location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
    }
    if (a === 'inst-backfill') backfillInstr(el);
    if (a === 'inbox-undo') {
      const it = S.inbox.find((x) => x.id === el.dataset.v);
      const ev = it && find(it.eventId);
      if (ev && confirm(`Smazat akci „${ev.title}“, kterou skript založil z e-mailu?`)) { await deleteDoc(evRef(ev.id)); await deleteDoc(inboxRef(it.id)); toast('Smazáno'); }
    }
    // Mobil: „Nové z pošty“ se rozbalí až po klepnutí na obálku v horní liště.
    if (a === 'inbox-toggle') { if (route().name !== 'prehled') { S.inboxOpen = true; location.hash = '#/prehled'; } else { S.inboxOpen = !S.inboxOpen; render(true); window.scrollTo(0, 0); } }
    if (a === 'inbox-open') {
      const it = S.inbox.find((x) => x.id === el.dataset.v);
      if (it) {
        const R = inboxR(it);
        const upr = it.decision === 'uprava' && it.eventId;
        // Nalezená duplicita: neměnit název, typ ani stav existující akce.
        if (it.dupOf && R.pole) { delete R.pole.title; delete R.pole.type; if (R.pole.status !== 'zruseno') delete R.pole.status; }
        S.mail = { text: it.text || '', target: upr ? it.eventId : '', busy: false, result: upr ? { ...R, rozhodnuti: 'uprava', eventId: it.eventId } : R, error: '', inboxId: it.id };
        location.hash = '#/email';
      }
    }
    if (a === 'inst' && e) {
      const cur = instrOf(e);
      const k = el.dataset.v;
      const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
      await updateDoc(evRef(e.id), { instruments: next, updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'Obsazení', from: instrText(cur) || '—', to: instrText(next) || '—' }])) });
    }
    if (a === 'inst-f') {
      const f = el.closest('form');
      const h = f.elements.instruments;
      const cur = h.value.split(',').filter(Boolean);
      const k = el.dataset.v;
      const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
      h.value = next.join(',');
      f.querySelectorAll('[data-a=inst-f]').forEach((b) => { const on = next.includes(b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    }
    if (a === 'pack' && e) {
      const x = packItems(e)[+el.dataset.v];
      if (x) await updateDoc(evRef(e.id), { packDone: (e.packDone || []).includes(x) ? arrayRemove(x) : arrayUnion(x) });
    }
    if (a === 'pack-reset' && e) await updateDoc(evRef(e.id), { packDone: [] });
    if (a === 'task' && e) {
      const tasks = e.tasks.map((t, i) => (i === +el.dataset.v ? { ...t, done: !t.done } : t));
      const t = tasks[+el.dataset.v];
      await updateDoc(evRef(e.id), { tasks, updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: t.done ? 'Úkol vyřízen' : 'Úkol znovu otevřen', from: '', to: t.label }])) });
    }
    if (a === 'add-tasks' && e) await updateDoc(evRef(e.id), { tasks: taskTemplate().map((label) => ({ label, done: false })) });
    if (a === 'paid' && e) {
      await updateDoc(evRef(e.id), { status: 'zaplaceno', 'fee.paidAt': today(), updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'Stav', from: STATUS[e.status].label, to: STATUS.zaplaceno.label }])) });
      toast('Zaplaceno');
    }
    if (a === 'delete') {
      const id = document.getElementById('edit')?.dataset.id || r.id;
      if (!confirm('Opravdu akci smazat i s historií? Pokud se jen nekoná, zvolte stav Zrušeno.')) return;
      await deleteDoc(evRef(id));
      toast('Smazáno');
      location.hash = '#/akce';
    }
    if (a === 'travel' && e) {
      if (!S.settings.homeLat) { travelHelp(); return; }
      S.travelErr[e.id] = '';
      await autoTravel(e, true);
    }
    if (a === 'travel-form') {
      const f = document.getElementById('edit');
      if (!S.settings.homeLat) { travelHelp(); return; }
      el.disabled = true; el.textContent = 'Počítám…';
      try {
        const t = await computeTravel(f.address.value.trim(), f.place.value.trim());
        f.travelKm.value = t.km; f.travelMin.value = t.min; f.travelRate.value = t.rate; f.travelHr.value = t.hr;
        f['fee.cestovne'].value = t.cost;
        const dep = suggestDeparture(f.arrive.value, f.start.value, t.min);
        if (dep && (!f.departure.value || f.departure.dataset.auto)) { f.departure.value = dep; f.departure.dataset.auto = '1'; }
        document.getElementById('travel-out').innerHTML = `${travelText(t)}${dep ? ` · odjezd ${dep}` : ''}`;
      } finally { el.disabled = false; el.textContent = 'Přepočítat dopravu'; }
    }
    if (a === 'gcal' && e) updateDoc(evRef(e.id), { gcalAddedAt: new Date().toISOString() }).catch(() => {});
    if (a === 'doc-add' && e) {
      const name = document.getElementById('doc-name').value.trim();
      const url = document.getElementById('doc-url').value.trim();
      if (!/^https?:\/\//.test(url)) { toast('Vložte celý odkaz začínající https://'); return; }
      await updateDoc(evRef(e.id), { docs: arrayUnion({ name: name || 'Dokument', url, at: new Date().toISOString() }), updatedAt: serverTimestamp(),
        history: arrayUnion(histEntry('ručně', [{ label: 'Dokument přidán', from: '', to: name || url }])) });
      toast('Dokument přidán');
    }
    if (a === 'doc-del' && e) {
      const d = e.docs[+el.dataset.v];
      if (!confirm(`Odebrat odkaz „${d.name}“? Soubor na Disku zůstane.`)) return;
      await updateDoc(evRef(e.id), { docs: e.docs.filter((_, i) => i !== +el.dataset.v), updatedAt: serverTimestamp() });
    }
    if (a === 'export-json') download(`cleo-akce-zaloha-${today()}.json`, JSON.stringify({ exported: new Date().toISOString(), settings: S.settings, events: S.events }, null, 2), 'application/json');
    if (a === 'export-csv') exportIncome(el.dataset.v);
    if (a === 'process') await processMail();
    if (a === 'process-new') await quickFill(el);
    if (a === 'apply') await applyProposal(el);
    if (a === 'imp-apply') await applyImport(el);
    if (a === 'web-lookup') await webLookup(el);
    if (a === 'web-apply') await webApply();
    if (a === 'web-close') { S.web = null; document.getElementById('web-out').innerHTML = ''; }
    if (a === 'mapy-test') {
      const out = document.getElementById('mapy-status');
      const key = document.getElementById('f-mapyKey').value.trim();
      if (!key) { out.innerHTML = '<span class="err">Nejdřív vložte klíč.</span>'; return; }
      out.textContent = 'Zkouším…';
      try {
        const res = await fetch(`${MAPY}geocode?lang=cs&limit=1&type=regional.municipality&query=Hostěnice&apikey=${encodeURIComponent(key)}`);
        const d = await res.json().catch(() => ({}));
        if (res.ok && d.items?.length) { S.mapyErr = 0; out.innerHTML = '<span class="t-green">✓ Klíč funguje, Mapy.com odpovídají.</span>' + (key !== mapyKey() ? ' Nezapomeňte kliknout na Uložit.' : ''); }
        else out.innerHTML = `<span class="err">Nefunguje (chyba ${res.status}${d.message ? ': ' + esc(d.message) : ''}). ${res.status === 401 || res.status === 403 ? 'Zkontrolujte klíč a v projektu na developer.mapy.com v části Referery adresu pettr450.github.io.' : ''}</span>`;
      } catch (err) { out.innerHTML = `<span class="err">Nepodařilo se spojit: ${esc(err.message)}</span>`; }
    }
    if (a === 'sug-toggle' && e) { S.sugOpen[e.id] = !S.sugOpen[e.id]; document.getElementById('addr-sug').innerHTML = addrSugHtml(e); }
    if (a === 'free' && e) {
      const free = !isFree(e);
      await updateDoc(evRef(e.id), { 'fee.free': free, 'fee.honorar': free ? 0 : '', updatedAt: serverTimestamp(),
        history: arrayUnion(histEntry('ručně', [{ label: 'Honorář', from: free ? disp('fee.honorar', e.fee?.honorar) : 'zdarma', to: free ? 'zdarma' : '—' }])) });
    }
    if (a === 'free-form') {
      const h = el.closest('form').querySelector('[name="fee.honorar"]');
      const on = !FREE_RE.test(h.value);
      h.value = on ? 'zdarma' : '';
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', on);
    }
    if (a === 'addr-ok' && e) {
      await updateDoc(evRef(e.id), { geoCheck: { ...(e.geoCheck || {}), q: e.address, confirmed: true, at: new Date().toISOString() }, updatedAt: serverTimestamp(),
        history: arrayUnion(histEntry('ručně', [{ label: 'Adresa', from: '', to: 'potvrzena jako správná: ' + e.address }])) });
    }
    if (a === 'addr-no') { const R = addrTried.get(sugKey(e)); if (R) R.hidden = true; document.getElementById('addr-sug').innerHTML = ''; }
    if (a === 'addr-use' && e) {
      const sug = (addrTried.get(sugKey(e))?.list || [])[+el.dataset.v || 0];
      if (sug) {
        S.sugOpen[e.id] = false;
        await updateDoc(evRef(e.id), { address: sug.text, addrPoi: !!sug.poi, geo: { lat: sug.lat, lon: sug.lon }, geoCheck: null, updatedAt: serverTimestamp(),
          history: arrayUnion(histEntry('mapa', [{ label: 'Adresa (dohledána na mapě, potvrzeno)', from: '', to: (sug.name ? sug.name + ' – ' : '') + sug.text }])) });
        toast('Adresa uložena');
      }
    }
    if (a === 'imp-clear') { S.imp = null; render(true); }
    if (a === 'mi-start') miRun();
    if (a === 'mi-stop' && S.mi) { S.mi.stop = true; toast('Zastaví se po dokončení aktuální dávky.'); }
    if (a === 'mi-show') { miFinish(); render(true); }
    if (a === 'mi-reset' && confirm('Zahodit rozpracované zpracování e-mailů?')) { S.mi = null; S.imp = null; miSave(); render(true); }
    if (a === 'imp-save' && S.imp?.raw) {
      const url = URL.createObjectURL(new Blob([JSON.stringify(S.imp.raw, null, 1)], { type: 'application/json' }));
      const l = document.createElement('a'); l.href = url; l.download = `cleo-import-${today()}.json`; l.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
    if (a === 'imp-all') { S.imp.items.forEach((x) => { if (!x.done) x.on = el.dataset.v === '1'; }); render(true); }
    if (a === 'mail-clear') { S.mail = { text: '', target: '', busy: false, result: null, error: '' }; render(true); }
  } catch (err) {
    console.error(err);
    toast('Něco se nepovedlo: ' + err.message);
  }
});

document.addEventListener('change', async (ev) => {
  const el = ev.target;
  if (el.id === 'f-place' && el.form?.address?.value) {
    el.form.address.value = '';
    ['travelKm', 'travelMin', 'travelRate', 'travelHr'].forEach((k) => { el.form[k].value = ''; });
    toast('Místo se změnilo, adresu jsem smazal. Napište novou nebo vyberte z nabídky.');
  }
  if (el.id === 'ovsel') { S.ov = el.value; S.ovDay = ''; render(true); return; }
  if (el.tagName === 'SELECT' && el.closest('#edit')) { el.dataset.touched = '1'; if (el.dataset.ai) { delete el.dataset.ai; el.classList.remove('aifill'); } }
  const r = route();
  const e = r.id ? find(r.id) : null;
  try {
    if (el.dataset.c === 'status') el.blur();
    if (el.dataset.c === 'status' && e) {
      await updateDoc(evRef(e.id), { status: el.value, ...(el.value === 'zaplaceno' && !e.fee?.paidAt ? { 'fee.paidAt': today() } : {}), updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'Stav', from: STATUS[e.status]?.label || '', to: STATUS[el.value].label }])) });
      toast('Stav: ' + STATUS[el.value].label);
    }
    if (el.dataset.c === 'eet' && e) {
      await updateDoc(evRef(e.id), { 'fee.eet': el.checked, updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'EET', from: '', to: el.checked ? 'zaevidováno' : 'nezaevidováno' }])) });
    }
    if (el.dataset.c === 'zaloha' && e) {
      await updateDoc(evRef(e.id), { 'fee.zalohaPaid': el.checked, updatedAt: serverTimestamp(), history: arrayUnion(histEntry('ručně', [{ label: 'Záloha', from: '', to: el.checked ? 'přijata' : 'nepřijata' }])) });
    }
    if (el.id === 'f-date') { const c = document.getElementById('clash'); if (c) c.innerHTML = clashHtml(clashes(el.value, document.getElementById('edit')?.dataset.id)); }
    if (el.id === 'f-date' || el.id === 'f-start') {
      const box = document.getElementById('reason');
      const old = find(document.getElementById('edit')?.dataset.id || '');
      const d = document.getElementById('f-date').value;
      const t = document.getElementById('f-start').value;
      if (box && old) box.hidden = !old.date || (old.date === d && (!old.start || old.start === t));
    }
    if (el.id === 'mail-target') S.mail.target = el.value;
    if (el.id === 'mi-file' && el.files.length) {
      const texts = await Promise.all([...el.files].map((f) => f.text()));
      const P = miParse(texts);
      if (!P.convs.length) toast('V souboru nejsou žádné konverzace. Vytvořte ho nástrojem Příprava e-mailů.');
      else { S.mi = { ...P, next: 0, found: [], usd: 0, model: S.settings.model || MODELS[0][0], files: [...el.files].map((f) => f.name) }; S.imp = null; miSave(); }
      render(true);
    }
    if (el.id === 'mi-model' && S.mi) { S.mi.model = el.value; miSave(); render(true); }
    if (el.id === 'imp-file' && el.files[0]) {
      try { S.imp = prepareImport(JSON.parse(await el.files[0].text())); } catch (err) { toast('Soubor se nepodařilo načíst: ' + err.message); }
      render(true);
    }
    if (el.dataset.imp !== undefined) {
      S.imp.items[+el.dataset.imp].on = el.checked;
      el.closest('.imp').classList.toggle('off', !el.checked);
      const b = document.querySelector('[data-a="imp-apply"]');
      const n = S.imp.items.filter((x) => x.on).length;
      if (b) { b.textContent = `Importovat vybrané (${n})`; b.disabled = !n; }
    }
    if (el.tagName === 'SELECT' && el.matches('.ix') && e && !el.closest('#edit')) {
      if (el.closest('[data-list]')) await saveList(el.closest('[data-list]'));
      else if (el.dataset.f) await saveField(el);
      el.blur();
    }
  } catch (err) {
    toast('Něco se nepovedlo: ' + err.message);
  }
});

document.addEventListener('input', (ev) => {
  if (ev.target.id === 'f-address' && ev.target.form) { ['travelKm', 'travelMin', 'travelRate', 'travelHr'].forEach((k) => { ev.target.form[k].value = ''; }); }
  if (ev.target.dataset?.ai) { delete ev.target.dataset.ai; ev.target.classList.remove('aifill'); }
  if (ev.target.matches('textarea.auto')) autosize(ev.target);
  if (ev.target.dataset.ac) acInput(ev.target);
  if (ev.target.id === 'hledat') {
    S.search = ev.target.value;
    const l = document.getElementById('list');
    if (l) l.innerHTML = listBody(route().id);
    const t = document.getElementById('list-title');
    if (t) { const o = overviewItems(); t.innerHTML = `${esc(o.title)} <span class="tiny">${o.l.length}</span>`; }
  }
  if (ev.target.id === 'mail-text') S.mail.text = ev.target.value;
});

// Uložení pole v detailu, když se klikne jinam.
document.addEventListener('focusout', async (ev) => {
  const el = ev.target;
  setTimeout(() => { if (S.pending && !isEditing()) render(true); }, 0);
  if (!el.matches || !el.matches('.ix')) return;
  if (el.dataset.ac) setTimeout(acClose, 150);
  if (el.closest('#edit')) return;
  try {
    if (el.tagName === 'SELECT') return;
    const box = el.closest('[data-list]');
    if (el.dataset.f && !el.closest('.irow')) {
      if (el.value !== el.dataset.v) await saveField(el);
      if (el.dataset.f === 'title' && S.editTitle) { S.editTitle = null; render(true); }
    }
    else if (box) await saveList(box);
  } catch (err) { toast('Uložení se nepovedlo: ' + err.message); }
});
// Box „Nejbližší akce“: klik kamkoli (kromě odkazů a tlačítek) otevře detail.
document.addEventListener('click', (ev) => {
  if (ev.target.closest('a, button, input, select, textarea')) return;
  const h = ev.target.closest('[data-href]');
  if (h) { location.hash = h.dataset.href; return; }
  const t = ev.target.closest('[data-tap]');
  if (t) t.querySelector(t.dataset.tap)?.click();
});
document.addEventListener('keydown', (ev) => {
  const h = ev.target.closest?.('[data-href]');
  if (h && ev.target === h && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); location.hash = h.dataset.href; }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.matches('input.ix, textarea.one')) { ev.preventDefault(); ev.target.blur(); }
  if (ev.key === 'Escape' && ev.target.matches('.ix')) { if (!ev.target.closest('[data-list]')) ev.target.value = ev.target.dataset.v ?? ev.target.value; acClose(); ev.target.blur(); }
});

document.addEventListener('focusout', async (ev) => {
  if (ev.target.id !== 'notes') return;
  const e = find(route().id);
  if (e && ev.target.value !== (e.notes || '')) {
    await updateDoc(evRef(e.id), { notes: ev.target.value, updatedAt: serverTimestamp() });
    toast('Poznámky uloženy');
  }
});

document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  try {
    if (f.id === 'edit') await saveEdit(f);
    if (f.id === 'pack-add') {
      const e = find(route().id);
      const label = f.querySelector('#new-pack').value.trim();
      if (!e || !label) return;
      await updateDoc(evRef(e.id), { packExtra: arrayUnion(label) });
      f.reset();
      setTimeout(() => { render(true); document.getElementById('new-pack')?.focus(); }, 30);
    }
    if (f.id === 'auto-set') {
      await setDoc(doc(db, 'settings', 'main'), { autoCreate: f.elements.autoCreate.checked, autoOff: f.elements.autoOff.checked, gcalOff: !f.elements.gcalOn.checked }, { merge: true });
      toast('Uloženo');
    }
    if (f.id === 'pack-set') {
      const lines = (n) => f.elements[n].value.split('\n').map((x) => x.trim()).filter(Boolean);
      await setDoc(doc(db, 'settings', 'main'), { pack: { vzdy: lines('vzdy'), housle: lines('housle'), zpev: lines('zpev') } }, { merge: true });
      toast('Uloženo');
    }
    if (f.id === 'task-add') {
      const e = find(route().id);
      const label = f.querySelector('#new-task').value.trim();
      if (!e || !label) return;
      await updateDoc(evRef(e.id), { tasks: arrayUnion({ label, done: false }), updatedAt: serverTimestamp(),
        history: arrayUnion(histEntry('ručně', [{ label: 'Nový úkol', from: '', to: label }])) });
      f.reset();
      setTimeout(() => { render(true); document.getElementById('new-task')?.focus(); }, 30);
    }
    if (f.id === 'credit') {
      await setDoc(doc(db, 'settings', 'main'), { creditUsd: num(f.creditUsd.value) || 0, monthLimitUsd: f.monthLimitUsd.value.trim() === '' ? 0 : num(f.monthLimitUsd.value) }, { merge: true });
      toast('Uloženo');
    }
    if (f.id === 'ai') {
      const key = f.key.value.trim();
      if (key) await setDoc(doc(db, 'secret', 'anthropic'), { key });
      await setDoc(doc(db, 'settings', 'main'), { model: f.model.value }, { merge: true });
      f.key.value = '';
      toast('Uloženo');
    }
    if (f.id === 'travel') {
      const home = f.home.value.trim();
      const data = { home, kmRate: num(f.kmRate.value) || 6, hourRate: num(f.hourRate.value) || 0, bufferMin: f.bufferMin.value.trim() === '' ? 30 : num(f.bufferMin.value), prepMin: f.prepMin.value.trim() === '' ? 30 : num(f.prepMin.value) };
      if (home && (home !== S.settings.home || !S.settings.homeLat)) {
        const c = await geocode(home);
        if (!c) { toast('Adresu se nepodařilo najít. Napište ji přesněji (ulice, obec).'); return; }
        data.homeLat = c.lat; data.homeLon = c.lon;
      }
      await setDoc(doc(db, 'settings', 'main'), data, { merge: true });
      toast('Uloženo');
    }
    if (f.id === 'mapy') {
      S.mapyErr = 0;
      await setDoc(doc(db, 'settings', 'main'), { mapyKey: f.mapyKey.value.trim() }, { merge: true });
      toast('Uloženo');
    }
    if (f.id === 'addr-search') {
      const e = find(route().id);
      const q = f.querySelector('#addr-q').value.trim();
      if (!e || !q) return;
      S.addrQ[e.id] = q;
      S.sugOpen[e.id] = true;
      document.activeElement?.blur();
      await suggestAddress(e, q);
    }
    if (f.id === 'tpl') {
      await setDoc(doc(db, 'settings', 'main'), { tasks: f.tasks.value.split('\n').map((x) => x.trim()).filter(Boolean) }, { merge: true });
      toast('Šablona uložena');
    }
  } catch (err) {
    toast('Uložení se nepovedlo: ' + err.message);
  }
});

// Offline: aplikace se otevře i bez signálu (soubory z mezipaměti, data z místní kopie databáze).
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
function onlineBadge() {
  document.querySelector('.offline')?.remove();
  if (!navigator.onLine) document.body.insertAdjacentHTML('beforeend', '<div class="offline" role="status">Offline – změny se uloží, až bude signál</div>');
}
window.addEventListener('online', onlineBadge);
window.addEventListener('offline', onlineBadge);
onlineBadge();

window.addEventListener('hashchange', () => { if (isEditing()) document.activeElement.blur(); window.scrollTo(0, 0); render(true); });

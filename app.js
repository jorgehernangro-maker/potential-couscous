/* Mis Finanzas — Jorge Hernán-Gómez Rodríguez
   App local: los datos se guardan solo en este dispositivo (IndexedDB). */
'use strict';
(() => {

/* ════════════════════════════════════════════════════════════
   CONSTANTES
   ════════════════════════════════════════════════════════════ */
// Los 3 pilares (en el código, «block»)
const BLOCKS = [
  { id: 1, name: 'Seguridad',   hex: '#5E7A2E', desc: 'Tu liquidez y el colchón para imprevistos' },
  { id: 2, name: 'Crecimiento patrimonial', hex: '#3F78B5', desc: 'Inversión para que tu dinero crezca con el tiempo' },
  { id: 3, name: 'Independencia', hex: '#B5603A', desc: 'Rentas e inversión alternativa, para no depender solo de la nómina' }
];
const GROUPS = [
  { id: 'fijos',     name: 'Gastos fijos' },
  { id: 'variables', name: 'Gastos variables' },
  { id: 'disfrutar', name: 'Disfrutar' }
];
// Bolsas: no son gastos del mes. Cada mes se aparta su parte y, cuando se paga, se resta de la bolsa.
const POT = { id: 'bolsas', name: 'Bolsas' };
// Pilar 1: cuentas, clasificadas por su uso
const CUENTA_USES = [
  { id: 'liquidez',  name: 'Liquidez general',      desc: 'El dinero del día a día: nómina, recibos y gastos' },
  { id: 'colchon',   name: 'Colchón de emergencia', desc: 'Para imprevistos. No se toca para nada más' },
  { id: 'objetivos', name: 'Cuenta de objetivos',   desc: 'Dinero apartado para algo concreto: un viaje, el coche, la entrada del piso' }
];
// Pilares 2 y 3: inversiones
const INV_TYPES = {
  1: ['Fondo monetario', 'Depósito 100 % líquido'],
  2: ['Fondo indexado', 'ETF', 'Fondo de inversión', 'Acciones', 'Plan de pensiones', 'Plan de empleo', 'PIAS', 'SIALP', 'Unit linked', 'Seguro de ahorro'],
  3: ['Depósito a plazo', 'Bonos o letras', 'Deuda privada', 'Crowdfunding inmobiliario', 'Piso en alquiler', 'Oro y materias primas', 'Inversión privada']
};
// Pilar 3: estos tipos suelen tener un interés y un vencimiento fijados; el resto se sigue por su valor
const FIXED_TYPES = ['Depósito a plazo', 'Bonos o letras', 'Deuda privada', 'Crowdfunding inmobiliario'];
const newRentas = () => ({ rate: '', end: '', every: 3, payAmount: '', payAccountId: null, paidUntil: null });
const FREQS = [
  { every: 1, name: 'Cada mes' }, { every: 3, name: 'Cada trimestre' }, { every: 6, name: 'Cada semestre' },
  { every: 12, name: 'Cada año' }, { every: 0, name: 'Al vencimiento' }
];
const useOf = (a) => CUENTA_USES.find((u) => u.id === a.use) || CUENTA_USES[0];
const WORK_DAYS = 20;            // días laborables al mes (sueldo / 20, como en el Excel)
const LOCK_AFTER_MS = 60 * 1000; // con PIN: bloquear al volver tras 1 minuto fuera
const BACKUP_EVERY_DAYS = 30;
const MOLE_AFTER_MS = 30 * 60 * 1000; // el topo vuelve a salir tras media hora fuera
const MONTHS = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const MONTHS_SHORT = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];

/* ════════════════════════════════════════════════════════════
   UTILIDADES
   ════════════════════════════════════════════════════════════ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pad = (n) => String(n).padStart(2, '0');

function today() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function ymOf(date) { return date.slice(0, 7); }
function currentYM() { return ymOf(today()); }
function addMonths(ym, n) { let [y, m] = ym.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${pad(m)}`; }
function monthStart(ym) { return `${ym}-01`; }
function monthEnd(ym) { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad(new Date(y, m, 0).getDate())}`; }
function dayBefore(date) { const [y, m, d] = date.split('-').map(Number); const x = new Date(y, m - 1, d - 1); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; }
function minDate(a, b) { return a < b ? a : b; }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function monthLabel(ym) { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; }
function dateLabel(date) {
  if (date === today()) return 'Hoy';
  if (date === dayBefore(today())) return 'Ayer';
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'long' });
  return cap(`${wd} ${d} de ${MONTHS[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`);
}
function shortDate(date) { const [y, m, d] = date.split('-').map(Number); return `${d} ${MONTHS_SHORT[m - 1]} ${y}`; }
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }

/** Formato español con separador de miles siempre: 1.234,56 € */
function money(n, opts = {}) {
  const { decimals = 2, sign = false } = opts;
  const v = Number(n) || 0;
  const neg = v < 0;
  const fixed = Math.abs(v).toFixed(decimals);
  let [int, dec] = fixed.split('.');
  int = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const body = dec ? `${int},${dec}` : int;
  const s = neg ? '−' : (sign && v > 0 ? '+' : '');
  return `${s}${body} €`;
}
const money0 = (n, o = {}) => money(n, { ...o, decimals: Math.abs(n) >= 1000 ? 0 : 2 });
function pct(n, decimals = 1) { if (!isFinite(n)) return '—'; return `${(n * 100).toFixed(decimals).replace('.', ',')} %`; }
function numInput(n) { return n ? String(round2(n)).replace('.', ',') : ''; }

/** Interpreta lo que escribe el usuario: "1.234,5", "12,50", "12.5", "1234" */
function parseAmount(raw) {
  if (raw == null) return NaN;
  let s = String(raw).replace(/[€\s]/g, '').replace(/−/g, '-');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const v = Number(s);
  return isFinite(v) ? round2(v) : NaN;
}

/* ════════════════════════════════════════════════════════════
   ALMACENAMIENTO (IndexedDB, con respaldo en localStorage)
   ════════════════════════════════════════════════════════════ */
const DB_NAME = window.__MF_DB || 'mis-finanzas', STORE = 'kv', KEY = 'state', FALLBACK = `${DB_NAME}-state`;
let dbPromise = null;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('sin indexedDB'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function loadState() {
  // solo hay copia en localStorage si la base de datos falló al guardar: entonces es la más reciente
  try { const raw = localStorage.getItem(FALLBACK); if (raw) return JSON.parse(raw); } catch (e) {}
  try {
    const db = await openDB();
    const data = await new Promise((res, rej) => {
      const r = db.transaction(STORE).objectStore(STORE).get(KEY);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    if (data) return data;
  } catch (e) { /* sin datos guardados */ }
  return null;
}
async function writeState(data) {
  try {
    const db = await openDB();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(data, KEY);
      tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error);
    });
    try { localStorage.removeItem(FALLBACK); } catch (e) {}
    return true;
  } catch (e) {
    try { localStorage.setItem(FALLBACK, JSON.stringify(data)); return true; } catch (e2) { return false; }
  }
}
let saveTimer = null;
async function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const ok = await writeState(S);
  if (!ok) toast('No se ha podido guardar. Revisa el espacio libre del móvil.');
}
function save() {
  track();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 150);
}
/** Al salir de la app no se espera: lo pendiente se guarda ya */
function flushSave() { if (saveTimer) saveNow(); }

/* ════════════════════════════════════════════════════════════
   ESTADO
   ════════════════════════════════════════════════════════════ */
function defaultCategories() {
  const g = (name, group, freq = 'mes') => ({ id: uid(), kind: 'gasto', name, group, budget: 0, freq });
  const i = (name, yieldy) => ({ id: uid(), kind: 'ingreso', name, yield: !!yieldy });
  return [
    g('Alquiler o hipoteca', 'fijos'), g('Comunidad', 'fijos'), g('Coche', 'fijos'), g('Suscripciones', 'fijos'),
    g('Gimnasio', 'fijos'),
    g('Comida', 'variables'), g('Gasolina', 'variables'), g('Luz', 'variables'), g('Gas', 'variables'),
    g('Agua', 'variables'), g('Salud', 'variables'),
    g('Ocio', 'disfrutar'),
    g('IBI', 'bolsas', 'año'), g('Otros impuestos', 'bolsas', 'año'), g('Seguro de hogar', 'bolsas', 'año'), g('Seguro del coche', 'bolsas', 'año'),
    { ...g('Viajes', 'bolsas'), system: 'viajes' },
    { id: uid(), kind: 'gasto', name: 'Otro', group: 'imprevisto', system: 'otro', budget: 0, freq: 'mes' },
    i('Nómina'), i('Intereses', true), i('Saveback', true), i('Dividendos', true), i('Rentas', true), i('Otros ingresos')
  ];
}
function freshState() {
  return {
    v: 9,
    created: today(),
    onboarded: false,
    settings: { name: '', cushionMonths: 6, pinHash: null, lastBackup: null, backupSnooze: null, installHintHidden: false, lastAccount: {}, pots: {} },
    plan: { income: 0, contrib: { 1: 0, 2: 0, 3: 0 } },
    accounts: [],
    valuations: [],
    categories: defaultCategories(),
    txns: [],
    people: [],   // cuentas entre dos: [{ id, name }, { id, name }]
    goals: [],    // dinero apartado para algo, dentro de lo disponible
    split: [],    // reparto de cada mes: de una cuenta a otra
    pending: []   // dinero que falta por cobrar (no cuenta en el total)
  };
}
/** Fuera de las bolsas, el importe siempre es al mes */
function toMonthly(c) { if (c.kind === 'gasto' && c.group !== 'bolsas' && c.freq === 'año') { c.budget = round2((c.budget || 0) / 12); c.freq = 'mes'; } }
function normalize(s) {
  const base = freshState();
  const out = { ...base, ...s };
  out.settings = { ...base.settings, ...(s.settings || {}) };
  out.settings.lastAccount = out.settings.lastAccount || {};
  out.settings.pots = out.settings.pots && typeof out.settings.pots === 'object' ? out.settings.pots : {};
  out.plan = { ...base.plan, ...(s.plan || {}) };
  out.plan.contrib = { ...base.plan.contrib, ...((s.plan || {}).contrib || {}) };
  out.plan.incomes = { ...((s.plan || {}).incomes || {}) };   // entre dos: { persona: nómina, otros }
  out.plan.routes = { ...((s.plan || {}).routes || {}) };
  for (const k of ['accounts', 'valuations', 'categories', 'txns', 'people', 'goals', 'split', 'pending']) if (!Array.isArray(out[k])) out[k] = base[k];
  if (!out.categories.length) out.categories = defaultCategories();
  // v7: de 4 bloques a 3 pilares. Jubilación (2) y Crecimiento (3) → 2; Rentas (4) → 3
  if (!(s.v >= 7)) {
    const c = (s.plan || {}).contrib || {};
    out.plan.contrib = { 1: Number(c[1]) || 0, 2: round2((Number(c[2]) || 0) + (Number(c[3]) || 0)), 3: Number(c[4]) || 0 };
    for (const a of out.accounts) if (a.kind === 'inversion') a.block = a.block === 4 ? 3 : a.block === 1 ? 1 : 2;
  }
  // el pilar 1 tiene las cuentas (con su uso) y los pilares 2 y 3 solo inversiones
  for (const a of out.accounts) {
    if (a.kind === 'cuenta') { a.block = 1; if (!a.use) a.use = 'liquidez'; a.type = useOf(a).name; }
    else if (a.kind === 'inversion') { if (![1, 2, 3].includes(a.block)) a.block = 2; if (a.block === 1 && !a.use) a.use = 'liquidez'; }
  }
  // ganancia que la inversión ya traía al darla de alta
  for (const a of out.accounts) if (a.openGain === undefined) {
    const v0 = a.kind === 'inversion' && !a.rentas && a.initial ? out.valuations.find((v) => v.accountId === a.id && v.date === a.start) : null;
    a.openGain = v0 ? round2(v0.value - a.initial) : 0;
  }
  if (!out.categories.some((x) => x.kind === 'ingreso' && x.name === 'Rentas')) out.categories.splice(out.categories.findIndex((x) => x.kind === 'ingreso' && /^otros/i.test(x.name)) >>> 0, 0, { id: uid(), kind: 'ingreso', name: 'Rentas', yield: true });
  // v3: categoría «Otro» para imprevistos (sustituye a «Otros gastos»)
  if (!out.categories.some((x) => x.system === 'otro')) {
    const old = out.categories.find((x) => x.kind === 'gasto' && /^otros gastos$/i.test(x.name));
    if (old) Object.assign(old, { name: 'Otro', group: 'imprevisto', system: 'otro', budget: 0, freq: 'mes' });
    else out.categories.push({ id: uid(), kind: 'gasto', name: 'Otro', group: 'imprevisto', system: 'otro', budget: 0, freq: 'mes' });
  }
  // v4: la categoría Viajes lleva su bolsa
  if (!out.categories.some((x) => x.system === 'viajes')) {
    const v = out.categories.find((x) => x.kind === 'gasto' && /^viajes$/i.test(x.name));
    if (v) v.system = 'viajes';
  }
  // v5: seguros e impuestos se ponen por año (si aún no tenían importe)
  if (out.v < 5) {
    for (const x of out.categories) if (x.kind === 'gasto' && /^(ibi|seguro|otros impuestos|impuesto)/i.test(x.name) && !x.budget && x.freq !== 'año') x.freq = 'año';
    if (!out.categories.some((x) => x.kind === 'gasto' && /^otros impuestos$/i.test(x.name))) {
      const at = out.categories.findIndex((x) => x.kind === 'gasto' && /^ibi$/i.test(x.name));
      const nc = { id: uid(), kind: 'gasto', name: 'Otros impuestos', group: 'fijos', budget: 0, freq: 'año' };
      if (at >= 0) out.categories.splice(at + 1, 0, nc); else out.categories.push(nc);
    }
  }
  // v6: IBI, impuestos, seguros y viajes pasan a ser bolsas (dejan de ser gastos del mes)
  if (out.v < 6) {
    for (const x of out.categories) if (x.kind === 'gasto' && (x.system === 'viajes' || /^(ibi|seguro|otros impuestos)/i.test(x.name))) x.group = 'bolsas';
    const tv = out.settings.travel, vc = out.categories.find((x) => x.system === 'viajes');
    if (tv && vc && !out.settings.pots[vc.id]) out.settings.pots[vc.id] = tv;
  }
  delete out.settings.travel;
  out.categories.forEach(toMonthly);
  // v8: lo que va a cada bolsa se marca en el Plan; deja de sumarse solo cada mes
  if (out.v < 8) for (const p of Object.values(out.settings.pots)) if (Array.isArray(p.history)) p.history = p.history.filter((h) => h.ym !== currentYM());
  // v9: entre dos, lo personal sale de los saldos y el budget es un solo importe
  if (!(s.v >= 9)) migrateDuo(out);
  out.v = 9;
  return out;
}

let S = freshState();
const UI = {
  tab: 'inicio',
  month: currentYM(),
  earnPeriod: 'año',
  statsMode: 'mes',
  statsYear: new Date().getFullYear(),
  movFilter: 'todos',
  movWho: 'comun',
  caro: {},
  mole: 'mini',
  moleLine: 0,
  openGroups: {},
  locked: false,
  hiddenAt: 0,
  welcomeStep: 0,
  installPrompt: null,
  updateReady: null
};

/* ════════════════════════════════════════════════════════════
   OCULTAR SALDOS
   Cada importe que entra en la pantalla se cambia, antes de pintarse, por una cifra falsa y borrosa, siempre la misma.
   El real no queda en la página. El aviso del topo es la excepción. El borrón es una sombra de texto, no un filtro: no pesa.
   ════════════════════════════════════════════════════════════ */
const VEIL_RE = /[−+-]?\d[\d.]*(?:,\d+)?\s?[kM]?€|\d+(?:,\d+)? días de trabajo/g, VEIL_SAY = 'saldo oculto', VEIL_FREE = '.mole-pop, .mole-mini';
const hasSum = (s) => s.search(VEIL_RE) >= 0;
const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
const typedInputs = new Set();   // campos en los que se ha escrito en esta hoja: lo que se escribe sí se ve
let veilWatch = null;
function veilInput(el) {
  const real = nativeValue.get.call(el);
  if (el.veiled || !real || /yield|rate/.test(el.id) || typedInputs.has(el.id)) return;
  let kept = real; el.veiled = true; el.typed = false;
  el.removeAttribute('value'); nativeValue.set.call(el, '');
  el.placeholder = '2.480'; el.classList.add('veiled'); el.setAttribute('aria-description', VEIL_SAY);
  // para el resto de la app el campo sigue valiendo lo mismo mientras no se escriba en él
  Object.defineProperty(el, 'value', { configurable: true, get() { const v = nativeValue.get.call(el); return !el.typed && v === '' ? kept : v; }, set(v) { if (el.typed) nativeValue.set.call(el, v); else kept = String(v); } });
}
function veilText(node) {
  const p = node.parentElement; if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || !hasSum(node.data) || p.closest(`.veil, ${VEIL_FREE}`)) return;
  if (p.namespaceURI !== 'http://www.w3.org/1999/xhtml') { node.data = ''; return; }   // ejes de los gráficos
  if (p.tagName === 'OPTION') { node.data = node.data.replace(VEIL_RE, '···'); return; }
  const out = document.createDocumentFragment(); let at = 0;
  for (const m of node.data.matchAll(VEIL_RE)) {
    const s = document.createElement('span'); s.className = 'veil'; s.textContent = '2.480 €'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', VEIL_SAY);
    out.append(node.data.slice(at, m.index), s); at = m.index + m[0].length;
  }
  out.append(node.data.slice(at)); node.replaceWith(out);
}
function veilAttrs(el) { if (!el.closest(VEIL_FREE)) for (const k of ['aria-label', 'title']) { const v = el.getAttribute(k); if (v && hasSum(v)) el.setAttribute(k, v.replace(VEIL_RE, VEIL_SAY)); } }
function veilAll(root) {
  if (root.nodeType === 3) { veilText(root); return; }
  if (root.nodeType !== 1 || !root.isConnected) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts = []; while (walk.nextNode()) texts.push(walk.currentNode);
  texts.forEach(veilText);
  [root, ...root.querySelectorAll('[aria-label], [title]')].forEach(veilAttrs);
  (root.matches('input.num') ? [root] : root.querySelectorAll('input.num')).forEach(veilInput);
}
/** Enciende o apaga la vigilancia según el ajuste. Al arrancar va antes de pintar nada */
function syncVeil() {
  const on = duo() && !!S.settings.hide;
  if (on === !!veilWatch) return;
  if (!on) { veilWatch.disconnect(); veilWatch = null; return; }
  const opts = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title'] };
  veilWatch = new MutationObserver((list) => {
    for (const m of list) { if (m.type === 'childList') m.addedNodes.forEach(veilAll); else if (m.type === 'attributes') veilAttrs(m.target); else veilText(m.target); }
    if (veilWatch) veilWatch.takeRecords();
  });
  veilWatch.observe(document.body, opts); veilAll(document.body);
}
document.addEventListener('input', (e) => { if (e.target.veiled && !e.target.typed) { e.target.typed = true; e.target.classList.remove('veiled'); } if (e.target.id) typedInputs.add(e.target.id); }, true);
function toggleVeil() { S.settings.hide = !S.settings.hide; saveNow(); syncVeil(); const y = window.scrollY; render(); window.scrollTo(0, y); toast(S.settings.hide ? 'Saldos ocultos' : 'Saldos a la vista'); }

/* ════════════════════════════════════════════════════════════
   DESHACER
   Una sesión va desde que la app se carga hasta que se cierra: volver desde otra app no empieza otra.
   Cada vez que se guarda se compara con lo anterior; si cambian movimientos, queda un paso con todo lo que cambió a la vez.
   ════════════════════════════════════════════════════════════ */
const UNDO_LISTS = ['txns', 'accounts', 'valuations', 'categories', 'goals', 'split', 'pending'];
const HIST = { seen: null, pots: '{}', steps: [], start: null, since: 0, gone: {}, quiet: false };
const snapLists = (st) => Object.fromEntries(UNDO_LISTS.map((k) => [k, new Map(st[k].map((x) => [x.id, JSON.stringify(x)]))]));
/** Mismo contenido aunque cambie el orden de los campos o aparezca alguno vacío */
const canon = (j) => JSON.stringify(Object.entries(JSON.parse(j)).filter(([, v]) => v !== null && v !== '' && v !== false).sort(([a], [b]) => a < b ? -1 : 1));
const sameItem = (a, b) => a === b || (!!a && !!b && canon(a) === canon(b));
function diffMaps(a, b) {
  const out = []; let i = 0;
  for (const [id, before] of a) { const after = b.get(id); if (!sameItem(before, after)) out.push({ id, before, after, i }); i++; }
  for (const [id, after] of b) if (!a.has(id)) out.push({ id, after });
  return out;
}
function startHistory() {
  if (duo()) planIncomes();
  Object.assign(HIST, { seen: snapLists(S), pots: JSON.stringify(S.settings.pots || {}), steps: [], start: JSON.stringify(S), since: Date.now(), gone: {} });
}
function track() {
  if (!HIST.start) return;
  const now = snapLists(S), ch = {}, pots = JSON.parse(HIST.pots);
  for (const k of UNDO_LISTS) { const d = diffMaps(HIST.seen[k], now[k]); if (d.length) ch[k] = d; }
  HIST.seen = now; HIST.pots = JSON.stringify(S.settings.pots || {});
  for (const k of ['accounts', 'categories']) for (const d of ch[k] || []) if (!d.after) HIST.gone[d.id] = { k, before: d.before };
  if (HIST.quiet || !ch.txns) return;
  // los cobros que la app apunta sola no son cosa de quien la usa: pasan a formar parte del punto de partida
  if (ch.txns.every((d) => !d.before && JSON.parse(d.after).auto)) {
    const st = JSON.parse(HIST.start);
    for (const d of ch.txns) { const t = JSON.parse(d.after), a0 = st.accounts.find((a) => a.id === t.srcId), a1 = acc(t.srcId); if (a0 && a0.rentas && a1 && a1.rentas) { st.txns.push(t); a0.rentas.paidUntil = a1.rentas.paidUntil; } }
    HIST.start = JSON.stringify(st); return;
  }
  HIST.steps.push({ ch, pots: Object.fromEntries((ch.categories || []).filter((d) => !d.after && pots[d.id]).map((d) => [d.id, pots[d.id]])) });
}
function quietSave() { HIST.quiet = true; save(); HIST.quiet = false; }
function undoStep() {
  const step = HIST.steps.pop(); if (!step) return;
  for (const k of UNDO_LISTS) for (const d of step.ch[k] || []) {
    const list = S[k], i = list.findIndex((x) => x.id === d.id), mine = k === 'txns' || (i >= 0 && sameItem(JSON.stringify(list[i]), d.after));
    if (!d.before) { if (i >= 0 && mine && !(k === 'accounts' && accountUsed(d.id)) && !(k === 'categories' && catUsed(d.id))) list.splice(i, 1); }
    else if (i < 0) { if (!d.after || k === 'txns') list.splice(Math.min(d.i, list.length), 0, JSON.parse(d.before)); }
    else if (mine) list[i] = JSON.parse(d.before);
  }
  // si vuelve un movimiento de una cuenta o categoría borrada después, vuelve también ella
  for (const d of step.ch.txns) if (d.before) { const t = JSON.parse(d.before); for (const id of [t.accountId, t.toAccountId, t.categoryId]) { const g = id && HIST.gone[id]; if (g && !S[g.k].some((x) => x.id === id)) S[g.k].push(JSON.parse(g.before)); } }
  Object.assign(S.settings.pots, step.pots);
  if ('month' in step) S.plan.month = step.month || undefined;
  quietSave();
}
/** Qué es lo último que se deshará: dónde está (común o personal), qué es y cuánto */
function stepText(step = HIST.steps[HIST.steps.length - 1]) {
  if (!step) return '';
  if ('month' in step) return `Inicio de ${step.name}`;
  const nameOf = (id) => { const c = cat(id) || (HIST.gone[id] && JSON.parse(HIST.gone[id].before)); return c ? catLabel(c) : ''; };
  const lost = [...(step.ch.categories || []), ...(step.ch.accounts || [])].find((d) => !d.after); if (lost) return `Borrado: ${JSON.parse(lost.before).name}`;
  const d0 = step.ch.txns[0], list = step.ch.txns.map((d) => JSON.parse(d.after || d.before)), t = list[0];
  const verb = !d0.before ? 'Apuntado' : d0.after ? 'Cambiado' : 'Borrado', where = !duo() ? '' : isCommon(t) ? ' en común' : ` en lo personal de ${ownerName(t.who)}`;
  if (!isCommon(t) && t.who !== me()) return verb + where;   // lo del otro no se enseña
  const sum = round2(list.reduce((s, x) => s + (x.type === 'gasto' ? -x.amount : x.amount), 0)), name = nameOf(t.categoryId);
  const what = (name && !/^sin clasificar$/i.test(name) ? name : t.note) || (t.type === 'traspaso' ? 'Traspaso' : t.type === 'ingreso' ? 'Ingreso' : 'Gasto');
  return `${verb}${where}: ${what}, ${money(sum, { sign: t.type === 'ingreso' })}`;
}
/** Cambios desde que se abrió la app, por tipo: [cuántos, en singular, en plural] */
function sessionChanges() {
  if (!HIST.start) return [];
  const st = JSON.parse(HIST.start), a = snapLists(st), b = snapLists(S), n = (k) => diffMaps(a[k], b[k]).length;
  const flat = (p) => { const o = {}; for (const k of ['contrib', 'incomes', 'incomeAcc', 'routes']) for (const [i, v] of Object.entries(p[k] || {})) if (v) o[`${k}-${i}`] = JSON.stringify(v); return o; };
  const p0 = flat(st.plan), p1 = flat(S.plan), s0 = st.settings, s1 = S.settings;
  let plan = [...new Set([...Object.keys(p0), ...Object.keys(p1)])].filter((k) => p0[k] !== p1[k]).length;
  if (!duo() && Number(st.plan.income) !== Number(S.plan.income)) plan++;
  for (const k of ['cushionMonths', 'cushionAccountId']) if ((s0[k] || '') !== (s1[k] || '')) plan++;
  for (const [id, p] of Object.entries(s0.pots || {})) { const q = (s1.pots || {})[id]; if (q && (p.accountId !== q.accountId || p.initial !== q.initial)) plan++; }
  return [[n('txns'), 'movimiento', 'movimientos'], [JSON.stringify(st.plan.month) !== JSON.stringify(S.plan.month) ? 1 : 0, 'inicio de mes', ''], [n('categories'), 'concepto del Plan', 'conceptos del Plan'], [plan, 'ajuste del Plan', 'ajustes del Plan'], [n('goals'), 'bolsa', 'bolsas'], [n('split'), 'inversión del mes', 'inversiones del mes'],
    [n('pending'), 'cobro pendiente', 'cobros pendientes'], [n('accounts'), 'cuenta o inversión', 'cuentas o inversiones'], [n('valuations'), 'valoración', 'valoraciones'], [JSON.stringify(st.people) !== JSON.stringify(S.people) ? 1 : 0, 'cambio de nombres', '']].filter((x) => x[0]);
}
const changesTotal = (list) => list.reduce((s, x) => s + x[0], 0);
const changesCount = (n) => `${n} ${n === 1 ? 'cambio' : 'cambios'}`;
function sinceText() { const d = new Date(HIST.since), day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; return `${day === today() ? '' : `el ${shortDate(day)} a `}las ${d.getHours()}:${pad(d.getMinutes())}`; }
async function undoSession() {
  const list = sessionChanges(), total = changesTotal(list); if (!total) return;
  const bits = list.map(([n, one, many]) => `${n} ${n === 1 ? one : many}`), what = bits.length > 1 ? `${bits.slice(0, -1).join(', ')} y ${bits[bits.length - 1]}` : bits[0], when = sinceText();
  if (!await confirmSheet({ title: 'Deshacer toda la sesión', text: `Se ${total === 1 ? 'deshará' : 'desharán'} <b>${changesCount(total)}</b>: ${what}. Todo vuelve a como estaba al abrir la app, ${when.startsWith('el') ? when : `a ${when}`}${duo() ? ', lo común y lo personal' : ''}. El aspecto y el PIN no cambian.`, ok: `Deshacer ${changesCount(total)}`, danger: true })) return;
  const st = JSON.parse(HIST.start);
  for (const k of [...UNDO_LISTS, 'people', 'plan']) S[k] = st[k];
  for (const k of ['cushionMonths', 'cushionAccountId', 'pots']) S.settings[k] = st.settings[k];
  HIST.steps = []; HIST.gone = {}; quietSave(); syncRentas(); afterUndo('Sesión deshecha. Todo está como al abrir la app');
}
function afterUndo(msg) { $('.party')?.remove(); UI.mole = 'mini'; const y = window.scrollY; render(); window.scrollTo(0, y); toast(msg); }

/* ════════════════════════════════════════════════════════════
   CÁLCULOS
   ════════════════════════════════════════════════════════════ */
const acc = (id) => S.accounts.find((a) => a.id === id);
const cat = (id) => S.categories.find((c) => c.id === id);
const activeAccounts = () => S.accounts.filter((a) => !a.archived);
const isInv = (a) => a && a.kind === 'inversion';

/* Cuentas entre dos: cada gasto o ingreso es común o de una persona. Sin personas, todo es común. */
const duo = () => S.people.length > 1;
const person = (id) => S.people.find((p) => p.id === id);
const isCommon = (t) => !duo() || !person(t.who);
const ownerName = (id) => (person(id) || { name: 'Común' }).name;
/** Lo que una persona ha puesto menos lo que ha gastado en lo suyo, en una cuenta. En negativo, falta por reponer */
function personalIn(a, pid, d = today()) {
  let s = Number((a.personal || {})[pid]) || 0;
  for (const t of S.txns) if (t.who === pid && t.date >= a.start && t.date <= d) s += flowOf(t, a.id);
  return round2(s);
}
function personalBalance(pid) { return round2(S.accounts.filter((a) => a.kind === 'cuenta').reduce((s, a) => s + personalIn(a, pid), 0)); }
function personalMoves(pid, from, to) {
  const list = S.txns.filter((t) => t.who === pid && t.date >= from && t.date <= to).sort((x, y) => y.date.localeCompare(x.date) || (y.at || 0) - (x.at || 0));
  const sum = (type) => round2(list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0));
  return { list, spent: sum('gasto'), put: sum('ingreso') };
}
const platformOf = (a) => (a.platform || '').trim() || a.name;
function liquidInvested(list = S.accounts, d = today()) {
  let liquid = 0, invested = 0;
  for (const a of list) { const v = value(a, d) ?? 0; if (a.block === 1 && !toInvest(a)) liquid += v; else invested += v; }
  return { liquid: round2(liquid), invested: round2(invested) };
}
/** Apartados dentro de una cuenta, o de todas si no se indica */
const goalsIn = (id) => S.goals.filter((g) => id === undefined || g.accountId === id);
const goalsTotal = (id) => round2(goalsIn(id).reduce((s, g) => s + (Number(g.saved) || 0), 0));
const splitRows = () => S.split.filter((r) => acc(r.fromId) && acc(r.toId));
/* Checks del Plan: valen desde que se apunta la primera nómina de un mes hasta que se apunta la del siguiente */
const PAY_RE = /n[oó]mina|sueldo|salario/i;
const isPayroll = (t) => { const c = cat(t.categoryId); return t.type === 'ingreso' && t.amount > 0 && !!c && c.kind === 'ingreso' && PAY_RE.test(c.name); };
/** Mes del Plan al que toca una fecha: desde el día 20 ya es el siguiente, que es cuando llegan las nóminas */
const planYM = (d) => Number(d.slice(8)) >= 20 ? addMonths(ymOf(d), 1) : ymOf(d);
function payCycle() {
  const hand = S.plan.month; let ym = '', at = 0;   // hand: mes iniciado con el botón del Plan; una nómina de ese mismo mes ya no desmarca
  for (const t of S.txns) if (isPayroll(t)) {
    const m = hand ? planYM(t.date) : ymOf(t.date), x = t.at || 0;
    if (hand && (x <= hand.at || m <= hand.ym)) continue;
    if (m > ym) { ym = m; at = x; } else if (m === ym && x < at) at = x;
  }
  return ym ? { ym, at } : hand ? { ym: hand.ym, at: hand.at } : null;
}
async function startMonth() {
  const ym = planYM(today()), name = MONTHS[Number(ym.slice(5)) - 1], n = $$('#app .tick[aria-pressed="true"]').length, prev = S.plan.month;
  if (!await confirmSheet({ title: 'Iniciar un nuevo mes', text: `${prev && prev.ym === ym ? `Ya habíais iniciado ${name}. ` : ''}Empieza <b>${name}</b>. ${n ? `Se ${n === 1 ? 'desmarca 1 casilla' : `desmarcan ${n} casillas`} del Plan, también las de los ingresos, y lo gastado` : 'Lo gastado'} vuelve a contar desde cero. Lo ya apuntado se queda en Movimientos y los saldos no cambian.`, ok: `Iniciar ${name}` })) return;
  S.plan.month = { ym, at: Date.now() };
  HIST.steps.push({ ch: { txns: [] }, pots: {}, month: prev || null, name });
  save(); render(); window.scrollTo(0, 0); toast(`Empieza ${name}. El Plan está sin marcar`);
}
/** ¿Se ha apuntado en el mes del Plan en curso? Sin nóminas apuntadas, cuenta el mes natural */
function inCycle(t, p = payCycle()) { return p ? (t.at || 0) > p.at : ymOf(t.date) === currentYM(); }
const planTx = (id) => { const p = payCycle(); return S.txns.find((t) => t.planId === id && inCycle(t, p)); };
const splitTx = (r) => planTx(r.id);
/** Lo ya apuntado a mano de un concepto en el mes del Plan */
function planSpent(c) {
  const p = payCycle(), ids = new Set([c.id]);
  if (c.system === 'budget') for (const x of budgetKids()) ids.add(x.id);
  return round2(S.txns.reduce((s, t) => s + (t.type === 'gasto' && isCommon(t) && ids.has(t.categoryId) && !t.planId && inCycle(t, p) ? t.amount : 0), 0));
}
function contribInCycle(b) { const p = payCycle(); return contributedOf(S.txns.filter((t) => inCycle(t, p)))[b]; }
/** Estado de cada check: { tx } si lo marcó el Plan, { covered } si ya estaba apuntado a mano */
function checkState(kind, id) {
  const tx = planTx(kind === 'contrib' ? `contrib-${id}` : id);
  if (tx) return { on: true, tx };
  if (kind === 'contrib') { const goal = Number(S.plan.contrib[id]) || 0, done = contribInCycle(id); return { on: goal > 0 && done >= goal, covered: goal > 0 && done >= goal, left: round2(goal - Math.max(0, done)), done }; }
  const c = cat(id), goal = budgetMonthly(c);
  if (isPot(c) || isMoveConcept(c)) return { on: false, left: goal, done: 0 };
  const done = planSpent(c);
  return { on: goal > 0 && done >= goal, covered: goal > 0 && done >= goal, left: round2(goal - Math.max(0, done)), done };
}
function tickHTML(kind, id, name) {
  const goal = kind === 'contrib' ? Number(S.plan.contrib[id]) || 0 : budgetMonthly(cat(id));
  if (!(goal > 0)) return '';
  const on = checkState(kind, id).on;
  return `<button class="tick" data-act="plan-toggle" data-kind="${kind}" data-id="${id}" aria-pressed="${on}" aria-label="Marcar ${esc(name)}">${on ? '✓' : ''}</button>`;
}
function planAccHTML(c) {
  if (!(budgetMonthly(c) > 0)) return '';
  if (isMoveConcept(c)) { const f = c.route && acc(c.route.fromId), t = c.route && acc(c.route.toId); return `<button class="link-btn plan-acc" data-act="plan-acc" data-id="${c.id}">${f && t ? `de ${esc(f.name)} a ${esc(t.name)}` : 'Elegir de dónde a dónde'}</button>`; }
  const a = acc(c.payAccountId);
  return `<button class="link-btn plan-acc" data-act="plan-acc" data-id="${c.id}">${a ? `desde ${esc(a.name)}` : 'Elegir cuenta'}</button>`;
}
function afterCheck(msg, rec) { if (rec) UI.month = ymOf(rec.date); save(); const y = window.scrollY; render(); window.scrollTo(0, y); toast(msg); }
function togglePlan(kind, id) {
  const st = checkState(kind, id);
  if (st.tx) { S.txns = S.txns.filter((t) => t !== st.tx); afterCheck('Desmarcado. Quitado de Movimientos'); return; }
  if (st.covered) { toast('Ya lo tienes apuntado en Movimientos'); return; }
  const base = { id: uid(), amount: st.left, date: today(), toAccountId: null, categoryId: null, note: '', at: Date.now() };
  const done = (rec) => { S.txns.push(rec); afterCheck(st.done > 0 ? `Apuntados ${money(st.left)}. Ya llevabas ${money(st.done)}` : 'Hecho. Apuntado en Movimientos', rec); };
  if (kind === 'contrib') {
    const r = S.plan.routes[id], from = r && acc(r.fromId), to = r && acc(r.toId);
    if (!from || from.archived || !to || to.archived || to.block !== Number(id)) { openRouteForm(id); return; }
    const rec = { ...base, type: 'traspaso', accountId: from.id, toAccountId: to.id, planId: `contrib-${id}`, note: 'Aportación del mes' };
    if (isInv(to)) rec.inv = true;
    done(rec); return;
  }
  const c = cat(id);
  if (isPot(c)) {
    syncPots(); const p = S.settings.pots[c.id], a = p && acc(p.accountId);
    if (!a) { toast('Elige antes en qué cuenta la guardas'); openPotForm(c); return; }
    done({ ...base, type: 'bolsa', accountId: a.id, categoryId: c.id, planId: c.id }); return;
  }
  if (isMoveConcept(c)) {
    const from = c.route && acc(c.route.fromId), to = c.route && acc(c.route.toId);
    if (!from || from.archived || !to || to.archived) { openMoveForm(c, true); return; }
    done({ ...base, type: 'traspaso', accountId: from.id, toAccountId: to.id, planId: c.id, note: c.name }); return;
  }
  const a = acc(c.payAccountId);
  if (!a || a.archived) { openPayForm(c, true); return; }
  done({ ...base, type: 'gasto', accountId: a.id, categoryId: c.id, planId: c.id });
}
/* Ingresos del Plan: su check vale por mes natural, o desde que se inicia el mes con el botón. Es la nómina la que desmarca lo demás, así que no puede depender de sí misma */
const incomeName = (k) => k === 'otros' ? 'Otros ingresos' : `Nómina de ${ownerName(k)}`;
function incomeCat(k) {
  const list = S.categories.filter((c) => c.kind === 'ingreso');
  if (k === 'otros') return list.find((c) => /alquiler/i.test(c.name)) || list.find((c) => /^otros/i.test(c.name)) || null;
  const name = ownerName(k).toLowerCase();
  return list.find((c) => PAY_RE.test(c.name) && c.name.toLowerCase().includes(name)) || null;
}
function incomeState(k) {
  const ym = currentYM(), hand = S.plan.month, valid = (t) => (ymOf(t.date) === ym || (!!hand && hand.ym === ym && planYM(t.date) === ym)) && (!hand || (t.at || 0) > hand.at);
  const list = S.txns.filter((t) => t.type === 'ingreso' && isCommon(t) && valid(t)), goal = Number(planIncomes()[k]) || 0;
  const tx = list.find((t) => t.planId === `inc-${k}`); if (tx) return { on: true, tx };
  const c = incomeCat(k), done = c && !/^otros/i.test(c.name) ? round2(list.filter((t) => t.categoryId === c.id).reduce((x, t) => x + t.amount, 0)) : 0;
  const on = k === 'otros' ? goal > 0 && done >= goal : done > 0;   // la nómina varía: con una apuntada basta
  return { on, covered: on, done, left: round2(goal - done) };
}
function incomeTickHTML(k) {
  if (k === 'otros' && !(Number(planIncomes().otros) > 0)) return '';
  const on = incomeState(k).on;
  return `<button class="tick" data-act="income-toggle" data-k="${k}" aria-pressed="${on}" aria-label="Marcar ${esc(incomeName(k))}">${on ? '✓' : ''}</button>`;
}
function addIncome(k, amount, accountId) {
  let c = incomeCat(k); if (!c) { c = { id: uid(), kind: 'ingreso', name: incomeName(k), yield: false }; S.categories.push(c); }
  const before = (payCycle() || {}).ym, rec = { id: uid(), type: 'ingreso', amount, date: today(), accountId, toAccountId: null, categoryId: c.id, note: '', at: Date.now(), planId: `inc-${k}` };
  S.txns.push(rec);
  afterCheck((payCycle() || {}).ym !== before ? 'Nómina apuntada. El Plan empieza de nuevo' : 'Hecho. Sumado en Movimientos', rec);
}
function toggleIncome(k) {
  const st = incomeState(k);
  if (st.tx) { S.txns = S.txns.filter((t) => t !== st.tx); afterCheck('Desmarcado. Quitado de Movimientos'); return; }
  if (st.covered) { toast('Ya lo tienes apuntado en Movimientos'); return; }
  const a = acc((S.plan.incomeAcc || {})[k]);
  if (!(st.left > 0) || !a || a.archived) { openIncomeForm(k, true); return; }
  addIncome(k, st.left, a.id);
}
/** Elegir en qué cuenta entra y, si la nómina varía, cuánto ha sido esta vez */
function openIncomeForm(k, thenCheck = false) {
  const list = activeAccounts().filter((a) => a.kind === 'cuenta'), goal = Number(planIncomes()[k]) || 0; let amount = 0;
  if (!list.length) { toast('Primero añade una cuenta'); return; }
  smallForm({ title: esc(incomeName(k)), submit: thenCheck ? 'Guardar y marcar' : 'Guardar', quiet: thenCheck, body: `${thenCheck ? `<div class="field"><label for="i-amount">¿Cuánto ha entrado?</label><input id="i-amount" class="input num" inputmode="decimal" value="${numInput(goal)}" placeholder="0,00"></div>` : ''}
    <div class="field"><label for="i-acc">¿En qué cuenta entra?</label><select id="i-acc" class="input">${accOptions(list, (S.plan.incomeAcc || {})[k] || S.settings.cushionAccountId)}</select><p class="hint">Al marcar el check, el ingreso se suma en esta cuenta.</p></div>`,
    read: (r) => { amount = thenCheck ? parseAmount($('#i-amount', r).value) : 0; return thenCheck && !(amount > 0) ? 'Escribe cuánto ha entrado.' : { id: $('#i-acc', r).value }; },
    apply: (r) => { (S.plan.incomeAcc || (S.plan.incomeAcc = {}))[k] = r.id; }, then: thenCheck ? () => addIncome(k, amount, S.plan.incomeAcc[k]) : null });
}
function openPayForm(c, thenCheck = false) {
  const list = activeAccounts().filter((a) => a.kind === 'cuenta');
  if (!list.length) { toast('Primero añade una cuenta'); return; }
  smallForm({ title: esc(c.name), submit: thenCheck ? 'Guardar y marcar' : 'Guardar', quiet: thenCheck, body: `<div class="field"><label for="c-pay">¿De qué cuenta sale?</label><select id="c-pay" class="input">${accOptions(list, c.payAccountId || S.settings.lastAccount.gasto)}</select><p class="hint">Al marcar el check, el gasto se apunta en esta cuenta.</p></div>`,
    read: (r) => $('#c-pay', r).value ? { payAccountId: $('#c-pay', r).value } : 'Elige una cuenta.',
    apply: (r) => { c.payAccountId = r.payAccountId; }, then: thenCheck ? () => togglePlan('cat', c.id) : null });
}
function openRouteForm(b) {
  const block = BLOCKS.find((x) => x.id === Number(b)), froms = activeAccounts().filter((a) => a.kind === 'cuenta'), tos = activeAccounts().filter((a) => a.block === Number(b) && isAside(a));
  if (!froms.length || !tos.length) { toast(`Añade antes en Cuentas dónde va lo de ${block.name}`); return; }
  const r0 = S.plan.routes[b] || {};
  smallForm({ title: `Aportar a ${block.name}`, submit: 'Guardar y marcar', quiet: true, body: `<div class="field"><label for="r-from">Sale de</label><select id="r-from" class="input">${accOptions(froms, r0.fromId)}</select></div>
    <div class="field"><label for="r-to">Va a</label><select id="r-to" class="input">${accOptions(tos, r0.toId)}</select></div>`,
    read: (r) => { const o = { fromId: $('#r-from', r).value, toId: $('#r-to', r).value }; return o.fromId === o.toId ? 'Elige dos cuentas distintas.' : o; },
    apply: (r) => { S.plan.routes[b] = r; }, then: () => togglePlan('contrib', b) });
}
/** Editar lo apuntado en una bolsa desde Movimientos */
function openPotMove(t) {
  const c = cat(t.categoryId);
  smallForm({ title: `A la bolsa${c ? ` de ${esc(c.name)}` : ''}`, existing: t, body: `<p class="hint" style="margin:0">El dinero no cambia de cuenta: queda apartado para cuando toque pagar.</p>
    <div class="two"><div class="field"><label for="b-amount">Importe</label><input id="b-amount" class="input num" inputmode="decimal" value="${numInput(t.amount)}"></div><div class="field"><label for="b-date">Fecha</label><input id="b-date" type="date" class="input" value="${t.date}"></div></div>`,
    read: (r) => { const amount = parseAmount($('#b-amount', r).value), date = $('#b-date', r).value; return !(amount > 0) ? 'Escribe un importe mayor que cero.' : !date ? 'Elige la fecha.' : { amount, date }; },
    apply: (r) => Object.assign(t, r), remove: () => { S.txns = S.txns.filter((x) => x !== t); } });
}

/** Efecto de un movimiento sobre una cuenta */
function flowOf(t, accId) {
  if (t.type === 'gasto') return t.accountId === accId ? -t.amount : 0;
  if (t.type === 'ingreso') return t.accountId === accId ? t.amount : 0;
  // 'bolsa': el dinero se aparta, pero no cambia de cuenta
  if (t.type === 'traspaso') return (t.toAccountId === accId ? t.amount : 0) - (t.accountId === accId ? t.amount : 0);
  return 0;
}
/** Suma de movimientos de la cuenta entre dos fechas (incluidas), sin contar los anteriores a su inicio */
function flows(a, from, to) {
  const lo = from && from > a.start ? from : a.start;
  let sum = 0;
  for (const t of S.txns) {
    if (t.date < lo || t.date > to) continue;
    if ((t.accountId === a.id || t.toAccountId === a.id) && isCommon(t)) sum += flowOf(t, a.id);
  }
  return round2(sum);
}
/** Cuentas: saldo. Inversiones: capital aportado (lo que has metido). */
function book(a, d) { if (d < a.start) return null; return round2(a.initial + flows(a, a.start, d)); }
/** Valor de mercado de una inversión: última valoración + movimientos posteriores */
function marketValue(a, d) {
  if (d < a.start) return null;
  if (isRenta(a)) return a.rentas.every === 0 ? round2(book(a, d) + accrued(a, d)) : book(a, d);
  let last = null;
  for (const v of S.valuations) if (v.accountId === a.id && v.date <= d && v.date >= a.start && (!last || v.date > last.date || (v.date === last.date && v.at > last.at))) last = v;
  if (!last) return book(a, d);
  // la valoración incluye lo apuntado antes que ella; lo apuntado después, aunque sea del mismo día, suma
  let s = last.value;
  for (const t of S.txns) {
    if (t.date < last.date || (t.date === last.date && (t.at || 0) <= (last.at || 0)) || t.date > d || t.date < a.start) continue;
    if ((t.accountId === a.id || t.toAccountId === a.id) && isCommon(t)) s += flowOf(t, a.id);
  }
  return round2(s);
}
function value(a, d) { return isInv(a) ? marketValue(a, d) : book(a, d); }
/** Dinero que ya tenías al dar de alta cuentas en ese periodo: no es una ganancia del periodo */
function openedBetween(from, to) { return round2(S.accounts.filter((a) => a.start >= from && a.start <= to).reduce((s, a) => s + (Number(a.initial) || 0) + (a.openGain || 0), 0)); }
/** Revalorización acumulada hasta la fecha (valor − aportado) */
function gainTo(a, d) { if (d < a.start) return 0; return round2(marketValue(a, d) - book(a, d)); }

/* Pilar 3 con interés y vencimiento fijados */
const isRenta = (a) => a && a.kind === 'inversion' && a.block === 3 && a.rentas;
function addMonthsToDate(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(y, m - 1 + n, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(Math.min(d, last))}`;
}
function payDates(a) {
  const r = a.rentas, out = [];
  if (!r || !r.every || !r.end) return out;
  for (let k = 1; k < 1200; k++) { const d = addMonthsToDate(a.start, k * r.every); if (d > r.end) break; out.push(d); }
  return out;
}
/** Intereses devengados (al vencimiento): capital × interés × días / 365 */
function rentasCapital(a) {
  const r = a.rentas; if (!r || !r.end) return round2(a.initial);
  const lim = dayBefore(r.end);
  const b = book(a, lim < a.start ? a.start : lim);
  return round2(b == null ? a.initial : b);
}
function accrued(a, d) {
  const r = a.rentas; if (!r) return 0;
  const x = d < r.end ? d : r.end;
  if (x <= a.start) return 0;
  return round2(rentasCapital(a) * r.rate * daysBetween(a.start, x) / 365);
}
function suggestedPay(capital, rate, every) { return round2((Number(capital) || 0) * (Number(rate) || 0) * every / 12); }
function rentasInfo(a, d = today()) {
  const r = a.rentas;
  const matured = d >= r.end;
  if (r.every === 0) {
    const total = round2(rentasCapital(a) * r.rate * daysBetween(a.start, r.end) / 365);
    return { total, generated: accrued(a, d), next: matured ? null : r.end, nextAmount: total, matured, perPay: null };
  }
  const dates = payDates(a);
  const total = round2(dates.length * r.payAmount);
  const generated = round2(S.txns.filter((t) => t.srcId === a.id && t.date <= d).reduce((s, t) => s + t.amount, 0));
  const next = dates.find((x) => x > d) || null;
  return { total, generated, next, nextAmount: r.payAmount, matured, perPay: r.payAmount };
}
/** Apunta solos los cobros de intereses que ya han llegado */
function syncRentas() {
  let n = 0;
  const now = today();
  let catR = S.categories.find((x) => x.kind === 'ingreso' && x.name === 'Rentas') || S.categories.find((x) => x.kind === 'ingreso' && x.yield);
  for (const a of S.accounts) {
    if (!isRenta(a) || !a.rentas.every || !acc(a.rentas.payAccountId)) continue;
    const from = a.rentas.paidUntil || a.start;
    for (const d of payDates(a)) {
      if (d <= from || d > now) continue;
      S.txns.push({ id: uid(), type: 'ingreso', amount: a.rentas.payAmount, date: d, accountId: a.rentas.payAccountId, toAccountId: null,
        categoryId: catR ? catR.id : null, note: `Intereses de ${a.name}`, at: Date.now() + n, auto: true, srcId: a.id });
      a.rentas.paidUntil = d; n++;
    }
  }
  if (n) save();
  return n;
}

function netWorth(d) { let s = 0; for (const a of S.accounts) { const v = value(a, d); if (v != null) s += v; } return round2(s); }
function blockTotals(d) {
  const t = { 1: 0, 2: 0, 3: 0 };
  for (const a of S.accounts) { const v = value(a, d); if (v != null) t[a.block] = round2(t[a.block] + v); }
  return t;
}
function earliestDate() {
  let d = today();
  for (const a of S.accounts) if (a.start < d) d = a.start;
  for (const t of S.txns) if (t.date < d) d = t.date;
  return d;
}

const budgetMonthly = (c) => round2(c.freq === 'año' ? (c.budget || 0) / 12 : (c.budget || 0));
function txIn(ym) { const a = monthStart(ym), b = monthEnd(ym); return S.txns.filter((t) => t.date >= a && t.date <= b); }
function monthSummary(ym) {
  const list = txIn(ym);
  let income = 0, spend = 0, potPaid = 0;
  const byCat = {};
  for (const t of list) {
    if (!isCommon(t)) continue;
    if (t.type === 'ingreso') income += t.amount;
    if (t.type === 'gasto') {
      byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount;
      if (isPot(cat(t.categoryId))) potPaid += t.amount; else spend += t.amount;
    }
  }
  const pots = potsSetAside(ym, ym);
  return { income: round2(income), spend: round2(spend), pots, potPaid: round2(potPaid), saved: round2(income - spend - pots), byCat };
}
function groupBudget(groupId) { return round2(S.categories.filter((c) => c.kind === 'gasto' && c.group === groupId).reduce((s, c) => s + budgetMonthly(c), 0)); }
function planTotals() {
  const g = {}; let spend = 0;
  for (const gr of groups()) { g[gr.id] = groupBudget(gr.id); spend += g[gr.id]; }
  const contrib = duo() ? round2(splitRows().reduce((s, r) => s + r.amount, 0)) : round2([1, 2, 3].reduce((s, b) => s + (Number(S.plan.contrib[b]) || 0), 0));
  const income = Number(S.plan.income) || 0;
  const pots = groupBudget(POT.id);
  return { groups: g, spend: round2(spend), pots, contrib, income, margin: round2(income - spend - pots - contrib) };
}
/** La liquidez general es de donde sale el dinero; lo demás (colchón, objetivos, inversiones) es lo apartado */
const isAside = (a) => !!a && !(a.block === 1 && (a.use || 'liquidez') === 'liquidez');
/** Aportado en el mes a cada pilar: lo que entra en lo apartado menos lo que sale */
const contributedIn = (ym) => contributedOf(txIn(ym));
function contributedOf(list) {
  const out = { 1: 0, 2: 0, 3: 0 };
  for (const t of list) {
    if (t.type !== 'traspaso') continue;
    const from = acc(t.accountId), to = acc(t.toAccountId);
    if (isAside(to)) out[to.block] = round2(out[to.block] + t.amount);
    if (isAside(from)) out[from.block] = round2(out[from.block] - t.amount);
  }
  return out;
}
/* ════════════════════════════════════════════════════════════
   CUENTAS ENTRE DOS: plan, disponible y objetivo de cada cuenta
   ════════════════════════════════════════════════════════════ */
const DUO_GROUPS = [
  { id: 'fijos',     name: 'Gastos fijos' },
  { id: 'variables', name: 'Gastos variables' },
  { id: 'budget',    name: 'Budget' },
  { id: 'viajes',    name: 'Viajes' }
];
const groups = () => duo() ? DUO_GROUPS : GROUPS;
const budgetCat = () => S.categories.find((c) => c.system === 'budget');
const budgetKids = () => S.categories.filter((c) => c.kind === 'gasto' && c.group === 'budget' && c.system !== 'budget');
const isTrip = (c) => duo() && !!c && c.group === 'viajes';
/** Conceptos que se pasan de una cuenta a otra a primeros de mes: variables, budget y viajes */
const isMoveConcept = (c) => duo() && !!c && c.kind === 'gasto' && ['variables', 'budget', 'viajes'].includes(c.group);
/** De quién es este móvil */
const me = () => (person(S.settings.me) || S.people[0] || { id: '' }).id;
const personalSpace = () => duo() && UI.tab === 'movs' && UI.movWho === 'personal';
const ownAccount = (pid) => { const own = activeAccounts().filter((a) => a.kind === 'cuenta' && a.owner === pid); return own.find((a) => a.personal) || own[0] || null; };
/** Lo que una persona ha gastado en lo suyo con dinero común y falta por poner, por cuenta */
function debtsOf(pid) { return S.accounts.filter((a) => a.kind === 'cuenta').map((a) => ({ a, amount: round2(-personalIn(a, pid)) })).filter((x) => x.amount > 0.004); }
const debtTotal = (pid) => round2(debtsOf(pid).reduce((s, x) => s + x.amount, 0));
/** El budget es un solo importe y sus categorías solo dicen en qué se va. Los viajes se pasan, no se descuentan */
function duoCategories(st) {
  if (st.categories.some((c) => c.system === 'budget')) return;
  const w = st.categories.find((c) => c.whole), old = st.categories.filter((c) => c.kind === 'gasto' && c.group === 'disfrutar');
  if (w) {
    for (const c of st.categories) if (c.kind === 'gasto' && c.group === 'variables' && c !== w && !c.budget) c.group = 'budget';
    delete w.whole; Object.assign(w, { name: 'Budget', group: 'budget', system: 'budget' });
    for (const c of old) c.group = 'viajes';
  } else {
    const sum = round2(old.reduce((s, c) => s + (Number(c.budget) || 0), 0));
    for (const c of old) { c.group = 'budget'; c.budget = 0; }
    st.categories.push({ id: uid(), kind: 'gasto', name: 'Budget', group: 'budget', system: 'budget', budget: sum, freq: 'mes' });
  }
}
function migrateDuo(st) {
  if (st.people.length < 2) return;
  // los saldos pasan a ser solo lo común; lo personal va aparte
  for (const a of st.accounts) if (a.personal) a.initial = round2(a.initial - Object.values(a.personal).reduce((s, v) => s + (Number(v) || 0), 0));
  duoCategories(st);
  const g = st.goals.find((x) => x.cushion);
  if (g) { if (!st.settings.cushionAccountId) st.settings.cushionAccountId = g.accountId; st.goals = st.goals.filter((x) => !x.cushion); }
}
/** Colchón: meses de gastos fijos y variables, con sus bolsas de pago. Sin budget ni viajes */
function cushionInfo() {
  const pt = planTotals(), months = S.settings.cushionMonths || 6, a = acc(S.settings.cushionAccountId);
  const month = round2((pt.groups.fijos || 0) + (pt.groups.variables || 0) + pt.pots), target = round2(month * months);
  const there = a ? round2((value(a, today()) ?? 0) - potsInAccount(a.id).reduce((s, x) => s + Math.max(0, x.balance), 0) - goalsTotal(a.id)) : 0;
  return { months, month, target, a, have: Math.max(0, there) };
}
/** Lo que tendría que haber en una cuenta según el Plan */
function accountTarget(a) {
  const parts = [], add = (name, v) => { v = round2(v); if (v > 0) parts.push({ name, v }); };
  const isCushion = S.settings.cushionAccountId === a.id;
  if (isCushion) add('Colchón de emergencia', cushionInfo().target);
  for (const x of potsInAccount(a.id)) add(x.cat.name, x.balance);
  for (const g of goalsIn(a.id)) add(g.name, Number(g.saved) || 0);
  for (const c of S.categories) if (isMoveConcept(c) && c.route && c.route.toId === a.id) {
    if (isTrip(c)) add(`${c.name}, lo de este mes`, budgetMonthly(c));
    else if (budgetMonthly(c) > 0) { const left = budgetMonthly(c) - planSpent(c); add(`${c.name}, lo que queda del mes`, left); }
  }
  for (const r of splitRows()) {
    if (r.toId === a.id) add('Para invertir, lo de este mes', r.amount);
    else if (r.fromId === a.id && !isCushion && !splitTx(r)) add(`Inversión: ${acc(r.toId).name}`, r.amount);
  }
  return { parts, total: round2(parts.reduce((s, p) => s + p.v, 0)) };
}
const AVAIL = [['todo', 'Todo'], ['exceso', 'Solo lo que pase de su objetivo'], ['no', 'No, es para invertir']];
const availMode = (a) => AVAIL.some(([k]) => k === a.avail) ? a.avail : 'exceso';
function availableIn(a) {
  if (a.kind !== 'cuenta') return 0;
  const v = value(a, today()) ?? 0, mode = availMode(a);
  return mode === 'no' ? 0 : round2(Math.max(0, mode === 'todo' ? v : v - accountTarget(a).total));
}
/** Líquido: lo que hay en cuentas, sin lo que es para invertir. Disponible: lo que se puede usar sin tocar objetivos */
function moneyNow() {
  const li = liquidInvested(activeAccounts());
  const available = round2(activeAccounts().reduce((s, a) => s + availableIn(a), 0));
  // las bolsas de una cuenta con objetivo ya están descontadas de lo disponible
  const counted = (id) => { const a = acc(id); return !!a && availMode(a) === 'exceso'; };
  const set = round2(S.goals.filter((g) => !counted(g.accountId)).reduce((s, g) => s + (Number(g.saved) || 0), 0) + potsInfo().list.filter((x) => !(x.account && counted(x.account.id))).reduce((s, x) => s + Math.max(0, x.balance), 0));
  return { ...li, available, set, free: round2(available - set) };
}
/** Cuenta cuyo dinero es para invertir: entre dos se enseña y se suma con las inversiones */
const toInvest = (a) => duo() && a.kind === 'cuenta' && availMode(a) === 'no';
/** Un color por plataforma, el mismo para todas sus cuentas */
const PLAT_COLORS = [[/ibercaja/i, '#DB7326'], [/trade/i, '#6C7480'], [/rand/i, '#2479BD'], [/myinvestor/i, '#8257C2'], [/oro/i, '#B8922F']];
const PLAT_REST = ['#3F78B5', '#5E7A2E', '#B5603A', '#8257C2', '#12917F', '#B0476B'];
function platColor(name) {
  const hit = PLAT_COLORS.find(([re]) => re.test(name)); if (hit) return hit[1];
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PLAT_REST[h % PLAT_REST.length];
}
/* Modo claro u oscuro. En lo personal se invierte, para que se note dónde estás */
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = S.settings.theme || 'claro', base = t !== 'auto' ? t : darkQuery.matches ? 'oscuro' : 'claro';   // de entrada, claro; lo personal, al revés
  const pers = S.onboarded && !UI.locked && personalSpace(), eff = pers ? (base === 'oscuro' ? 'claro' : 'oscuro') : base;
  const root = document.documentElement;
  root.dataset.theme = eff; if (pers) root.dataset.space = 'personal'; else delete root.dataset.space;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = eff === 'oscuro' ? '#14170D' : pers ? '#F5F3EE' : '#3D4A1F';
}
darkQuery.addEventListener?.('change', () => applyTheme());
/** ¿Cuánto he ganado? — intereses, saveback y dividendos + revalorización, todo junto */
function earned(period) {
  const to = today();
  let from;
  if (period === 'mes') from = monthStart(currentYM());
  else if (period === 'año') from = `${to.slice(0, 4)}-01-01`;
  else from = earliestDate();
  let yields = 0;
  for (const t of S.txns) {
    if (t.type !== 'ingreso' || t.date < from || t.date > to) continue;
    const c = cat(t.categoryId);
    if (c && c.yield) yields += t.amount;
  }
  let reval = 0;
  const before = dayBefore(from);
  for (const a of S.accounts) if (isInv(a)) {
    reval += gainTo(a, to) - gainTo(a, before);
    // lo que ya había ganado antes de darla de alta solo cuenta en «Desde el inicio»
    if (period !== 'todo' && a.start >= from && a.start <= to) reval -= a.openGain || 0;
  }
  yields = round2(yields); reval = round2(reval);
  return { from, yields, reval, total: round2(yields + reval) };
}
function needsBackup() {
  if (!S.accounts.length && !S.txns.length) return false;
  const now = today();
  if (S.settings.backupSnooze && S.settings.backupSnooze > now) return false;
  const ref = S.settings.lastBackup ? S.settings.lastBackup.slice(0, 10) : S.created;
  return daysBetween(ref, now) >= BACKUP_EVERY_DAYS;
}
const isOtro = (c) => !!c && c.system === 'otro';
const catLabel = (c) => !c ? '' : isOtro(c) ? 'Imprevisto' : c.name;
const otroCat = () => S.categories.find((x) => x.system === 'otro');
const isPot = (c) => !!c && c.kind === 'gasto' && c.group === POT.id;
const potCats = () => S.categories.filter(isPot);
function defaultPotAccount() {
  const used = Object.values(S.settings.pots || {}).map((p) => acc(p.accountId)).find((a) => a && !a.archived);
  return used || activeAccounts().find((a) => a.block === 1 && a.use === 'liquidez') || activeAccounts().find((a) => a.block === 1) || null;
}
/* Bolsas: se suma su parte al marcar el check del Plan (importe al mes, o al año ÷ 12) y se restan los pagos de esa categoría.
   history guarda lo que se sumaba solo hasta la versión 1.12 */
function syncPots() {
  const pots = S.settings.pots || (S.settings.pots = {});
  const cur = currentYM(), ids = new Set();
  let changed = false;
  for (const c of potCats()) {
    ids.add(c.id);
    const amt = budgetMonthly(c);
    let p = pots[c.id];
    if (!p) {
      if (amt <= 0) continue;
      const def = defaultPotAccount();
      p = pots[c.id] = { accountId: def ? def.id : null, start: cur, initial: 0, history: [] };
      changed = true;
    }
    const before = JSON.stringify(p);
    if (p.accountId && !acc(p.accountId)) p.accountId = null;
    if (JSON.stringify(p) !== before) changed = true;
  }
  for (const id of Object.keys(pots)) if (!ids.has(id)) { delete pots[id]; changed = true; }
  if (changed) save();
}
function potInfo(c, d = today()) {
  const p = S.settings.pots && S.settings.pots[c.id];
  if (!p) return null;
  const added = p.history.filter((h) => h.ym <= ymOf(d)).reduce((s, h) => s + h.amount, 0) + S.txns.filter((x) => x.type === 'bolsa' && x.categoryId === c.id && x.date <= d).reduce((s, x) => s + x.amount, 0);
  const spent = S.txns.filter((x) => x.type === 'gasto' && x.categoryId === c.id && x.date >= monthStart(p.start) && x.date <= d).reduce((s, x) => s + x.amount, 0);
  return { cat: c, balance: round2((p.initial || 0) + added - spent), monthly: budgetMonthly(c), account: acc(p.accountId), added: round2(added), spent: round2(spent), pot: p };
}
function potsInfo(d = today()) {
  const list = potCats().map((c) => potInfo(c, d)).filter(Boolean);
  return { list, total: round2(list.reduce((s, x) => s + x.balance, 0)) };
}
/** Lo apartado en bolsas entre dos meses (incluidos) */
function potsSetAside(fromYM, toYM) {
  let s = 0;
  for (const c of potCats()) { const p = S.settings.pots && S.settings.pots[c.id]; if (p) for (const h of p.history) if (h.ym >= fromYM && h.ym <= toYM) s += h.amount; }
  for (const t of S.txns) if (t.type === 'bolsa' && ymOf(t.date) >= fromYM && ymOf(t.date) <= toYM) s += t.amount;
  return round2(s);
}
function potsInAccount(id, d = today()) { return potsInfo(d).list.filter((x) => x.account && x.account.id === id); }
function catUsed(id) { return S.txns.some((t) => t.categoryId === id); }
function accountUsed(id) { return S.txns.some((t) => t.accountId === id || t.toAccountId === id) || S.valuations.some((v) => v.accountId === id); }

/* ════════════════════════════════════════════════════════════
   ICONOS
   ════════════════════════════════════════════════════════════ */
const ICONS = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18"/><path d="M16 15h2"/><path d="M6 6l9-3 1 3"/>',
  plan: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M9 6L4 11l5 5"/><path d="M4 11h10a6 6 0 0 1 6 6v1"/>',
  rewind: '<path d="M4 4v5h5"/><path d="M4.6 9a8.5 8.5 0 1 1-1 5"/><path d="M12 8v4.5l3 2"/>',
  star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M4 4l16 16"/><path d="M9.6 5.8A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.6M6.3 7.5A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.5-1.2"/>',
  pie: '<path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15.5 3.7A9 9 0 0 1 20.3 8.5H15.5z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  chart: '<path d="M4 18l5-6 4 3 7-9"/><path d="M15 6h5v5"/>',
  bars: '<rect x="4" y="11" width="3.5" height="9" rx="1"/><rect x="10.25" y="7" width="3.5" height="13" rx="1"/><rect x="16.5" y="3" width="3.5" height="17" rx="1"/>'
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

/* ════════════════════════════════════════════════════════════
   GRÁFICOS (SVG propio, sin librerías → funciona sin internet)
   ════════════════════════════════════════════════════════════ */
function niceTicks(min, max, count = 4) {
  if (max === min) { max = min + 1; }
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(round2(v));
  return ticks;
}
function compact(n) {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} M€`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace('.', ',').replace(',0', '')} k€`;
  return `${Math.round(n)} €`;
}
let lineSeries = [];
function lineChart(points) {
  lineSeries = points;
  const W = 340, H = 180, L = 46, R = 14, T = 16, B = 26;
  const vals = points.map((p) => p.v);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const X = (i) => L + (points.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (points.length - 1));
  const Y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0 || 1));
  const grid = ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" style="stroke:var(--line)" stroke-width="1"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end" font-size="10" style="fill:var(--ink-3)" class="num">${compact(t)}</text>`).join('');
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
  const area = `${path}L${X(points.length - 1).toFixed(1)},${Y(Math.max(y0, 0))}L${X(0).toFixed(1)},${Y(Math.max(y0, 0))}Z`;
  const step = Math.ceil(points.length / 6);
  const xl = points.map((p, i) => (i % step === 0 || i === points.length - 1) && !(i !== points.length - 1 && points.length - 1 - i < step / 2 && i % step === 0 && i !== 0)
    ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="10" style="fill:var(--ink-3)">${p.label}</text>` : '').join('');
  const last = points[points.length - 1];
  return `<div class="chart" data-chart="line"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución del patrimonio">
    ${grid}
    <path d="${area}" style="fill:var(--olive)" opacity="0.12"/>
    <path d="${path}" fill="none" style="stroke:var(--olive)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${X(points.length - 1)}" cy="${Y(last.v)}" r="4" style="fill:var(--olive);stroke:var(--surface)" stroke-width="2"/>
    ${xl}
    <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" style="stroke:var(--ink-2)" stroke-width="1" opacity="0"/>
    <circle class="cross-dot" r="4" style="fill:var(--olive);stroke:var(--surface)" stroke-width="2" opacity="0"/>
  </svg><div class="tip" hidden></div></div>`;
}
function bindLineChart() {
  const el = $('.chart[data-chart="line"]'); if (!el) return;
  const svg = $('svg', el), tip = $('.tip', el), cross = $('.cross', el), dot = $('.cross-dot', el);
  const W = 340, H = 180, L = 46, R = 14, T = 16, B = 26;
  const vals = lineSeries.map((p) => p.v);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const n = lineSeries.length;
  const X = (i) => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1));
  const Y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0 || 1));
  const show = (clientX) => {
    const r = svg.getBoundingClientRect();
    const x = (clientX - r.left) * (W / r.width);
    let i = n === 1 ? 0 : Math.round((x - L) / ((W - L - R) / (n - 1)));
    i = Math.max(0, Math.min(n - 1, i));
    const p = lineSeries[i];
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('opacity', '0.35');
    dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(p.v)); dot.setAttribute('opacity', '1');
    tip.hidden = false;
    tip.innerHTML = `${money0(p.v)}<small>${esc(p.long)}</small>`;
    const px = X(i) * (r.width / W);
    tip.style.left = `${Math.max(56, Math.min(r.width - 56, px))}px`;
    tip.style.top = `-8px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('opacity', '0'); dot.setAttribute('opacity', '0'); };
  el.addEventListener('pointerdown', (e) => show(e.clientX));
  el.addEventListener('pointermove', (e) => show(e.clientX));
  el.addEventListener('pointerleave', hide);
  el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') setTimeout(hide, 1600); });
}
function blockBar(totals, light = false) {
  const pos = BLOCKS.map((b) => Math.max(0, totals[b.id]));
  const sum = pos.reduce((s, v) => s + v, 0);
  if (sum <= 0) return `<div class="blockbar${light ? ' on-light' : ''}"></div>`;
  return `<div class="blockbar${light ? ' on-light' : ''}" role="img" aria-label="Reparto por pilares">${BLOCKS.map((b, i) => pos[i] > 0 ? `<span style="width:${(pos[i] / sum * 100).toFixed(2)}%;background:${b.hex}"></span>` : '').join('')}</div>`;
}
function blockLegend(totals) {
  const pos = BLOCKS.map((b) => Math.max(0, totals[b.id]));
  const sum = pos.reduce((s, v) => s + v, 0);
  return `<div class="legend">${BLOCKS.map((b, i) => `<div class="legend-item"><i style="background:${b.hex}"></i><div>${b.name}<b class="num">${money0(totals[b.id])}</b><small>${sum > 0 ? pct(pos[i] / sum, 0) : '0 %'}</small></div></div>`).join('')}</div>`;
}
function meter(spent, budget, label, small = false) {
  const has = budget > 0;
  const ratio = has ? spent / budget : (spent > 0 ? 1 : 0);
  const cls = !has ? '' : ratio > 1 ? 'over' : ratio >= 0.85 ? 'warn' : '';
  const foot = !has
    ? (spent > 0 ? '<div class="meter-foot">Sin presupuesto</div>' : '')
    : ratio > 1
      ? `<div class="meter-foot over">↑ Te pasas en ${money(spent - budget)}</div>`
      : `<div class="meter-foot">Quedan ${money(budget - spent)}</div>`;
  return `<div class="meter-top"><b>${esc(label)}</b><span class="vals num">${money(spent)}${has ? ` <span class="muted">de ${money0(budget)}</span>` : ''}</span></div>
    <div class="meter ${cls}" role="img" aria-label="${esc(label)}: ${money(spent)} gastado${has ? ` de ${money(budget)}` : ''}"><span style="width:${Math.min(100, ratio * 100).toFixed(1)}%"></span></div>
    ${small && has && ratio <= 1 ? '' : foot}`;
}

/* ════════════════════════════════════════════════════════════
   PANTALLAS
   ════════════════════════════════════════════════════════════ */
const app = $('#app');

function render() {
  syncVeil();
  if (S.onboarded) syncPots();
  if (duo() && UI.tab === 'cuentas') UI.tab = 'inicio';
  applyTheme();
  if (!S.onboarded) { app.innerHTML = viewWelcome(); bindWelcome(); return; }
  if (UI.locked) { app.innerHTML = viewLock(); bindLock(); return; }
  if (duo() && !S.settings.whoAsked) { app.innerHTML = viewWho(); return; }
  const views = { favs: viewFavs, inicio: duo() ? viewHomeDuo : viewHome, movs: viewMovs, stats: viewStats, cuentas: viewAccounts, plan: viewPlan, ajustes: viewSettings };
  const two = duo(), tabs = two ? [['plan', 'Plan', 'plan'], ['movs', 'Movimientos', 'list'], ['inicio', 'Inicio', 'home'], ['favs', 'Favoritos', 'star'], ['stats', 'Estadísticas', 'pie']]
    : [['inicio', 'Inicio', 'home'], ['plan', 'Plan', 'plan'], ['cuentas', 'Cuentas', 'wallet'], ['movs', 'Movimientos', 'list'], ['stats', 'Estadísticas', 'pie']];
  const main = two ? 'inicio' : 'cuentas', showFab = two || ['inicio', 'movs', 'cuentas', 'stats'].includes(UI.tab);
  const menu = two && UI.tab !== 'movs';   // en Movimientos el botón es un + que apunta; en el resto, tres puntos con opciones
  const fab = showFab ? `<button class="fab" data-act="${menu ? 'add-menu' : 'new-tx'}" aria-label="${menu ? 'Opciones' : 'Añadir movimiento'}"${menu ? ' aria-haspopup="menu" aria-expanded="false"' : ''}>${two ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path/><path/><path/></svg>' : icon('plus')}</button>` : '';
  app.innerHTML = `<div class="app-shell">${moleHTML()}${views[UI.tab]()}</div>
    ${two ? '' : fab}
    <div class="dock${two ? ' dock-two' : ''}">${two ? addMenuHTML() : ''}<nav class="tabbar" aria-label="Secciones"><div class="tabbar-inner" style="grid-template-columns:repeat(${tabs.length},1fr)">
      ${tabs.map(([id, label, ic]) => SOON.has(id) ? `<button class="tab tab-soon" data-act="coming" aria-disabled="true">${icon(ic)}<span>${label}</span></button>` : `<button class="tab${id === main ? ' tab-main' : ''}" data-act="tab" data-tab="${id}" ${UI.tab === id ? 'aria-current="page"' : ''}>${id === main ? `<span class="tab-ico">${icon(ic)}</span>` : icon(ic)}<span>${label}</span></button>`).join('')}
    </div></nav>${two ? fab : ''}</div>`;
  moveFab(); makeCaros(); makeFolds();
  if (UI.tab === 'inicio') bindLineChart();
  if (UI.tab === 'stats') { bindLineChart(); bindEvoChart(); }
  if (UI.tab === 'plan') bindPlan();
  if (UI.tab === 'ajustes') bindSettings();
  offerUpdate();
}
/** Aviso de versión nueva. Sale una vez por sesión y nunca encima de algo que se está haciendo; con «Más tarde» queda la franja de Inicio */
async function offerUpdate() {
  const w = UI.updateReady;
  const busy = () => !S.onboarded || UI.locked || sheetRoot.firstChild || $('.mole-pop, .party, .dock.open') || (document.activeElement && document.activeElement.matches('input, select, textarea'));
  if (!w || UI.updateAsked === w || busy()) return;
  UI.updateAsked = w;
  const news = await new Promise((done) => { const ch = new MessageChannel(); ch.port1.onmessage = (e) => done(Array.isArray(e.data) ? e.data : []); w.postMessage('news', [ch.port2]); setTimeout(() => done([]), 1500); });
  if (UI.updateReady !== w || busy()) { UI.updateAsked = null; return; }
  openSheet(`<div class="sheet-head"><h2>Hay una versión nueva</h2>${closeBtn()}</div>
    ${news.length ? `<ul class="news">${news.slice(0, 4).map((x) => `<li>${esc(String(x))}</li>`).join('')}</ul>` : '<p class="card-note news-note">Trae mejoras en la app.</p>'}
    <p class="card-note news-note">Lo que tenéis apuntado no se toca.</p>
    <div class="btn-row news-row"><button class="btn ghost" data-act="close-sheet">Más tarde</button><button class="btn" data-act="apply-update">Actualizar</button></div>`);
}

function topbar(title, sub = '', right = '') {
  const off = !!S.settings.hide;
  if (duo()) right = `<button class="icon-btn" data-act="hide" aria-pressed="${off}" aria-label="${off ? 'Mostrar saldos' : 'Ocultar saldos'}">${icon(off ? 'eyeoff' : 'eye')}</button>${right}`;
  return `<header class="topbar"><div class="topbar-text"><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${right}</header>`;
}
/** Hasta qué mes se puede avanzar: el actual o el del último movimiento apuntado */
function lastMonth() { return S.txns.reduce((m, t) => (ymOf(t.date) > m ? ymOf(t.date) : m), currentYM()); }
function monthNav() {
  const cur = lastMonth();
  return `<div class="month-nav"><button data-act="month" data-dir="-1" aria-label="Mes anterior">‹</button><span>${cap(monthLabel(UI.month))}</span><button data-act="month" data-dir="1" aria-label="Mes siguiente" ${UI.month >= cur ? 'disabled' : ''}>›</button></div>`;
}

/** Patrimonio a cierre de mes: hasta 12 meses */
function worthPoints() {
  const now = today(), startYM = ymOf(S.accounts.reduce((m, a) => (a.start < m ? a.start : m), now)), pts = [];
  for (let i = 11; i >= 0; i--) {
    const ym = addMonths(currentYM(), -i);
    if (ym < startYM) continue;
    const [y, m] = ym.split('-').map(Number);
    pts.push({ v: netWorth(ym === currentYM() ? now : monthEnd(ym)), label: MONTHS_SHORT[m - 1], long: ym === currentYM() ? 'Hoy' : `Fin de ${MONTHS[m - 1]} ${y}` });
  }
  return pts;
}

/* ── Inicio ─────────────────────────────────────────────── */
function viewHome() {
  const name = S.settings.name ? `Hola, ${esc(S.settings.name)}` : 'Hola';
  if (!S.accounts.length) {
    return `${topbar(name, 'Tu dinero, ordenado', `<button class="icon-btn" data-act="tab" data-tab="ajustes" aria-label="Ajustes" style="width:42px;height:42px">${icon('gear')}</button>`)}<div class="content">
      ${installBanner()}
      <div class="card empty"><h3>Empieza por tus cuentas</h3>
      <p>Añade tus cuentas e inversiones, cada una en su pilar. Con eso ya ves tu patrimonio y puedes empezar a apuntar movimientos.</p>
      <button class="btn" data-act="new-account">Añadir mi primera cuenta</button></div></div>`;
  }
  const now = today();
  const nw = netWorth(now);
  const prevEnd = monthEnd(addMonths(currentYM(), -1));
  const nwPrev = netWorth(prevEnd);
  const opened = openedBetween(monthStart(currentYM()), now);
  const delta = round2(nw - nwPrev - opened);
  const totals = blockTotals(now);
  const ms = monthSummary(UI.month);
  const pt = planTotals();
  const e = earned(UI.earnPeriod);

  const pts = worthPoints();

  // gasto por categoría

  // presupuesto por grupo
  const groupRows = GROUPS.map((g) => {
    const cats = S.categories.filter((c) => c.kind === 'gasto' && c.group === g.id);
    const spent = round2(cats.reduce((s, c) => s + (ms.byCat[c.id] || 0), 0));
    return { g, cats, spent, budget: pt.groups[g.id] };
  });
  const anyBudget = pt.spend > 0;

  const income = Number(S.plan.income) || 0;
  return `${topbar(name, 'Tu dinero, ordenado', `<button class="icon-btn" data-act="tab" data-tab="ajustes" aria-label="Ajustes" style="width:42px;height:42px">${icon('gear')}</button>`)}
  <div class="content">
    ${appBanners()}

    <section class="hero" aria-label="Patrimonio">
      <div class="hero-label">Tu patrimonio hoy</div>
      <div class="hero-value">${money0(nw)}</div>
      <div class="hero-delta ${delta < 0 ? 'neg' : ''}">${delta === 0 ? (opened && !nwPrev ? 'Aquí verás cuánto cambia cada mes' : 'Igual que a final del mes pasado') : `${money0(delta, { sign: true })} este mes`}</div>
      ${blockBar(totals)}
      ${blockLegend(totals)}
    </section>

    ${monthNav()}

    <section class="card" aria-label="Resumen del mes">
      <div class="tiles${ms.pots ? ' tiles-4' : ''}">
        <div class="tile"><div class="tile-label">Ingresos</div><div class="tile-value num">${money0(ms.income)}</div></div>
        <div class="tile"><div class="tile-label">Gastos</div><div class="tile-value num">${money0(ms.spend)}</div></div>
        ${ms.pots ? `<div class="tile"><div class="tile-label">A tus bolsas</div><div class="tile-value num">${money0(ms.pots)}</div></div>` : ''}
        <div class="tile"><div class="tile-label">Ahorro</div><div class="tile-value num ${ms.saved < 0 ? 'neg' : ''}">${money0(ms.saved)}</div></div>
      </div>
      ${ms.pots ? `<p class="card-note" style="margin:10px 0 0">Ahorro = ingresos − gastos − lo apartado en bolsas.${ms.potPaid ? ` Este mes has pagado ${money(ms.potPaid)} desde tus bolsas.` : ''}</p>` : ''}
    </section>

    <section class="card" aria-label="Presupuesto frente a gastado">
      <div class="card-head"><h2 class="card-title">Presupuesto vs. gastado</h2><span class="card-note">${monthLabel(UI.month)}</span></div>
      ${!anyBudget ? `<p class="card-note" style="margin:-4px 0 12px">Aún no tienes presupuesto. Ponlo en <button class="link-btn" data-act="tab" data-tab="plan">Plan</button> para ver cuánto te queda.</p>` : ''}
      ${groupRows.map((r) => `<div class="meter-row">${meter(r.spent, r.budget, r.g.name)}
        ${r.cats.some((c) => ms.byCat[c.id] || c.budget) ? `<button class="link-btn" data-act="toggle-group" data-group="${r.g.id}" style="margin-top:6px">${UI.openGroups[r.g.id] ? 'Ocultar categorías' : 'Ver categorías'}</button>` : ''}
        ${UI.openGroups[r.g.id] ? `<div class="sub-meters">${r.cats.filter((c) => ms.byCat[c.id] || c.budget).map((c) => `<div class="meter-row">${meter(round2(ms.byCat[c.id] || 0), budgetMonthly(c), c.name, true)}</div>`).join('')}</div>` : ''}
      </div>`).join('')}
      ${(() => { const o = otroCat(); const v = o ? round2(ms.byCat[o.id] || 0) : 0; return v > 0 ? `<div class="meter-row"><div class="meter-top"><b>Imprevistos</b><span class="vals num">${money(v)}</span></div><div class="meter-foot">Gastos que no estaban en tu presupuesto</div></div>` : ''; })()}
      <button class="link-btn" data-act="tab" data-tab="stats" style="margin-top:12px">Ver estadísticas completas →</button>
    </section>

    ${(() => { const pi = potsInfo(); if (!pi.list.length) return ''; return `<section class="card" aria-label="Tus bolsas">
      <div class="card-head"><h2 class="card-title">Tus bolsas</h2><button class="link-btn" data-act="tab" data-tab="plan">Ajustar</button></div>
      <div class="earn-value num ${pi.total < 0 ? 'neg' : ''}" style="margin-top:0">${money(pi.total)}</div>
      <div class="card-note" style="margin-bottom:10px">Apartado en tus cuentas para pagos que no son de cada mes</div>
      <div class="pot-list">${pi.list.map(potLine).join('')}</div>
    </section>`; })()}

    <section class="card" aria-label="Cuánto he ganado">
      <div class="card-head"><h2 class="card-title">¿Cuánto he ganado?</h2></div>
      <div class="seg" role="group" aria-label="Periodo">
        ${[['mes', 'Este mes'], ['año', 'Este año'], ['todo', 'Desde el inicio']].map(([k, l]) => `<button data-act="earn" data-p="${k}" aria-pressed="${UI.earnPeriod === k}">${l}</button>`).join('')}
      </div>
      <div class="earn-value num ${e.total < 0 ? 'neg' : ''}">${money(e.total, { sign: true })}</div>
      <div class="card-note">Intereses, saveback y dividendos, más lo que se han revalorizado tus inversiones</div>
      ${income > 0 ? `<div class="earn-facts">
        <div class="earn-fact"><b class="num">${pct(e.total / income)}</b><span>de tu sueldo de un mes</span></div>
        <div class="earn-fact"><b class="num">${(e.total / (income / WORK_DAYS)).toFixed(1).replace('.', ',')}</b><span>días de trabajo</span></div>
      </div>` : `<p class="card-note" style="margin-top:10px">Pon tus ingresos en <button class="link-btn" data-act="tab" data-tab="plan">Plan</button> para verlo en días de trabajo.</p>`}
      <div class="earn-break"><div><span>Intereses, saveback y dividendos</span><b class="num">${money(e.yields)}</b></div><div><span>Revalorización de inversiones</span><b class="num">${money(e.reval, { sign: true })}</b></div></div>
    </section>

    <section class="card" aria-label="Evolución del patrimonio">
      <div class="card-head"><h2 class="card-title">Evolución del patrimonio</h2><span class="card-note">${pts.length > 1 ? `Últimos ${pts.length} meses` : 'Este mes'}</span></div>
      ${pts.length > 1 ? lineChart(pts) : `<p class="card-note">Cuando lleves más de un mes, aquí verás cómo crece. Si quieres verlo ya, añade el saldo que tenías en meses anteriores al crear la cuenta.</p>`}
    </section>
  </div>`;
}

function potLine(x) {
  return `<div class="pot-line"><div><b>${esc(x.cat.name)}</b><small>+${money(x.monthly)} al mes${x.account ? ` · en ${esc(x.account.name)}` : ' · sin cuenta elegida'}</small></div><span class="num ${x.balance < 0 ? 'neg' : ''}">${money(x.balance)}</span></div>`;
}
function installBanner() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone || S.settings.installHintHidden) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (UI.installPrompt) return `<div class="banner"><p><b>Instala la app</b>Así la abres desde la pantalla de inicio y tus datos quedan mejor protegidos.</p><div style="display:flex;flex-direction:column;gap:6px"><button class="btn small" data-act="install">Instalar</button><button class="link-btn" data-act="hide-install">Ahora no</button></div></div>`;
  if (ios) return `<div class="banner"><p><b>Añádela a tu pantalla de inicio</b>Toca Compartir y luego «Añadir a pantalla de inicio». En iPhone, si solo la usas desde Safari, el sistema puede borrar los datos tras unos días sin abrirla.</p><button class="link-btn" data-act="hide-install">Entendido</button></div>`;
  return '';
}

/* ── Movimientos ────────────────────────────────────────── */
function viewMovs() {
  if (personalSpace()) return viewPersonal();
  const list = txIn(UI.month)
    .filter((t) => UI.movFilter === 'todos' || t.type === UI.movFilter || (UI.movFilter === 'traspaso' && t.type === 'bolsa'))
    .filter(isCommon)
    .sort((a, b) => (b.date.localeCompare(a.date)) || ((b.at || 0) - (a.at || 0)));
  const byDay = {};
  for (const t of list) (byDay[t.date] = byDay[t.date] || []).push(t);
  const ms = monthSummary(UI.month);
  return `${topbar('Movimientos', `${money0(ms.income)} de ingresos · ${money0(ms.spend)} de gastos`)}
  <div class="content">
    ${duo() ? spaceSeg() : ''}
    ${monthNav()}
    <div class="chips" role="group" aria-label="Filtrar">
      ${[['todos', 'Todos'], ['gasto', 'Gastos'], ['ingreso', 'Ingresos'], ['traspaso', 'Traspasos']].map(([k, l]) => `<button class="chip" data-act="mov-filter" data-f="${k}" aria-pressed="${UI.movFilter === k}">${l}</button>`).join('')}
    </div>
    ${!S.accounts.length ? `<div class="card empty"><h3>Primero, una cuenta</h3><p>Para apuntar movimientos necesitas al menos una cuenta.</p><button class="btn" data-act="new-account">Añadir cuenta</button></div>`
      : !list.length ? `<div class="card empty"><h3>Nada en ${monthLabel(UI.month)}</h3><p>Toca el botón + para apuntar un gasto, un ingreso o un traspaso.</p></div>`
      : Object.keys(byDay).map((d) => {
        const dayNet = round2(byDay[d].reduce((s, t) => s + (t.type === 'gasto' ? -t.amount : t.type === 'ingreso' ? t.amount : 0), 0));
        return `<div class="day-head"><span>${byDay[d].every((t) => t.approx) ? `${cap(monthLabel(ymOf(d)))}, sin fecha` : dateLabel(d)}</span><span class="num">${dayNet ? money(dayNet, { sign: true }) : ''}</span></div>
          <div class="list">${byDay[d].map(txRow).join('')}</div>`;
      }).join('')}
  </div>`;
}
function txRow(t) {
  const a = acc(t.accountId), to = acc(t.toAccountId), c = cat(t.categoryId);
  let ico, title, sub, amt;
  let tag = '';
  if (t.type === 'gasto') {
    ico = `<span class="ico out">${icon('down')}</span>`; title = c ? c.name : isCommon(t) ? 'Gasto' : (t.note || 'Gasto personal'); amt = `<span class="row-amount num ${t.amount < 0 ? 'pos' : 'neg'}">${money(-t.amount, { sign: true })}</span>`; sub = a ? a.name : '';
    const g = c ? (isOtro(c) ? 'imprevisto' : c.group) : null;
    if (g) tag = `<span class="tag tag-${g}">${{ fijos: 'Fijo', variables: 'Variable', disfrutar: 'Disfrutar', budget: 'Budget', viajes: 'Viajes', imprevisto: 'Imprevisto', bolsas: 'Bolsa' }[g] || ''}</span>`;
    if (isPot(c)) sub += ' · sale de tu bolsa';
  }
  else if (t.type === 'ingreso') { ico = `<span class="ico in">${icon('up')}</span>`; title = c ? c.name : isCommon(t) ? 'Ingreso' : (t.note || 'Dinero que pone'); amt = `<span class="row-amount num ${t.amount < 0 ? 'neg' : 'pos'}">${money(t.amount, { sign: true })}</span>`; sub = a ? a.name : ''; }
  else if (t.type === 'bolsa') { ico = `<span class="ico tr">${icon('wallet')}</span>`; title = c ? c.name : 'Bolsa'; tag = '<span class="tag tag-bolsas">A la bolsa</span>'; amt = `<span class="row-amount num">${money(t.amount)}</span>`; sub = a ? `apartado en ${a.name}` : ''; }
  else if (t.inv) { ico = `<span class="ico tr">${icon('chart')}</span>`; title = 'Inversión'; amt = `<span class="row-amount num">${money(t.amount)}</span>`; sub = `${a ? a.name : '?'} → ${to ? to.name : '?'}`; if (to) tag = `<span class="tag tag-inv">${BLOCKS.find((b) => b.id === to.block).name}</span>`; }
  else { ico = `<span class="ico tr">${icon('swap')}</span>`; title = 'Traspaso'; amt = `<span class="row-amount num">${money(t.amount)}</span>`; sub = `${a ? a.name : '?'} → ${to ? to.name : '?'}`; }
  // un importe negativo cambia el sentido de la flecha, y sin categoría manda lo que se escribió
  if (t.amount < 0) { if (t.type === 'gasto') ico = `<span class="ico in">${icon('up')}</span>`; else if (t.type === 'ingreso') ico = `<span class="ico out">${icon('down')}</span>`; }
  const loose = isCommon(t) && !!t.note && !!c && /^sin clasificar$/i.test(c.name);
  if (loose) title = t.note;
  if (!isCommon(t)) { if (!t.note) title = t.type === 'gasto' ? 'Gasto personal' : 'Dinero que entra'; }
  else if (t.note) sub += loose ? ' · sin clasificar' : ` · ${t.note}`;
  if (t.auto) sub += ' · automático';
  if (t.date > today()) sub += ' · aún no ha llegado';
  return `<button class="list-row" data-act="edit-tx" data-id="${t.id}">${ico}<span class="row-main"><span class="row-title" style="display:block">${esc(title)}${tag}</span><span class="row-sub" style="display:block">${esc(sub)}</span></span>${amt}</button>`;
}

/* ── Estadísticas ───────────────────────────────────────── */
function statsRange() {
  if (UI.statsMode === 'año') {
    const y = UI.statsYear, cy = Number(today().slice(0, 4));
    const e = earliestDate(), ey = Number(e.slice(0, 4)), em = Number(e.slice(5, 7));
    const lastM = y < cy ? 12 : Number(today().slice(5, 7));
    const firstM = ey === y ? em : ey > y ? lastM + 1 : 1;
    const months = Math.max(0, lastM - firstM + 1);
    const label = !months ? `Año ${y}` : firstM > 1 ? `${y}, de ${MONTHS[firstM - 1]} a ${MONTHS[lastM - 1]}` : y < cy ? `Año ${y}` : `${y}, hasta ${MONTHS[lastM - 1]}`;
    return { from: `${y}-01-01`, to: `${y}-12-31`, months, firstM, lastM, label };
  }
  return { from: monthStart(UI.month), to: monthEnd(UI.month), months: 1, label: cap(monthLabel(UI.month)) };
}
function spendByCat(from, to) {
  const out = {}; let total = 0;
  for (const t of S.txns) if (t.type === 'gasto' && isCommon(t) && t.date >= from && t.date <= to && !isPot(cat(t.categoryId))) { out[t.categoryId] = (out[t.categoryId] || 0) + t.amount; total += t.amount; }
  return { byCat: out, total: round2(total) };
}
function bullet(name, spent, budget, scale) {
  const over = budget > 0 && spent > budget;
  const w = scale > 0 ? Math.min(100, spent / scale * 100) : 0;
  const tick = budget > 0 && scale > 0 ? Math.min(100, budget / scale * 100) : null;
  const foot = !budget ? (spent > 0 && !duo() ? '<span class="muted">Sin presupuesto</span>' : '') : over ? `<span class="neg">↑ ${money(spent - budget)} por encima</span>` : `<span class="muted">Quedan ${money(budget - spent)}</span>`;
  return `<div class="bullet"><div class="bullet-top"><span class="b-name">${esc(name)}</span><span class="b-vals num">${money(spent)}${budget ? ` <span class="muted">de ${money0(budget)}</span>` : ''}</span></div>
    <div class="bullet-track" role="img" aria-label="${esc(name)}: ${money(spent)} gastado${budget ? ` de ${money(budget)} previstos` : ''}"><span class="b-bar ${over ? 'over' : ''}" style="width:${w.toFixed(1)}%"></span>${tick != null ? `<i class="b-tick" style="left:${tick.toFixed(1)}%"></i>` : ''}</div>
    ${foot ? `<div class="bullet-foot">${foot}</div>` : ''}</div>`;
}
let evoSeries = [];
function evoChart(points, budget) {
  evoSeries = points;
  const W = 340, H = 170, L = 42, R = 10, T = 16, B = 24;
  const ticks = niceTicks(0, Math.max(budget, ...points.map((p) => p.v), 1));
  const y1 = ticks[ticks.length - 1];
  const Y = (v) => T + (H - T - B) * (1 - v / (y1 || 1));
  const slot = (W - L - R) / points.length, bw = Math.min(24, slot * 0.6);
  const grid = ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" style="stroke:var(--line)"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end" font-size="10" style="fill:var(--ink-3)">${compact(t)}</text>`).join('');
  const bars = points.map((p, i) => {
    const x = L + i * slot + (slot - bw) / 2, y = Y(p.v), h = Y(0) - y, r = Math.min(4, h);
    const path = h > 0 ? `M${x},${Y(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${Y(0)}Z` : '';
    return `<g class="evo-bar" data-i="${i}"><rect x="${L + i * slot}" y="${T}" width="${slot}" height="${H - T - B}" fill="transparent"/>${path ? `<path d="${path}" style="fill:var(${p.sel ? '--olive' : '--olive-2'})" opacity="${p.sel ? 1 : 0.55}"/>` : ''}<text x="${x + bw / 2}" y="${H - 7}" text-anchor="middle" font-size="10" style="fill:var(--ink-3)">${p.label}</text></g>`;
  }).join('');
  const bl = budget > 0 ? `<line x1="${L}" x2="${W - R}" y1="${Y(budget)}" y2="${Y(budget)}" style="stroke:var(--gold-dark)" stroke-width="2"/>` : '';
  return `<div class="chart" data-chart="evo"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gasto de cada mes frente al presupuesto">${grid}${bars}${bl}</svg></div>
    <div class="evo-legend"><span><i class="sw-bar"></i>Gastado</span>${budget > 0 ? `<span><i class="sw-line"></i>Presupuesto actual</span>` : ''}</div>
    <p class="evo-cap" id="evo-cap">${evoCaption(points.findIndex((p) => p.sel) >= 0 ? points.findIndex((p) => p.sel) : points.length - 1, budget)}</p>`;
}
function evoCaption(i, budget) {
  const p = evoSeries[i]; if (!p) return '';
  const d = round2(p.v - budget);
  return `<b>${esc(p.long)}:</b> ${money(p.v)} gastados${budget > 0 ? ` · ${d > 0 ? `<span class="neg">${money(d)} por encima</span>` : `${money(-d)} por debajo`} del presupuesto` : ''}`;
}
function bindEvoChart() {
  const budget = planTotals().spend;
  $$('.evo-bar').forEach((g) => g.addEventListener('click', () => { const cap = $('#evo-cap'); if (cap) cap.innerHTML = evoCaption(Number(g.dataset.i), budget); }));
}
/** Lo que entra, lo que sale y lo que queda en un periodo, solo lo común */
function statsMoney(R) {
  let income = 0, spend = 0, bags = 0;
  for (const t of S.txns) if (isCommon(t) && t.date >= R.from && t.date <= R.to) { if (t.type === 'ingreso') income += t.amount; else if (t.type === 'gasto') { spend += t.amount; if (isPot(cat(t.categoryId))) bags += t.amount; } }
  return { income: round2(income), spend: round2(spend), bags: round2(bags), saved: round2(income - spend) };
}
function viewStats() {
  const R = statsRange();
  const { byCat, total } = spendByCat(R.from, R.to);
  const pt = planTotals();
  const budgetTotal = round2(pt.spend * R.months);
  const o = otroCat();
  const imprev = o ? round2(byCat[o.id] || 0) : 0;
  const isYear = UI.statsMode === 'año';
  const cy = Number(today().slice(0, 4));
  const nav = isYear
    ? `<div class="month-nav"><button data-act="stats-year" data-dir="-1" aria-label="Año anterior">‹</button><span>${UI.statsYear}</span><button data-act="stats-year" data-dir="1" aria-label="Año siguiente" ${UI.statsYear >= cy ? 'disabled' : ''}>›</button></div>`
    : monthNav();
  const modeSeg = `<div class="seg" role="group" aria-label="Periodo" style="align-self:flex-start">
      <button data-act="stats-mode" data-m="mes" aria-pressed="${!isYear}">Mes</button><button data-act="stats-mode" data-m="año" aria-pressed="${isYear}">Año</button>
    </div>`;
  const byGroup = groups().map((g) => {
    const cats = S.categories.filter((x) => x.kind === 'gasto' && x.group === g.id && !(x.system === 'budget' && !byCat[x.id])).map((x) => ({ c: x, spent: round2(byCat[x.id] || 0), budget: round2(budgetMonthly(x) * R.months) })).filter((r) => r.spent || r.budget);
    return { g, cats, spent: round2(cats.reduce((s, r) => s + r.spent, 0)), budget: round2(groupBudget(g.id) * R.months) };
  });
  // evolución
  const pts = [];
  if (isYear) {
    for (let m = Math.min(R.firstM, R.lastM); m <= R.lastM; m++) { const ym = `${UI.statsYear}-${pad(m)}`; pts.push({ v: spendByCat(monthStart(ym), monthEnd(ym)).total, label: MONTHS_SHORT[m - 1].charAt(0).toUpperCase(), long: cap(monthLabel(ym)), sel: false }); }
  } else {
    for (let k = 5; k >= 0; k--) { const ym = addMonths(UI.month, -k); const [, m] = ym.split('-').map(Number); pts.push({ v: spendByCat(monthStart(ym), monthEnd(ym)).total, label: MONTHS_SHORT[m - 1], long: cap(monthLabel(ym)), sel: k === 0 }); }
  }
  const diff = round2(budgetTotal - total);
  const imprevTx = o ? S.txns.filter((t) => t.type === 'gasto' && t.categoryId === o.id && t.date >= R.from && t.date <= R.to).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const sum = duo() ? statsMoney(R) : null, worth = duo() ? worthPoints() : [];
  return `${topbar('Estadísticas', duo() ? 'Solo lo común' : 'En qué se va tu dinero')}
  <div class="content">
    ${modeSeg}
    ${nav}
    ${sum ? `<section class="card" aria-label="Entra, sale y queda"><div class="tiles"><div class="tile"><div class="tile-label">Entra</div><div class="tile-value num">${money0(sum.income)}</div></div><div class="tile"><div class="tile-label">Sale</div><div class="tile-value num">${money0(sum.spend)}</div></div><div class="tile"><div class="tile-label">Queda</div><div class="tile-value num ${sum.saved < 0 ? 'neg' : ''}">${money0(sum.saved)}</div></div></div>${sum.bags ? `<p class="card-note" style="margin:12px 0 0">De lo que sale, ${money(sum.bags)} se han pagado de las bolsas. Abajo van aparte.</p>` : ''}</section>` : ''}
    <section class="card" aria-label="Resumen del gasto">
      <div class="tile-label">${esc(R.label)}</div>
      <div class="earn-value num" style="margin-top:4px">${money(total)}</div>
      <div class="card-note">${budgetTotal > 0 ? `gastados de ${money(budgetTotal)} previstos` : 'gastados'}</div>
      ${budgetTotal > 0 ? `<div class="meter ${total > budgetTotal ? 'over' : total >= budgetTotal * 0.85 ? 'warn' : ''}" style="margin-top:12px"><span style="width:${Math.min(100, total / budgetTotal * 100).toFixed(1)}%"></span></div>
        <p class="meter-foot ${diff < 0 ? 'over' : ''}">${diff < 0 ? `↑ Te has pasado ${money(-diff)} del presupuesto` : `Te quedan ${money(diff)} del presupuesto`}</p>`
        : `<p class="card-note" style="margin-top:10px">Pon tu presupuesto en <button class="link-btn" data-act="tab" data-tab="plan">Plan</button> para compararlo con lo que gastas.</p>`}
      <div class="tiles" style="margin-top:12px;grid-template-columns:1fr 1fr">
        <div class="tile"><div class="tile-label">Dentro del plan</div><div class="tile-value num">${money0(round2(total - imprev))}</div></div>
        <div class="tile"><div class="tile-label">Imprevistos</div><div class="tile-value num ${imprev > 0 ? 'neg' : ''}">${money0(imprev)}</div><div class="tile-label" style="margin-top:2px">${total > 0 ? `${pct(imprev / total, 0)} del gasto` : '—'}</div></div>
      </div>
    </section>

    ${total === 0 && budgetTotal === 0 ? `<div class="card empty"><h3>Aún no hay datos</h3><p>Apunta tus gastos y pon tu presupuesto en Plan para ver aquí en qué se va tu dinero.</p></div>` : ''}

    ${byGroup.filter((r) => r.cats.length).map((r) => {
      const scale = Math.max(...r.cats.map((x) => Math.max(x.spent, x.budget)), 0);
      return `<section class="card" aria-label="${r.g.name}">
        <div class="card-head"><h2 class="card-title">${r.g.name}</h2><span class="card-note num">${money0(r.spent)}${r.budget ? ` de ${money0(r.budget)}` : ''}</span></div>
        ${r.g.id === 'budget' ? `<div class="meter-row">${meter(r.spent, r.budget, 'Todo el budget')}</div>` : '<div class="bullet-legend"><span><i class="sw-bar"></i>Gastado</span><span><i class="sw-tick"></i>Presupuesto</span></div>'}
        ${r.cats.sort((a, b) => b.spent - a.spent || b.budget - a.budget).map((x) => bullet(x.c.name, x.spent, x.budget, scale)).join('')}
      </section>`;
    }).join('')}

    ${imprev > 0 ? `<section class="card" aria-label="Imprevistos">
      <div class="card-head"><h2 class="card-title">Imprevistos</h2><span class="card-note num">${money(imprev)}</span></div>
      <p class="card-note" style="margin:-6px 0 10px">Lo que has apuntado como «Otro»: gastos que no estaban en tu presupuesto.</p>
      <div class="list">${imprevTx.slice(0, 30).map(txRow).join('')}</div>
    </section>` : ''}

    ${(() => {
      const fromYM = isYear ? `${UI.statsYear}-${pad(Math.min(R.firstM || 1, 12))}` : UI.month, toYM = isYear ? `${UI.statsYear}-${pad(R.lastM || 12)}` : UI.month;
      const rows = potCats().map((c) => {
        const p = S.settings.pots && S.settings.pots[c.id];
        const put = round2((p ? p.history.filter((h) => h.ym >= fromYM && h.ym <= toYM).reduce((s2, h) => s2 + h.amount, 0) : 0) + S.txns.filter((t) => t.type === 'bolsa' && t.categoryId === c.id && t.date >= R.from && t.date <= R.to).reduce((s2, t) => s2 + t.amount, 0));
        const paid = round2(S.txns.filter((t) => t.type === 'gasto' && t.categoryId === c.id && t.date >= R.from && t.date <= R.to).reduce((s2, t) => s2 + t.amount, 0));
        const info = potInfo(c);
        return { c, put, paid, info };
      }).filter((r) => r.put || r.paid || r.info);
      if (!rows.length) return '';
      return `<section class="card" aria-label="Bolsas">
        <div class="card-head"><h2 class="card-title">Bolsas</h2><span class="card-note">No cuentan como gasto</span></div>
        <p class="card-note" style="margin:-6px 0 10px">Lo que has apartado y lo que has pagado de cada bolsa en este periodo.</p>
        <div class="pot-list">${rows.map((r) => `<div class="pot-line"><div><b>${esc(r.c.name)}</b><small>Apartado ${money(r.put)} · Pagado ${money(r.paid)}</small></div>${r.info ? `<span class="num ${r.info.balance < 0 ? 'neg' : ''}">${money(r.info.balance)}<small>en la bolsa</small></span>` : ''}</div>`).join('')}</div>
      </section>`;
    })()}

    <section class="card" aria-label="Evolución del gasto">
      <div class="card-head"><h2 class="card-title">Gasto mes a mes</h2><span class="card-note">${isYear ? UI.statsYear : 'Últimos 6 meses'}</span></div>
      ${evoChart(pts, pt.spend)}
    </section>
    ${worth.length > 1 ? `<section class="card" aria-label="Evolución del patrimonio"><div class="card-head"><h2 class="card-title">Vuestro dinero</h2><span class="card-note">Últimos ${worth.length} meses</span></div>${lineChart(worth)}</section>` : ''}
  </div>`;
}

/* ── Cuentas ────────────────────────────────────────────── */
function viewAccounts() {
  const now = today();
  const totals = blockTotals(now);
  const active = activeAccounts(), archived = S.accounts.filter((a) => a.archived);
  const head = (b) => `<div class="block-head"><span class="bh-name"><span class="dot" style="background:${b.hex}"></span>${b.id} · ${b.name}</span><span class="bh-total num">${money0(totals[b.id])}</span></div><p class="block-desc">${b.desc}</p>`;
  const addBtn = (b) => `<button class="add-in-block" data-act="new-account" data-block="${b.id}"${b.id > 1 ? ' data-kind="inversion"' : ''}>${icon('plus')}<span>${b.id === 1 ? 'Añadir cuenta o inversión líquida' : `Añadir inversión en ${b.name}`}</span></button>`;
  const emptyNote = '<p class="block-empty">Nada en este pilar todavía.</p>';
  let blocksHTML = '';
  if (S.accounts.length) {
    const b1 = BLOCKS[0];
    const cuentas = active.filter((a) => a.block === 1);
    blocksHTML += head(b1);
    if (!cuentas.length) blocksHTML += emptyNote;
    for (const u of CUENTA_USES) {
      const list = cuentas.filter((a) => (a.use || 'liquidez') === u.id);
      if (!list.length) continue;
      const sub = round2(list.reduce((s, a) => s + (value(a, now) ?? 0), 0));
      blocksHTML += `<div class="sub-head"><span>${u.name}</span><span class="num">${money0(sub)}</span></div><div class="list">${list.map(accountRow).join('')}</div>`;
    }
    const pi = potsInfo(now);
    if (pi.list.length) {
      const b1total = round2(cuentas.reduce((s2, a) => s2 + (value(a, now) ?? 0), 0));
      blocksHTML += `<div class="pot-summary"><div class="pot-summary-top"><span>De tu dinero del pilar 1, apartado en bolsas</span><b class="num ${pi.total < 0 ? 'neg' : ''}">${money0(pi.total)}</b></div>
        <div class="pot-chips">${pi.list.map((x) => `<span class="${x.balance < 0 ? 'neg' : ''}">${esc(x.cat.name)} ${money0(x.balance)}</span>`).join('')}</div>
        <div class="pot-summary-foot">Libre, sin contar bolsas: <b class="num">${money0(round2(b1total - pi.total))}</b></div></div>`;
    }
    blocksHTML += addBtn(b1);
    for (const b of BLOCKS.slice(1)) {
      const list = active.filter((a) => a.kind === 'inversion' && a.block === b.id);
      blocksHTML += head(b) + (list.length ? `<div class="list">${list.map(accountRow).join('')}</div>` : emptyNote) + addBtn(b);
    }
  }
  return `${topbar('Cuentas', `${money0(netWorth(now))} en total`, `<button class="btn small" data-act="new-account">Añadir</button>`)}
  <div class="content">
    ${!S.accounts.length ? `<div class="card empty"><h3>Tus cuentas, por pilares</h3><p>En el pilar 1, tu dinero disponible: cuentas y productos 100 % líquidos. En los pilares 2 y 3, tus inversiones.</p><button class="btn" data-act="new-account">Añadir cuenta o inversión</button></div>` : ''}
    ${S.accounts.length ? `<section class="card">${blockBar(totals, true)}${blockLegend(totals)}</section>` : ''}
    ${blocksHTML}
    ${archived.length ? `<div class="block-head"><span class="bh-name muted">Cerradas</span></div><div class="list">${archived.map(accountRow).join('')}</div>` : ''}
  </div>`;
}
const whenText = (d) => { const [y, m] = d.split('-').map(Number); return `${MONTHS[m - 1]} de ${y}`; };
function pendingHTML() {
  const total = round2(S.pending.reduce((s, x) => s + x.amount, 0));
  return `<section class="card" aria-label="Por cobrar" data-solo>
    <div class="card-head"><h2 class="card-title">Por cobrar</h2><button class="link-btn" data-act="pend-new">+ Añadir</button></div>
    <p class="card-note" style="margin:-6px 0 8px">No cuenta en vuestro dinero hasta que llegue.</p>
    ${S.pending.length ? `<div class="pot-list">${S.pending.map((x) => `<button class="pot-line pot-btn" data-act="pend-edit" data-id="${x.id}"><div><b>${esc(x.name)}</b><small>${esc([x.when, duo() && person(x.who) ? ownerName(x.who) : ''].filter(Boolean).join(' · ') || 'sin fecha')}</small></div><span class="num ${x.amount < 0 ? 'neg' : ''}">${money(x.amount)}</span></button>`).join('')}</div>
    <div class="plat-lines num"><div><span>Total pendiente</span><b>${money(total)}</b></div></div>` : '<p class="card-note" style="margin:0">Nada pendiente.</p>'}
  </section>`;
}
const accOptions = (list, val, none) => `${none ? `<option value="">${none}</option>` : ''}${list.map((a) => `<option value="${a.id}" ${a.id === val ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}`;
function smallForm({ title, body, existing, read, apply, remove, extra = '', submit = 'Guardar', quiet = false, then = null, fav = '' }) {
  openSheet(`<div class="sheet-head"><h2>${title}</h2>${fav ? favBtn(fav) : ''}${closeBtn()}</div><form class="form" id="small-form" novalidate>${body}
    <p class="form-error" id="s-err" hidden></p><button class="btn block" type="submit">${submit}</button>${extra}${existing ? '<button class="btn danger block" type="button" data-del>Eliminar</button>' : ''}</form>`, (root) => {
    const done = (msg) => { save(); closeSheet(); const y = window.scrollY; render(); window.scrollTo(0, y); if (!quiet) toast(msg); };
    $('#small-form', root).addEventListener('submit', (e) => {
      e.preventDefault(); const r = read(root);
      if (typeof r === 'string') { const el = $('#s-err', root); el.textContent = r; el.hidden = false; return; }
      apply(r); done('Guardado'); if (then) then();
    });
    $('[data-del]', root)?.addEventListener('click', () => { remove(); done('Eliminado'); });
  });
}
function openGoalForm(g = null) {
  const x = g || { name: '', saved: '', target: '', date: '', accountId: null };
  smallForm({ title: g ? 'Editar bolsa' : 'Nueva bolsa', existing: g, fav: g ? `goal:${g.id}` : '', body: `
    <div class="field"><label for="g-name">Para qué es</label><input id="g-name" class="input" value="${esc(x.name)}" placeholder="Por ejemplo, un viaje" maxlength="40"></div>
    <div class="two"><div class="field"><label for="g-saved">Ya apartado</label><input id="g-saved" class="input num" inputmode="decimal" value="${numInput(x.saved)}" placeholder="0,00"></div>
    <div class="field"><label for="g-target">Meta</label><input id="g-target" class="input num" inputmode="decimal" value="${numInput(x.target)}" placeholder="Opcional"></div></div>
    <div class="two"><div class="field"><label for="g-acc">Está en</label><select id="g-acc" class="input">${accOptions(activeAccounts().filter((a) => a.block === 1), x.accountId, 'Sin elegir')}</select></div>
    <div class="field"><label for="g-date">Para cuándo</label><input id="g-date" type="month" class="input" value="${x.date || ''}"></div></div>
    <p class="hint" style="margin:0;font-size:12px;color:var(--ink-3)">El dinero no se mueve de cuenta: queda apuntado que ya tiene destino.</p>`,
    read: (r) => { const name = $('#g-name', r).value.trim(), saved = parseAmount($('#g-saved', r).value || '0'), target = parseAmount($('#g-target', r).value || '0'), date = $('#g-date', r).value;
      if (!name) return 'Ponle un nombre.'; if (!isFinite(saved) || saved < 0 || !isFinite(target) || target < 0) return 'Revisa los importes.';
      return { name, saved, target, date: /^\d{4}-\d{2}$/.test(date) ? date : '', accountId: $('#g-acc', r).value || null }; },
    apply: (r) => { if (g) Object.assign(g, r); else S.goals.push({ id: uid(), ...r }); },
    remove: () => { S.goals = S.goals.filter((y) => y.id !== g.id); } });
}
function openPendingForm(x0 = null) {
  const x = x0 || { name: '', amount: '', when: '', who: '' };
  smallForm({ title: x0 ? 'Editar pendiente' : 'Nuevo pendiente de cobrar', existing: x0, body: `
    <div class="field"><label for="n-name">Qué es</label><input id="n-name" class="input" value="${esc(x.name)}" maxlength="60"></div>
    <div class="two"><div class="field"><label for="n-amount">Importe</label><input id="n-amount" class="input num" value="${numInput(x.amount)}" placeholder="0,00"></div>
    <div class="field"><label for="n-when">Cuándo</label><input id="n-when" class="input" value="${esc(x.when)}" placeholder="Opcional" maxlength="30"></div></div>
    <div class="field"><label for="n-who">De quién</label><select id="n-who" class="input"><option value="">Común</option>${S.people.map((p) => `<option value="${p.id}" ${p.id === x.who ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>`,
    extra: x0 && x0.amount > 0 ? '<button class="btn gold block" type="button" data-act="pend-paid" data-id="' + x0.id + '">Ya lo he cobrado</button>' : '',
    read: (r) => { const name = $('#n-name', r).value.trim(), amount = parseAmount($('#n-amount', r).value); if (!name) return 'Ponle un nombre.'; if (!isFinite(amount) || !amount) return 'Escribe el importe.'; return { name, amount, when: $('#n-when', r).value.trim(), who: $('#n-who', r).value }; },
    apply: (r) => { if (x0) Object.assign(x0, r); else S.pending.push({ id: uid(), ...r }); },
    remove: () => { S.pending = S.pending.filter((y) => y.id !== x0.id); } });
}
function splitHTML() {
  const rows = splitRows(), done = rows.filter((r) => splitTx(r)).length;
  return `<section class="card" aria-label="Inversión">
    <div class="card-head"><h2 class="card-title">Inversión</h2><button class="link-btn" data-act="split-new">+ Añadir</button></div>
    <p class="card-note" style="margin:-6px 0 8px">Lo que pasáis cada mes para invertir.</p>
    ${rows.length ? `<div class="pot-list">${rows.map((r) => { const tx = splitTx(r); return `<div class="pot-line split-line"><button class="tick" data-act="split-toggle" data-id="${r.id}" aria-pressed="${!!tx}" aria-label="Marcar ${esc(acc(r.toId).name)}">${tx ? '✓' : ''}</button><button class="split-main" data-act="split-edit" data-id="${r.id}"><b>${esc(acc(r.toId).name)}</b><small>desde ${esc(acc(r.fromId).name)}${r.note ? ` · ${esc(r.note)}` : ''}</small></button><span class="num">${money0(tx ? tx.amount : r.amount)}</span></div>`; }).join('')}</div>
    <div class="plat-lines num"><div><span>${done} de ${rows.length} hechos</span><b>${money(round2(rows.reduce((s, r) => s + r.amount, 0)))}</b></div></div>` : '<p class="card-note" style="margin:0">Añadid cuánto invertís cada mes y dónde.</p>'}
  </section>`;
}
function openSplitForm(r0 = null) {
  const list = activeAccounts(), cu = list.filter((a) => a.kind === 'cuenta');
  if (list.length < 2 || !cu.length) { toast('Hacen falta al menos dos cuentas'); return; }
  const x = r0 || { fromId: cu[0].id, toId: null, amount: '', note: '' };
  smallForm({ title: r0 ? 'Editar inversión del mes' : 'Nueva inversión de cada mes', existing: r0, body: `
    <div class="field"><label for="s-from">Desde</label><select id="s-from" class="input">${accOptions(cu, x.fromId)}</select></div>
    <div class="field"><label for="s-to">Hacia</label><select id="s-to" class="input">${accOptions(list, x.toId, 'Elige')}</select></div>
    <div class="two"><div class="field"><label for="s-amount">Cada mes</label><input id="s-amount" class="input num" inputmode="decimal" value="${numInput(x.amount)}" placeholder="0,00"></div>
    <div class="field"><label for="s-note">Para qué</label><input id="s-note" class="input" value="${esc(x.note)}" placeholder="Opcional" maxlength="40"></div></div>`,
    read: (r) => { const o = { fromId: $('#s-from', r).value, toId: $('#s-to', r).value, amount: parseAmount($('#s-amount', r).value), note: $('#s-note', r).value.trim() }; if (!o.toId || o.toId === o.fromId) return 'Elige dos cuentas distintas.'; if (!(o.amount > 0)) return 'Escribe un importe mayor que cero.'; return o; },
    apply: (r) => { if (r0) Object.assign(r0, r); else S.split.push({ id: uid(), ...r }); },
    remove: () => { S.split = S.split.filter((y) => y.id !== r0.id); } });
}
function toggleSplit(r) {
  const tx = splitTx(r);
  let rec = null;
  if (tx) { S.txns = S.txns.filter((t) => t !== tx); }
  else { const to = acc(r.toId); rec = { id: uid(), type: 'traspaso', amount: r.amount, date: today(), accountId: r.fromId, toAccountId: r.toId, categoryId: null, note: r.note || 'Inversión del mes', at: Date.now(), planId: r.id }; if (isInv(to)) rec.inv = true; S.txns.push(rec); }
  afterCheck(tx ? 'Desmarcado. Quitado de Movimientos' : 'Hecho. Apuntado en Movimientos', rec);
}
function accountRow(a) {
  const now = today();
  const v = value(a, now) ?? a.initial;
  let right = `<span class="row-amount num">${money(v)}</span>`;
  let sub = a.kind === 'cuenta' ? useOf(a).name : a.block === 1 ? `${a.type} · ${useOf(a).name}` : a.type;
  if (duo() && a.owner && person(a.owner)) sub += ` · de ${ownerName(a.owner)}`;
  const inPots = potsInAccount(a.id, now);
  if (inPots.length) sub += ` · ${money0(round2(inPots.reduce((s2, x) => s2 + x.balance, 0)))} en bolsas`;
  if (isRenta(a)) {
    const info = rentasInfo(a, now);
    sub = `${a.type} · ${pct(a.rentas.rate, 2)} · ${info.matured ? 'vencida' : `vence ${shortDate(a.rentas.end)}`}`;
    right = `<span class="row-amount num">${money0(v)}<small class="pos">${money0(info.generated, { sign: true })} generado</small></span>`;
  } else if (isInv(a)) {
    const g = gainTo(a, now), inv = book(a, now) ?? a.initial;
    const valued = S.valuations.some((x) => x.accountId === a.id);
    right = `<span class="row-amount num">${money0(v)}<small class="${!valued ? 'muted' : g < 0 ? 'neg' : g > 0 ? 'pos' : 'muted'}">${valued ? `${money0(g, { sign: true })}${inv > 0 ? ` · ${pct(g / inv)}` : ''}` : 'Valor sin actualizar'}</small></span>`;
  }
  return `<button class="list-row" data-act="account" data-id="${a.id}"><span class="ico">${icon(isInv(a) ? 'chart' : 'wallet')}</span><span class="row-main"><span class="row-title" style="display:block">${esc(a.name)}</span><span class="row-sub" style="display:block">${esc(sub)}${a.archived ? ' · cerrada' : ''}</span></span>${right}</button>`;
}

/* ── Plan ───────────────────────────────────────────────── */
function viewPlan() {
  if (duo()) return viewPlanDuo();
  const cm = contributedIn(currentYM());
  return `${topbar('Plan', 'Tu presupuesto de cada mes')}
  <div class="content">
    <p class="card-note plan-note">Marca cada cosa cuando la hagas y se apuntará sola en Movimientos. Al apuntar la nómina del mes, los checks se desmarcan para empezar de nuevo.</p>
    <section class="card">
      <div class="field"><label for="plan-income">Ingresos netos al mes</label>
        <div class="plan-input"><input id="plan-income" class="input num" inputmode="decimal" data-plan="income" value="${numInput(S.plan.income)}" placeholder="0,00" style="text-align:left;font-size:18px;font-weight:700"></div>
        <p class="hint">Lo que te entra limpio en la cuenta. Si cobras pagas extra, suma todo el año y divídelo entre 12.</p></div>
    </section>

    ${GROUPS.map((g) => `<section class="card">
      <div class="card-head"><h2 class="card-title">${g.name}</h2><span class="card-note num" data-bind="group-${g.id}">${money(groupBudget(g.id))} al mes</span></div>
      ${S.categories.filter((c) => c.kind === 'gasto' && c.group === g.id).map(planRow).join('')}
      <button class="link-btn" data-act="new-cat" data-group="${g.id}" style="margin-top:10px">+ Añadir categoría</button>
    </section>`).join('')}

    <section class="card" id="pots-card">
      <div class="card-head"><h2 class="card-title">${POT.name}</h2><span class="card-note num" data-bind="group-${POT.id}">${money(groupBudget(POT.id))} al mes</span></div>
      <p class="card-note" style="margin:-6px 0 6px">No son gastos del mes. Al marcar el check se aparta su parte en la cuenta que elijas y, el mes que pagas, se resta de su bolsa. Elige <b>Al mes</b> o <b>Al año</b>: si pones lo que pagas al año, la app lo reparte en 12 meses.</p>
      ${potCats().map((c) => `${planRow(c)}<div class="pot-meta" data-bind="pot-${c.id}">${potMetaHTML(c)}</div>`).join('')}
      <button class="link-btn" data-act="new-cat" data-group="${POT.id}" style="margin-top:10px">+ Añadir bolsa</button>
    </section>

    <section class="card">
      <div class="card-head"><h2 class="card-title">Aportaciones al mes</h2><span class="card-note">Lo que quieres apartar en cada pilar</span></div>
      ${BLOCKS.map((b) => `<div class="plan-row">
        <span data-bind="tick-contrib-${b.id}">${tickHTML('contrib', b.id, b.name)}</span>
        <div class="name"><span class="dot" style="background:${b.hex};display:inline-block;margin-right:6px"></span>${b.name}<small class="num">${cm[b.id] < 0 ? `Este mes has sacado ${money(-cm[b.id])}` : `Este mes llevas ${money(cm[b.id])}`}</small></div>
        <div class="plan-input"><input class="num" inputmode="decimal" data-contrib="${b.id}" value="${numInput(S.plan.contrib[b.id])}" placeholder="0" aria-label="Aportación a ${b.name}"></div>
      </div>`).join('')}
      <p class="card-note" style="margin:8px 0 0">Las aportaciones se apuntan como traspasos: de tu liquidez general al colchón, a tus objetivos o a una inversión. Si sacas dinero, se resta.</p>
    </section>

    <section class="card" id="plan-summary">${planSummaryHTML()}</section>
    <section class="card" id="cushion">${cushionHTML()}</section>
  </div>`;
}
/** Entre dos: la nómina de cada uno y lo demás que entra. El plan usa la suma */
function planIncomes() {
  const o = S.plan.incomes || (S.plan.incomes = {});
  if (!Object.keys(o).length && S.plan.income) o.otros = S.plan.income;
  return o;
}
function planIncomesHTML() {
  const o = planIncomes();
  const where = (k) => { const a = acc((S.plan.incomeAcc || {})[k]); return `<button class="link-btn plan-acc" data-act="income-acc" data-k="${k}">${a ? `entra en ${esc(a.name)}` : 'Elegir cuenta'}</button>`; };
  const row = (k, label) => `<div class="plan-row"><span data-bind="inc-tick-${k}">${incomeTickHTML(k)}</span><div class="name"><label for="inc-${k}">${label}</label>${where(k)}</div><div class="plan-input"><input id="inc-${k}" class="num" inputmode="decimal" data-income="${k}" value="${numInput(o[k] || 0)}" placeholder="0"></div></div>`;
  return `<div class="card-head"><h2 class="card-title">Ingresos netos al mes</h2></div>
      ${S.people.map((p) => row(p.id, `Nómina de ${esc(p.name)}`)).join('')}${row('otros', 'Alquiler y otros ingresos')}
      <div class="plat-lines num"><div><span>Entre los dos</span><b data-bind="income-total">${money(S.plan.income)}</b></div></div>`;
}
function planRow(c) {
  if (!isPot(c)) return `<div class="plan-row">
        <span data-bind="tick-${c.id}">${tickHTML('cat', c.id, c.name)}</span>
        <div class="name">${duo() && c.system !== 'budget' ? `<button class="name-btn" data-act="edit-cat" data-id="${c.id}">${esc(c.name)}</button>` : esc(c.name)}<span data-bind="pay-${c.id}">${planAccHTML(c)}</span></div>
        <div class="plan-input"><input class="num" inputmode="decimal" data-cat="${c.id}" value="${numInput(c.budget)}" placeholder="0" aria-label="Importe al mes de ${esc(c.name)}"></div>
      </div>`;
  return `<div class="plan-row">
        <span data-bind="tick-${c.id}">${tickHTML('cat', c.id, c.name)}</span>
        <div class="name">${esc(c.name)}
          <div class="freq-seg" role="group" aria-label="Importe de ${esc(c.name)}"><button data-act="freq-set" data-id="${c.id}" data-f="mes" aria-pressed="${c.freq !== 'año'}">Al mes</button><button data-act="freq-set" data-id="${c.id}" data-f="año" aria-pressed="${c.freq === 'año'}">Al año</button></div>
          ${c.freq === 'año' ? `<small class="num" data-bind="mon-${c.id}">${money(budgetMonthly(c))} al mes</small>` : ''}</div>
        <div class="plan-input"><input class="num" inputmode="decimal" data-cat="${c.id}" value="${numInput(c.budget)}" placeholder="0" aria-label="Importe de ${esc(c.name)}"></div>
      </div>`;
}
function potMetaHTML(c) {
  const x = potInfo(c);
  if (!x) return `<span class="muted">Pon cuánto quieres apartar y márcala cada mes.</span>`;
  return `<span>Llevas <b class="num ${x.balance < 0 ? 'neg' : ''}">${money(x.balance)}</b>${x.account ? ` · en ${esc(x.account.name)}` : ' · <span class="neg">elige la cuenta</span>'}</span><button class="link-btn" data-act="pot-edit" data-id="${c.id}">Ajustar</button>`;
}
function openPotForm(c) {
  syncPots();
  const p = S.settings.pots[c.id]; if (!p) return;
  const b1 = activeAccounts().filter((a) => a.block === 1);
  openSheet(`<div class="sheet-head"><h2>Bolsa de ${esc(c.name)}</h2>${favBtn(`pot:${c.id}`)}${closeBtn()}</div>
    <form class="form" id="pot-form" novalidate>
      <div class="field"><label for="p-acc">La guardas en</label>${b1.length ? `<select id="p-acc" class="input"><option value="">Elige una cuenta</option>${b1.map((a) => `<option value="${a.id}" ${a.id === p.accountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : `<p class="hint">Añade antes una cuenta en el pilar 1.</p>`}
        <p class="hint">Tu cuenta de gastos o la del colchón, como prefieras. El dinero no se mueve: la app marca que esa parte ya tiene destino.</p></div>
      <div class="field"><label for="p-init">Ya tenías apartado</label><input id="p-init" class="input num" inputmode="decimal" value="${numInput(p.initial || 0)}" placeholder="0">
        <p class="hint">Lo que ya tenías guardado para esto antes de empezar con la app.</p></div>
      <button class="btn block" type="submit">Guardar</button>
    </form>`, (root) => {
    $('#pot-form', root).addEventListener('submit', (e) => {
      e.preventDefault();
      const sel = $('#p-acc', root); if (sel) p.accountId = sel.value || null;
      const v = parseAmount($('#p-init', root).value); p.initial = isFinite(v) ? v : 0;
      save(); closeSheet(); const y = window.scrollY; render(); window.scrollTo(0, y); toast('Bolsa guardada');
    });
  });
}
function planSummaryHTML() {
  const pt = planTotals();
  return `<div class="card-head"><h2 class="card-title">Resumen del mes</h2></div>
    <div class="summary-rows num">
      <div><span>Ingresos</span><b>${money(pt.income)}</b></div>
      ${groups().map((g) => `<div><span class="muted">${g.id === 'viajes' ? 'Traspaso a viajes' : g.name}</span><span>−${money(pt.groups[g.id]).replace('−', '')}</span></div>`).join('')}
      <div><span class="muted">Bolsas</span><span>−${money(pt.pots).replace('−', '')}</span></div>
      <div><span class="muted">${duo() ? 'Inversión' : 'Aportaciones'}</span><span>−${money(pt.contrib).replace('−', '')}</span></div>
      <div class="total"><span>Margen sin asignar</span><b class="${pt.margin < 0 ? 'neg' : ''}">${money(pt.margin)}</b></div>
    </div>
    ${pt.income > 0 && pt.margin < 0 ? `<p class="form-error" style="margin-top:10px">Tu plan gasta y aporta más de lo que ingresas. Ajusta alguna partida.</p>` : ''}
    ${pt.income > 0 && pt.margin > 0 ? `<p class="card-note" style="margin-top:10px">${duo() ? `Os quedan ${money(pt.margin)} sin destino. Ponedlos en una bolsa o a invertir.` : `Tienes ${money(pt.margin)} sin destino. Asígnalos a un pilar para que no se queden sin función.`}</p>` : ''}`;
}
function cushionHTML() {
  if (duo()) return duoCushionHTML();
  const pt = planTotals();
  const months = S.settings.cushionMonths || 6;
  const target = round2(pt.spend * months);
  const have = round2(S.accounts.filter((a) => a.block === 1 && a.use === 'colchon').reduce((s, a) => s + (value(a, today()) || 0), 0));
  const covered = pt.spend > 0 ? have / pt.spend : 0;
  const ratio = target > 0 ? have / target : 0;
  return `<div class="card-head"><h2 class="card-title">Colchón de seguridad</h2>
      <select class="input" data-cushion style="width:auto;padding:6px 30px 6px 10px;font-size:13px;font-weight:700" aria-label="Meses de colchón">
        ${[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => `<option value="${m}" ${m === months ? 'selected' : ''}>${m} meses</option>`).join('')}
      </select></div>
    ${pt.spend > 0 && !S.accounts.some((a) => a.block === 1 && a.use === 'colchon') ? `<p class="card-note">Necesitas ${money0(target)}. Marca como «Colchón de emergencia» la cuenta o el fondo que uses para imprevistos y aquí verás cuánto llevas.</p>` : pt.spend > 0 ? `<div class="meter-top"><b>Tienes en tu colchón</b><span class="vals num">${money0(have)} <span class="muted">de ${money0(target)}</span></span></div>
      <div class="meter ${ratio >= 1 ? '' : ratio >= 0.5 ? 'warn' : 'over'}"><span style="width:${Math.min(100, ratio * 100).toFixed(1)}%"></span></div>
      <p class="meter-foot ${ratio < 1 ? '' : ''}">${ratio >= 1 ? `Completo. Te cubre ${covered.toFixed(1).replace('.', ',')} meses de gastos.` : `Te cubre ${covered.toFixed(1).replace('.', ',')} meses de gastos. Te faltan ${money0(target - have)}.`}</p>`
      : `<p class="card-note">Pon tu presupuesto de gastos y aquí verás cuánto necesitas para estar tranquilo: tus gastos de un mes por ${months}.</p>`}`;
}

/* ── Ajustes ────────────────────────────────────────────── */
function viewSettings() {
  const last = S.settings.lastBackup;
  return `${topbar('Ajustes', '', `<button class="btn ghost small" data-act="tab" data-tab="inicio">Volver</button>`)}
  <div class="content">
    <section class="card form">
      <div class="field"><label for="set-name">Tu nombre</label><input id="set-name" class="input" data-setting="name" value="${esc(S.settings.name)}" placeholder="Cómo quieres que te salude" autocomplete="given-name"></div>
    </section>

    ${designSettingsHTML()}

    <div class="eyebrow">Cuentas entre dos</div>
    <section class="card form">
      <p class="card-note" style="margin:0">${duo() ? 'Lo común lo veis los dos. Lo personal va aparte y cada uno ve solo lo suyo.' : 'Si lleváis las cuentas en pareja, pon los dos nombres. Podrás separar lo común de lo personal.'}</p>
      <div class="two"><div class="field"><label for="duo-1">Persona 1</label><input id="duo-1" class="input" value="${esc((S.people[0] || {}).name || S.settings.name)}" maxlength="20"></div>
      <div class="field"><label for="duo-2">Persona 2</label><input id="duo-2" class="input" value="${esc((S.people[1] || {}).name || '')}" maxlength="20"></div></div>
      <button class="btn ghost small" data-act="duo-save">${duo() ? 'Guardar nombres' : 'Activar'}</button>
    </section>

    <div class="eyebrow">Categorías</div>
    ${groups().map((g) => `<div class="list">${S.categories.filter((c) => c.kind === 'gasto' && c.group === g.id).map((c) => catRow(c, g.name)).join('')}</div>`).join('')}
    ${potCats().length ? `<div class="list">${potCats().map((c) => catRow(c, 'Bolsa · se aparta cada mes')).join('')}</div>` : ''}
    <div class="list"><div class="list-row"><span class="row-main"><span class="row-title" style="display:block">Otro</span><span class="row-sub" style="display:block">Para lo que no estaba previsto. En los resúmenes sale como «Imprevisto»</span></span></div></div>
    <div class="list">${S.categories.filter((c) => c.kind === 'ingreso').map((c) => catRow(c, c.yield ? 'Ingreso · cuenta como ganancia' : 'Ingreso')).join('')}</div>
    <div class="btn-row"><button class="btn ghost small" data-act="new-cat" data-group="variables">+ Categoría de gasto</button><button class="btn ghost small" data-act="new-cat" data-kind="ingreso">+ Categoría de ingreso</button></div>

    <div class="eyebrow">Seguridad</div>
    <section class="card">
      <div class="switch-row"><div><b style="font-size:14px">Bloquear con PIN</b><div class="card-note">Pide un PIN de 4 cifras al abrir la app</div></div>
        <label class="switch"><input type="checkbox" data-act="pin-toggle" ${S.settings.pinHash ? 'checked' : ''} aria-label="Bloquear con PIN"><span></span></label></div>
      ${S.settings.pinHash ? `<button class="link-btn" data-act="pin-change" style="margin-top:12px">Cambiar PIN</button>` : ''}
    </section>

    <div class="eyebrow">Copia de seguridad</div>
    <section class="card form">
      <p class="card-note" style="margin:0">Tus datos solo están en este dispositivo. Guarda una copia cada mes (en tus archivos, tu correo o la nube) y úsala para pasarlos a otro móvil u ordenador.</p>
      <p style="margin:0;font-size:13px;font-weight:600">${last ? `Última copia: ${shortDate(last.slice(0, 10))}` : 'Todavía no has hecho ninguna copia'}</p>
      <div class="btn-row"><button class="btn" data-act="export">Hacer copia</button><button class="btn ghost" data-act="import">Recuperar copia</button></div>
    </section>

    <div class="eyebrow">Datos</div>
    <section class="card form">
      <p class="card-note" style="margin:0">Borra todas tus cuentas, movimientos y ajustes de este dispositivo. No se puede deshacer.</p>
      <button class="btn danger" data-act="wipe">Borrar todos los datos</button>
    </section>

    <div class="about"><b>Mis Finanzas</b>Jorge Hernán-Gómez Rodríguez · Consultor Financiero Independiente<br>Versión 1.17.2</div>
  </div>
  <input type="file" id="import-file" accept=".json,application/json" hidden>`;
}
function catRow(c, sub) {
  return `<button class="list-row" data-act="edit-cat" data-id="${c.id}"><span class="row-main"><span class="row-title" style="display:block">${esc(c.name)}</span><span class="row-sub" style="display:block">${esc(sub)}</span></span><span class="muted" aria-hidden="true">›</span></button>`;
}

/* ════════════════════════════════════════════════════════════
   PANTALLAS ENTRE DOS
   ════════════════════════════════════════════════════════════ */
/* Secciones: en lista se pliegan (y se recuerda cómo las dejaste); en carrusel se pasan con el dedo */
const layoutMode = () => S.settings.layout || (duo() ? 'carrusel' : 'lista');
const sectionsOf = (root) => Array.from(root.children).filter((el) => el.matches('.card') && el.querySelector(':scope > .card-head .card-title'));
const isFolded = (key) => !!(S.settings.folds || {})[key];
function makeFolds() {
  const box = $('.content'); if (!box || UI.tab === 'ajustes' || (layoutMode() !== 'lista' && !(duo() && UI.tab === 'plan'))) return;
  sectionsOf(box).forEach((card) => {
    const title = card.querySelector(':scope > .card-head .card-title'); if (title.querySelector('.fold-btn')) return;
    const key = `${UI.tab}:${title.textContent.trim()}`, shut = isFolded(key);
    title.innerHTML = `<button type="button" class="fold-btn" data-act="fold" data-key="${esc(key)}" aria-expanded="${!shut}">${title.innerHTML}<i aria-hidden="true"></i></button>`;
    card.classList.toggle('folded', shut);
  });
}
function toggleFold(btn) {
  const shut = btn.getAttribute('aria-expanded') === 'true';
  (S.settings.folds || (S.settings.folds = {}))[btn.dataset.key] = shut;
  btn.setAttribute('aria-expanded', String(!shut)); btn.closest('.card').classList.toggle('folded', shut); save();
}
const dotsNav = (names) => `<div class="caro-dots">${names.map((n, i) => `<button type="button" data-act="caro-go" data-i="${i}" aria-label="Ver ${esc(n)}"></button>`).join('')}</div>`;
const caroHTML = (key, slides, names, cls = '') => `<div class="caro ${cls}" data-caro="${key}"><div class="caro-track">${slides.join('')}</div>${slides.length > 1 ? dotsNav(names) : ''}</div>`;
/** Junta las tarjetas seguidas en un carrusel. En Plan y Estadísticas, con los nombres arriba para saltar */
function makeCaros() {
  const box = $('.content'); if (!box) return;
  if (layoutMode() === 'carrusel' && ['inicio', 'plan', 'stats'].includes(UI.tab)) {
    const ok = new Set(sectionsOf(box)), runs = []; let run = [];
    for (const el of Array.from(box.children)) { if (ok.has(el) && el.dataset.solo === undefined) run.push(el); else { runs.push(run); run = []; } }
    runs.push(run);
    runs.filter((x) => x.length > 1).forEach((cards, n) => {
      const names = cards.map((c) => c.dataset.chip || c.querySelector('.card-title').textContent.trim()), tabs = UI.tab !== 'inicio';
      const el = document.createElement('div'), track = document.createElement('div');
      el.className = `caro${tabs ? ' caro-tabs' : ''}${duo() && UI.tab === 'plan' ? ' caro-near' : ''}`; el.dataset.caro = `${UI.tab}:${n}`; track.className = 'caro-track';
      cards[0].before(el); track.append(...cards);
      if (tabs) el.insertAdjacentHTML('beforeend', `<div class="caro-chips">${names.map((t, i) => `<button type="button" class="chip" data-act="caro-go" data-i="${i}">${esc(t)}</button>`).join('')}</div>`);
      el.append(track); if (!tabs) el.insertAdjacentHTML('beforeend', dotsNav(names));
    });
  }
  $$('.caro').forEach(bindCaro);
}
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
const slidePos = (track, i) => track.children[i].offsetLeft - track.children[0].offsetLeft;
function bindCaro(el) {
  const track = $('.caro-track', el), slides = Array.from(track.children), nav = $$('[data-act="caro-go"]', el), chips = $('.caro-chips', el), key = el.dataset.caro;
  if (slides.length < 2) return;
  let cur = -1, settled = -1, timer = null;
  const update = () => {
    const x = track.scrollLeft, end = x > 0 && x >= track.scrollWidth - track.clientWidth - 2;
    const i = end ? slides.length - 1 : slides.reduce((b, s, k) => Math.abs(slidePos(track, k) - x) < Math.abs(slidePos(track, b) - x) ? k : b, 0);
    // con nombres arriba cada sección tiene su alto: el carrusel se ajusta mientras pasas el dedo
    if (chips) {
      const k = Math.max(0, slides.findIndex((s, n) => n === slides.length - 1 || slidePos(track, n + 1) > x)), nx = slides[k + 1];
      const f = nx ? Math.min(1, Math.max(0, (x - slidePos(track, k)) / (slidePos(track, k + 1) - slidePos(track, k)))) : 0;
      track.style.height = `${Math.round(slides[k].offsetHeight * (1 - f) + (nx ? nx.offsetHeight * f : 0)) + 16}px`;
    }
    if (i === cur) return;
    cur = i; UI.caro[key] = i;
    nav.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    if (chips) { const c = nav[i]; chips.scrollTo({ left: c.offsetLeft - (chips.clientWidth - c.offsetWidth) / 2, behavior: settled < 0 ? 'auto' : calm() }); }
  };
  const settle = () => {
    if (chips && settled >= 0 && settled !== cur) {
      const top = el.getBoundingClientRect().top;
      if (top < -4) window.scrollTo({ top: window.scrollY + top, behavior: calm() });
    }
    settled = cur;
  };
  dragCaro(track);
  track.scrollLeft = slidePos(track, Math.min(UI.caro[key] || 0, slides.length - 1));
  update(); settled = cur;
  track.addEventListener('scroll', () => { update(); clearTimeout(timer); timer = setTimeout(settle, 140); }, { passive: true });
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => { if (!el.isConnected) ro.disconnect(); else if (chips) update(); }); slides.forEach((s) => ro.observe(s)); }
}
/** Con el dedo el carrusel ya se desliza solo; con el ratón hay que arrastrarlo */
function dragCaro(track) {
  let x0 = 0, from = 0, start = 0, on = false, timer = null;
  const slides = Array.from(track.children), near = (x) => slides.reduce((b, s, k) => Math.abs(slidePos(track, k) - x) < Math.abs(slidePos(track, b) - x) ? k : b, 0);
  const move = (e) => {
    const dx = e.clientX - x0;
    if (!on) { if (Math.abs(dx) < 7) return; on = true; clearTimeout(timer); track.classList.add('dragging'); window.getSelection()?.removeAllRanges(); }
    track.scrollLeft = from - dx;
  };
  const up = (e) => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (!on) return; on = false;
    const dx = e.clientX - x0; let i = near(track.scrollLeft);
    if (i === start && Math.abs(dx) > 36) i = Math.max(0, Math.min(slides.length - 1, start + (dx < 0 ? 1 : -1)));
    track.scrollTo({ left: slidePos(track, i), behavior: calm() });
    timer = setTimeout(() => track.classList.remove('dragging'), calm() === 'auto' ? 0 : 450);
    const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };   // soltar tras arrastrar no es un toque
    window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, true), 0);
  };
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('input, select, textarea')) return;
    x0 = e.clientX; from = track.scrollLeft; start = near(from);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
  track.addEventListener('dragstart', (e) => e.preventDefault());
}
function caroGo(btn) { const track = $('.caro-track', btn.closest('.caro')); track.scrollTo({ left: slidePos(track, Number(btn.dataset.i)), behavior: calm() }); }

/* ── Plan entre dos ─────────────────────────────────────── */
const planSpend = () => round2(['fijos', 'variables', 'budget'].reduce((s, g) => s + groupBudget(g), 0));
const planMoves = () => round2(groupBudget('viajes') + splitRows().reduce((s, r) => s + r.amount, 0));
function viewPlanDuo() {
  const b = budgetCat(), kids = budgetKids(), of = (g) => S.categories.filter((c) => c.kind === 'gasto' && c.group === g && c.system !== 'budget');
  const headOf = (g, name) => `<div class="card-head"><h2 class="card-title">${name}</h2><span class="card-note num" data-bind="group-${g}">${money(groupBudget(g))} al mes</span></div>`;
  return `${topbar('Plan', 'Vuestro plan común de cada mes')}
  <div class="content plan-duo">
    <p class="card-note plan-note">Marca cada cosa cuando la hagas: lo que entra se suma, los gastos se restan y los traspasos pasan de una cuenta a otra.</p>
    <button class="btn block month-start" data-act="start-month">Iniciar un nuevo mes</button>
    <p class="card-note plan-note month-note">Desmarca todo el Plan. La primera nómina de cada mes también lo hace, salvo que ya lo hayáis iniciado aquí.</p>
    <section class="card" id="plan-summary" data-solo>${planSummaryHTML()}</section>
    <section class="card" data-solo>${planIncomesHTML()}</section>

    <div class="block-head big"><span class="bh-name">Gastos</span><span class="bh-total num" data-bind="spend-total">${money(planSpend(), { decimals: 0 })}</span></div>
    <p class="block-desc">Fijos, variables y budget, al mes.</p>
    <section class="card" data-chip="Fijos">${headOf('fijos', 'Gastos fijos')}
      ${of('fijos').map(planRow).join('')}
      <button class="link-btn" data-act="new-cat" data-group="fijos" style="margin-top:10px">+ Añadir gasto fijo</button>
    </section>

    <section class="card" data-chip="Variables">${headOf('variables', 'Gastos variables')}
      ${of('variables').map((c) => planRow(c) + progressHTML(c)).join('')}
      <button class="link-btn" data-act="new-cat" data-group="variables" style="margin-top:10px">+ Añadir gasto variable</button>
    </section>

    <section class="card" id="budget-card">${headOf('budget', 'Budget')}
      <p class="card-note" style="margin:-6px 0 6px">Un solo importe para disfrutar y el día a día. Cada gasto se descuenta de aquí; la categoría solo dice en qué se fue.</p>
      ${b ? planRow(b) + progressHTML(b) : ''}
      <div class="sub-title">Categorías del budget</div>
      <div class="kid-list">${kids.map((c) => `<button class="kid" data-act="edit-cat" data-id="${c.id}"><span>${esc(c.name)}</span><b class="num">${money(planSpent(c))}</b><i aria-hidden="true">›</i></button>`).join('')}</div>
      <button class="link-btn" data-act="new-cat" data-group="budget" style="margin-top:10px">+ Añadir categoría</button>
    </section>

    <div class="block-head big"><span class="bh-name">Traspasos</span><span class="bh-total num" data-bind="move-total">${money(planMoves(), { decimals: 0 })}</span></div>
    <p class="block-desc">No son gastos: el dinero pasa de una cuenta a otra.</p>
    <section class="card">${headOf('viajes', 'Viajes')}
      <p class="card-note" style="margin:-6px 0 6px">Se pasa a primeros de mes y se guarda para viajar. El día a día sale del budget.</p>
      ${of('viajes').map(planRow).join('')}
      <button class="link-btn" data-act="new-cat" data-group="viajes" style="margin-top:10px">+ Añadir</button>
    </section>

    ${splitHTML()}

    <section class="card" id="pots-card" data-solo>
      <div class="card-head"><h2 class="card-title">Bolsas</h2><span class="card-note num" data-bind="bags-total">${money0(round2(goalsTotal() + potsInfo().total))} apartados</span></div>
      <p class="card-note" style="margin:-6px 0 6px">Dinero que ya tiene destino.</p>
      ${potCats().length ? '<div class="sub-title">Se aparta cada mes</div>' : ''}
      ${potCats().map((c) => `${planRow(c)}<div class="pot-meta" data-bind="pot-${c.id}">${potMetaHTML(c)}</div>`).join('')}
      ${S.goals.length ? '<div class="sub-title">Ya apartado</div>' : ''}
      <div class="pot-list goal-list">${S.goals.map(goalRow).join('')}</div>
      <div data-bind="bags-free">${bagsFreeHTML()}</div>
      <div class="plat-links"><button class="link-btn" data-act="goal-new">+ Bolsa para algo</button><button class="link-btn" data-act="new-cat" data-group="${POT.id}">+ Bolsa de pago</button></div>
    </section>

    <section class="card" id="cushion" data-solo>${cushionHTML()}</section>
    ${pendingHTML()}
  </div>`;
}
/** Lo gastado de un concepto desde la última nómina */
function progressHTML(c) {
  const goal = budgetMonthly(c);
  return `<div class="plan-progress" data-bind="prog-${c.id}">${goal > 0 ? progressBody(c, goal) : ''}</div>`;
}
function progressBody(c, goal) {
  const spent = planSpent(c), ratio = spent / goal;
  return `<div class="meter ${ratio > 1 ? 'over' : ratio >= 0.85 ? 'warn' : ''}"><span style="width:${Math.max(0, Math.min(100, ratio * 100)).toFixed(1)}%"></span></div>
    <div class="meter-foot num ${ratio > 1 ? 'over' : ''}">Gastado ${money(spent)} · ${ratio > 1 ? `te pasas ${money(round2(spent - goal))}` : `quedan ${money(round2(goal - spent))}`}</div>`;
}
function goalRow(g) {
  const a = acc(g.accountId), t = Number(g.target) || 0;
  return `<button class="pot-line pot-btn" data-act="goal-edit" data-id="${g.id}"><div><b>${esc(g.name)}</b><small>${a ? `en ${esc(a.name)}` : 'sin cuenta elegida'}${g.date ? ` · para ${whenText(g.date)}` : ''}</small>${t > 0 ? `<div class="meter" style="margin-top:6px"><span style="width:${Math.min(100, g.saved / t * 100).toFixed(1)}%"></span></div>` : ''}</div><span class="num">${money(g.saved)}${t > 0 ? `<small>de ${money0(t)}</small>` : ''}</span></button>`;
}
function bagsFreeHTML() {
  const m = moneyNow();
  return `<div class="plat-lines num"><div><span>Disponible</span><b>${money(m.available)}</b></div><div><span>Ya en bolsas</span><b>${money(-m.set)}</b></div><div><span>Libre de verdad</span><b class="${m.free < 0 ? 'neg' : ''}">${money(m.free)}</b></div></div>
    ${m.free < 0 ? `<p class="form-error" style="margin:8px 0 0">Habéis apartado ${money(-m.free)} más de lo que tenéis disponible.</p>` : ''}`;
}
function duoCushionHTML() {
  const c = cushionInfo(), cuentas = activeAccounts().filter((a) => a.kind === 'cuenta'), ratio = c.target > 0 ? c.have / c.target : 0;
  return `<div class="card-head"><h2 class="card-title">Colchón de emergencia</h2><span class="card-note num">${money0(c.target)}</span></div>
    <p class="card-note" style="margin:-6px 0 10px">${c.months} meses de gastos fijos, gastos variables y bolsas de pago: ${money(c.month)} al mes. El budget y los viajes quedan fuera.</p>
    <div class="two"><div class="field"><label for="cu-m">Meses</label><select class="input" id="cu-m" data-cushion>${[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => `<option value="${m}" ${m === c.months ? 'selected' : ''}>${m} meses</option>`).join('')}</select></div>
    <div class="field"><label for="cu-a">Está en</label><select class="input" id="cu-a" data-cushion-acc>${accOptions(cuentas, S.settings.cushionAccountId, 'Elige')}</select></div></div>
    ${c.a && c.target > 0 ? `<div class="meter ${ratio >= 1 ? '' : ratio >= 0.5 ? 'warn' : 'over'}" style="margin-top:12px"><span style="width:${Math.min(100, ratio * 100).toFixed(1)}%"></span></div>
    <p class="meter-foot">${ratio >= 1 ? 'Completo.' : `Lleváis ${money0(c.have)}. Faltan ${money0(round2(c.target - c.have))}.`}</p>` : ''}`;
}
/** Pasar dinero a primeros de mes: de qué cuenta a cuál */
function openMoveForm(c, thenCheck = false) {
  const list = activeAccounts().filter((a) => a.kind === 'cuenta');
  if (list.length < 2) { toast('Hacen falta al menos dos cuentas'); return; }
  const r0 = c.route || {};
  smallForm({ title: esc(c.name), submit: thenCheck ? 'Guardar y marcar' : 'Guardar', quiet: thenCheck, body: `<div class="field"><label for="m-from">Sale de</label><select id="m-from" class="input">${accOptions(list, r0.fromId)}</select></div>
    <div class="field"><label for="m-to">Pasa a</label><select id="m-to" class="input">${accOptions(list, r0.toId, 'Elige')}</select><p class="hint">Al marcar el check, el traspaso se apunta solo.</p></div>`,
    read: (r) => { const o = { fromId: $('#m-from', r).value, toId: $('#m-to', r).value }; return !o.toId || o.fromId === o.toId ? 'Elige dos cuentas distintas.' : o; },
    apply: (r) => { c.route = r; }, then: thenCheck ? () => togglePlan('cat', c.id) : null });
}

/* ── Inicio entre dos: resumen, cuentas, bolsas e inversiones ── */
function viewHomeDuo() {
  const gear = `<button class="icon-btn" data-act="tab" data-tab="ajustes" aria-label="Ajustes">${icon('gear')}</button>`, head = topbar(`Hola, ${esc(ownerName(me()))}`, 'Vuestro dinero, ordenado', gear);
  if (!S.accounts.length) return `${head}<div class="content">${appBanners()}<div class="card empty"><h3>Vuestras cuentas</h3><p>Añadid las cuentas y lo que tenéis invertido. Con eso ya veis cuánto hay y dónde.</p><button class="btn" data-act="new-account">Añadir la primera</button></div></div>`;
  const active = activeAccounts(), archived = S.accounts.filter((a) => a.archived), m = moneyNow(), now = today(), nw = netWorth(now);
  const delta = round2(nw - netWorth(monthEnd(addMonths(currentYM(), -1))) - openedBetween(monthStart(currentYM()), now));
  const totals = blockTotals(now); for (const a of active.filter(toInvest)) { const v = value(a, now) ?? 0; totals[1] = round2(totals[1] - v); totals[2] = round2(totals[2] + v); }
  const inv = active.filter((a) => a.kind === 'inversion' || toInvest(a)), priv = inv.filter(isPrivate), plat = new Map();
  for (const a of inv) if (!priv.includes(a)) { const k = platformOf(a); if (!plat.has(k)) plat.set(k, []); plat.get(k).push(a); }
  const sum = (list) => round2(list.reduce((s, a) => s + (value(a, now) ?? 0), 0));
  const block = (name, total, text) => `<div class="block-head big"><span class="bh-name">${name}</span><span class="bh-total num">${money0(total)}</span></div>${text ? `<p class="block-desc">${text}</p>` : ''}`;
  const bags = S.goals.length + potsInfo().list.length;
  return `${head}
  <div class="content">
    ${appBanners()}
    ${caroHTML('hero', [`<section class="hero" aria-label="Resumen general">
      <div class="hero-label">Vuestro dinero hoy</div>
      <div class="hero-value num">${money0(nw)}</div>
      <div class="hero-delta ${delta < 0 ? 'neg' : ''}">${delta ? `${money0(delta, { sign: true })} este mes` : 'Igual que al empezar el mes'}</div>
      ${blockBar(totals)}${blockLegend(totals)}
      <div class="hero-two hero-three"><div><span>Líquido</span><b class="num">${money0(m.liquid)}</b></div><div><span>Disponible</span><b class="num">${money0(m.available)}</b></div><div><span>Invertido</span><b class="num">${money0(m.invested)}</b></div></div>
    </section>`, earnedSlide()], ['el resumen', 'cuánto habéis ganado'], 'caro-hero')}
    ${block('Cuentas', m.liquid, `Disponible <b class="num">${money0(m.available)}</b>. El resto tiene un objetivo.`)}
    ${active.filter((a) => a.kind === 'cuenta' && !toInvest(a)).map(accountCard).join('')}
    ${bags ? `${block('Bolsas', round2(goalsTotal() + potsInfo().total), `Quitando las bolsas, libre de verdad: <b class="num ${m.free < 0 ? 'neg' : ''}">${money0(m.free)}</b>.`)}${bagsHome()}` : ''}
    ${plat.size ? block('Invertido por plataforma', round2(m.invested - sum(priv)), '') : ''}
    ${[...plat].map(([name, list]) => invCard(name, list)).join('')}
    ${priv.length ? `${block('Inversión privada', sum(priv), '')}${priv.map(privCard).join('')}` : ''}
    <button class="add-in-block" data-act="new-account">${icon('plus')}<span>Añadir cuenta o inversión</span></button>
    ${archived.length ? `<div class="block-head"><span class="bh-name muted">Cerradas</span></div><div class="list">${archived.map(accountRow).join('')}</div>` : ''}
  </div>`;
}
const invCard = (name, list) => `<section class="card plat" style="--plat:${platColor(name)}"><div class="card-head">${platMark(name)}<h2 class="card-title">${esc(name)}</h2><b class="num">${money0(round2(list.reduce((s, a) => s + (value(a, today()) ?? 0), 0)))}</b></div>${list.length === 1 && list[0].name === name ? `${list[0].purpose ? `<p class="card-note plat-use">${esc(list[0].purpose)}</p>` : ''}<div class="plat-links"><span class="card-note">${toInvest(list[0]) ? 'Para invertir' : esc(list[0].type)}</span><button class="link-btn" data-act="account" data-id="${list[0].id}">${toInvest(list[0]) ? 'Ver cuenta' : 'Ver inversión'}</button></div>` : `<div class="list plat-list">${list.map(accountRow).join('')}</div>`}</section>`;
/* Favoritos: claves «acc:id», «goal:id» o «pot:id». Son de este móvil */
const SOON = new Set(['favs']);   // pestañas que se ven en gris hasta la próxima versión
const favKeys = () => Array.isArray(S.settings.favs) ? S.settings.favs : [];
const favBtn = (key) => { if (!duo() || SOON.has('favs')) return ''; const on = favKeys().includes(key); return `<button type="button" class="icon-btn fav-btn" data-act="fav" data-key="${key}" aria-pressed="${on}" aria-label="${on ? 'Quitar de favoritos' : 'Añadir a favoritos'}">${icon('star')}</button>`; };
function toggleFav(el) {
  const key = el.dataset.key, on = !favKeys().includes(key);
  S.settings.favs = on ? [...favKeys(), key] : favKeys().filter((k) => k !== key); save();
  el.setAttribute('aria-pressed', String(on)); el.setAttribute('aria-label', on ? 'Quitar de favoritos' : 'Añadir a favoritos');
  if (UI.tab === 'favs') render(); toast(on ? 'Añadido a Favoritos' : 'Quitado de Favoritos');
}
function viewFavs() {
  const cards = [], bags = [];
  for (const key of favKeys()) {
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)], a = kind === 'acc' && acc(id);
    if (a && !a.archived) cards.push(isPrivate(a) ? privCard(a) : a.kind === 'cuenta' && !toInvest(a) ? accountCard(a) : invCard(platformOf(a), [a]));
    const g = kind === 'goal' && S.goals.find((x) => x.id === id); if (g) bags.push(goalMini(g));
    const p = kind === 'pot' && isPot(cat(id)) && potInfo(cat(id)); if (p) bags.push(potMini(p));
  }
  return `${topbar('Favoritos', 'Lo que queréis tener a mano')}
  <div class="content">
    ${cards.length || bags.length ? '' : `<section class="card empty fav-empty">${icon('star')}<h3>Aún no hay favoritos</h3><p>Abre una cuenta, una inversión o una bolsa y toca su estrella.</p></section>`}
    ${cards.join('')}${bags.length ? `<div class="bag-grid">${bags.join('')}</div>` : ''}
  </div>`;
}
/** Inversión privada: cuándo acaba y la rentabilidad prevista en total. Lo previsto no suma en el patrimonio hasta cobrarlo */
const isPrivate = (a) => isInv(a) && /privad/i.test(a.type || '');
function privInfo(a) {
  const v = book(a, today()) ?? a.initial, rate = Number(a.yieldTotal) || 0, left = a.ends ? (Number(a.ends.slice(0, 4)) - Number(today().slice(0, 4))) * 12 + Number(a.ends.slice(5)) - Number(today().slice(5, 7)) : null;
  return { rate, gain: round2(v * rate), total: round2(v * (1 + rate)), when: a.ends ? whenText(a.ends) : '', left: left === null ? '' : left < 0 ? 'Ya ha acabado' : left === 0 ? 'Acaba este mes' : `${left === 1 ? 'Queda 1 mes' : `Quedan ${left} meses`}` };
}
function privCard(a) {
  const p = privInfo(a);
  return `<section class="card plat" style="--plat:${platColor(a.name)}" aria-label="${esc(a.name)}"><div class="card-head">${platMark(a.name)}<h2 class="card-title">${esc(a.name)}</h2><b class="num">${money0(value(a, today()) ?? 0)}</b></div>
    ${a.purpose ? `<p class="card-note plat-use">${esc(a.purpose)}</p>` : ''}
    ${p.when || p.rate ? `<div class="summary-rows num priv-rows"><div><span class="muted">Acaba</span><b>${p.when || 'Sin fecha'}</b></div>${p.rate ? `<div><span class="muted">Rentabilidad prevista</span><b class="pos">${pct(p.rate, 0)} · ${money0(p.gain, { sign: true })}</b></div><div><span class="muted">Al acabar tendríais</span><b>${money0(p.total)}</b></div>` : ''}</div>` : '<p class="card-note" style="margin:0">Poned cuándo acaba y qué rentabilidad dará.</p>'}
    <div class="plat-links"><span class="card-note">${p.left || 'Inversión privada'}</span><button class="link-btn" data-act="account" data-id="${a.id}">Ver inversión</button></div></section>`;
}
function earnedSlide() {
  const e = earned(UI.earnPeriod), income = Number(S.plan.income) || 0;
  return `<section class="hero" aria-label="Cuánto habéis ganado">
      <div class="hero-label">¿Cuánto hemos ganado?</div>
      <div class="hero-value num">${money0(e.total, { sign: true })}</div>
      <div class="hero-delta">${income > 0 ? `${(e.total / (income / WORK_DAYS)).toFixed(1).replace('.', ',')} días de trabajo` : 'Intereses, saveback y revalorización'}</div>
      <div class="seg" role="group" aria-label="Periodo">${[['mes', 'Mes'], ['año', 'Año'], ['todo', 'Todo']].map(([k, l]) => `<button data-act="earn" data-p="${k}" aria-pressed="${UI.earnPeriod === k}">${l}</button>`).join('')}</div>
      <div class="hero-lines num"><div><span>Intereses y saveback</span><b>${money(e.yields)}</b></div><div><span>Inversiones</span><b>${money(e.reval, { sign: true })}</b></div></div>
    </section>`;
}
const miniCard = (act, id, name, v, sub, ratio) => `<button class="card mini" data-act="${act}" data-id="${id}"><span class="mini-name">${esc(name)}</span><b class="num">${money0(v)}</b>${ratio === null ? '' : `<span class="meter"><span style="width:${Math.min(100, ratio * 100).toFixed(1)}%"></span></span>`}<small>${esc(sub)}</small></button>`;
const goalMini = (g) => { const t = Number(g.target) || 0, a = acc(g.accountId); return miniCard('goal-edit', g.id, g.name, g.saved, t ? `de ${money0(t)}` : a ? a.name : g.date ? `para ${whenText(g.date)}` : 'Sin meta', t ? g.saved / t : null); };
const potMini = (x) => miniCard('pot-edit', x.cat.id, x.cat.name, x.balance, `${money0(x.monthly)} al mes${x.account ? ` en ${x.account.name}` : ''}`, null);
/** Las bolsas en Inicio: tarjetas pequeñas que se pasan, o una lista */
function bagsHome() {
  const pots = potsInfo().list;
  if (layoutMode() === 'lista') return `<section class="card"><div class="card-head"><h2 class="card-title">Cada bolsa</h2><button class="link-btn" data-act="tab" data-tab="plan">Ir al Plan</button></div><div class="pot-list">${S.goals.map(goalRow).join('')}${pots.map(potLine).join('')}</div></section>`;
  const items = [...S.goals.map((g) => [g.name, goalMini(g)]),
    ...pots.map((x) => [x.cat.name, potMini(x)])];
  return caroHTML('bolsas', items.map((x) => x[1]), items.map((x) => x[0]), 'caro-mini');
}
const platMark = (name) => { const w = name.trim().split(/\s+/); return `<i class="plat-mark" aria-hidden="true">${esc(w.length > 1 && /^[A-ZÁÉÍÓÚ]/.test(w[1]) ? w[0][0] + w[1][0] : name.slice(0, 2))}</i>`; };
/** Cuándo sale cada aviso: versión nueva, copia del mes e instalar */
function appBanners() {
  return `${UI.updateReady ? `<div class="banner"><p><b>Hay una versión nueva</b>Actualiza para tener las últimas mejoras. Tus datos no se tocan.</p><button class="btn small" data-act="apply-update">Actualizar</button></div>` : ''}
    ${needsBackup() ? `<div class="banner"><p><b>Haz tu copia de seguridad del mes</b>Tus datos solo están en este móvil. Si lo pierdes sin copia, se pierden.</p><div style="display:flex;flex-direction:column;gap:6px"><button class="btn small" data-act="export">Hacer copia</button><button class="link-btn" data-act="snooze-backup">Más tarde</button></div></div>` : ''}
    ${installBanner()}`;
}
function accountCard(a) {
  const v = value(a, today()) ?? 0, t = accountTarget(a), diff = round2(v - t.total), mode = availMode(a), name = platformOf(a);
  const owed = S.people.map((p) => ({ p, x: round2(-personalIn(a, p.id)) })).filter((o) => o.x > 0.004);
  const ratio = t.total > 0 ? Math.max(0, v) / t.total : 1;
  return `<section class="card plat" style="--plat:${platColor(name)}" aria-label="${esc(a.name)}">
    <div class="card-head">${platMark(name)}<h2 class="card-title">${esc(a.name)}</h2>${t.total > 0 ? '' : `<b class="num ${v < 0 ? 'neg' : ''}">${money0(v)}</b>`}</div>
    ${a.purpose ? `<p class="card-note plat-use">${esc(a.purpose)}</p>` : ''}
    ${t.total > 0 ? `<div class="have">
      <div><span>Tiene</span><b class="num ${v < 0 ? 'neg' : ''}">${money0(v)}</b></div>
      <div><span>Tendría que tener</span><b class="num">${money0(t.total)}</b></div>
      <div><span>${diff < 0 ? 'Faltan' : 'De más'}</span><b class="num ${diff < 0 ? 'neg' : 'pos'}">${money0(Math.abs(diff))}</b></div>
    </div>` : ''}
    ${t.total > 0 ? `<div class="meter plat-meter"><span style="width:${Math.min(100, ratio * 100).toFixed(1)}%"></span></div>` : ''}
    ${t.parts.length ? `<details class="why"><summary>De dónde sale</summary><div class="plat-lines num">${t.parts.map((p) => `<div><span>${esc(p.name)}</span><b>${money(p.v)}</b></div>`).join('')}</div></details>` : '<p class="card-note" style="margin:0">Sin objetivo en el Plan.</p>'}
    ${owed.length ? `<div class="plat-lines num">${owed.map((o) => `<div><span>Falta por poner: ${esc(o.p.name)}</span><b class="neg">${money(o.x)}</b></div>`).join('')}</div>` : ''}
    <div class="plat-links"><span class="card-note">${mode === 'no' ? 'No disponible: es para invertir' : `Disponible: ${money0(availableIn(a))}`}</span><button class="link-btn" data-act="account" data-id="${a.id}">Ver cuenta</button></div>
  </section>`;
}

/* ── Movimientos personales ─────────────────────────────── */
const spaceSeg = () => `<div class="seg seg-who" role="group" aria-label="Qué movimientos"><button data-act="space" data-w="comun" aria-pressed="${UI.movWho !== 'personal'}">Comunes</button><button data-act="space" data-w="personal" aria-pressed="${UI.movWho === 'personal'}">Personal</button></div>`;
function viewPersonal() {
  const p = person(me()), m = personalMoves(p.id, monthStart(UI.month), monthEnd(UI.month)), debts = debtsOf(p.id), debt = debtTotal(p.id);
  const left = round2(S.accounts.filter((a) => a.kind === 'cuenta').reduce((s, a) => s + Math.max(0, personalIn(a, p.id)), 0));
  const byDay = {}; for (const t of m.list) (byDay[t.date] = byDay[t.date] || []).push(t);
  return `${topbar(`Personal de ${esc(p.name)}`, 'Solo sale en tu app. No cuenta en lo común')}
  <div class="content">
    ${spaceSeg()}
    ${monthNav()}
    <section class="card" aria-label="Resumen personal"><div class="tiles">
      <div class="tile"><div class="tile-label">Entra</div><div class="tile-value num">${money0(m.put)}</div></div>
      <div class="tile"><div class="tile-label">Sale</div><div class="tile-value num">${money0(m.spent)}</div></div>
      <div class="tile"><div class="tile-label">${debt > 0 ? 'Debes hoy' : 'Te queda hoy'}</div><div class="tile-value num ${debt > 0 ? 'neg' : ''}">${money0(debt > 0 ? debt : left)}</div></div></div>
      ${debt > 0 ? `<div class="plat-lines num">${debts.map((d) => `<div><span>Falta por poner en ${esc(d.a.name)}</span><b class="neg">${money(d.amount)}</b></div>`).join('')}</div>${left > 0 ? `<p class="card-note" style="margin:8px 0 0">En tu cuenta te quedan ${money(left)} tuyos.</p>` : ''}<button class="btn small block" data-act="debt-paid" style="margin-top:12px">Ya lo he repuesto</button>` : ''}
    </section>
    ${m.list.length ? Object.keys(byDay).map((d) => `<div class="day-head"><span>${byDay[d].every((t) => t.approx) ? `${cap(monthLabel(ymOf(d)))}, sin fecha` : dateLabel(d)}</span></div><div class="list">${byDay[d].map(txRow).join('')}</div>`).join('')
      : `<div class="card empty"><h3>Nada en ${monthLabel(UI.month)}</h3><p>Toca el botón + para apuntar lo que entra o sale de tu dinero.</p></div>`}
  </div>`;
}

/* ── El topo: avisa de lo que falta por poner ───────────── */
const MOLE = `<svg class="mole" viewBox="0 0 120 120" aria-hidden="true">
  <g class="mole-body">
    <path d="M28 112V66c0-20 14-34 32-34s32 14 32 34v46z" fill="#6E4B35"/>
    <path d="M40 112V90c0-10 9-16 20-16s20 6 20 16v22z" fill="#8A9A4B"/><path d="M46 78l4 14M74 78l-4 14" stroke="#56652E" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="60" cy="64" rx="21" ry="15" fill="#E9CDAF"/>
    <ellipse cx="60" cy="56" rx="8" ry="6" fill="#E58A8A"/><ellipse cx="57.5" cy="54" rx="2.4" ry="1.5" fill="#F7C3C0"/>
    <path d="M49 69q11 -7 22 0" stroke="#4A2F20" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M38 60l-15-4M38 65l-15 2M82 60l15-4M82 65l15 2" stroke="#4A2F20" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="46" cy="47" r="3.4" fill="#241710"/><circle cx="74" cy="47" r="3.4" fill="#241710"/>
    <path d="M38 39l13 5M82 39l-13 5" stroke="#3A2418" stroke-width="4" stroke-linecap="round"/>
    <path d="M30 37c0-17 13-27 30-27s30 10 30 27z" fill="#C9A84C"/><path d="M24 37h72" stroke="#A8893A" stroke-width="6" stroke-linecap="round"/><path d="M60 10v24" stroke="#A8893A" stroke-width="4"/>
    <circle cx="60" cy="25" r="7" fill="#FFF6D2" stroke="#7E6322" stroke-width="2.5"/>
    <g fill="#E9CDAF" stroke="#6E4B35" stroke-width="2"><path d="M20 103c-3-11 3-19 11-18s11 10 7 19z"/><path d="M100 103c3-11-3-19-11-18s-11 10-7 19z"/></g>
  </g>
  <path d="M4 120c4-14 15-19 25-17 7-8 21-9 31-5 11-5 25-3 31 5 11-2 21 4 25 17z" fill="#8B6A4A"/><path d="M22 112l6-3M52 108l7 2M86 111l7-3" stroke="#6E4B35" stroke-width="3" stroke-linecap="round"/>
</svg>`;
/* El mismo topo, contento: ojos cerrados de risa, boca abierta y brazos arriba */
const MOLE_HAPPY = MOLE.replace('<path d="M49 69q11 -7 22 0" stroke="#4A2F20" stroke-width="3" fill="none" stroke-linecap="round"/>', '<path d="M47 66h26c0 9-6 14-13 14s-13-5-13-14z" fill="#7A2E2A" stroke="#4A2F20" stroke-width="2.5" stroke-linejoin="round"/><path d="M53 76q7-5 14 0-3 4-7 4t-7-4z" fill="#F08F8A"/>')
  .replace('<circle cx="46" cy="47" r="3.4" fill="#241710"/><circle cx="74" cy="47" r="3.4" fill="#241710"/>', '<path d="M40 49q6-8 12 0M68 49q6-8 12 0" stroke="#241710" stroke-width="3.4" fill="none" stroke-linecap="round"/><g fill="#E58A8A" opacity="0.75"><circle cx="37" cy="57" r="4"/><circle cx="83" cy="57" r="4"/></g>')
  .replace('<path d="M38 39l13 5M82 39l-13 5" stroke="#3A2418" stroke-width="4" stroke-linecap="round"/>', '')
  .replace('<g fill="#E9CDAF" stroke="#6E4B35" stroke-width="2"><path d="M20 103c-3-11 3-19 11-18s11 10 7 19z"/><path d="M100 103c3-11-3-19-11-18s-11 10-7 19z"/></g>', '<g class="mole-arms"><path d="M33 86L15 62M87 86l18-24" stroke="#6E4B35" stroke-width="12" stroke-linecap="round"/><circle cx="14" cy="59" r="8" fill="#E9CDAF"/><circle cx="106" cy="59" r="8" fill="#E9CDAF"/></g>');
function celebrate(small) {
  $('.party')?.remove();
  const still = calm() === 'auto', colors = ['#C9A84C', '#E9CF7C', '#8A9A4B', '#56652E', '#F5EEDC', '#B5603A'], r = (a, b) => a + Math.random() * (b - a), el = document.createElement('div');
  const bits = still ? '' : Array.from({ length: 80 }, (_, i) => `<i style="left:${r(-4, 100).toFixed(1)}%;width:${r(6, 11).toFixed(0)}px;height:${r(9, 17).toFixed(0)}px;background:${colors[i % colors.length]};--x:${r(-70, 70).toFixed(0)}px;--r:${r(-900, 900).toFixed(0)}deg;animation-delay:${r(0, 0.7).toFixed(2)}s;animation-duration:${r(1.7, 2.9).toFixed(2)}s${i % 3 ? '' : ';border-radius:50%'}"></i>`).join('');
  el.className = 'party'; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="party-card">${MOLE_HAPPY}<b>¡Gracias!</b><small>${small}</small></div><div class="confetti" aria-hidden="true">${bits}</div>`;
  document.body.append(el); setTimeout(() => el.classList.add('bye'), 3000); setTimeout(() => el.remove(), 3500);
}
const MOLE_LINES = ['¡Eh, tú! ¿Te crees que no me entero?', '¡Alto ahí! Aquí abajo se oye todo.', '¡Otra vez yo! Y otra vez tú.', '¡Un momento, listillo! Hablemos de dinero.'];
function moleHTML() {
  if (!duo()) return '';
  const debts = debtsOf(me()), total = debtTotal(me());
  if (!total) return '';
  if (UI.mole !== 'open') return `<button class="mole-mini" data-act="debt-open" aria-label="Debes ${money(total)}. Ver el aviso">${MOLE}<span>Debes <b class="num">${money(total)}</b></span></button>`;
  return `<div class="mole-pop" role="alertdialog" aria-label="Aviso de lo que debes">
    <button class="mole-x" data-act="debt-close" aria-label="Cerrar el aviso">${icon('close')}</button>
    <div class="mole-row">${MOLE}<div class="mole-say"><span>${MOLE_LINES[UI.moleLine % MOLE_LINES.length]}</span><b>Debes <span class="num">${money(total)}</span></b><small class="num">${debts.map((d) => `${money(d.amount)} a ${esc(d.a.name)}`).join('<br>')}</small></div></div>
    <button class="btn gold block" data-act="debt-paid">Ya lo he repuesto</button>
  </div>`;
}
function wakeMole() { if (duo() && debtTotal(me()) > 0) { UI.mole = 'open'; UI.moleLine = Math.floor(Math.random() * MOLE_LINES.length); } }
function payDebts() {
  const list = debtsOf(me()); if (!list.length) return;
  list.forEach((d, i) => S.txns.push({ id: uid(), type: 'ingreso', amount: d.amount, date: today(), accountId: d.a.id, toAccountId: null, categoryId: null, note: 'Repuesto', who: me(), at: Date.now() + i }));
  UI.mole = 'mini'; UI.month = currentYM(); save(); render(); celebrate('Repuesto y apuntado en lo personal');
}
const segRow = (act, val, opts, label) => `<div class="seg seg-who" role="group" aria-label="${label}">${opts.map(([k, l]) => `<button data-act="${act}" data-w="${k}" aria-pressed="${val === k}">${esc(l)}</button>`).join('')}</div>`;
function designSettingsHTML() {
  return `${duo() ? `<div class="eyebrow">Este móvil</div>
    <section class="card form"><div class="field"><span class="field-label">¿De quién es?</span>${segRow('set-me', me(), S.people.map((p) => [p.id, p.name]), 'De quién es este móvil')}
      <p class="hint">Lo personal de cada uno solo sale en su móvil.</p></div></section>` : ''}
    <div class="eyebrow">Preferencias de diseño</div>
    <section class="card form">
      <div class="field"><span class="field-label">Cómo ver las secciones</span>${segRow('set-layout', layoutMode(), [['carrusel', 'Carrusel'], ['lista', 'Lista']], 'Cómo ver las secciones')}<p class="hint">En carrusel se pasan con el dedo. En lista van una debajo de otra y se pliegan.</p></div>
      <div class="field"><span class="field-label">Aspecto</span>${segRow('set-theme', S.settings.theme || 'claro', [['claro', 'Claro'], ['oscuro', 'Oscuro'], ['auto', 'Como el móvil']], 'Aspecto')}${duo() ? '<p class="hint">En Personal se ve al revés, para que sepáis siempre dónde estáis.</p>' : ''}</div>
    </section>`;
}
/** Los tres puntos se convierten en + sin cambiar de sitio. El avance se guarda fuera del botón: si cambias rápido de pestaña, sigue desde donde iba */
const FAB = { p: null, raf: 0 };
function paintFab() {
  const f = $('.dock .fab'); if (!f) return;
  const k = 7 * FAB.p * FAB.p * (3 - 2 * FAB.p), w = (5 - 2.6 * FAB.p).toFixed(2), n = (v) => (v + 0.01).toFixed(2);
  [`M5 12h${n(k)}`, `M12 ${(12 - k).toFixed(2)}v${n(2 * k)}`, `M19 12h-${n(k)}`].forEach((d, i) => { const p = f.querySelectorAll('path')[i]; p.setAttribute('d', d); p.setAttribute('stroke-width', w); });
}
function moveFab() {
  if (!$('.dock .fab')) return;
  const goal = () => UI.tab === 'movs' || addMenuOpen() ? 1 : 0;
  if (FAB.p === null || calm() === 'auto' || document.hidden) { cancelAnimationFrame(FAB.raf); FAB.raf = 0; FAB.p = goal(); paintFab(); return; }
  paintFab(); if (FAB.raf || FAB.p === goal()) return;
  let last = performance.now();
  const step = (now) => {
    const g = goal(), by = Math.max(0, now - last) / 220; last = now;
    FAB.p = g > FAB.p ? Math.min(g, FAB.p + by) : Math.max(g, FAB.p - by); paintFab();
    FAB.raf = FAB.p === g ? 0 : requestAnimationFrame(step);
  };
  FAB.raf = requestAnimationFrame(step);
}
/** Menú de los tres puntos */
function addMenuHTML() {
  return `<button class="add-scrim" data-act="add-close" aria-label="Cerrar el menú" tabindex="-1"></button><div class="add-menu" role="menu">${addMenuItems()}</div>`;
}
function addMenuItems() {
  const item = (act, ic, label, sub = '', off = false) => `<button role="menuitem" data-act="${act}"${off ? ' disabled' : ''}>${icon(ic)}<span>${label}${sub ? `<em>${esc(sub)}</em>` : ''}</span></button>`;
  const last = stepText(), total = changesTotal(sessionChanges());
  return `${item('new-tx', 'plus', 'Añadir movimiento')}${item('open-stats', 'pie', 'Ver estadísticas')}${item('soon', 'chart', 'Actualizar cartera de inversión', 'Pronto', true)}${item('undo-last', 'undo', 'Deshacer el último movimiento', last || 'Nada que deshacer', !last)}${item('undo-session', 'rewind', 'Deshacer toda la sesión', total ? `${changesCount(total)} desde ${sinceText()}` : 'Nada que deshacer', !total)}`;
}
const addMenuOpen = () => !!$('.dock.open');
function setAddMenu(open) { const d = $('.dock'); if (!d) return; if (open) $('.add-menu', d).innerHTML = addMenuItems(); d.classList.toggle('open', open); moveFab(); $('.fab', d)?.setAttribute('aria-expanded', String(open)); }

/* ── Bienvenida ─────────────────────────────────────────── */
function viewWelcome() {
  const mark = `<svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="15" width="4" height="7" rx="1.2" fill="#F5F3EE"/><rect x="7.3" y="11" width="4" height="11" rx="1.2" fill="#F5F3EE"/><rect x="12.6" y="7" width="4" height="15" rx="1.2" fill="#F5F3EE"/><rect x="18" y="2" width="4" height="20" rx="1.2" fill="#C9A84C"/></svg>`;
  const sig = `<div class="signature"><b>Jorge Hernán-Gómez Rodríguez</b>Consultor Financiero Independiente</div>`;
  if (UI.welcomeStep === 0) {
    return `<div class="full olive"><div class="inner">
      <div class="welcome-mark">${mark}</div>
      <h1 class="welcome-title">Tu dinero,<br><em>ordenado.</em></h1>
      <p class="welcome-text">Apunta lo que entra y lo que sale, mira cuánto tienes en cada pilar y comprueba si vas según tu plan.</p>
      <ul class="welcome-steps">
        <li><span>1</span>Añade tus cuentas e inversiones, cada una en su pilar.</li>
        <li><span>2</span>Apunta cada gasto e ingreso al momento. Tarda segundos.</li>
        <li><span>3</span>Pon tu presupuesto y mira cómo vas cada mes.</li>
      </ul>
      <div style="display:flex;flex-direction:column;gap:10px;margin-top:28px">
        <button class="btn gold block" data-act="welcome-next">Empezar</button>
        <button class="btn block" style="background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,0.3)" data-act="import">Tengo una copia de seguridad</button>
      </div>
      <p style="font-size:12px;color:rgba(255,255,255,0.6);margin:14px 0 0">Tus datos se guardan solo en este dispositivo. Nadie más los ve.</p>
      ${sig}
    </div><input type="file" id="import-file" accept=".json,application/json" hidden></div>`;
  }
  return `<div class="full olive"><div class="inner">
    <div class="welcome-mark">${mark}</div>
    <h1 class="welcome-title" style="font-size:26px">Dos datos para empezar</h1>
    <form class="form" id="welcome-form" style="margin-top:8px">
      <div class="field"><label for="w-name">¿Cómo te llamas?</label><input id="w-name" class="input" autocomplete="given-name" placeholder="Tu nombre"></div>
      <div class="field"><label for="w-income">¿Cuánto ingresas al mes, neto?</label><input id="w-income" class="input" inputmode="decimal" placeholder="Por ejemplo, 1.800">
        <p class="hint">Sirve para tu presupuesto y para traducir lo que ganas a días de trabajo. Puedes dejarlo para luego.</p></div>
      <button class="btn gold block" type="submit" style="margin-top:8px">Continuar</button>
    </form>
    ${sig}
  </div></div>`;
}
function bindWelcome() {
  const f = $('#welcome-form');
  if (f) {
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      S.settings.name = $('#w-name').value.trim();
      const inc = parseAmount($('#w-income').value);
      if (isFinite(inc) && inc > 0) S.plan.income = inc;
      S.onboarded = true; UI.tab = 'cuentas';
      save(); render();
      setTimeout(() => openAccountForm(null, { kind: 'cuenta' }), 250);
    });
  }
}

/* ── PIN ────────────────────────────────────────────────── */
async function hashPin(pin) {
  const text = `mis-finanzas:${pin}`;
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
}
let pinEntry = '';
function keypadHTML() {
  return `<div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="key" data-key="${n}">${n}</button>`).join('')}<span></span><button class="key" data-key="0">0</button><button class="key ghost" data-key="del" aria-label="Borrar">Borrar</button></div>`;
}
function dotsHTML(n) { return `<div class="pin-dots" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`; }
/** Entre dos: la primera vez en cada móvil (y al cargar una copia) se pregunta de quién es */
function viewWho() {
  return `<div class="full olive"><div class="inner who">
    <h1 class="welcome-title">¿Quién eres?</h1>
    <p class="welcome-text">Así este móvil sabe qué es tuyo y qué es de los dos.</p>
    <div class="who-list">${S.people.map((p) => `<button class="who-btn" data-act="set-me" data-w="${p.id}"><span aria-hidden="true">${esc(p.name.slice(0, 1).toUpperCase())}</span>${esc(p.name)}</button>`).join('')}</div>
    <p class="who-note">Solo se pregunta una vez. Puedes cambiarlo en Ajustes.</p>
  </div></div>`;
}
function viewLock() {
  return `<div class="full olive"><div class="inner" style="justify-content:center">
    <p class="pin-title">Introduce tu PIN</p><p class="pin-sub" id="pin-msg"></p>
    <div id="pin-dots">${dotsHTML(pinEntry.length)}</div>
    ${keypadHTML()}
    <div class="pin-forgot"><button data-act="pin-forgot">He olvidado el PIN</button></div>
  </div></div>`;
}
function bindLock() {
  pinEntry = '';
  const onKey = async (k) => {
    if (k === 'del') pinEntry = pinEntry.slice(0, -1);
    else if (pinEntry.length < 4) pinEntry += k;
    $('#pin-dots').innerHTML = dotsHTML(pinEntry.length);
    if (pinEntry.length === 4) {
      const ok = (await hashPin(pinEntry)) === S.settings.pinHash;
      if (ok) { UI.locked = false; pinEntry = ''; render(); }
      else { $('.pin-dots').classList.add('shake'); $('#pin-msg').textContent = 'PIN incorrecto. Prueba otra vez.'; setTimeout(() => { pinEntry = ''; const d = $('#pin-dots'); if (d) d.innerHTML = dotsHTML(0); }, 400); }
    }
  };
  $$('.key').forEach((b) => b.addEventListener('click', () => onKey(b.dataset.key)));
}
document.addEventListener('keydown', (e) => {
  if (!UI.locked || !S.onboarded) return;
  if (/^\d$/.test(e.key)) $(`.key[data-key="${e.key}"]`)?.click();
  if (e.key === 'Backspace') $('.key[data-key="del"]')?.click();
});
function openPinSetup(change = false) {
  let first = '', entry = '';
  openSheet(`<div class="sheet-head"><h2>${change ? 'Nuevo PIN' : 'Crea tu PIN'}</h2>${closeBtn()}</div>
    <div class="full olive" style="min-height:auto;border-radius:18px;padding:24px 10px 26px">
      <p class="pin-title" id="ps-title">Elige 4 cifras</p><p class="pin-sub" id="ps-msg">Si lo olvidas, podrás quitarlo sin perder tus datos.</p>
      <div id="ps-dots">${dotsHTML(0)}</div>${keypadHTML()}</div>`, (root) => {
    $$('.key', root).forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.key;
      if (k === 'del') entry = entry.slice(0, -1); else if (entry.length < 4) entry += k;
      $('#ps-dots', root).innerHTML = dotsHTML(entry.length);
      if (entry.length < 4) return;
      if (!first) { first = entry; entry = ''; setTimeout(() => { $('#ps-dots', root).innerHTML = dotsHTML(0); $('#ps-title', root).textContent = 'Repítelo'; $('#ps-msg', root).textContent = ''; }, 180); return; }
      if (entry === first) {
        S.settings.pinHash = await hashPin(entry); save(); closeSheet(); render(); toast('PIN activado');
      } else {
        first = ''; entry = '';
        $('#ps-title', root).textContent = 'No coinciden. Elige 4 cifras';
        setTimeout(() => { $('#ps-dots', root).innerHTML = dotsHTML(0); }, 200);
      }
    }));
  });
}

/* ════════════════════════════════════════════════════════════
   HOJAS (formularios)
   ════════════════════════════════════════════════════════════ */
const sheetRoot = $('#sheet-root');
let sheetCleanup = null;
let sheetReturn = null; // si se cierra sin terminar, vuelve a la hoja anterior
function closeBtn() { return `<button class="icon-btn" data-act="close-sheet" aria-label="Cerrar">${icon('close')}</button>`; }
function openSheet(html, onMount) {
  typedInputs.clear();
  sheetReturn = null;
  sheetRoot.innerHTML = `<div class="sheet-backdrop" data-act="backdrop"><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div></div>`;
  document.body.style.overflow = 'hidden';
  const root = $('.sheet', sheetRoot);
  if (onMount) sheetCleanup = onMount(root) || null;
}
function closeSheet() {
  if (typeof sheetCleanup === 'function') sheetCleanup();
  sheetCleanup = null;
  sheetRoot.innerHTML = '';
  document.body.style.overflow = '';
}
function confirmSheet({ title, text, ok = 'Aceptar', danger = false }) {
  return new Promise((resolve) => {
    openSheet(`<div class="sheet-head"><h2>${esc(title)}</h2>${closeBtn()}</div>
      <p style="margin:0 0 18px;font-size:14px;color:var(--ink-2)">${text}</p>
      <div class="btn-row"><button class="btn ghost" data-r="0">Cancelar</button><button class="btn ${danger ? 'danger' : ''}" data-r="1">${esc(ok)}</button></div>`, (root) => {
      $$('[data-r]', root).forEach((b) => b.addEventListener('click', () => { obs.disconnect(); closeSheet(); resolve(b.dataset.r === '1'); }));
      const obs = new MutationObserver(() => { if (!sheetRoot.innerHTML || !sheetRoot.contains(root)) { obs.disconnect(); resolve(false); } });
      obs.observe(sheetRoot, { childList: true });
    });
  });
}

/* ── Movimiento ─────────────────────────────────────────── */
/** Una cuenta que empezó a 0 puede contar desde antes; si tenía saldo, ese saldo ya incluye lo anterior */
const canStartEarlier = (a) => !a.initial && !a.openGain && !a.rentas;
function openTxForm(existing = null, preset = {}) {
  if (!existing && !activeAccounts().length) { toast('Primero añade una cuenta'); UI.tab = 'cuentas'; render(); setTimeout(() => openAccountForm(), 200); return; }
  const t = existing ? { ...existing, type: existing.type === 'traspaso' && existing.inv ? 'inversion' : existing.type } : {
    id: null, type: preset.type || 'gasto', amount: preset.amount ? round2(preset.amount) : '', date: preset.date || today(), categoryId: null, note: preset.note || '',
    accountId: preset.accountId || null, toAccountId: preset.toAccountId || null, who: preset.who || ''
  };
  const draw = (root) => {
    // al editar, la cuenta del movimiento sigue en la lista aunque esté cerrada
    const all = S.accounts.filter((a) => !a.archived || (existing && (a.id === existing.accountId || a.id === existing.toAccountId)));
    const cuentas = all.filter((a) => !isInv(a));
    const sel = (list, val, name) => `<select class="input" data-f="${name}">${BLOCKS.map((b) => {
      const items = list.filter((x) => x.block === b.id);
      if (!items.length) return '';
      return `<optgroup label="${b.id} · ${b.name}">${items.map((a) => `<option value="${a.id}" ${a.id === val ? 'selected' : ''}>${esc(a.name)}${a.archived ? ' (cerrada)' : ''}</option>`).join('')}</optgroup>`;
    }).join('')}</select>`;
    const invs = all.filter(isInv);
    if (t.type === 'inversion') {
      if (!cuentas.some((a) => a.id === t.accountId)) t.accountId = S.settings.lastAccount.inversion && cuentas.some((a) => a.id === S.settings.lastAccount.inversion) ? S.settings.lastAccount.inversion : (cuentas[0] || {}).id;
      if (!invs.some((a) => a.id === t.toAccountId)) t.toAccountId = (invs[0] || {}).id || null;
    }
    if (t.type === 'gasto' && !cuentas.some((a) => a.id === t.accountId)) t.accountId = S.settings.lastAccount.gasto && cuentas.some((a) => a.id === S.settings.lastAccount.gasto) ? S.settings.lastAccount.gasto : (cuentas[0] || {}).id;
    if (t.type !== 'gasto' && t.type !== 'inversion' && !all.some((a) => a.id === t.accountId)) t.accountId = S.settings.lastAccount[t.type] && all.some((a) => a.id === S.settings.lastAccount[t.type]) ? S.settings.lastAccount[t.type] : (all[0] || {}).id;
    if (t.type === 'traspaso' && (!t.toAccountId || t.toAccountId === t.accountId)) t.toAccountId = (all.find((a) => a.id !== t.accountId) || {}).id;
    const a = acc(t.accountId);
    const early = a && t.date < a.start;
    const isMoveNow = t.type === 'traspaso' || t.type === 'inversion';
    const dest = isMoveNow ? acc(t.toAccountId) : null;
    const lateDest = dest && t.date < dest.start ? dest : null;
    const into = isMoveNow ? dest : t.type === 'ingreso' ? a : null;
    const valuedToday = !existing && into && isInv(into) && S.valuations.some((v) => v.accountId === into.id && v.date === t.date);
    const canWho = duo() && (t.type === 'gasto' || t.type === 'ingreso'), mine = canWho && !!person(t.who);
    let catHTML = '';
    if (mine) catHTML = '';
    else if (t.type === 'gasto') {
      catHTML = groups().map((g) => `<div class="cat-group-label">${g.name}</div><div class="cat-grid">${S.categories.filter((c) => c.kind === 'gasto' && c.group === g.id && (c.system !== 'budget' || t.categoryId === c.id)).map((c) => `<button type="button" class="cat-btn" data-cat-pick="${c.id}" aria-pressed="${t.categoryId === c.id}">${esc(c.name).replace(/\//g, '/<wbr>')}</button>`).join('')}</div>`).join('')
        + (potCats().length ? `<div class="cat-group-label">Bolsas · se paga de lo apartado</div><div class="cat-grid">${potCats().map((c) => `<button type="button" class="cat-btn" data-cat-pick="${c.id}" aria-pressed="${t.categoryId === c.id}">${esc(c.name).replace(/\//g, '/<wbr>')}</button>`).join('')}</div>` : '')
        + (otroCat() ? `<div class="cat-group-label">No previsto</div><div class="cat-grid"><button type="button" class="cat-btn" data-cat-pick="${otroCat().id}" aria-pressed="${t.categoryId === otroCat().id}">Otro</button></div>` : '');
    } else if (t.type === 'ingreso') {
      catHTML = `<div class="cat-grid">${S.categories.filter((c) => c.kind === 'ingreso').map((c) => `<button type="button" class="cat-btn" data-cat-pick="${c.id}" aria-pressed="${t.categoryId === c.id}">${esc(c.name).replace(/\//g, '/<wbr>')}</button>`).join('')}</div>`;
    }
    root.innerHTML = `<div class="sheet-grip"></div><div class="sheet-head"><h2>${t.id ? 'Editar movimiento' : 'Apuntar'}</h2>${closeBtn()}</div>
      <form class="form" id="tx-form" novalidate>
        <div class="seg" role="group" aria-label="Tipo" style="align-self:center">
          ${[['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['traspaso', 'Traspaso'], ['inversion', 'Inversión']].map(([k, l]) => `<button type="button" data-type="${k}" aria-pressed="${t.type === k}">${l}</button>`).join('')}
        </div>
        <div class="amount-wrap"><input class="input amount num" id="tx-amount" inputmode="decimal" placeholder="0,00 €" value="${t.amount === '' ? '' : numInput(t.amount)}" aria-label="Importe" autocomplete="off"></div>
        ${t.type === 'traspaso' ? `<p class="hint" style="margin:-6px 0 0;text-align:center;font-size:12px;color:var(--ink-3)">Para mover dinero entre tus cuentas. No cuenta como gasto.</p>` : ''}
        ${t.type === 'inversion' ? `<p class="hint" style="margin:-6px 0 0;text-align:center;font-size:12px;color:var(--ink-3)">Sale de tu cuenta y entra en una de tus inversiones. No cuenta como gasto.</p>` : ''}
        ${canWho ? `<div class="field"><span class="field-label">¿Común o personal?</span><div class="seg seg-who" role="group" aria-label="De quién es">${[['', 'Común'], [me(), 'Personal']].map(([k, l]) => `<button type="button" data-who="${k}" aria-pressed="${(person(t.who) ? t.who : '') === k}">${esc(l)}</button>`).join('')}</div>
          ${mine ? `<p class="hint">${t.type === 'gasto' ? 'Solo lo ves tú, en Personal. No cuenta en lo común.' : 'Dinero tuyo que entra en la cuenta. Solo lo ves tú, en Personal.'}</p>` : ''}</div>` : ''}
        ${catHTML ? `<div class="field"><span class="field-label">Categoría</span>${catHTML}</div>` : ''}
        ${t.type === 'inversion'
          ? `<div class="field"><label>Sale de</label>${cuentas.length ? sel(cuentas, t.accountId, 'accountId') : '<p class="hint" style="color:var(--bad)">Añade antes una cuenta.</p>'}</div>
             <div class="field"><label>¿A qué inversión va?</label>${invs.length ? sel(invs, t.toAccountId, 'toAccountId') : '<p class="hint">Aún no tienes inversiones. Créala aquí mismo.</p>'}
               ${t.id ? '' : `<button type="button" class="add-in-block" data-new-inv style="margin-top:4px">${icon('plus')}<span>Nueva inversión</span></button>`}</div>`
          : t.type === 'traspaso'
          ? `<div class="two"><div class="field"><label>Desde</label>${sel(all, t.accountId, 'accountId')}</div><div class="field"><label>Hacia</label>${sel(all.filter((x) => x.id !== t.accountId), t.toAccountId, 'toAccountId')}</div></div>`
          : `<div class="field"><label>Cuenta</label>${sel(t.type === 'gasto' ? cuentas : all, t.accountId, 'accountId')}</div>`}
        <div class="two">
          <div class="field"><label for="tx-date">Fecha</label><input type="date" class="input" id="tx-date" value="${t.date}"></div>
          <div class="field"><label for="tx-note">${mine ? 'Concepto' : 'Nota'}</label><input class="input" id="tx-note" value="${esc(t.note)}" placeholder="Opcional" maxlength="80"></div>
        </div>
        ${early ? `<p class="hint" style="margin:0;font-size:12px;color:var(--gold-dark)">«${esc(a.name)}» empieza a contar el ${shortDate(a.start)}. Este movimiento sale en tus gastos e ingresos, pero no cambia su saldo.</p>` : ''}
        ${lateDest ? `<p class="hint" id="tx-late" style="margin:0;font-size:12px;color:var(--gold-dark)">${canStartEarlier(lateDest) ? `«${esc(lateDest.name)}» empezaba a contar el ${shortDate(lateDest.start)} con 0 €. Al guardar, contará desde el ${shortDate(t.date)} para que entre este dinero.` : `«${esc(lateDest.name)}» empieza a contar el ${shortDate(lateDest.start)} con ${money(lateDest.initial)}. Se entiende que ese saldo ya incluía este dinero, así que no se suma otra vez.`}</p>` : ''}
        ${valuedToday ? `<p class="hint" id="tx-valued" style="margin:0;font-size:12px;color:var(--gold-dark)">Ya pusiste el valor de «${esc(into.name)}» ese día. Este dinero se sumará a ese valor. Si ya lo incluía, vuelve a poner el valor después de guardar.</p>` : ''}
        <p class="form-error" id="tx-err" hidden></p>
        ${t.id ? `<button class="btn danger block" type="button" data-del>Eliminar movimiento</button>` : ''}
        <div class="sticky-save"><button class="btn block" type="submit">${t.id ? 'Guardar cambios' : 'Guardar'}</button></div>
      </form>`;
    const amountEl = $('#tx-amount', root);
    const keep = () => { t.amount = amountEl.value === '' ? '' : (isFinite(parseAmount(amountEl.value)) ? parseAmount(amountEl.value) : t.amount); t.date = $('#tx-date', root).value || today(); t.note = $('#tx-note', root).value; };
    $$('[data-type]', root).forEach((b) => b.addEventListener('click', () => { keep(); if (t.type !== b.dataset.type) { t.type = b.dataset.type; t.categoryId = null; } draw(root); }));
    $$('[data-who]', root).forEach((b) => b.addEventListener('click', () => { keep(); t.who = b.dataset.who; if (t.who) { t.categoryId = null; const own = !t.id && ownAccount(t.who); if (own) t.accountId = own.id; } draw(root); }));
    $$('[data-cat-pick]', root).forEach((b) => b.addEventListener('click', () => {
      t.categoryId = b.dataset.catPick; $$('[data-cat-pick]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      // pago de una bolsa: propone la cuenta donde está guardada
      const pc = cat(t.categoryId), pp = !t.id && isPot(pc) && S.settings.pots ? S.settings.pots[pc.id] : null;
      const se = $('select[data-f="accountId"]', root);
      if (pp && pp.accountId && se && Array.from(se.options).some((o) => o.value === pp.accountId)) { se.value = pp.accountId; t.accountId = pp.accountId; }
    }));
    $$('select[data-f]', root).forEach((s) => s.addEventListener('change', () => { keep(); t[s.dataset.f] = s.value; draw(root); }));
    $('#tx-date', root).addEventListener('change', () => { keep(); draw(root); });
    $('#tx-form', root).addEventListener('submit', (e) => {
      e.preventDefault(); keep();
      const err = $('#tx-err', root);
      const amount = parseAmount(amountEl.value);
      const fail = (m) => { err.textContent = m; err.hidden = false; };
      // en negativo solo lo que ya lo estaba: devoluciones y meses en negativo
      if (!isFinite(amount) || amount === 0 || (amount < 0 && !(existing && existing.amount < 0 && existing.type === t.type))) return fail('Escribe un importe mayor que cero.');
      const personal = duo() && (t.type === 'gasto' || t.type === 'ingreso') && !!person(t.who);
      if (!personal && t.type !== 'traspaso' && t.type !== 'inversion' && !t.categoryId) return fail('Elige una categoría.');
      if (!t.accountId) return fail('Elige una cuenta.');
      if (t.type === 'inversion' && (!t.toAccountId || !isInv(acc(t.toAccountId)))) return fail('Elige a qué inversión va, o crea una nueva.');
      if (t.type === 'traspaso' && (!t.toAccountId || t.toAccountId === t.accountId)) return fail('Elige dos cuentas distintas.');
      const isMove = t.type === 'traspaso' || t.type === 'inversion';
      const rec = { id: t.id || uid(), type: isMove ? 'traspaso' : t.type, amount, date: t.date, accountId: t.accountId, toAccountId: isMove ? t.toAccountId : null,
        categoryId: isMove ? null : t.categoryId, note: t.note.trim(), at: existing ? existing.at : Date.now() };
      if (t.type === 'inversion') rec.inv = true;
      if (personal) { rec.who = t.who; rec.categoryId = null; }
      if (existing && existing.approx && existing.date === rec.date) rec.approx = true;
      if (existing && existing.planId && existing.type === rec.type && existing.categoryId === rec.categoryId) rec.planId = existing.planId;
      if (preset.pendingId) S.pending = S.pending.filter((x) => x.id !== preset.pendingId);
      if (existing && existing.srcId && rec.type === 'ingreso') { rec.auto = true; rec.srcId = existing.srcId; }
      const dst = isMove ? acc(rec.toAccountId) : null;
      if (dst && rec.date < dst.start && canStartEarlier(dst)) dst.start = rec.date;
      const cycle = (payCycle() || {}).at, checks = S.txns.some((x) => x.planId && inCycle(x)), twice = !existing && rec.type === 'gasto' && !personal && planTx(rec.categoryId);
      if (existing) S.txns = S.txns.map((x) => x.id === rec.id ? rec : x); else S.txns.push(rec);
      const restarted = checks && isPayroll(rec) && (payCycle() || {}).at !== cycle;
      if (!personal) S.settings.lastAccount[t.type] = t.accountId;
      save(); closeSheet();
      const future = rec.date > today();
      if (ymOf(rec.date) <= currentYM() || UI.tab === 'movs') UI.month = ymOf(rec.date);
      syncRentas();
      render(); toast(restarted ? 'Nómina apuntada. Los checks del Plan empiezan de nuevo' : twice ? `Apuntado. Ojo: ${cat(rec.categoryId).name} ya estaba marcado en el Plan` : existing ? 'Cambios guardados' : future ? `Apuntado para el ${shortDate(rec.date)}` : t.type === 'inversion' ? `Inversión apuntada en ${acc(rec.toAccountId).name}` : 'Apuntado');
    });
    $('[data-new-inv]', root)?.addEventListener('click', () => {
      keep();
      const err = $('#tx-err', root);
      if (!(Number(t.amount) > 0) || !t.accountId) { err.textContent = 'Escribe primero cuánto inviertes y de qué cuenta sale.'; err.hidden = false; return; }
      const draft = { type: 'inversion', amount: t.amount, date: t.date, note: t.note, accountId: t.accountId };
      closeSheet();
      openAccountForm(null, { kind: 'inversion', block: 2, invFlow: draft });
      sheetReturn = () => openTxForm(null, draft);
    });
    const del = $('[data-del]', root);
    if (del) del.addEventListener('click', async () => {
      if (await confirmSheet({ title: 'Eliminar movimiento', text: `Se quitará de tus cuentas y de tus gastos. ${duo() ? 'Hasta que cierres la app puedes deshacerlo en los tres puntos.' : 'No se puede deshacer.'}`, ok: 'Eliminar', danger: true })) {
        S.txns = S.txns.filter((x) => x.id !== existing.id); save(); render(); toast('Movimiento eliminado');
      }
    });
    return amountEl;
  };
  openSheet('', (root) => { draw(root); });
}

/* ── Cuenta / inversión ─────────────────────────────────── */
function openAccountForm(existing = null, preset = {}) {
  const flow = preset.invFlow || null;
  const kind0 = flow ? 'inversion' : preset.kind || (preset.block && preset.block > 1 ? 'inversion' : 'cuenta');
  const blk0 = kind0 === 'inversion' ? (preset.block && preset.block > 1 ? preset.block : 2) : 1;
  const a = existing ? JSON.parse(JSON.stringify(existing)) : {
    id: null, kind: kind0, name: '', use: 'liquidez', block: blk0, type: kind0 === 'inversion' ? INV_TYPES[blk0][0] : '',
    initial: '', start: today(), currentValue: '', rentas: null, platform: preset.platform || '', purpose: '', owner: ''
  };
  if (!a.id && a.block === 3 && FIXED_TYPES.includes(a.type)) a.rentas = newRentas();
  let payTouched = !!(existing && existing.rentas);
  const used = !!(existing && accountUsed(existing.id));
  const cuentas = () => activeAccounts().filter((x) => x.kind === 'cuenta');

  const typeField = () => {
    const list = INV_TYPES[a.block] || [];
    const other = a.typeOther || (a.type && !list.includes(a.type));
    return `<div class="field"><label for="a-type">Tipo de inversión</label><select id="a-type" class="input">${list.map((t) => `<option ${!other && t === a.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}<option value="__otro" ${other ? 'selected' : ''}>Otro…</option></select>
      ${other ? `<input id="a-type-other" class="input" value="${esc(list.includes(a.type) ? '' : a.type)}" placeholder="Escribe el tipo, por ejemplo Fondo de renta fija" maxlength="40">` : ''}</div>`;
  };
  if (flow) { a.initial = 0; a.start = flow.date; }
  const capitalForm = () => flow ? Number(flow.amount) : used ? rentasCapital(existing) : Number(a.initial);
  const draw = (root) => {
    const isR = !!isRenta(a);
    const r = a.rentas || {};
    if (isR && r.every && !payTouched) r.payAmount = suggestedPay(capitalForm(), r.rate, r.every) || '';
    if (isR && r.every && !r.payAccountId) r.payAccountId = (cuentas().find((x) => x.use === 'liquidez') || cuentas()[0] || {}).id || null;
    const preview = () => {
      if (!isR || !(capitalForm() > 0) || !(r.rate > 0) || !r.end || r.end <= a.start) return '';
      const tmp = { ...a, initial: capitalForm(), rentas: { ...r, payAmount: Number(r.payAmount) || 0 } };
      const total = r.every === 0 ? round2(tmp.initial * r.rate * daysBetween(a.start, r.end) / 365) : round2(payDates(tmp).length * (Number(r.payAmount) || 0));
      const n = r.every ? payDates(tmp).length : 1;
      return `<div class="earn-fact" style="margin:0"><b class="num">${money(total)}</b><span>de intereses en total${r.every ? `, en ${n} cobro${n === 1 ? '' : 's'}` : ', al vencer'} hasta el ${shortDate(r.end)}</span></div>`;
    };
    root.innerHTML = `<div class="sheet-grip"></div><div class="sheet-head"><h2>${a.id ? 'Editar' : flow ? 'Nueva inversión' : 'Nueva cuenta o inversión'}</h2>${closeBtn()}</div>
      <form class="form" id="acc-form" novalidate>
        ${a.id ? '' : `<div class="field"><label for="a-where">Pilar</label><select id="a-where" class="input">${BLOCKS.map((b) => `<option value="${b.id}" ${b.id === a.block ? 'selected' : ''}>${b.id} · ${b.name}</option>`).join('')}</select>
          <p class="hint">${a.block === 1 ? 'Tu dinero disponible: cuentas y productos 100 % líquidos.' : `${BLOCKS.find((b) => b.id === a.block).desc}.`}</p></div>`}
        ${flow ? `<div class="banner" style="margin:0"><p><b>Vas a invertir ${money(flow.amount)}</b>Desde ${esc((acc(flow.accountId) || {}).name || '')}, el ${shortDate(flow.date)}. Elige en qué pilar va y qué es.</p></div>` : ''}
        ${a.block === 1 && !a.id && !flow ? `<div class="seg" role="group" aria-label="Qué es" style="align-self:center">
          <button type="button" data-kind="cuenta" aria-pressed="${a.kind === 'cuenta'}">Cuenta</button>
          <button type="button" data-kind="inversion" aria-pressed="${a.kind === 'inversion'}">Inversión líquida</button></div>` : ''}
        <div class="field"><label for="a-name">Nombre</label><input id="a-name" class="input" value="${esc(a.name)}" placeholder="${a.kind === 'cuenta' ? 'Por ejemplo, Cuenta nómina' : isR ? 'Por ejemplo, Depósito Banco X' : a.block === 1 ? 'Por ejemplo, Fondo monetario X' : a.block === 2 ? 'Por ejemplo, Fondo indexado X' : 'Por ejemplo, Oro físico'}" maxlength="40"></div>
        ${a.kind === 'inversion' ? typeField() : ''}
        ${duo() ? `${a.kind === 'inversion' ? `<div class="field"><label for="a-platform">¿En qué plataforma está?</label><input id="a-platform" class="input" list="plat-list" value="${esc(a.platform || '')}" placeholder="Por ejemplo, tu banco o bróker" maxlength="40"><datalist id="plat-list">${[...new Set(activeAccounts().filter((x) => x.kind === 'cuenta' || x.platform).map(platformOf))].map((p) => `<option value="${esc(p)}">`).join('')}</datalist></div>` : `<div class="field"><label for="a-purpose">Para qué la usáis</label><input id="a-purpose" class="input" value="${esc(a.purpose || '')}" placeholder="Opcional" maxlength="120"></div>
        <div class="field"><label for="a-avail">¿Este dinero está disponible?</label><select id="a-avail" class="input">${AVAIL.map(([k, l]) => `<option value="${k}" ${k === availMode(a) ? 'selected' : ''}>${l}</option>`).join('')}</select><p class="hint">Lo que tiene que haber sale del Plan.</p></div>`}
        <div class="field"><label for="a-owner">A nombre de</label><select id="a-owner" class="input"><option value="">Los dos</option>${S.people.map((p) => `<option value="${p.id}" ${p.id === a.owner ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : ''}
        ${a.block === 3 && !a.id ? `<div class="field"><label>¿Tiene un interés y un vencimiento fijados?</label><div class="seg" role="group" aria-label="Interés y vencimiento fijados" style="align-self:flex-start">
          <button type="button" data-fixed="1" aria-pressed="${isR}">Sí</button>
          <button type="button" data-fixed="" aria-pressed="${!isR}">No</button></div></div>` : ''}
        ${a.block === 1 ? `<div class="field"><label for="a-use">¿Para qué es?</label><select id="a-use" class="input">${CUENTA_USES.map((u) => `<option value="${u.id}" ${u.id === a.use ? 'selected' : ''}>${u.name}</option>`).join('')}</select>
              <p class="hint">${useOf(a).desc}.</p></div>` : ''}
        ${a.id && a.kind === 'inversion' && !isR ? `<div class="field"><label for="a-block">Pilar</label><select id="a-block" class="input">${BLOCKS.map((b) => `<option value="${b.id}" ${b.id === a.block ? 'selected' : ''}>${b.id} · ${b.name}</option>`).join('')}</select></div>` : ''}
        ${isPrivate(a) && !isR ? `<div class="two"><div class="field"><label for="a-ends">Cuándo acaba</label><input id="a-ends" type="month" class="input" value="${esc(a.ends || '')}"></div>
          <div class="field"><label for="a-yield">Rentabilidad en total</label><input id="a-yield" class="input num" inputmode="decimal" value="${a.yieldTotal ? numInput(a.yieldTotal * 100) : ''}" placeholder="En %, opcional"></div></div>` : ''}
        ${flow ? '' : used ? `<p class="hint" style="font-size:12px;color:var(--ink-3)">${isR ? 'Capital' : 'Saldo inicial'}: ${money(a.initial)} desde el ${shortDate(a.start)}. Para corregir el saldo, apunta un movimiento.</p>` : `
        <div class="two">
          <div class="field"><label for="a-initial">${a.kind === 'cuenta' ? 'Saldo' : isR ? 'Capital invertido' : 'Lo que has aportado'}</label><input id="a-initial" class="input num" inputmode="decimal" value="${a.initial === '' ? '' : numInput(a.initial)}" placeholder="0,00"></div>
          <div class="field"><label for="a-start">${isR ? 'Fecha de inicio' : 'A fecha de'}</label><input id="a-start" type="date" class="input" value="${a.start}"></div>
        </div>
        ${a.kind === 'inversion' && !isR && !a.id ? `<div class="field"><label for="a-value">Lo que vale ese día</label><input id="a-value" class="input num" inputmode="decimal" value="${a.currentValue === '' ? '' : numInput(a.currentValue)}" placeholder="Si no lo sabes, déjalo vacío"><p class="hint">Si vale más o menos de lo que has metido, ponlo aquí y verás tu rentabilidad.</p></div>` : ''}`}
        ${isR ? `
        <div class="two">
          <div class="field"><label for="r-rate">Interés anual</label><input id="r-rate" class="input num" inputmode="decimal" value="${r.rate === '' ? '' : String(round2(r.rate * 10000) / 100).replace('.', ',')}" placeholder="Por ejemplo, 3,5"><p class="hint">En %, el que te da el producto.</p></div>
          <div class="field"><label for="r-end">Vence el</label><input id="r-end" type="date" class="input" value="${r.end || ''}"></div>
        </div>
        <div class="field"><label for="r-every">¿Cuándo cobras los intereses?</label><select id="r-every" class="input">${FREQS.map((f) => `<option value="${f.every}" ${f.every === r.every ? 'selected' : ''}>${f.name}</option>`).join('')}</select></div>
        ${r.every ? `<div class="two">
          <div class="field"><label for="r-pay">Cobras cada vez</label><input id="r-pay" class="input num" inputmode="decimal" value="${r.payAmount === '' ? '' : numInput(r.payAmount)}" placeholder="0,00"><p class="hint">Calculado con el interés. Cámbialo si tu producto paga otra cantidad.</p></div>
          <div class="field"><label for="r-acc">Te lo ingresan en</label>${cuentas().length ? `<select id="r-acc" class="input">${cuentas().map((x) => `<option value="${x.id}" ${x.id === r.payAccountId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : `<p class="hint" style="color:var(--bad)">Primero añade una cuenta del pilar 1.</p>`}</div>
        </div>
        <p class="hint" style="margin:-6px 0 0;font-size:12px;color:var(--ink-3)">La app apuntará sola cada cobro como ingreso en esa cuenta.</p>`
        : `<p class="hint" style="margin:-6px 0 0;font-size:12px;color:var(--ink-3)">Los intereses se van sumando al valor día a día y los cobras todos al vencer.</p>`}
        <div id="r-preview">${preview()}</div>` : ''}
        ${!used && !flow ? `<p class="hint" style="font-size:12px;color:var(--ink-3);margin:-4px 0 0">${isR ? 'Si empezó antes de hoy, pon la fecha real: la app apuntará los cobros que ya has recibido.' : '¿Quieres meter meses anteriores? Pon una fecha pasada y el saldo que tenías entonces.'}</p>` : ''}
        <p class="form-error" id="a-err" hidden></p>
        <button class="btn block" type="submit">${a.id ? 'Guardar cambios' : 'Añadir'}</button>
        ${a.id ? (used
          ? `<button class="btn ghost block" type="button" data-archive>${a.archived ? 'Reabrir' : 'Cerrar'}</button>`
          : `<button class="btn danger block" type="button" data-del>Eliminar</button>`) : ''}
      </form>`;
    const keep = () => {
      a.name = $('#a-name', root).value;
      for (const k of ['platform', 'purpose', 'owner', 'avail']) if ($(`#a-${k}`, root)) a[k] = $(`#a-${k}`, root).value;
      if ($('#a-ends', root)) { const e = $('#a-ends', root).value, y = parseAmount($('#a-yield', root).value || '0'); a.ends = /^\d{4}-\d{2}$/.test(e) ? e : ''; a.yieldTotal = isFinite(y) && y > 0 ? round2(y * 100) / 10000 : 0; }
      if ($('#a-use', root)) { a.use = $('#a-use', root).value; if (a.kind === 'cuenta') a.type = useOf(a).name; }
      if ($('#a-block', root)) a.block = Number($('#a-block', root).value);
      if ($('#a-type', root)) {
        const v = $('#a-type', root).value;
        if (v === '__otro') { a.typeOther = true; a.type = $('#a-type-other', root) ? $('#a-type-other', root).value : ''; }
        else { a.typeOther = false; a.type = v; }
      }
      if ($('#a-initial', root)) { a.initial = $('#a-initial', root).value === '' ? '' : parseAmount($('#a-initial', root).value); a.start = $('#a-start', root).value || today(); }
      if ($('#a-value', root)) a.currentValue = $('#a-value', root).value === '' ? '' : parseAmount($('#a-value', root).value);
      if (a.rentas && $('#r-rate', root)) {
        const pr = parseAmount($('#r-rate', root).value); a.rentas.rate = isFinite(pr) ? round2(pr / 100 * 10000) / 10000 : '';
        a.rentas.end = $('#r-end', root).value;
        a.rentas.every = Number($('#r-every', root).value);
        if ($('#r-pay', root)) { const v = parseAmount($('#r-pay', root).value); a.rentas.payAmount = isFinite(v) ? v : ''; }
        if ($('#r-acc', root)) a.rentas.payAccountId = $('#r-acc', root).value;
      }
    };
    $('#a-where', root)?.addEventListener('change', (e) => {
      keep(); const b = Number(e.target.value); a.typeOther = false;
      if (b === 1 && flow) { a.kind = 'inversion'; a.block = 1; a.rentas = null; a.type = INV_TYPES[1][0]; if (!a.use) a.use = 'liquidez'; }
      else if (b === 1) { a.kind = 'cuenta'; a.block = 1; a.rentas = null; a.type = useOf(a).name; }
      else {
        a.kind = 'inversion'; a.block = b; a.type = INV_TYPES[b][0];
        a.rentas = FIXED_TYPES.includes(a.type) ? (a.rentas || newRentas()) : null;
      }
      draw(root);
    });
    $$('[data-kind]', root).forEach((btn) => btn.addEventListener('click', () => {
      keep(); a.kind = btn.dataset.kind; a.typeOther = false;
      a.type = a.kind === 'cuenta' ? useOf(a).name : INV_TYPES[1][0];
      draw(root);
    }));
    $('#a-use', root)?.addEventListener('change', () => { keep(); draw(root); });
    $('#a-type', root)?.addEventListener('change', () => {
      keep(); if (!a.id && a.block === 3 && !a.typeOther) a.rentas = FIXED_TYPES.includes(a.type) ? (a.rentas || newRentas()) : null;
      draw(root);
    });
    $$('[data-fixed]', root).forEach((btn) => btn.addEventListener('click', () => { keep(); a.rentas = btn.dataset.fixed ? (a.rentas || newRentas()) : null; draw(root); }));
    $('#a-block', root)?.addEventListener('change', () => {
      keep(); if (!a.typeOther) a.type = INV_TYPES[a.block][0];
      if (a.block === 1 && !a.use) a.use = 'liquidez';
      a.rentas = null; // al editar, solo se cambia de pilar lo que no tiene interés fijado
      draw(root);
    });
    const refreshPreview = () => { keep(); if (a.rentas && a.rentas.every && !payTouched && $('#r-pay', root)) { a.rentas.payAmount = suggestedPay(capitalForm(), a.rentas.rate, a.rentas.every) || ''; $('#r-pay', root).value = a.rentas.payAmount === '' ? '' : numInput(a.rentas.payAmount); } const pv = $('#r-preview', root); if (pv) pv.innerHTML = preview(); };
    ['#a-initial', '#r-rate', '#r-end', '#a-start'].forEach((s) => $(s, root)?.addEventListener('input', refreshPreview));
    $('#r-pay', root)?.addEventListener('input', () => { payTouched = true; keep(); const pv = $('#r-preview', root); if (pv) pv.innerHTML = preview(); });
    $('#r-every', root)?.addEventListener('change', () => { keep(); payTouched = false; draw(root); });
    $('#acc-form', root).addEventListener('submit', (e) => {
      e.preventDefault(); keep();
      const err = $('#a-err', root); const fail = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: 'center' }); };
      if (!a.name.trim()) return fail('Ponle un nombre.');
      if (a.kind === 'inversion' && !String(a.type || '').trim()) return fail('Escribe el tipo de inversión.');
      if (a.initial !== '' && !isFinite(a.initial)) return fail('Revisa el importe.');
      if (a.currentValue !== '' && a.currentValue !== undefined && !isFinite(a.currentValue)) return fail('Revisa el valor.');
      const isR = !!isRenta(a);
      if (isR) {
        const r = a.rentas;
        if (!(capitalForm() > 0)) return fail('Escribe el capital invertido.');
        if (!(r.rate > 0 && r.rate < 1)) return fail('Escribe el interés anual, por ejemplo 3,5.');
        if (!r.end || r.end <= a.start) return fail('La fecha de vencimiento tiene que ser posterior a la de inicio.');
        if (r.every) {
          if (!(r.payAmount > 0)) return fail('Escribe cuánto cobras cada vez.');
          if (!r.payAccountId || !acc(r.payAccountId)) return fail('Elige en qué cuenta te ingresan los intereses.');
          if (!payDates({ ...a, rentas: r }).length) return fail('Con esas fechas no hay ningún cobro. Revisa el vencimiento o la frecuencia.');
        }
      }
      const rentas = isR ? { rate: a.rentas.rate, end: a.rentas.end, every: a.rentas.every, payAmount: a.rentas.every ? round2(a.rentas.payAmount) : 0, payAccountId: a.rentas.every ? a.rentas.payAccountId : null, paidUntil: existing && existing.rentas ? existing.rentas.paidUntil : null } : null;
      const extra = { platform: a.kind === 'inversion' ? (a.platform || '').trim() : '', purpose: (a.purpose || '').trim(), owner: a.owner || '' };
      if (duo() && a.kind === 'cuenta') extra.avail = availMode(a);
      if (isPrivate(a) && !isR) { extra.ends = a.ends || ''; extra.yieldTotal = a.yieldTotal || 0; }
      if (existing) {
        // si cambia el nombre de la cuenta, lo invertido en ella la sigue
        if (existing.kind === 'cuenta') for (const x of S.accounts) if (x.platform && x.platform === existing.name) x.platform = a.name.trim();
        S.accounts = S.accounts.map((x) => x.id === a.id ? { ...x, ...extra, name: a.name.trim(), use: a.block === 1 ? (a.use || 'liquidez') : undefined, type: a.kind === 'cuenta' ? useOf(a).name : a.type.trim(), block: a.block,
          initial: used ? x.initial : round2(a.initial || 0), start: used ? x.start : a.start, rentas } : x);
        const n = syncRentas(); save(); closeSheet(); render(); toast(n ? `Guardado. Se han apuntado ${n} cobros de intereses` : 'Cambios guardados');
      } else {
        const rec = { id: uid(), kind: a.kind, name: a.name.trim(), type: a.kind === 'cuenta' ? useOf(a).name : a.type.trim(), block: a.block, initial: round2(a.initial || 0), start: a.start, openGain: 0, archived: false, created: Date.now(), ...extra };
        if (a.block === 1) rec.use = a.use || 'liquidez';
        if (rentas) rec.rentas = rentas;
        S.accounts.push(rec);
        if (a.kind === 'inversion' && !rentas && a.currentValue !== '' && isFinite(a.currentValue) && a.currentValue !== rec.initial) {
          S.valuations.push({ id: uid(), accountId: rec.id, date: rec.start, value: round2(a.currentValue), at: Date.now() });
          rec.openGain = round2(a.currentValue - rec.initial);
        }
        if (flow) {
          rec.initial = 0; rec.start = flow.date;
          S.txns.push({ id: uid(), type: 'traspaso', inv: true, amount: round2(flow.amount), date: flow.date, accountId: flow.accountId, toAccountId: rec.id, categoryId: null, note: (flow.note || '').trim(), at: Date.now() });
          S.settings.lastAccount.inversion = flow.accountId;
          syncRentas(); save(); sheetReturn = null; closeSheet(); render();
          toast(`Inversión apuntada en ${rec.name}`); return;
        }
        const n = syncRentas(); save(); closeSheet(); if (UI.tab !== 'cuentas') UI.tab = 'cuentas'; render();
        toast(n ? `${rec.name} añadida. Se han apuntado ${n} cobros que ya recibiste` : `${rec.name} añadida`);
      }
    });
    $('[data-del]', root)?.addEventListener('click', async () => {
      const autos = S.txns.filter((t) => t.srcId === a.id).length;
      if (await confirmSheet({ title: 'Eliminar', text: `Se eliminará «${esc(a.name)}»${autos ? ` y los ${autos} cobros de intereses que la app apuntó` : ''}.`, ok: 'Eliminar', danger: true })) {
        S.accounts = S.accounts.filter((x) => x.id !== a.id); S.txns = S.txns.filter((t) => t.srcId !== a.id); for (const g of S.goals) if (g.accountId === a.id) g.accountId = null; S.split = S.split.filter((r) => r.fromId !== a.id && r.toId !== a.id); save(); render(); toast('Eliminada');
      }
    });
    $('[data-archive]', root)?.addEventListener('click', async () => {
      const now = today(); const v = value(existing, now);
      if (!existing.archived && Math.abs(v) > 0.009) {
        const ok = await confirmSheet({ title: 'Cerrar', text: `Todavía tiene ${money(v)}. Si la cierras seguirá contando en tu patrimonio. Lo normal es traspasar antes ese dinero a otra cuenta. ¿La cierras igualmente?`, ok: 'Cerrar' });
        if (!ok) return;
      }
      S.accounts = S.accounts.map((x) => x.id === a.id ? { ...x, archived: !x.archived } : x); save(); closeSheet(); render(); toast(existing.archived ? 'Reabierta' : 'Cerrada');
    });
  };
  openSheet('', (root) => draw(root));
}

function openAccountDetail(id) {
  const a = acc(id); if (!a) return;
  const now = today();
  const v = value(a, now);
  const txs = S.txns.filter((t) => isCommon(t) && (t.accountId === id || t.toAccountId === id || t.srcId === id)).sort((x, y) => y.date.localeCompare(x.date) || (y.at || 0) - (x.at || 0));
  const vals = S.valuations.filter((x) => x.accountId === id).sort((x, y) => y.date.localeCompare(x.date));
  const b = BLOCKS.find((x) => x.id === a.block);
  let invHTML = '';
  if (isRenta(a)) {
    const info = rentasInfo(a, now), r = a.rentas;
    const freq = FREQS.find((f) => f.every === r.every);
    invHTML = `<div class="tiles" style="grid-template-columns:1fr 1fr;margin-top:12px">
      <div class="tile"><div class="tile-label">Capital</div><div class="tile-value num">${money0(rentasCapital(a))}</div></div>
      <div class="tile"><div class="tile-label">Interés anual</div><div class="tile-value num">${pct(r.rate, 2)}</div></div>
      <div class="tile"><div class="tile-label">Generado hasta hoy</div><div class="tile-value num pos">${money0(info.generated)}</div></div>
      <div class="tile"><div class="tile-label">Generará en total</div><div class="tile-value num">${money0(info.total)}</div></div></div>
      <div class="summary-rows num" style="margin-top:12px;font-size:13px">
        <div><span class="muted">Cobro de intereses</span><span>${freq ? freq.name : ''}${r.every ? ` · ${money(r.payAmount)}` : ''}</span></div>
        ${r.every ? `<div><span class="muted">Te lo ingresan en</span><span>${esc((acc(r.payAccountId) || {}).name || '—')}</span></div>` : ''}
        <div><span class="muted">${info.matured ? 'Venció el' : 'Vence el'}</span><span>${shortDate(r.end)}</span></div>
        ${info.next ? `<div><span class="muted">Próximo cobro</span><span>${shortDate(info.next)} · ${money(info.nextAmount)}</span></div>` : ''}
      </div>
      ${info.matured && Math.abs(v) > 0.009 ? `<div class="banner" style="margin-top:12px"><p><b>Ya ha vencido</b>Cuando te devuelvan el dinero, pásalo a una de tus cuentas para que tu patrimonio cuadre.</p></div><button class="btn gold block" data-matured style="margin-top:10px">Pasar ${money0(v)} a una cuenta</button>` : ''}`;
  } else if (isInv(a)) {
    const inv = book(a, now) ?? a.initial, g = gainTo(a, now), p = isPrivate(a) ? privInfo(a) : null;
    invHTML = `${p && (p.when || p.rate) ? `<div class="summary-rows num" style="margin-top:12px">${p.when ? `<div><span class="muted">Acaba</span><b>${p.when}</b></div>` : ''}${p.rate ? `<div><span class="muted">Rentabilidad prevista</span><b>${pct(p.rate, 0)} · ${money0(p.gain, { sign: true })}</b></div>` : ''}</div>` : ''}<div class="tiles" style="grid-template-columns:1fr 1fr;margin-top:12px">
      <div class="tile"><div class="tile-label">Aportado</div><div class="tile-value num">${money0(inv)}</div></div>
      <div class="tile"><div class="tile-label">Rentabilidad</div><div class="tile-value num ${g < 0 ? 'neg' : ''}">${money0(g, { sign: true })}${inv > 0 ? ` <small style="font-size:12px">${pct(g / inv)}</small>` : ''}</div></div></div>
      <p class="card-note" style="margin:10px 0 0">${vals.length ? `Valor actualizado el ${shortDate(vals[0].date)}.` : 'Aún no has actualizado su valor: se muestra lo aportado.'}</p>
      <button class="btn gold block" data-valuation style="margin-top:12px">Actualizar valor</button>`;
  }
  openSheet(`<div class="sheet-head"><div><h2>${esc(a.name)}</h2><div class="card-note">${esc(a.type)} · <span class="dot" style="background:${b.hex};display:inline-block;vertical-align:middle"></span> ${b.name}${a.archived ? ' · cerrada' : ''}</div></div>${a.archived ? '' : favBtn(`acc:${a.id}`)}${closeBtn()}</div>
    <section class="card"><div class="tile-label">${isInv(a) ? 'Valor actual' : 'Saldo'}</div><div class="hero-value num" style="font-size:32px;color:var(--ink)">${money(v ?? a.initial)}</div>${invHTML}</section>
    <div class="btn-row" style="margin:12px 0"><button class="btn ghost small" data-edit>Editar</button>${isRenta(a) ? '' : `<button class="btn ghost small" data-quick="${isInv(a) ? 'aportar' : 'mov'}">${isInv(a) ? 'Aportar' : 'Apuntar aquí'}</button>`}</div>
    ${vals.length ? `<div class="eyebrow" style="margin:6px 2px 6px">Valoraciones</div><div class="list" style="margin-bottom:12px">${vals.map((x) => `<div class="list-row"><span class="row-main"><span class="row-title" style="display:block">${shortDate(x.date)}</span></span><span class="row-amount num">${money(x.value)}</span><button class="icon-btn" data-del-val="${x.id}" aria-label="Borrar valoración" style="width:30px;height:30px">${icon('close')}</button></div>`).join('')}</div>` : ''}
    <div class="eyebrow" style="margin:6px 2px 6px">Movimientos</div>
    ${txs.length ? `<div class="list">${txs.slice(0, 40).map(txRow).join('')}</div>${txs.length > 40 ? `<p class="card-note" style="text-align:center">Se muestran los 40 últimos.</p>` : ''}` : `<p class="card-note">Sin movimientos. Saldo inicial de ${money(a.initial)} el ${shortDate(a.start)}.</p>`}`,
  (root) => {
    $('[data-edit]', root).addEventListener('click', () => { closeSheet(); openAccountForm(a); });
    $('[data-matured]', root)?.addEventListener('click', () => {
      closeSheet();
      const to = activeAccounts().find((x) => x.kind === 'cuenta' && x.use === 'liquidez') || activeAccounts().find((x) => x.kind === 'cuenta');
      openTxForm(null, { type: 'traspaso', accountId: a.id, toAccountId: to ? to.id : null, amount: value(a, today()) });
    });
    $('[data-quick]', root)?.addEventListener('click', (e) => {
      closeSheet();
      if (e.currentTarget.dataset.quick === 'aportar') {
        const from = activeAccounts().find((x) => !isInv(x) && x.id !== a.id);
        openTxForm(null, { type: 'inversion', accountId: from ? from.id : null, toAccountId: a.id });
      } else openTxForm(null, { type: 'gasto', accountId: a.id });
    });
    $('[data-valuation]', root)?.addEventListener('click', () => { closeSheet(); openValuationForm(a); });
    $$('[data-del-val]', root).forEach((btn) => btn.addEventListener('click', async () => {
      if (await confirmSheet({ title: 'Borrar valoración', text: 'Se recalculará la rentabilidad sin ese valor.', ok: 'Borrar', danger: true })) {
        S.valuations = S.valuations.filter((x) => x.id !== btn.dataset.delVal); save(); render(); openAccountDetail(id);
      }
    }));
    $$('[data-act="edit-tx"]', root).forEach((btn) => btn.addEventListener('click', (e) => { e.stopPropagation(); const t = S.txns.find((x) => x.id === btn.dataset.id); closeSheet(); openTxForm(t); }));
  });
}

function openValuationForm(a) {
  const now = today();
  openSheet(`<div class="sheet-head"><h2>Valor de ${esc(a.name)}</h2>${closeBtn()}</div>
    <form class="form" id="val-form" novalidate>
      <p class="card-note" style="margin:0">Mira en tu banco o plataforma cuánto vale hoy y escríbelo. Aportado hasta ahora: <b>${money(book(a, now) ?? a.initial)}</b>.</p>
      <div class="amount-wrap"><input class="input amount num" id="v-amount" inputmode="decimal" placeholder="0,00 €" aria-label="Valor"></div>
      <div class="field"><label for="v-date">A fecha de</label><input id="v-date" type="date" class="input" value="${now}"></div>
      <p class="form-error" id="v-err" hidden></p>
      <button class="btn block" type="submit">Guardar valor</button>
    </form>`, (root) => {
    $('#val-form', root).addEventListener('submit', (e) => {
      e.preventDefault();
      const v = parseAmount($('#v-amount', root).value), d = $('#v-date', root).value || now;
      const err = $('#v-err', root);
      if (!isFinite(v) || v < 0) { err.textContent = 'Escribe el valor actual.'; err.hidden = false; return; }
      if (d < a.start) { err.textContent = `La fecha no puede ser anterior al ${shortDate(a.start)}.`; err.hidden = false; return; }
      S.valuations = S.valuations.filter((x) => !(x.accountId === a.id && x.date === d));
      S.valuations.push({ id: uid(), accountId: a.id, date: d, value: v, at: Date.now() });
      save(); closeSheet(); render(); toast('Valor actualizado');
    });
  });
}

/* ── Categoría ──────────────────────────────────────────── */
function openCatForm(existing = null, preset = {}) {
  const c = existing ? { ...existing } : { id: null, kind: preset.kind || 'gasto', name: '', group: preset.group || 'variables', budget: 0, freq: 'mes', yield: false };
  const used = existing && catUsed(existing.id);
  openSheet(`<div class="sheet-head"><h2>${c.id ? 'Editar categoría' : 'Nueva categoría'}</h2>${closeBtn()}</div>
    <form class="form" id="cat-form" novalidate>
      <div class="field"><label for="c-name">Nombre</label><input id="c-name" class="input" value="${esc(c.name)}" maxlength="30" placeholder="Por ejemplo, Mascotas"></div>
      ${c.kind === 'gasto' && c.system === 'budget' ? '' : c.kind === 'gasto' ? `<div class="field"><label for="c-group">Grupo</label><select id="c-group" class="input">${groups().map((g) => `<option value="${g.id}" ${g.id === c.group ? 'selected' : ''}>${g.name}</option>`).join('')}<option value="${POT.id}" ${c.group === POT.id ? 'selected' : ''}>Bolsa (se aparta cada mes)</option></select></div>`
        : `<div class="switch-row"><div><b style="font-size:14px">Cuenta como ganancia</b><div class="card-note">Intereses, saveback, dividendos… Suma en «¿Cuánto he ganado?»</div></div><label class="switch"><input type="checkbox" id="c-yield" ${c.yield ? 'checked' : ''}><span></span></label></div>`}
      <p class="form-error" id="c-err" hidden></p>
      <button class="btn block" type="submit">${c.id ? 'Guardar' : 'Añadir'}</button>
      ${c.id && c.system !== 'budget' ? `<button class="btn danger block" type="button" data-del>Eliminar categoría</button>` : ''}
    </form>`, (root) => {
    $('#cat-form', root).addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#c-name', root).value.trim();
      if (!name) { const er = $('#c-err', root); er.textContent = 'Ponle un nombre.'; er.hidden = false; return; }
      c.name = name;
      if (c.kind === 'gasto') { if (c.system !== 'budget') c.group = $('#c-group', root).value; if (c.group === 'budget' && c.system !== 'budget') c.budget = 0; toMonthly(c); } else c.yield = $('#c-yield', root).checked;
      if (existing) S.categories = S.categories.map((x) => x.id === c.id ? c : x); else { c.id = uid(); S.categories.push(c); }
      save(); closeSheet(); render(); toast(existing ? 'Categoría guardada' : 'Categoría añadida');
    });
    $('[data-del]', root)?.addEventListener('click', async () => {
      const others = S.categories.filter((x) => x.kind === c.kind && x.id !== c.id && x.system !== 'budget');
      if (!others.length) { toast('Necesitas al menos una categoría'); return; }
      const fallback = (c.kind === 'gasto' && otroCat()) || others.find((x) => /^otros/i.test(x.name)) || others[0];
      const ok = await confirmSheet({ title: 'Eliminar categoría', text: (used ? `Tiene movimientos apuntados. Pasarán a «${esc(catLabel(fallback))}».` : `Se eliminará «${esc(c.name)}».`) + (isPot(c) ? ' También desaparecerá su bolsa.' : ''), ok: 'Eliminar', danger: true });
      if (!ok) return;
      if (used) S.txns = S.txns.map((t) => t.categoryId === c.id ? { ...t, categoryId: fallback.id } : t);
      S.categories = S.categories.filter((x) => x.id !== c.id); if (S.settings.pots) delete S.settings.pots[c.id]; save(); render(); toast('Categoría eliminada');
    });
  });
}

/* ════════════════════════════════════════════════════════════
   PLAN: edición en vivo sin perder el foco
   ════════════════════════════════════════════════════════════ */
function bindPlan() {
  const refresh = () => {
    for (const g of groups()) { const el = $(`[data-bind="group-${g.id}"]`); if (el) el.textContent = `${money(groupBudget(g.id))} al mes`; }
    for (const c of S.categories) { const el = $(`[data-bind="mon-${c.id}"]`); if (el) el.textContent = `${money(budgetMonthly(c))} al mes`; }
    $('#plan-summary').innerHTML = planSummaryHTML();
    $('#cushion').innerHTML = cushionHTML();
    bindCushion();
    { const el = $(`[data-bind="group-${POT.id}"]`); if (el) el.textContent = `${money(groupBudget(POT.id))} al mes`; }
    syncPots();
    for (const c of S.categories) { const el = $(`[data-bind="tick-${c.id}"]`); if (el) el.innerHTML = tickHTML('cat', c.id, c.name); const pe = $(`[data-bind="pay-${c.id}"]`); if (pe) pe.innerHTML = planAccHTML(c); }
    for (const b of BLOCKS) { const el = $(`[data-bind="tick-contrib-${b.id}"]`); if (el) el.innerHTML = tickHTML('contrib', b.id, b.name); }
    for (const c of potCats()) { const el = $(`[data-bind="pot-${c.id}"]`); if (el) el.innerHTML = potMetaHTML(c); }
    if (duo()) {
      for (const c of S.categories) { const el = $(`[data-bind="prog-${c.id}"]`); if (el) el.innerHTML = budgetMonthly(c) > 0 ? progressBody(c, budgetMonthly(c)) : ''; }
      $('[data-bind="bags-free"]').innerHTML = bagsFreeHTML();
      $('[data-bind="spend-total"]').textContent = money(planSpend(), { decimals: 0 }); $('[data-bind="move-total"]').textContent = money(planMoves(), { decimals: 0 });
    }
    makeFolds();
  };
  const val = (el) => { const v = parseAmount(el.value); return isFinite(v) && v >= 0 ? v : 0; };
  $$('[data-plan="income"]').forEach((el) => el.addEventListener('input', () => { S.plan.income = val(el); save(); refresh(); }));
  $$('[data-income]').forEach((el) => el.addEventListener('input', () => {
    const o = planIncomes(); o[el.dataset.income] = val(el);
    S.plan.income = round2(Object.values(o).reduce((x, v) => x + (Number(v) || 0), 0));
    $('[data-bind="income-total"]').textContent = money(S.plan.income); $(`[data-bind="inc-tick-${el.dataset.income}"]`).innerHTML = incomeTickHTML(el.dataset.income); save(); refresh();
  }));
  $$('[data-cat]').forEach((el) => el.addEventListener('input', () => { const c = cat(el.dataset.cat); if (c) { c.budget = val(el); save(); refresh(); } }));
  $$('[data-contrib]').forEach((el) => el.addEventListener('input', () => { S.plan.contrib[el.dataset.contrib] = val(el); save(); refresh(); }));
  bindCushion();
}
function redrawCushion() { save(); $('#cushion').innerHTML = cushionHTML(); const f = $('[data-bind="bags-free"]'); if (f) f.innerHTML = bagsFreeHTML(); makeFolds(); bindCushion(); }
function bindCushion() {
  $('[data-cushion]')?.addEventListener('change', (e) => { S.settings.cushionMonths = Number(e.target.value); redrawCushion(); });
  $('[data-cushion-acc]')?.addEventListener('change', (e) => { S.settings.cushionAccountId = e.target.value || null; redrawCushion(); });
}
function bindSettings() {
  $('[data-setting="name"]')?.addEventListener('input', (e) => { S.settings.name = e.target.value.slice(0, 40); save(); });
}

/* ════════════════════════════════════════════════════════════
   COPIA DE SEGURIDAD
   ════════════════════════════════════════════════════════════ */
async function exportBackup() {
  const stamp = new Date().toISOString();
  const data = { app: 'mis-finanzas', exported: stamp, state: { ...S, settings: { ...S.settings, lastBackup: stamp } } };
  const json = JSON.stringify(data, null, 1);
  const name = `mis-finanzas-copia-${today()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  let done = false;
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: 'Copia de Mis Finanzas' });
      done = true;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  if (!done) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  S.settings.lastBackup = stamp; S.settings.backupSnooze = null; save(); render();
  toast('Copia hecha. Guárdala en un sitio seguro.');
}
function pickImport() {
  const input = $('#import-file'); if (!input) return;
  input.value = '';
  input.onchange = async () => {
    const f = input.files && input.files[0]; if (!f) return;
    let data;
    try { data = JSON.parse(await f.text()); } catch (e) { toast('Ese archivo no es una copia de Mis Finanzas'); return; }
    const st = data && data.app === 'mis-finanzas' ? data.state : null;
    if (!st || !Array.isArray(st.accounts) || !Array.isArray(st.txns)) { toast('Ese archivo no es una copia de Mis Finanzas'); return; }
    const hasData = S.accounts.length || S.txns.length;
    if (hasData) {
      const ok = await confirmSheet({ title: 'Recuperar copia', text: `La copia es del ${shortDate((data.exported || today()).slice(0, 10))}. Sustituirá todo lo que hay ahora en la app.`, ok: 'Sustituir', danger: true });
      if (!ok) return;
    }
    S = normalize(st); S.onboarded = true; delete S.settings.whoAsked;   // la copia puede venir del móvil del otro
    UI.locked = false; UI.tab = 'inicio'; UI.month = currentYM();
    startHistory(); await writeState(S); render(); toast('Copia recuperada');
  };
  input.click();
}

/* ════════════════════════════════════════════════════════════
   EVENTOS
   ════════════════════════════════════════════════════════════ */
let toastTimer = null;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act;
  if (addMenuOpen() && act !== 'add-menu') setAddMenu(false);
  if (act === 'backdrop') { if (e.target === el) { const r = sheetReturn; closeSheet(); if (r) r(); } return; }
  switch (act) {
    case 'close-sheet': { const r = sheetReturn; closeSheet(); if (r) r(); break; }
    case 'tab': UI.tab = el.dataset.tab; closeSheet(); render(); window.scrollTo(0, 0); break;
    case 'month': { const n = addMonths(UI.month, Number(el.dataset.dir)); if (n <= lastMonth() || n < UI.month) { UI.month = n; render(); } break; }
    case 'new-tx': { const own = personalSpace() && ownAccount(me()); openTxForm(null, personalSpace() ? { who: me(), accountId: own ? own.id : null } : {}); break; }
    case 'add-menu': setAddMenu(!addMenuOpen()); break;
    case 'open-stats': UI.tab = 'stats'; render(); window.scrollTo(0, 0); break;
    case 'hide': toggleVeil(); break;
    case 'coming': toast('Llega en la próxima versión'); break;
    case 'fav': toggleFav(el); break;
    case 'undo-last': { const what = stepText(); if (what) { undoStep(); afterUndo(`Deshecho. ${what}`); } break; }
    case 'start-month': startMonth(); break;
    case 'undo-session': undoSession(); break;
    case 'fold': toggleFold(el); break;
    case 'caro-go': caroGo(el); break;
    case 'space': UI.movWho = el.dataset.w; render(); window.scrollTo(0, 0); break;
    case 'set-me': S.settings.me = el.dataset.w; S.settings.whoAsked = true; wakeMole(); save(); render(); break;
    case 'set-theme': S.settings.theme = el.dataset.w; save(); render(); break;
    case 'set-layout': S.settings.layout = el.dataset.w; save(); render(); break;
    case 'debt-open': UI.mole = 'open'; render(); break;
    case 'debt-close': UI.mole = 'mini'; render(); break;
    case 'debt-paid': payDebts(); break;
    case 'edit-tx': { const t = S.txns.find((x) => x.id === el.dataset.id); if (t) { if (t.type === 'bolsa') openPotMove(t); else openTxForm(t); } break; }
    case 'goal-new': openGoalForm(); break;
    case 'goal-edit': { const g = S.goals.find((x) => x.id === el.dataset.id); if (g) openGoalForm(g); break; }
    case 'pend-new': openPendingForm(); break;
    case 'pend-edit': { const x = S.pending.find((y) => y.id === el.dataset.id); if (x) openPendingForm(x); break; }
    case 'pend-paid': { const x = S.pending.find((y) => y.id === el.dataset.id); if (x) { closeSheet(); openTxForm(null, { type: 'ingreso', amount: x.amount, note: x.name, pendingId: x.id }); } break; }
    case 'plan-toggle': togglePlan(el.dataset.kind, el.dataset.id); break;
    case 'plan-acc': { const c = cat(el.dataset.id); if (c) (isMoveConcept(c) ? openMoveForm : openPayForm)(c); break; }
    case 'income-toggle': toggleIncome(el.dataset.k); break;
    case 'income-acc': openIncomeForm(el.dataset.k); break;
    case 'split-new': openSplitForm(); break;
    case 'split-edit': { const r = S.split.find((x) => x.id === el.dataset.id); if (r) openSplitForm(r); break; }
    case 'split-toggle': { const r = S.split.find((x) => x.id === el.dataset.id); if (r) toggleSplit(r); break; }
    case 'duo-save': {
      const n = [1, 2].map((i) => $(`#duo-${i}`).value.trim());
      if (!n[0] || !n[1]) { toast('Pon los dos nombres'); break; }
      planIncomes(); S.people = n.map((name, i) => ({ id: (S.people[i] || {}).id || `p${i + 1}`, name })); duoCategories(S); save(); render(); toast('Guardado'); break;
    }
    case 'new-account': openAccountForm(null, { platform: el.dataset.platform, kind: el.dataset.kind, block: el.dataset.block ? Number(el.dataset.block) : undefined }); break;
    case 'account': openAccountDetail(el.dataset.id); break;
    case 'mov-filter': UI.movFilter = el.dataset.f; render(); break;
    case 'stats-mode': UI.statsMode = el.dataset.m; render(); break;
    case 'stats-year': { const y = UI.statsYear + Number(el.dataset.dir); if (y <= new Date().getFullYear()) { UI.statsYear = y; render(); } break; }
    case 'earn': UI.earnPeriod = el.dataset.p; render(); break;
    case 'toggle-group': UI.openGroups[el.dataset.group] = !UI.openGroups[el.dataset.group]; render(); break;
    case 'freq-set': { const c = cat(el.dataset.id); if (c && c.freq !== el.dataset.f) { c.freq = el.dataset.f; save(); const y = window.scrollY; render(); window.scrollTo(0, y); } break; }
    case 'new-cat': openCatForm(null, { kind: el.dataset.kind || 'gasto', group: el.dataset.group }); break;
    case 'pot-edit': { const c = cat(el.dataset.id); if (c) openPotForm(c); break; }
    case 'edit-cat': { const c = cat(el.dataset.id); if (c) openCatForm(c); break; }
    case 'export': exportBackup(); break;
    case 'import': pickImport(); break;
    case 'snooze-backup': { const d = new Date(); d.setDate(d.getDate() + 7); S.settings.backupSnooze = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; save(); render(); break; }
    case 'hide-install': S.settings.installHintHidden = true; save(); render(); break;
    case 'install': if (UI.installPrompt) { UI.installPrompt.prompt(); await UI.installPrompt.userChoice.catch(() => {}); UI.installPrompt = null; render(); } break;
    case 'apply-update': if (UI.updateReady) { await saveNow(); UI.updateReady.postMessage('skip-waiting'); } break;   // primero se guarda; al entrar la nueva, la app se recarga
    case 'welcome-next': UI.welcomeStep = 1; render(); break;
    case 'pin-toggle': {
      e.preventDefault();
      if (S.settings.pinHash) {
        if (await confirmSheet({ title: 'Quitar PIN', text: 'La app se abrirá sin pedir PIN.', ok: 'Quitar PIN' })) { S.settings.pinHash = null; save(); render(); toast('PIN quitado'); }
      } else openPinSetup();
      break;
    }
    case 'pin-change': openPinSetup(true); break;
    case 'pin-forgot': {
      if (await confirmSheet({ title: 'Quitar el PIN', text: 'Se quitará el PIN y entrarás a la app. Tus datos no se borran. Luego puedes crear otro en Ajustes.', ok: 'Quitar PIN' })) {
        S.settings.pinHash = null; UI.locked = false; save(); render(); toast('PIN quitado');
      }
      break;
    }
    case 'wipe': {
      if (await confirmSheet({ title: 'Borrar todos los datos', text: 'Se borrarán todas tus cuentas, movimientos, presupuesto y ajustes de este dispositivo. Si no tienes una copia de seguridad, no podrás recuperarlos.', ok: 'Borrar todo', danger: true })) {
        S = freshState(); startHistory(); UI.tab = 'inicio'; UI.welcomeStep = 0; await writeState(S); render();
      }
      break;
    }
  }
});

document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (sheetRoot.innerHTML) closeSheet(); else if (addMenuOpen()) setAddMenu(false); });

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { UI.hiddenAt = Date.now(); flushSave(); return; }
  if (!S.onboarded) return;
  syncPots();
  const due = syncRentas();
  const away = UI.hiddenAt ? Date.now() - UI.hiddenAt : 0;
  UI.hiddenAt = 0;
  const back = away > MOLE_AFTER_MS && duo() && debtTotal(me()) > 0; if (back) wakeMole();
  if (S.settings.pinHash && !UI.locked && away > LOCK_AFTER_MS) { UI.locked = true; sheetReturn = null; closeSheet(); render(); }
  else if ((due || back) && !UI.locked && !sheetRoot.innerHTML) render();
});
window.addEventListener('pagehide', flushSave);

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); UI.installPrompt = e; if (S.onboarded && UI.tab === 'inicio') render(); });

/* ════════════════════════════════════════════════════════════
   ARRANQUE
   ════════════════════════════════════════════════════════════ */
async function boot() {
  const stored = await loadState();
  S = stored ? normalize(stored) : window.__MF_SEED ? normalize(window.__MF_SEED) : freshState();
  if (!stored && window.__MF_SEED) await writeState(S);
  if (S.settings.pinHash) UI.locked = true;
  const due = syncRentas();
  syncPots();
  startHistory();
  wakeMole();
  render();
  if (due && !UI.locked) toast(`Se han apuntado ${due} cobros de intereses`);
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.__MF_SEED) {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      const hadController = !!navigator.serviceWorker.controller;
      const markReady = (w) => { if (hadController) { UI.updateReady = w; if (UI.tab === 'inicio' && !UI.locked && !sheetRoot.firstChild) render(); else offerUpdate(); } };
      if (reg.waiting) markReady(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => { if (w.state === 'installed') markReady(w); });
      });
      let checked = Date.now();   // si la app lleva tiempo abierta, al volver a ella se mira si hay versión nueva
      document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - checked > 3600000) { checked = Date.now(); reg.update().catch(() => {}); } });
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
    } catch (e) { /* sin modo offline, la app sigue funcionando */ }
  }
}
// Exponer para pruebas automáticas
window.__MF = { get state() { return S; }, calc: { moneyNow, accountTarget, availableIn, cushionInfo, debtTotal, potsInfo, potInfo, potsSetAside, netWorth, blockTotals, monthSummary, earned, planTotals, marketValue, book, gainTo, contributedIn, parseAmount, money, personalIn, personalBalance, personalMoves, liquidInvested, goalsTotal, spendByCat } };
boot();
})();

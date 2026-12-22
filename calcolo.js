/* Calcolo dei litri. Nessun dato personale in questo file. */
(function (g) {
'use strict';
const p2 = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const dt = k => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), 12);
const add = (k, n) => { const d = dt(k); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const BASE = { tipo: 'formula-acqua', nome: 'Formula iniziale', dal: '2000-01-01', formula: 'et0 * kc * chioma / (1 - perdite / 100)', chioma: 6, perdite: 10, massimo: 100, soglia: 80, eccesso: 20, kc: [0, 0, .3, .65, .85, 1, 1, 1, .8, .5, 0, 0], note: '' };

/* Interprete sicuro: solo numeri, variabili note, + - * / ( ) e poche funzioni. Non esegue mai codice. */
const VARS = ['et0', 'kc', 'chioma', 'perdite', 'tmax', 'pioggia', 'mese'];
const FN = { min: Math.min, max: Math.max, radice: Math.sqrt, sqrt: Math.sqrt, potenza: Math.pow };
function compila(src) {
  if (typeof src !== 'string' || src.length > 400) throw new Error('Formula mancante o troppo lunga');
  const t = src.toLowerCase().match(/\d+(?:\.\d+)?|[a-z_][a-z0-9_]*|[-+*/(),]|\S/g) || []; let i = 0;
  const eat = x => { if (t[i] !== x) throw new Error('Nella formula manca "' + x + '"'); i++; };
  function atom() {
    const k = t[i++];
    if (k === undefined) throw new Error('La formula è incompleta');
    if (k === '-') { const a = atom(); return v => -a(v); }
    if (k === '(') { const a = sum(); eat(')'); return a; }
    if (/^\d/.test(k)) { const n = +k; return () => n; }
    if (Object.prototype.hasOwnProperty.call(FN, k)) { eat('('); const a = [sum()]; while (t[i] === ',') { i++; a.push(sum()); } eat(')'); return v => FN[k](...a.map(f => f(v))); }
    if (VARS.includes(k)) return v => v[k];
    throw new Error('Nella formula non conosco "' + k + '"');
  }
  function mul() { let a = atom(); while (t[i] === '*' || t[i] === '/') { const o = t[i++], l = a, r = atom(); a = o === '*' ? v => l(v) * r(v) : v => l(v) / r(v); } return a; }
  function sum() { let a = mul(); while (t[i] === '+' || t[i] === '-') { const o = t[i++], l = a, r = mul(); a = o === '+' ? v => l(v) + r(v) : v => l(v) - r(v); } return a; }
  const f = sum(); if (i < t.length) throw new Error('Nella formula c\'è un pezzo di troppo: "' + t[i] + '"'); return f;
}
const cache = new Map();
const fx = s => { if (!cache.has(s)) cache.set(s, compila(s)); return cache.get(s); };

function controllaFormula(o, oggi) {
  if (!o || typeof o !== 'object' || o.tipo !== 'formula-acqua') throw new Error('Questo non è un file formula');
  const f = Object.assign({}, BASE, { nome: 'Formula nuova', dal: oggi });
  const lim = { chioma: [.1, 100], perdite: [0, 60], massimo: [1, 5000], soglia: [1, 5000], eccesso: [0, 200] };
  for (const k in lim) if (o[k] != null) { const n = o[k]; if (typeof n !== 'number' || !(n >= lim[k][0] && n <= lim[k][1])) throw new Error('Valore non valido per "' + k + '": tra ' + lim[k][0] + ' e ' + lim[k][1]); f[k] = n; }
  if (f.soglia > f.massimo) throw new Error('La soglia non può superare il massimo');
  if (o.kc != null) {
    const a = Array.isArray(o.kc) ? o.kc : MESI.map(m => o.kc[m]);
    if (a.length !== 12 || a.some(n => typeof n !== 'number' || !(n >= 0 && n <= 3))) throw new Error('Servono 12 coefficienti mensili, tra 0 e 3'); f.kc = a.slice();
  }
  if (o.formula != null) f.formula = String(o.formula);
  if (o.nome) f.nome = String(o.nome).slice(0, 80); if (o.note) f.note = String(o.note).slice(0, 600);
  if (o.dal != null) { if (!/^\d{4}-\d\d-\d\d$/.test(o.dal) || iso(dt(o.dal)) !== o.dal) throw new Error('Data "dal" non valida, scrivi per esempio 2027-05-01'); f.dal = o.dal; }
  for (let m = 0; m < 12; m++) for (const e of [0, 2, 5.5, 9]) { const n = consumo(f, { et0: e, tmax: 25, pioggia: 0 }, m); if (!isFinite(n) || n < 0 || n > 5000) throw new Error('La formula dà un risultato impossibile a ' + MESI[m]); }
  return f;
}
function consumo(f, w, m) { return fx(f.formula)({ et0: w.et0, tmax: w.tmax, pioggia: w.pioggia || 0, kc: f.kc[m], chioma: f.chioma, perdite: f.perdite, mese: m + 1 }); }
const formulaDel = (S, k) => { let r = S.formule[0]; for (const f of S.formule) if (f.dal <= k) r = f; return r; };
/* Nell'emisfero sud le stagioni sono invertite */
const mese = (S, k) => { const m = +k.slice(5, 7) - 1; return S.citta && S.citta.lat < 0 ? (m + 6) % 12 : m; };
function usoGiorno(S, k) { const w = S.meteo[k]; if (!w || typeof w.et0 !== 'number') return null; return Math.max(0, consumo(formulaDel(S, k), w, mese(S, k))); }

/* Programma della centralina: orari delle irrigazioni nel giorno k */
const progDel = (l, k) => { let r = null; for (const p of l.programmi || []) if (p.dal <= k) r = p; return r && r.tipo !== 'pausa' ? r : null; };
function turni(l, k) {
  const p = progDel(l, k); if (!p) return [];
  const [h, m] = p.ora.split(':').map(Number), d = dt(k);
  if (p.tipo === 'giorni') return p.giorni.includes((d.getDay() + 6) % 7) ? [p.ora] : [];
  const a = dt(p.ancora || p.dal), out = [], base = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate(), h, m), x = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()), st = p.ore * 36e5;
  for (let n = Math.max(0, Math.ceil((x - base) / st)); base + n * st < x + 864e5; n++) { const q = new Date(base + n * st); out.push(p2(q.getUTCHours()) + ':' + p2(q.getUTCMinutes())); }
  return out;
}
const datoManuale = (l, k) => (l.acqua || {})[k];
/* fino: "HH:MM" per contare solo i turni già partiti */
function datoProg(l, k, fino) { if ((l.saltati || {})[k]) return 0; const p = progDel(l, k); return p ? turni(l, k).filter(o => !fino || o <= fino).length * p.litri : 0; }

/* Bilancio giorno per giorno. Il giorno di oggi conta solo i turni già partiti. */
function bilancio(S, l, oggi, ora) {
  const r = []; let d = 0;
  for (let k = l.creata; k <= oggi; k = add(k, 1)) {
    const f = formulaDel(S, k), c = usoGiorno(S, k), man = datoManuale(l, k), prog = datoProg(l, k, k === oggi ? ora : null);
    /* In riposo si riparte da zero: in inverno il terreno si ricarica da solo */
    d = f.kc[mese(S, k)] === 0 ? 0 : Math.min(d, f.massimo);
    const serve = d, dati = (man || 0) + prog, piove = !!(l.pioggia || {})[k], resta = piove ? 0 : Math.max(0, serve - dati), grezzo = piove ? 0 : resta + (c || 0);
    d = Math.min(f.massimo, grezzo);
    r.push({ k, serve, dati, man, prog, consumo: c, resta, fine: d, grezzo, piove, persi: Math.max(0, dati - serve), eccesso: dati > 0 && dati > serve * (1 + f.eccesso / 100) + .5, f, meteo: S.meteo[k] || null });
  }
  return r;
}
const stato = r => r.eccesso ? 'over' : r.serve >= r.f.massimo - .5 ? 'max' : r.serve > r.f.soglia ? 'car' : 'ok';

function situazione(S, l, oggi, ora) {
  const R = bilancio(S, l, oggi, ora), n = R[R.length - 1], ieri = R[R.length - 2] || null, f = n.f;
  const riposo = f.kc[mese(S, oggi)] === 0, dopo = datoProg(l, oggi) - n.prog;
  const domani = n.piove ? 0 : Math.min(f.massimo, Math.max(0, n.resta - dopo) + (n.consumo || 0));
  const grezzo = n.piove ? 0 : n.resta + (n.consumo || 0);
  return { R, n, ieri, riposo, domani, irriga: !riposo && !n.piove && n.resta >= 1 && (n.consumo == null ? n.resta >= f.soglia * .75 : grezzo > f.soglia), mancaMeteo: R.filter(r => r.k < oggi && r.consumo == null && r.f.kc[mese(S, r.k)] > 0).length };
}
function prossima(l, oggi, ora) { for (let i = 0; i < 40; i++) { const k = add(oggi, i); if ((l.saltati || {})[k]) continue; const t = turni(l, k).filter(o => i || o > ora); if (t.length) return { k, ora: t[0] }; } return null; }

/* Confronto programma / necessario a settimana: ultimi 7 giorni e prossimi 7 */
function verifica(S, l, p, oggi) {
  if (!p || p.tipo === 'pausa') return null;
  const u = []; for (let i = -7; i < 7; i++) { const c = usoGiorno(S, add(oggi, i)); if (c != null) u.push(c); }
  if (u.length < 5) return null;
  const f = formulaDel(S, oggi), volte = p.tipo === 'giorni' ? p.giorni.length : 168 / p.ore; if (!volte) return null;
  const serve = u.reduce((a, b) => a + b, 0) / u.length * 7, dati = volte * p.litri, r5 = x => Math.max(5, Math.round(x / 5) * 5);
  let consiglio = '', tipo = 'ok';
  let pausaMax = 168 / volte / 24; if (p.tipo === 'giorni') { const g = p.giorni.slice().sort((a, b) => a - b); pausaMax = Math.max(...g.map((x, i) => (g[(i + 1) % g.length] - x + 7) % 7 || 7)); }
  if (dati < serve * .85) { tipo = 'poco'; const x = serve / volte; consiglio = x <= f.massimo ? 'Litri: da ' + p.litri + ' a ' + r5(x) + ' per volta.' : 'A ' + f.massimo + ' litri per volta servono ' + Math.ceil(serve / f.massimo) + ' irrigazioni a settimana.'; }
  else if (dati > serve * 1.2) { tipo = 'tanto'; const x = serve / volte; consiglio = serve < 3 ? 'Il consumo è quasi zero.' : x < 15 && volte > 1 ? 'Frequenza: ne ' + (Math.ceil(serve / p.litri) === 1 ? 'basta 1' : 'bastano ' + Math.ceil(serve / p.litri)) + ' a settimana da ' + p.litri + ' litri.' : 'Litri: da ' + p.litri + ' a ' + r5(x) + ' per volta.'; }
  else if (pausaMax * serve / 7 > f.massimo) { tipo = 'poco'; consiglio = 'Tra due irrigazioni passano fino a ' + Math.round(pausaMax) + ' giorni: si superano i ' + f.massimo + ' litri mancanti.'; }
  return { serve, dati, tipo, consiglio };
}
function periodi(R) {
  const out = []; let a = null;
  for (const r of R) { const s = stato(r), t = s === 'over' ? 'Dati in eccesso' : s === 'ok' ? null : 'Oltre ' + r.f.soglia + ' litri mancanti';
    if (a && a.t === t && t) { a.al = r.k; a.g++; a.max = Math.max(a.max, r.serve); a.persi += r.persi; } else { if (a && a.t) out.push(a); a = { t, dal: r.k, al: r.k, g: 1, max: r.serve, persi: r.persi }; } }
  if (a && a.t) out.push(a); return out;
}
g.Calc = { iso, dt, add, diff, p2, MESI, BASE, compila, controllaFormula, consumo, formulaDel, mese, usoGiorno, progDel, turni, datoProg, bilancio, stato, situazione, prossima, verifica, periodi };
})(typeof window === 'undefined' ? globalThis : window);

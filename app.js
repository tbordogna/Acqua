/* Schermate, salvataggio sul telefono, meteo. */
(function () {
'use strict';
const C = window.Calc, $ = i => document.getElementById(i), CH = 'acqua.v1';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const N = x => Math.round(x).toLocaleString('it-IT'), N1 = x => (Math.round(x * 10) / 10).toLocaleString('it-IT');
const num = v => { const s = String(v).trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(s) ? +s : null; };
const data = (k, o) => C.dt(k).toLocaleDateString('it-IT', o), lunga = k => data(k, { weekday: 'long', day: 'numeric', month: 'long' }), corta = k => data(k, { weekday: 'short', day: 'numeric', month: 'short' }), su = s => s.charAt(0).toUpperCase() + s.slice(1);
const adesso = () => { const d = new Date(); return { k: C.iso(d), ora: C.p2(d.getHours()) + ':' + C.p2(d.getMinutes()) }; };
const GG = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'], MENO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>', PIU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>', GOCCIA = '<svg viewBox="0 0 9 11" aria-hidden="true"><path d="M4.5 0C7 3.4 8.6 5 8.600 7a4.100 4.100 0 0 1-8.200 0C.4 5 2 3.400 4.500 0z"/></svg>';

const nuovo = () => ({ v: 1, citta: null, linee: [], formule: [C.BASE], meteo: {}, meteoAl: 0, copiaAl: 0, scelta: null, natoIl: Date.now() });
let S, vista = 'oggi', bozza = null, mese = null, giorno = null, errMeteo = '', carica = false, guasto = false;

/* ---- dati ---- */
function valida(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.linee) || !Array.isArray(o.formule)) throw new Error('Questo file non è una copia dei dati');
  const isD = k => /^\d{4}-\d\d-\d\d$/.test(k), s = nuovo(), nn = x => typeof x === 'number' && isFinite(x);
  if (o.citta && nn(o.citta.lat) && nn(o.citta.lon)) s.citta = { nome: String(o.citta.nome || '').slice(0, 80), lat: o.citta.lat, lon: o.citta.lon };
  const mappa = (m, f) => { const r = {}; for (const k in m || {}) if (isD(k) && f(m[k])) r[k] = m[k]; return r; };
  s.formule = o.formule.map((f, i) => { const g = C.controllaFormula(f, C.iso(new Date())); return g; }).sort((a, b) => a.dal < b.dal ? -1 : 1);
  if (!s.formule.length || s.formule[0].dal > '2000-01-01') s.formule.unshift(C.BASE);
  s.linee = o.linee.map((l, i) => {
    if (!l || !isD(l.creata)) throw new Error('La copia dei dati è rovinata');
    return { id: String(l.id || 'l' + i).replace(/[^\w-]/g, '') || 'l' + i, nome: String(l.nome || 'Linea').slice(0, 40), creata: l.creata, acqua: mappa(l.acqua, x => nn(x) && x >= 0), pioggia: mappa(l.pioggia, x => x === true), saltati: mappa(l.saltati, x => x === true), programmi: (l.programmi || []).filter(p => p && isD(p.dal) && (p.tipo === 'pausa' || (nn(p.litri) && p.litri > 0 && /^\d\d:\d\d$/.test(p.ora) && (p.tipo === 'giorni' ? Array.isArray(p.giorni) && p.giorni.length && p.giorni.every(x => x >= 0 && x < 7) : p.tipo === 'ore' && p.ore >= 1 && p.ore <= 720 && isD(p.ancora || p.dal))))) };
  });
  s.meteo = mappa(o.meteo, x => x && nn(x.et0)); for (const q of ['meteoAl', 'copiaAl', 'natoIl']) if (nn(o[q])) s[q] = o[q];
  s.scelta = o.scelta; return s;
}
function leggi() { let t = null; try { t = localStorage.getItem(CH); } catch (e) { guasto = true; } if (!t) return nuovo(); try { return valida(JSON.parse(t)); } catch (e) { try { localStorage.setItem(CH + '.rotto', t); } catch (x) {} return nuovo(); } }
function salva() { try { localStorage.setItem(CH, JSON.stringify(S)); guasto = false; return true; } catch (e) { guasto = true; dire('Non riesco a salvare sul telefono: spazio esaurito o navigazione privata.'); return false; } }
const linea = () => S.linee.find(l => l.id === S.scelta) || S.linee[0];

/* ---- meteo ---- */
async function chiedi(u) { const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); try { const r = await fetch(u, { signal: c.signal, credentials: 'omit' }), j = await r.json(); if (!r.ok || j.error) throw new Error(j.reason || 'errore'); return j; } finally { clearTimeout(t); } }
function metti(j, forza, oggi) {
  const d = j.daily, v = ['et0_fao_evapotranspiration', 'temperature_2m_max', 'precipitation_sum']; if (!d || !Array.isArray(d.time) || v.some(q => !Array.isArray(d[q]))) throw new Error('risposta inattesa'); let n = 0;
  d.time.forEach((k, i) => { const e = d[v[0]][i]; if (typeof e !== 'number' || !/^\d{4}-\d\d-\d\d$/.test(k)) return; n++; if (!forza && S.meteo[k] && !S.meteo[k].prov) return;
    const w = { et0: Math.max(0, e), tmax: typeof d[v[1]][i] === 'number' ? d[v[1]][i] : null, pioggia: typeof d[v[2]][i] === 'number' ? d[v[2]][i] : null }; if (k > C.add(oggi, -3)) w.prov = 1; S.meteo[k] = w; });
  return n;
}
/* I giorni più vecchi di 3 giorni restano fissi: lo storico non cambia da solo. */
async function aggiorna(forza) {
  if (!S.citta || carica) return; const { k } = adesso();
  if (!forza && S.meteoAl && Date.now() - S.meteoAl < 36e5 && C.iso(new Date(S.meteoAl)) === k) return;
  carica = true; const c = S.citta; disegna();
  try {
    const da = S.linee.reduce((a, l) => l.creata < a ? l.creata : a, k); let primo = C.add(k, -7); for (let d = da; d < primo; d = C.add(d, 1)) if (!S.meteo[d] || S.meteo[d].prov) { primo = d; break; }
    const ind = Math.max(7, C.diff(primo, k)), q = `latitude=${c.lat}&longitude=${c.lon}&daily=temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration&timezone=auto`;
    const j = await chiedi(`https://api.open-meteo.com/v1/forecast?${q}&past_days=${Math.min(92, ind)}&forecast_days=8`); if (S.citta !== c) return;
    if (!metti(j, false, k)) throw new Error('nessun dato');
    if (ind > 92) try { const a = await chiedi(`https://archive-api.open-meteo.com/v1/archive?${q}&start_date=${primo}&end_date=${C.add(k, -92)}`); if (S.citta === c) metti(a, false, k); } catch (e) {}
    S.meteoAl = Date.now(); errMeteo = ''; salva();
  } catch (e) { errMeteo = navigator.onLine === false ? 'Senza rete: uso l\'ultimo meteo scaricato.' : 'Meteo non raggiungibile: uso l\'ultimo scaricato.'; }
  finally { carica = false; disegna(); if (S.citta && S.citta !== c) aggiorna(true); }
}

/* ---- pezzi di interfaccia ---- */
let tm; function dire(t) { $('msg').textContent = t; $('msg').classList.add('su'); clearTimeout(tm); tm = setTimeout(() => $('msg').classList.remove('su'), 3800); }
let prima = null, azioni = {};
function apri(h, az) { if ($('velo').hidden) prima = document.activeElement; azioni = az || {}; $('foglio').innerHTML = h; $('velo').hidden = false; document.body.classList.add('blocco'); $('foglio').scrollTop = 0; $('foglio').focus(); }
function chiudi() { $('velo').hidden = true; $('foglio').innerHTML = ''; azioni = {}; document.body.classList.remove('blocco'); if (prima && prima.isConnected) prima.focus({ preventScroll: true }); }
const campoPasso = (id, v, t) => `<div class="passo"><button data-passo="-5" data-per="${id}" aria-label="Togli 5 litri">${MENO}</button><div><input id="${id}" type="text" inputmode="decimal" autocomplete="off" aria-label="${t}" value="${N1(v).replace(/\./g, '')}"><small>${t}</small></div><button data-passo="5" data-per="${id}" aria-label="Aggiungi 5 litri">${PIU}</button></div>`;
const statoProg = (l, a) => { const p = C.progDel(l, a.k); if (!p) return (l.programmi || []).length && l.programmi[l.programmi.length - 1].tipo === 'pausa' ? 'Centralina in pausa' : 'Manuale'; return 'Centralina, ' + descr(p); };
const descr = p => (p.tipo === 'giorni' ? p.giorni.slice().sort().map(i => GG[i].toLowerCase()).join(' ') : 'ogni ' + p.ore + (p.ore === 1 ? ' ora' : ' ore')) + ', ' + N1(p.litri) + ' litri';
const parola = z => z.riposo ? 'A riposo' : z.irriga ? 'Irriga oggi' : 'Puoi aspettare';

/* ---- schermate ---- */
function disegna() {
  const pronto = S.citta && S.linee.length, v = !pronto ? 'inizio' : vista;
  for (const q of ['oggi', 'linee', 'centralina', 'storico', 'inizio', 'impostazioni']) $('v-' + q).hidden = q !== v;
  $('menu').hidden = !pronto; for (const b of $('menu').children) b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (pronto) ({ oggi: dOggi, linee: dLinee, centralina: dCentralina, storico: dStorico, impostazioni: dImpostazioni })[v]();
}
function vai(v) { vista = v; bozza = null; if (v === 'storico') { mese = null; giorno = null; } disegna(); scrollTo(0, 0); }
function dOggi() {
  const a = adesso(), l = linea(), z = C.situazione(S, l, a.k, a.ora), n = z.n, pr = C.progDel(l, a.k), w = S.meteo[a.k];
  $('o-nome').textContent = l.nome; $('o-data').textContent = su(lunga(a.k)) + (w && w.tmax != null ? ', ' + N(w.tmax) + ' °C' : ''); $('o-num').textContent = N(n.resta);
  const px = pr && C.prossima(l, a.k, a.ora); $('o-stato').textContent = pr && !z.riposo ? 'Centralina' : parola(z); $('o-stato').className = 'pill' + (z.irriga && !pr ? ' si' : '');
  const t = []; if (n.piove) t.push('Azzerato per pioggia.');
  if (z.riposo) t.push('In questo mese il consumo è zero: le piante sono a riposo.');
  else {
    if (n.dati) t.push('Oggi dati ' + N1(n.dati) + ' litri.');
    if (z.ieri && z.ieri.consumo != null && !n.dati && !n.piove) t.push('Ieri consumati ' + N(z.ieri.consumo) + ' litri.');
    if (n.consumo != null) t.push('Domani mattina ne mancheranno circa ' + N(z.domani) + (pr ? '.' : n.dati ? '.' : ', se oggi non irrighi.'));
    else t.push(carica ? 'Scarico il meteo…' : 'Manca il meteo di oggi.');
  }
  if (px) t.push('Prossima irrigazione: ' + (px.k === a.k ? 'oggi' : px.k === C.add(a.k, 1) ? 'domani' : corta(px.k)) + ' alle ' + px.ora + '.');
  $('o-perche').textContent = t.join(' ');
  const pieno = Math.max(0, 1 - n.resta / n.f.massimo); for (const e of document.querySelectorAll('.umido')) e.style.opacity = .12 + .88 * pieno;
  $('o-piove').textContent = n.piove ? 'Annulla pioggia' : 'Ha piovuto bene';
  const av = []; if (guasto) av.push('<div class="avviso"><strong>I dati non vengono salvati</strong>Apri l\'app dalla sua icona, non in navigazione privata.</div>');
  if (z.mancaMeteo) av.push(`<div class="avviso"><strong>Manca il meteo di ${z.mancaMeteo} ${z.mancaMeteo === 1 ? 'giorno' : 'giorni'}</strong>Il loro consumo non è contato. <button data-act="meteo">Riprova</button></div>`);
  const ver = pr && !z.riposo && C.verifica(S, l, pr, a.k); if (ver && ver.tipo !== 'ok') av.push(`<div class="avviso"><strong>Dati ${N(ver.dati)} litri a settimana, necessari ${N(ver.serve)}</strong>${esc(ver.consiglio)}</div>`);
  if (S.linee.some(x => Object.keys(x.acqua).length || x.programmi.length) && Date.now() - Math.max(S.copiaAl, S.natoIl) > 30 * 864e5) av.push('<div class="avviso ok"><strong>Copia dei dati</strong>L\'ultima ha più di un mese. <button data-act="copia">Salva una copia</button></div>');
  $('o-avvisi').innerHTML = av.join('');
  $('o-altre').innerHTML = S.linee.filter(x => x !== l).map(x => { const y = C.situazione(S, x, a.k, a.ora); return `<button class="voce" data-linea="${x.id}"><span><strong>${esc(x.nome)}</strong><small>${esc(C.progDel(x, a.k) ? statoProg(x, a) : parola(y))}</small></span><b>${N(y.n.resta)} l</b></button>`; }).join('');
  const ag = S.meteoAl && new Date(S.meteoAl); $('o-agg').textContent = (errMeteo ? errMeteo + ' ' : '') + (ag ? 'Meteo del ' + ag.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '.' : '');
}
function dLinee() {
  const a = adesso(); $('l-elenco').innerHTML = S.linee.map(l => { const z = C.situazione(S, l, a.k, a.ora), p = Math.min(100, z.n.resta / z.n.f.massimo * 100); return `<div class="lin"><div class="riga"><div><strong>${esc(l.nome)}</strong><small>${esc(statoProg(l, a))}${C.progDel(l, a.k) ? '' : ', ' + parola(z).toLowerCase()}</small></div><button class="tondo az" data-modlinea="${l.id}" aria-label="Rinomina o togli ${esc(l.nome)}"><svg viewBox="0 0 20 20" aria-hidden="true" style="fill:currentColor;stroke:none"><circle cx="4" cy="10" r="1.800"/><circle cx="10" cy="10" r="1.800"/><circle cx="16" cy="10" r="1.800"/></svg></button></div><div class="riga"><div class="barra"><i class="${z.irriga ? 'pieno' : ''}" style="width:${p}%"></i></div><b>${N(z.n.resta)} litri</b></div></div>`; }).join('');
}
function bozzaDa(l, a) {
  const ps = l.programmi || [], u = ps.filter(p => p.tipo !== 'pausa').pop(), att = C.progDel(l, a.k), fut = ps.find(p => p.dal > a.k && p.tipo !== 'pausa'), b = fut || att || u;
  return { linea: l.id, tipo: b ? b.tipo : 'giorni', giorni: b && b.giorni ? b.giorni.slice() : [0, 2, 4], ore: b && b.ore || 48, ora: b ? b.ora : '06:00', litri: b ? b.litri : 50, dal: fut ? fut.dal : att ? C.add(a.k, 1) : a.k, tocco: false };
}
function dCentralina() {
  const a = adesso(), l = linea(); $('c-nome').textContent = l.nome; if (!bozza || bozza.linea !== l.id) bozza = bozzaDa(l, a); const b = bozza, p = C.progDel(l, a.k), h = [];
  const pz = p && C.verifica(S, l, p, a.k), px = C.prossima(l, a.k, a.ora);
  if (p) { const riposo = C.formulaDel(S, a.k).kc[C.mese(S, a.k)] === 0; if (riposo) h.push('<div class="avviso ok"><strong>Piante a riposo</strong>In questo mese il consumo è zero.</div>'); else if (pz) h.push(`<div class="avviso${pz.tipo === 'ok' ? ' ok' : ''}"><strong>Dati ${N(pz.dati)} litri a settimana, necessari ${N(pz.serve)}</strong>${esc(pz.consiglio || 'Programma attivo: ' + descr(p) + '.')}</div>`); }
  else h.push(`<p class="nota">${(l.programmi || []).some(x => x.tipo !== 'pausa' && x.dal > a.k) ? 'Il programma parte più avanti.' : (l.programmi || []).length ? 'Programma in pausa: conta solo l\'acqua che registri a mano.' : 'Nessun programma: conta solo l\'acqua che registri a mano.'}</p>`);
  h.push(`<div class="seg"><button data-tipo="giorni" aria-pressed="${b.tipo === 'giorni'}">Giorni fissi</button><button data-tipo="ore" aria-pressed="${b.tipo === 'ore'}">Ogni tot ore</button></div>`);
  h.push(b.tipo === 'giorni' ? `<div class="sett">${GG.map((g, i) => `<button data-giorno="${i}" aria-pressed="${b.giorni.includes(i)}">${g}</button>`).join('')}</div>` : `<div class="campo"><label for="c-ore">Ogni quante ore</label><input id="c-ore" type="text" inputmode="numeric" value="${b.ore}"></div>`);
  h.push(campoPasso('c-litri', b.litri, 'litri per pianta, ogni volta'));
  h.push(`<div><div class="campo"><label for="c-ora">${b.tipo === 'ore' ? 'Ora della prima' : 'Ora di partenza'}</label><input id="c-ora" type="time" value="${b.ora}"></div><div class="campo"><label for="c-dal">In vigore dal</label><input id="c-dal" type="date" min="${a.k}" value="${b.dal}"></div>${px ? `<div class="campo">Prossima irrigazione<b style="color:var(--ink)">${corta(px.k)}, ${px.ora}</b></div>` : ''}</div><div id="c-prova" class="nota"></div>`);
  h.push('<button class="pri largo" data-act="salva-prog">Salva programma</button>');
  if (p) { const oggi = C.turni(l, a.k).length, s = (l.saltati || {})[a.k]; h.push(`<div class="due">${oggi ? `<button class="sec" data-act="salta">${s ? 'Oggi è partita' : 'Oggi non è partita'}</button>` : ''}<button class="sec" data-act="pausa">Metti in pausa</button></div>`); }
  $('c-corpo').innerHTML = h.join(''); prova();
}
function prova() { const e = $('c-prova'), b = bozza; if (!e || !b) return; const v = b.litri > 0 && (b.tipo === 'ore' ? b.ore >= 1 : b.giorni.length) ? C.verifica(S, linea(), b, adesso().k) : null; e.textContent = b.tocco && v ? 'Con questi valori: ' + N(v.dati) + ' litri a settimana, necessari ' + N(v.serve) + '.' : ''; }
function dStorico() {
  const a = adesso(), l = linea(), R = C.bilancio(S, l, a.k, a.ora), M = new Map(R.map(r => [r.k, r])); $('s-nome').textContent = l.nome;
  if (!mese || mese < l.creata.slice(0, 7) || mese > a.k.slice(0, 7)) mese = a.k.slice(0, 7); if (!giorno || giorno.slice(0, 7) !== mese || !M.has(giorno)) { const g = R.filter(r => r.k.slice(0, 7) === mese); giorno = g[g.length - 1].k; }
  const Q = R.filter(r => r.k.slice(0, 7) === mese), y = +mese.slice(0, 4), m = +mese.slice(5) - 1, n = new Date(y, m + 1, 0).getDate(), vuoti = (new Date(y, m, 1, 12).getDay() + 6) % 7, st = Q.map(C.stato), f = C.formulaDel(S, Q[Q.length - 1].k), r = M.get(giorno);
  const nd = x => x.consumo == null && x.k < a.k && !x.dati; let c = GG.map(g => `<span>${g}</span>`).join('') + '<i></i>'.repeat(vuoti);
  for (let d = 1; d <= n; d++) { const k = mese + '-' + C.p2(d), x = M.get(k); c += x ? `<button data-k="${k}" class="${nd(x) ? 'nd' : C.stato(x)}-g" aria-pressed="${k === giorno}" aria-label="${data(k, { day: 'numeric', month: 'long' })}, mancavano ${N(x.serve)} litri, dati ${N(x.dati)}">${d}${x.dati ? GOCCIA : ''}</button>` : `<i>${d}</i>`; }
  const arr = (v, p, t, on) => `<button class="tondo az" data-mese="${v}" aria-label="${t}"${on ? '' : ' disabled style="opacity:.35"'}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${p}"/></svg></button>`;
  $('s-corpo').innerHTML = `<div class="tre"><div><b>${st.filter(s => s === 'car' || s === 'max').length}</b>giorni in carenza</div><div><b>${st.filter(s => s === 'over').length}</b>volte in eccesso</div><div><b>${N(Q.reduce((s, x) => s + x.persi, 0))}</b>litri persi</div></div>
<div><div class="riga">${arr(-1, 'M12 5l-5 5 5 5', 'Mese precedente', mese > l.creata.slice(0, 7))}<b style="font-size:18px">${su(C.MESI[m])} ${y}</b>${arr(1, 'M8 5l5 5-5 5', 'Mese successivo', mese < a.k.slice(0, 7))}</div><div class="cal">${c}</div></div>
<div class="leg"><div><i class="ok-g"></i>Fino a ${N(f.soglia)} litri</div><div><i class="car-g"></i>Oltre ${N(f.soglia)} litri</div><div><i class="max-g"></i>${N(f.massimo)} litri</div><div><i class="over-g"></i>Dati in eccesso</div>${Q.some(nd) ? '<div><i class="nd-g"></i>Meteo mancante</div>' : ''}</div><p class="nota" style="margin-top:6px">Litri mancanti al mattino, per pianta adulta. Goccia: giorno irrigato.</p>
<div class="det"><h3>${su(lunga(r.k))}${r.meteo ? (r.meteo.tmax != null ? ', ' + N(r.meteo.tmax) + ' °C' : '') + (r.meteo.pioggia != null ? ', pioggia ' + N1(r.meteo.pioggia) + ' mm' : '') : ', meteo mancante'}</h3><div class="tre"><div><b>${N(r.serve)} litri</b>mancavano</div><div><b>${N1(r.dati)} litri</b>dati</div><div><b>${r.consumo == null ? '–' : N(r.consumo) + ' litri'}</b>consumati</div></div>${r.piove ? '<p class="nota" style="margin-top:6px">Azzerato per pioggia.</p>' : ''}<button data-act="correggi">Correggi questo giorno</button></div>`;
}
function dImpostazioni() {
  const f = C.formulaDel(S, adesso().k), fut = S.formule.filter(x => x.dal > adesso().k);
  $('m-corpo').innerHTML = `<div><div class="voce"><span><small>Città per il meteo</small><strong>${esc(S.citta.nome)}</strong></span><button class="sec" data-act="citta">Cambia</button></div>
<div class="voce fin"><span><small>Formula in uso</small><strong>${esc(f.nome)}</strong><small>${f.dal > '2000-01-01' ? 'Dal ' + data(f.dal, { day: 'numeric', month: 'long', year: 'numeric' }) : 'In uso dall\'inizio'}</small></span></div></div>
<h2>Formula dei litri</h2><p style="overflow-wrap:anywhere"><b>${esc(f.formula)}</b></p><div class="tre"><div><b>${N1(f.chioma)}</b>m² di chioma</div><div><b>${N1(f.massimo)}</b>litri, massimo</div><div><b>${N1(f.soglia)}</b>litri, soglia</div></div>
<p class="nota">et0 è l'evapotraspirazione del giorno in mm, kc il coefficiente del mese: ${f.kc.map((x, i) => C.MESI[i].slice(0, 3) + ' ' + N1x(x)).join(', ')}. Perdite ${N1(f.perdite)}%.</p>${f.note ? `<p class="nota">${esc(f.note)}</p>` : ''}${fut.map(x => `<p class="nota">In arrivo dal ${esc(data(x.dal, { day: 'numeric', month: 'long', year: 'numeric' }))}: ${esc(x.nome)}.</p>`).join('')}
<button class="pri largo" data-act="formula-valori">Modifica i valori</button><div class="due"><button class="sec" data-act="formula-carica">Carica un file</button><button class="sec" data-act="formula-esporta">Esporta il file</button></div>${S.formule.length > 1 ? '<button class="sec largo rosso" data-act="formula-indietro">Togli l\'ultima formula</button>' : ''}
<h2>Copia dei dati</h2><p class="nota">I dati sono solo su questo telefono. ${S.copiaAl ? 'Ultima copia: ' + new Date(S.copiaAl).toLocaleDateString('it-IT') + '.' : 'Non hai ancora salvato una copia.'}</p><div class="due"><button class="pri" data-act="copia">Salva una copia</button><button class="sec" data-act="carica-copia">Ricarica una copia</button></div>
<p class="fonte" style="margin-top:26px"><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a> (CC BY 4.0). Versione 1.0</p>`;
}
const N1x = x => (Math.round(x * 100) / 100).toLocaleString('it-IT');

/* ---- finestre ---- */
function fRegistra(k) {
  const a = adesso(), l = linea(), oggi = k === a.k, r = C.bilancio(S, l, a.k, a.ora).find(x => x.k === k), man = r.man, serve = Math.max(0, r.serve - r.prog), v0 = man != null ? man : Math.round(serve), turni = C.turni(l, k).length;
  apri(`<h2 id="f-tit">${oggi ? 'Quanti litri hai dato?' : 'Correggi il giorno'}</h2><p class="sotto">${esc(l.nome)}, ${lunga(k)}</p>${campoPasso('r-litri', v0, 'litri a mano, per pianta adulta')}<div><div class="campo">Mancavano<b style="color:var(--ink)">${N(r.serve)} litri</b></div>${r.prog ? `<div class="campo">Già dati dalla centralina<b style="color:var(--ink)">${N1(r.prog)} litri</b></div>` : ''}<div class="campo">Restano<b id="r-resta" style="color:var(--ink)"></b></div></div>
${!oggi && turni ? `<button class="sec largo" data-f="salta">${(l.saltati || {})[k] ? 'La centralina era partita' : 'La centralina non era partita'}</button>` : ''}${!oggi ? `<button class="sec largo" data-f="piove">${r.piove ? 'Togli "Ha piovuto bene"' : 'Quel giorno ha piovuto bene'}</button>` : ''}
<button class="pri largo" data-f="ok">Registra</button><div class="due">${man != null ? '<button class="sec rosso" data-f="togli">Togli i litri a mano</button>' : ''}<button class="sec" data-f="no">Annulla</button></div>`, {
    ok() { const n = num($('r-litri').value); if (n == null || n > 5000) return dire('Scrivi un numero di litri, per esempio 50.'); if (n === 0 && man == null) return chiudi(); l.acqua[k] = n; fine('Registrati ' + N1(n) + ' litri.'); },
    togli() { delete l.acqua[k]; fine('Litri tolti.'); }, no: chiudi,
    salta() { inv(l.saltati, k); fine('Corretto.'); }, piove() { inv(l.pioggia, k); fine('Corretto.'); },
    cambia() { const n = num($('r-litri').value); $('r-resta').textContent = n == null ? '–' : N(r.piove ? 0 : Math.max(0, r.serve - r.prog - n)) + ' litri'; }
  }); azioni.cambia();
}
const inv = (o, k) => { if (o[k]) delete o[k]; else o[k] = true; };
function fine(t) { if (salva() && t) dire(t); chiudi(); disegna(); }
function fScegli() { apri(`<h2 id="f-tit">Scegli la linea</h2><div>${S.linee.map(l => `<button class="voce" data-f="${l.id}"><strong>${esc(l.nome)}</strong>${l === linea() ? '<span aria-label="scelta">✓</span>' : ''}</button>`).join('')}</div><button class="sec largo" data-f="no">Chiudi</button>`, Object.assign({ no: chiudi }, ...S.linee.map(l => ({ [l.id]() { S.scelta = l.id; bozza = null; mese = null; giorno = null; fine(); } })))); }
function fNome(l) {
  apri(`<h2 id="f-tit">${l ? 'Modifica la linea' : 'Nuova linea'}</h2><div><label for="n-nome">Nome</label><input id="n-nome" type="text" maxlength="40" autocomplete="off" placeholder="Per esempio: Peschi" value="${l ? esc(l.nome) : ''}"></div><button class="pri largo" data-f="ok">${l ? 'Salva' : 'Aggiungi'}</button><div class="due">${l && S.linee.length > 1 ? '<button class="sec rosso" data-f="togli">Togli la linea</button>' : ''}${l || S.linee.length ? '<button class="sec" data-f="no">Annulla</button>' : ''}</div>${l && S.linee.length === 1 ? '<p class="nota">È l\'unica linea: per toglierla, prima aggiungine un\'altra.</p>' : ''}`, {
    ok() { const n = $('n-nome').value.trim(); if (!n) return dire('Scrivi un nome.'); if (S.linee.some(x => x !== l && x.nome.toLowerCase() === n.toLowerCase())) return dire('C\'è già una linea con questo nome.'); if (l) l.nome = n; else { const x = { id: 'l' + Date.now().toString(36), nome: n, creata: adesso().k, acqua: {}, pioggia: {}, saltati: {}, programmi: [] }; S.linee.push(x); S.scelta = x.id; } fine(l ? 'Nome salvato.' : 'Linea aggiunta.'); if (!l) aggiorna(); },
    no: chiudi, invio() { azioni.ok(); },
    togli() { apri(`<h2 id="f-tit">Togliere "${esc(l.nome)}"?</h2><p>Si cancella anche tutto il suo storico. Non si può annullare.</p><button class="pri largo" style="background:#a3201a" data-f="si">Togli la linea</button><button class="sec largo" data-f="no">Annulla</button>`, { no: chiudi, si() { S.linee = S.linee.filter(x => x !== l); if (S.scelta === l.id) S.scelta = S.linee[0].id; bozza = null; fine('Linea tolta.'); } }); }
  }); $('n-nome').focus();
}
/* ---- formula ---- */
function fValori() {
  const f = C.formulaDel(S, adesso().k), c = (id, t, v) => `<div class="campo"><label for="${id}">${t}</label><input id="${id}" type="text" inputmode="decimal" value="${String(v).replace('.', ',')}" style="width:96px;text-align:right"></div>`;
  apri(`<h2 id="f-tit">Modifica i valori</h2><div><label for="v-nome">Nome</label><input id="v-nome" type="text" maxlength="80" value="${esc(f.dal > '2000-01-01' ? f.nome : 'Formula modificata')}"></div><div><label for="v-formula">Formula</label><textarea id="v-formula" autocapitalize="off" autocorrect="off" spellcheck="false" style="height:76px">${esc(f.formula)}</textarea><p class="nota">Puoi usare et0, kc, chioma, perdite, tmax, pioggia, mese, + - * / ( ), min, max, radice, potenza.</p></div><div>${c('v-chioma', 'Chioma di un\'adulta (m²)', f.chioma)}${c('v-perdite', 'Perdite della goccia (%)', f.perdite)}${c('v-massimo', 'Mancanza massima (litri)', f.massimo)}${c('v-soglia', 'Soglia di carenza (litri)', f.soglia)}${c('v-eccesso', 'In eccesso oltre il (%)', f.eccesso)}</div><h2>Coefficiente del mese (kc)</h2><div>${C.MESI.map((m, i) => c('v-kc' + i, su(m), f.kc[i])).join('')}</div><button class="pri largo" data-f="ok">Vedi l'effetto</button><button class="sec largo" data-f="no">Annulla</button>`, {
    no: chiudi, ok() { const o = { tipo: 'formula-acqua', nome: $('v-nome').value.trim(), formula: $('v-formula').value, note: f.note, kc: [] }; for (const q of ['chioma', 'perdite', 'massimo', 'soglia', 'eccesso']) { o[q] = num($('v-' + q).value); if (o[q] == null) return dire('Controlla il valore "' + q + '".'); } for (let i = 0; i < 12; i++) { const n = num($('v-kc' + i).value); if (n == null) return dire('Controlla il coefficiente di ' + C.MESI[i] + '.'); o.kc.push(n); } proponi(o); }
  });
}
function fCarica() { apri(`<h2 id="f-tit">Carica una formula</h2><p>Scegli il file, oppure incolla qui il suo testo.</p><button class="pri largo" data-f="file">Scegli il file</button><textarea id="t-formula" aria-label="Testo della formula" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder='{"tipo":"formula-acqua", …}'></textarea><button class="sec largo" data-f="ok">Usa il testo incollato</button><button class="sec largo" data-f="no">Annulla</button>`, { no: chiudi, file() { scegliFile(testoFormula); }, ok() { testoFormula($('t-formula').value); } }); }
function testoFormula(t) { let o; try { const s = t.replace(/[\u201c\u201d\u201e]/g, '"'), i = s.indexOf('{'), j = s.lastIndexOf('}'); o = JSON.parse(s.slice(i, j + 1)); } catch (e) { return dire('Il testo non è un file formula valido.'); } proponi(o); }
function proponi(o) {
  const a = adesso(); let f; try { f = C.controllaFormula(o, a.k); } catch (e) { return dire(e.message); } if (f.dal <= '2000-01-01') f.dal = a.k;
  const v = C.formulaDel(S, a.k), t = [3, 4, 5, 6, 7, 8].map(m => { const w = { et0: [3, 4, 5, 5.5, 4.7, 3][m - 3], tmax: [19, 24, 28, 30, 29, 25][m - 3], pioggia: 0 }; return `<div class="campo">${su(C.MESI[m])}<b style="color:var(--ink)">${N1(C.consumo(v, w, m))} → ${N1(C.consumo(f, w, m))}</b></div>`; }).join('');
  apri(`<h2 id="f-tit">${esc(f.nome)}</h2><p class="sotto">Litri al giorno per pianta adulta, in una giornata tipo senza pioggia: prima → dopo.</p><div>${t}<div class="campo">Mancanza massima<b style="color:var(--ink)">${N1(v.massimo)} → ${N1(f.massimo)}</b></div><div class="campo">Soglia<b style="color:var(--ink)">${N1(v.soglia)} → ${N1(f.soglia)}</b></div><div class="campo"><label for="p-dal">In vigore dal</label><input id="p-dal" type="date" value="${f.dal}"></div></div>${f.note ? `<p class="nota">${esc(f.note)}</p>` : ''}<p class="nota">I giorni prima di questa data restano calcolati con la formula vecchia.</p><button class="pri largo" data-f="ok">Usa questa formula</button><button class="sec largo" data-f="no">Annulla</button>`, { no: chiudi, ok() { const d = $('p-dal').value; if (!/^\d{4}-\d\d-\d\d$/.test(d) || d <= '2000-01-01') return dire('Scegli una data.'); f.dal = d; S.formule = S.formule.filter(x => x.dal !== d).concat(f).sort((x, y) => x.dal < y.dal ? -1 : 1); fine('Formula salvata.'); } });
}
/* ---- file ---- */
async function dai(parti, nome, tipo) {
  const b = new Blob(parti, { type: tipo }), F = typeof File === 'function' ? new File([b], nome, { type: tipo }) : null;
  if (F && navigator.canShare && navigator.canShare({ files: [F] }) && /iP(hone|ad|od)|Android/.test(navigator.userAgent)) { try { await navigator.share({ files: [F] }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
  const u = URL.createObjectURL(b), x = document.createElement('a'); x.href = u; x.download = nome; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return true;
}
let suFile = null; function scegliFile(f) { suFile = f; $('file').value = ''; $('file').click(); }
$('file').onchange = async () => { const f = $('file').files[0]; if (!f || !suFile) return; if (f.size > 2e7) return dire('Il file è troppo grande.'); try { suFile(await f.text()); } catch (e) { dire('Non riesco a leggere il file.'); } };
function caricaCopia() { scegliFile(t => { let n; try { const o = JSON.parse(t); if (o.tipo !== 'copia-acqua') throw new Error('Questo file non è una copia dei dati'); n = valida(o.dati); } catch (e) { return dire(e instanceof SyntaxError ? 'Questo file non è una copia dei dati.' : e.message + '.'); }
  apri(`<h2 id="f-tit">Ricaricare la copia?</h2><p>Contiene ${n.linee.length} ${n.linee.length === 1 ? 'linea' : 'linee'}: ${esc(n.linee.map(l => l.nome).join(', '))}.${S.linee.length ? ' Sostituisce tutti i dati che hai ora sul telefono.' : ''}</p><button class="pri largo" data-f="ok">Ricarica</button><button class="sec largo" data-f="no">Annulla</button>`, { no: chiudi, ok() { S = n; bozza = null; vista = 'oggi'; fine('Dati ricaricati.'); aggiorna(true); } }); }); }

/* ---- azioni ---- */
const ATTI = {
  scegli: fScegli, impostazioni() { vai('impostazioni'); }, chiudi() { vai('oggi'); }, registra() { fRegistra(adesso().k); }, correggi() { fRegistra(giorno); }, aggiungi() { fNome(null); }, meteo() { aggiorna(true); },
  piove() { const k = adesso().k, l = linea(); if (l.pioggia[k]) { delete l.pioggia[k]; return fine('Annullato.'); } apri(`<h2 id="f-tit">Ha piovuto bene</h2><p>Azzero i litri mancanti di oggi. Per quali linee?</p><button class="pri largo" data-f="tutte">${S.linee.length > 1 ? 'Tutte le linee' : 'Azzera'}</button>${S.linee.length > 1 ? `<button class="sec largo" data-f="una">Solo ${esc(l.nome)}</button>` : ''}<button class="sec largo" data-f="no">Annulla</button>`, { no: chiudi, una() { l.pioggia[k] = true; fine('Litri azzerati.'); }, tutte() { S.linee.forEach(x => { x.pioggia[k] = true; }); fine('Litri azzerati.'); } }); },
  'salva-prog'() {
    const b = bozza, l = linea(), a = adesso(); if (!(b.litri > 0 && b.litri <= 5000)) return dire('Controlla i litri.'); if (b.tipo === 'giorni' && !b.giorni.length) return dire('Scegli almeno un giorno.'); if (b.tipo === 'ore' && !(Number.isInteger(b.ore) && b.ore >= 1 && b.ore <= 720)) return dire('Le ore vanno da 1 a 720.'); if (!/^\d\d:\d\d$/.test(b.ora)) return dire('Scegli l\'ora.'); if (!b.dal || b.dal < a.k) return dire('La data deve essere da oggi in poi.');
    const p = { dal: b.dal, tipo: b.tipo, ora: b.ora, litri: b.litri }; if (b.tipo === 'giorni') p.giorni = b.giorni.slice().sort(); else { p.ore = b.ore; p.ancora = b.dal; }
    l.programmi = l.programmi.filter(x => x.dal < b.dal).concat(p); bozza = null; fine('Programma salvato, dal ' + data(p.dal, { day: 'numeric', month: 'long' }) + '.');
  },
  pausa() { const l = linea(), a = adesso(), fatto = C.datoProg(l, a.k, a.ora) > 0, d = fatto ? C.add(a.k, 1) : a.k; l.programmi = l.programmi.filter(x => x.dal < d).concat({ dal: d, tipo: 'pausa' }); bozza = null; fine(fatto ? 'In pausa da domani: oggi ha già irrigato.' : 'Centralina in pausa.'); },
  salta() { const l = linea(), k = adesso().k; inv(l.saltati, k); fine(l.saltati[k] ? 'Oggi non contata.' : 'Oggi contata.'); },
  async excel() { const a = adesso(); try { const p = window.Excel.crea(S, a.k, a.ora); await dai(p, 'Irrigazione ' + a.k + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); } catch (e) { dire('Non riesco a creare l\'Excel: ' + e.message); } },
  async copia() { const a = adesso(); if (await dai([JSON.stringify({ tipo: 'copia-acqua', dati: S })], 'Copia acqua ' + a.k + '.json', 'application/json')) { S.copiaAl = Date.now(); salva(); disegna(); } },
  'carica-copia': caricaCopia, 'formula-valori': fValori, 'formula-carica': fCarica,
  'formula-esporta'() { const f = C.formulaDel(S, adesso().k), kc = {}; f.kc.forEach((x, i) => { kc[C.MESI[i]] = x; }); const o = Object.assign({}, f, { kc }); if (o.dal <= '2000-01-01') delete o.dal; dai([JSON.stringify(o, null, 2)], 'Formula acqua.json', 'application/json'); },
  'formula-indietro'() { const f = S.formule[S.formule.length - 1]; apri(`<h2 id="f-tit">Togliere "${esc(f.nome)}"?</h2><p>I giorni dal ${data(f.dal, { day: 'numeric', month: 'long', year: 'numeric' })} si ricalcolano con la formula precedente.</p><button class="pri largo" data-f="ok">Togli</button><button class="sec largo" data-f="no">Annulla</button>`, { no: chiudi, ok() { S.formule.pop(); fine('Formula tolta.'); } }); },
  citta() { apri(`<h2 id="f-tit">Cambia città</h2><form id="cerca2"><div class="due"><input id="citta2" type="text" aria-label="Città" autocomplete="off" placeholder="Scrivi il nome"><button class="pri stretto">Cerca</button></div></form><div id="i-ris2" aria-live="polite"></div><p class="nota">Il meteo già scaricato nello storico resta com'è.</p><button class="sec largo" data-f="no">Annulla</button>`, { no: chiudi }); $('cerca2').onsubmit = e => { e.preventDefault(); cerca($('citta2').value, $('i-ris2')); }; $('citta2').focus(); }
};
let trovate = [], giro = 0;
async function cerca(t, box) {
  t = t.trim(); if (t.length < 2) { box.textContent = 'Scrivi almeno 2 lettere.'; return; } const g = ++giro; box.textContent = 'Cerco…';
  try { const j = await chiedi('https://geocoding-api.open-meteo.com/v1/search?count=8&language=it&format=json&name=' + encodeURIComponent(t)); if (g !== giro) return; trovate = j.results || []; box.innerHTML = trovate.length ? trovate.map((r, i) => `<button class="voce" data-citta="${i}"><span><strong>${esc(r.name)}</strong><small>${esc([r.admin2, r.admin1, r.country].filter((x, n, a) => x && a.indexOf(x) === n).join(', '))}</small></span></button>`).join('') : 'Nessuna città trovata. Controlla il nome.'; }
  catch (e) { if (g === giro) box.textContent = 'Non riesco a cercare: controlla la connessione e riprova.'; }
}
function prendi(i) {
  const r = trovate[i]; if (!r) return; const vecchia = S.citta; S.citta = { nome: r.name + (r.admin2 && r.admin2 !== r.name ? ' (' + r.admin2 + ')' : ''), lat: Math.round(r.latitude * 100) / 100, lon: Math.round(r.longitude * 100) / 100 };
  if (vecchia) for (const k in S.meteo) if (S.meteo[k].prov) delete S.meteo[k];
  S.meteoAl = 0; if (S.linee.length) { fine('Città salvata.'); aggiorna(true); } else { salva(); fNome(null); }
}
document.addEventListener('click', e => {
  if (e.target === $('velo') && S.linee.length) return chiudi(); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.f) return azioni[d.f] && azioni[d.f](); if (d.act) return ATTI[d.act](); if (d.v) return vai(d.v); if (d.citta) return prendi(+d.citta);
  if (d.linea) { S.scelta = d.linea; salva(); return vai('oggi'); } if (d.modlinea) return fNome(S.linee.find(l => l.id === d.modlinea));
  if (d.passo) { const i = $(d.per), n = num(i.value) || 0, p = +d.passo, x = Math.max(0, p > 0 ? Math.floor(n / 5) * 5 + 5 : Math.ceil(n / 5) * 5 - 5); i.value = String(x); i.dispatchEvent(new Event('input', { bubbles: true })); return; }
  if (d.tipo) { bozza.tipo = d.tipo; bozza.tocco = true; return dCentralina(); } if (d.giorno) { const n = +d.giorno; bozza.giorni = bozza.giorni.includes(n) ? bozza.giorni.filter(x => x !== n) : bozza.giorni.concat(n); bozza.tocco = true; return dCentralina(); }
  if (d.mese) { const q = new Date(+mese.slice(0, 4), +mese.slice(5) - 1 + +d.mese, 1, 12); mese = C.iso(q).slice(0, 7); giorno = null; return dStorico(); } if (d.k) { giorno = d.k; const y = scrollY; dStorico(); scrollTo(0, y); }
});
document.addEventListener('input', e => { const i = e.target; if (i.id === 'r-litri') return azioni.cambia && azioni.cambia(); if (!bozza) return; const m = { 'c-litri': 'litri', 'c-ore': 'ore', 'c-ora': 'ora', 'c-dal': 'dal' }[i.id]; if (!m) return; bozza[m] = m === 'litri' || m === 'ore' ? num(i.value) : i.value; bozza.tocco = true; prova(); });
document.addEventListener('keydown', e => { if ($('velo').hidden) return; if (e.key === 'Escape' && S.linee.length) chiudi(); if (e.key === 'Enter' && e.target.id === 'n-nome') { e.preventDefault(); azioni.ok(); } if (e.key === 'Tab') { const f = [...$('foglio').querySelectorAll('button,input,textarea')], p = f[0], u = f[f.length - 1]; if (e.shiftKey && (document.activeElement === p || document.activeElement === $('foglio'))) { e.preventDefault(); u.focus(); } else if (!e.shiftKey && document.activeElement === u) { e.preventDefault(); p.focus(); } } });
$('cerca').onsubmit = e => { e.preventDefault(); $('citta').blur(); cerca($('citta').value, $('i-ris')); };

/* ---- avvio ---- */
S = leggi(); disegna(); if (S.citta && !S.linee.length) fNome(null); aggiorna();
let ult = adesso().k; const torna = () => { if (document.visibilityState === 'hidden') return; const k = adesso().k, cambio = k !== ult; ult = k; const scrive = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName); if (!$('velo').hidden ? cambio : false) chiudi(); if (cambio || !scrive && vista !== 'centralina') disegna(); if (vista !== 'centralina' || cambio) aggiorna(); };
document.addEventListener('visibilitychange', torna); setInterval(torna, 6e4); addEventListener('online', () => aggiorna(true));
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();

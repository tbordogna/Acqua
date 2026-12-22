/* Crea un vero file .xlsx con grafici, direttamente sul telefono. */
(function (g) {
'use strict';
const C = g.Calc, X = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let off = 0, dn = 0;
  const h = (sig, a) => { const n = a.reduce((s, x) => s + x[0], 4), v = new DataView(new ArrayBuffer(n)); v.setUint32(0, sig, true); let p = 4; for (const [l, x] of a) { l === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += l; } return new Uint8Array(v.buffer); };
  for (const [name, txt] of files) {
    const n = enc.encode(name), b = enc.encode(txt), c = crc(b), com = [[2, 0x800], [2, 0], [2, 0], [2, 0x5a21], [4, c], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
    const lh = h(0x04034b50, [[2, 20], ...com]); parts.push(lh, n, b);
    const ch = h(0x02014b50, [[2, 20], [2, 20], ...com, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]); dir.push(ch, n); dn += ch.length + n.length; off += lh.length + n.length + b.length;
  }
  parts.push(...dir, h(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, dn], [4, off], [2, 0]])); return parts;
}
const col = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const ser = k => Math.round((Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5);
const D = k => ({ d: ser(k) }), r1 = x => x == null ? null : Math.round(x * 10) / 10;
/* stili: 0 testo, 1 titolo colonna, 2 data, 3 numero, 4 mese, 5 titolo, 6 arancio, 7 rosso, 8 blu, 9 verde */
function cella(v, r, c, st) {
  const a = col(c) + r; if (v == null || v === '') return '';
  if (typeof v === 'object') return v.d != null ? `<c r="${a}" s="${v.s || 2}"><v>${v.d}</v></c>` : `<c r="${a}" s="${v.s}"><v>${v.n}</v></c>`;
  if (typeof v === 'number') return isFinite(v) ? `<c r="${a}" s="${st || 3}"><v>${v}</v></c>` : '';
  return `<c r="${a}" s="${st || 0}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
}
function foglio(o) {
  const rows = [o.testa].concat(o.righe), n = o.testa.length;
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"' + (o.disegno ? ' showGridLines="0"' : '') + '>' + (o.disegno ? '' : '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>') + '</sheetView></sheetViews><cols>' + o.larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols><sheetData>' + rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cella(v, i + 1, c, i ? 0 : o.disegno ? 5 : 1)).join('')}</row>`).join('') + '</sheetData>' + (o.disegno || rows.length < 2 ? '' : `<autoFilter ref="A1:${col(n - 1)}${rows.length}"/>`) + (o.disegno ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
}
const q = s => "'" + s.replace(/'/g, "''") + "'";
function grafico(o) {
  const tx = (t, sz, b) => `<a:p><a:pPr><a:defRPr sz="${sz}" b="${b}"/></a:pPr><a:r><a:rPr lang="it-IT" sz="${sz}" b="${b}"/><a:t>${X(t)}</a:t></a:r></a:p>`;
  const num = (ref, v, f) => `<c:numRef><c:f>${X(ref)}</c:f><c:numCache><c:formatCode>${f}</c:formatCode><c:ptCount val="${v.length}"/>${v.map((x, i) => x == null ? '' : `<c:pt idx="${i}"><c:v>${x}</c:v></c:pt>`).join('')}</c:numCache></c:numRef>`;
  const cat = o.catTesto ? `<c:strRef><c:f>${X(o.cat.ref)}</c:f><c:strCache><c:ptCount val="${o.cat.v.length}"/>${o.cat.v.map((x, i) => `<c:pt idx="${i}"><c:v>${X(x)}</c:v></c:pt>`).join('')}</c:strCache></c:strRef>` : num(o.cat.ref, o.cat.v, 'd\\ mmm');
  const line = (c, w, dash) => `<a:ln w="${w}"><a:solidFill><a:srgbClr val="${c}"/></a:solidFill>${dash ? '<a:prstDash val="dash"/>' : ''}<a:round/></a:ln>`;
  const ser = o.serie.map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>${X(s.nomeRef)}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${X(s.nome)}</c:v></c:pt></c:strCache></c:strRef></c:tx><c:spPr>${o.linea ? line(s.colore, s.sottile ? 12700 : 25400, s.sottile) : `<a:solidFill><a:srgbClr val="${s.colore}"/></a:solidFill>`}</c:spPr>${o.linea ? '<c:marker><c:symbol val="none"/></c:marker>' : '<c:invertIfNegative val="0"/>'}<c:cat>${cat}</c:cat><c:val>${num(s.ref, s.v, 'General')}</c:val>${o.linea ? '<c:smooth val="0"/>' : ''}</c:ser>`).join('');
  const ax = o.asseCat ? 'c:catAx' : 'c:dateAx', asse = t => `<c:title><c:tx><c:rich><a:bodyPr/>${tx(t, 1000, 0)}</c:rich></c:tx><c:overlay val="0"/></c:title>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/>${tx(o.titolo, 1400, 1)}</c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>` + (o.linea ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>` : `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/><c:axId val="111"/><c:axId val="222"/></c:barChart>`) + `<${ax}><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="d\\ mmm" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:crossAx val="222"/><c:crosses val="autoZero"/>${o.asseCat ? '<c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/>' : '<c:auto val="1"/><c:lblOffset val="100"/><c:baseTimeUnit val="days"/>'}</${ax}><c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr>${line('DDDDDD', 6350)}</c:spPr></c:majorGridlines>${asse(o.asse)}<c:numFmt formatCode="0" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111"/><c:crosses val="autoZero"/></c:valAx></c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}
function crea(S, oggi, ora) {
  const dati = S.linee.map(l => ({ l, R: C.bilancio(S, l, oggi, ora) })), nm = k => C.MESI[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4);
  const testo = r => { const s = C.stato(r); return s === 'over' ? 'Dati in eccesso' : s === 'max' ? 'Al massimo' : s === 'car' ? 'Sopra soglia' : 'Entro soglia'; }, col4 = { over: 8, max: 7, car: 6, ok: 9 };
  const gio = [], set = [], rie = [], per = [], pos = [];
  for (const { l, R } of dati) {
    const p = { l, g0: gio.length + 2, s0: set.length + 2 };
    let sm = null, st = null;
    const chiudi = (a, arr) => { if (a) arr.push(a); };
    for (const r of R) {
      gio.push([l.nome, D(r.k), r1(r.meteo && r.meteo.tmax), r1(r.meteo && r.meteo.pioggia), r1(r.consumo), { n: r1(r.serve), s: col4[C.stato(r)] }, r.f.soglia, r1(r.man), r1(r.prog), r1(r.dati), r1(r.persi), r1(r.resta), testo(r), r.piove ? 'sì' : '', r.f.nome]);
      const s = C.stato(r), mk = r.k.slice(0, 7), wk = C.add(r.k, -((C.dt(r.k).getDay() + 6) % 7));
      if (!sm || sm.mk !== mk) { chiudi(sm, rie); sm = { mk, l: l.nome, m: nm(r.k), g: 0, c: 0, d: 0, p: 0, car: 0, max: 0, over: 0, irr: 0, mm: 0, x: 0 }; }
      if (!st || st.wk !== wk) { chiudi(st, set); st = { wk, l: l.nome, c: 0, d: 0 }; }
      sm.g++; sm.c += r.consumo || 0; sm.d += r.dati; sm.p += r.persi; sm.car += s === 'car' || s === 'max' ? 1 : 0; sm.max += s === 'max' ? 1 : 0; sm.over += s === 'over' ? 1 : 0; sm.irr += r.dati > 0 ? 1 : 0; sm.mm += r.meteo && r.meteo.pioggia || 0; sm.x += r.consumo == null ? 1 : 0; st.c += r.consumo || 0; st.d += r.dati;
    }
    chiudi(sm, rie); chiudi(st, set); p.g1 = gio.length + 1; p.s1 = set.length + 1; pos.push(p);
    for (const a of C.periodi(R)) per.push([l.nome, D(a.dal), D(a.al), a.g, a.t, r1(a.max), r1(a.persi)]);
  }
  const fogli = [
    { nome: 'Riepilogo', testa: ['Linea', 'Mese', 'Giorni', 'Litri consumati', 'Litri dati', 'Litri persi', 'Giorni sopra soglia', 'di cui al massimo', 'Giorni in eccesso', 'Giorni irrigati', 'Pioggia (mm)', 'Giorni senza meteo'], larg: [24, 17, 9, 15, 11, 12, 19, 17, 17, 14, 13, 19], righe: rie.map(a => [a.l, a.m, a.g, r1(a.c), r1(a.d), r1(a.p), a.car, a.max, a.over, a.irr, r1(a.mm), a.x]) },
    { nome: 'Grafici', testa: ['Grafici: litri per pianta adulta'], larg: [40], righe: [], disegno: 1 },
    { nome: 'Giornaliero', testa: ['Linea', 'Data', 'Massima °C', 'Pioggia (mm)', 'Litri consumati', 'Mancanti al mattino', 'Soglia', 'Dati a mano', 'Dati centralina', 'Dati in totale', 'Persi', 'Mancanti dopo', 'Stato', 'Azzerato per pioggia', 'Formula'], larg: [24, 12, 12, 13, 15, 19, 9, 13, 15, 14, 9, 15, 17, 20, 22], righe: gio },
    { nome: 'Periodi', testa: ['Linea', 'Dal', 'Al', 'Giorni', 'Cosa', 'Mancanti, massimo', 'Litri persi'], larg: [24, 12, 12, 9, 28, 19, 12], righe: per },
    { nome: 'Settimane', testa: ['Linea', 'Settimana dal', 'Litri consumati', 'Litri dati'], larg: [24, 15, 16, 12], righe: set.map(a => [a.l, D(a.wk), r1(a.c), r1(a.d)]) },
    { nome: 'Formule', testa: ['Nome', 'Valida dal', 'Formula', 'Chioma m²', 'Perdite %', 'Massimo', 'Soglia', 'Eccesso %', ...C.MESI, 'Note'], larg: [24, 12, 42, 11, 11, 10, 9, 11, ...C.MESI.map(() => 11), 40], righe: S.formule.map(f => [f.nome, f.dal === '2000-01-01' ? 'inizio' : D(f.dal), f.formula, f.chioma, f.perdite, f.massimo, f.soglia, f.eccesso, ...f.kc.map(n => ({ n, s: 10 })), f.note]) }
  ];
  const gr = [], ref = (f, c, a, b) => q(f) + '!$' + c + '$' + a + ':$' + c + '$' + b, one = (f, c) => q(f) + '!$' + c + '$1', raw = v => v && typeof v === 'object' ? v.d != null ? v.d : v.n : v;
  for (const p of pos) {
    const G = gio.slice(p.g0 - 2, p.g1 - 1), W = set.slice(p.s0 - 2, p.s1 - 1);
    gr.push(grafico({ linea: 1, titolo: p.l.nome + ': litri mancanti al mattino', asse: 'Litri per pianta', cat: { ref: ref('Giornaliero', 'B', p.g0, p.g1), v: G.map(r => r[1].d) }, serie: [{ nome: 'Mancanti al mattino', nomeRef: one('Giornaliero', 'F'), ref: ref('Giornaliero', 'F', p.g0, p.g1), v: G.map(r => raw(r[5])), colore: '0A5F9E' }, { nome: 'Soglia', nomeRef: one('Giornaliero', 'G'), ref: ref('Giornaliero', 'G', p.g0, p.g1), v: G.map(r => r[6]), colore: 'E2762B', sottile: 1 }] }));
    gr.push(grafico({ titolo: p.l.nome + ': litri consumati e dati, per settimana', asse: 'Litri per pianta', asseCat: 1, cat: { ref: ref('Settimane', 'B', p.s0, p.s1), v: W.map(a => ser(a.wk)) }, serie: [{ nome: 'Litri consumati', nomeRef: one('Settimane', 'C'), ref: ref('Settimane', 'C', p.s0, p.s1), v: W.map(a => r1(a.c)), colore: 'B7CBD6' }, { nome: 'Litri dati', nomeRef: one('Settimane', 'D'), ref: ref('Settimane', 'D', p.s0, p.s1), v: W.map(a => r1(a.d)), colore: '0A5F9E' }] }));
  }
  const anc = (i, id) => { const c = i % 2, r = 2 + Math.floor(i / 2) * 21; return `<xdr:absoluteAnchor><xdr:pos x="${200000 + c * 6900000}" y="${r * 190500}"/><xdr:ext cx="6700000" cy="3750000"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id + 1}" name="Grafico ${id}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${id}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:absoluteAnchor>`; };
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/', M = 'application/vnd.openxmlformats-officedocument.';
  const fill = c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`, xf = (n, f, l, al) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"${al ? ' applyAlignment="1"><alignment ' + al + '/></xf>' : '/>'}`;
  const filtro = fogli.map((f, i) => f.disegno || !f.righe.length ? '' : `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${q(f.nome)}!$A$1:$${col(f.testa.length - 1)}$${f.righe.length + 1}</definedName>`).join('');
  return zip([
    ['[Content_Types].xml', H + `<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${M}spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${M}spreadsheetml.styles+xml"/>${fogli.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${M}spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/drawings/drawing1.xml" ContentType="${M}drawing+xml"/>${gr.map((_, i) => `<Override PartName="/xl/charts/chart${i + 1}.xml" ContentType="${M}drawingml.chart+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', H + `<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', H + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${fogli.map((f, i) => `<sheet name="${f.nome}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${filtro}</definedNames></workbook>`.replace('<definedNames></definedNames>', '')],
    ['xl/_rels/workbook.xml.rels', H + `<Relationships xmlns="${P}relationships">${fogli.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId99" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', H + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.##"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('14231C')}${fill('F5A742')}${fill('B3261E')}${fill('0A5F9E')}${fill('CFE8D5')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11">${xf(0, 0, 0)}${xf(0, 1, 2, 'vertical="center" wrapText="1"')}${xf(164, 0, 0)}${xf(3, 0, 0)}${xf(17, 0, 0)}${xf(0, 2, 0)}${xf(3, 3, 3)}${xf(3, 1, 4)}${xf(3, 1, 5)}${xf(3, 0, 6)}${xf(2, 0, 0)}</cellXfs></styleSheet>`],
    ...fogli.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, foglio(f)]),
    ['xl/worksheets/_rels/sheet2.xml.rels', H + `<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`],
    ['xl/drawings/drawing1.xml', H + `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${R}">${gr.map((_, i) => anc(i, i + 1)).join('')}</xdr:wsDr>`],
    ['xl/drawings/_rels/drawing1.xml.rels', H + `<Relationships xmlns="${P}relationships">${gr.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/chart" Target="../charts/chart${i + 1}.xml"/>`).join('')}</Relationships>`],
    ...gr.map((x, i) => [`xl/charts/chart${i + 1}.xml`, x])
  ]);
}
g.Excel = { crea };
})(typeof window === 'undefined' ? globalThis : window);

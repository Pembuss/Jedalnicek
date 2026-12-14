/* PeZe – Zoznamy: samostatné pomenované nákupné zoznamy, nezávislé od hlavného Nákupu.
   Položky sa pridávajú ručne, z Zásob alebo importom (text alebo súbor JSON z inej aplikácie).
   Dohodnutý výmenný formát: { "format": "peze-list", "v": 1, "name": "Názov", "items": [ { "n": "Mlieko", "q": 2, "u": "ks", "note": "", "cat": "mliecne", "done": false } ] } */
(function () {
'use strict';
var P = function () { return window.PEZE; };
var S = function () { return P().S; };
var U = function () { return P().u; };
var SH = function () { return window.PEZE_SHOP.lists; };
var esc = function (s) { return U().esc(s); };
var tab = function (n) { return U().tab(n); };
function $(s) { return document.querySelector(s); }
var UNITS = ['ks', 'g', 'kg', 'ml', 'l', 'bal'];
var imp = { text: '', name: '', parsed: null };

/* ---------- údaje ---------- */
function lists() { var l = S().lists; if (!l) l = S().lists = {}; return l; }
function litems() { var l = S().litems; if (!l) l = S().litems = {}; return l; }
function itemsOf(lid) { var m = litems(); return Object.keys(m).map(function (k) { return m[k]; }).filter(function (x) { return x.l === lid; }); }
function sortedLists() { var m = lists(); return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); }); }
function user() { return (window.PEZE_SYNC && PEZE_SYNC.user && PEZE_SYNC.user()) || 'ja'; }
function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function fq(it) { var q = it.q; if (!(q > 0)) return ''; var t = (Math.round(q * 100) / 100).toString().replace('.', ','); return t + ' ' + (it.u || 'ks'); }
/* kúpené množstvo: it.b (môže byť menšie než plán it.q); done = kúpené aspoň toľko, koľko je v pláne */
function boughtOf(it) { return it.b != null ? it.b : (it.done ? (it.q || 1) : 0); }
function setBought(it, b) { b = Math.max(0, Math.round((+b || 0) * 100) / 100); it.b = b; it.done = b >= (it.q || 1) ? 1 : 0; touch(it.l); }
function frac(it) { var q = it.q || 1; return Math.min(1, boughtOf(it) / q); }
function fnum(n) { return (Math.round(n * 100) / 100).toString().replace('.', ','); }
function newList(name) { var id = 'l' + U().uid(); lists()[id] = { id: id, n: name, at: Date.now(), by: user() }; return id; }
function touch(lid) { if (lists()[lid]) lists()[lid].at = Date.now(); }
function catOf(x) { return SH().suggest(x).id; }

/* ---------- rozbor zadania ---------- */
var UNITMAP = { ks: 'ks', kus: 'ks', kusy: 'ks', kusov: 'ks', pcs: 'ks', x: 'ks', g: 'g', gr: 'g', gram: 'g', gramov: 'g', kg: 'kg', ml: 'ml', l: 'l', lit: 'l', liter: 'l', litre: 'l', litrov: 'l', bal: 'bal', balenie: 'bal', balenia: 'bal', pkg: 'bal' };
var UNITRE = '(?:ks|kusy|kus|kusov|pcs|g|gr|gram|gramov|kg|ml|l|lit|liter|litre|litrov|bal|balenie|balenia|pkg|dkg)';
function numOf(s) { return parseFloat(String(s).replace(',', '.')); }
function unitOf(u, q) { u = String(u || '').toLowerCase(); if (u === 'dkg') return { q: q * 10, u: 'g' }; return { q: q, u: UNITMAP[u] || 'ks' }; }
function parseLine(raw) {
  var t = String(raw).replace(/[\p{Extended_Pictographic}️‍]/gu, '').trim(), done = null, m;
  m = t.match(/^(?:[-*•·]|\d+[.)])?\s*(?:\[( |x|X)?\]|(☐)|(☑|✓|✔))\s*(.*)$/); if (m) { done = !!(m[3] || (m[1] && m[1].toLowerCase() === 'x')); t = m[4]; }
  else t = t.replace(/^(?:[-*•·]|\d+[.)])\s+/, '');
  t = t.trim(); if (!t) return null;
  var note = '', q = 0, u = '', am = t.match(/^(.*?)\s*(?:->|→)\s*(.+)$/); if (am) { t = am[1].trim(); note = am[2].trim(); }
  var pm = t.match(/^(.*?)\s*\(([^)]*)\)\s*$/); if (pm && pm[1]) { t = pm[1].trim(); note = (pm[2].trim() + (note ? '; ' + note : '')).trim(); }
  var re1 = new RegExp('^(\\d+(?:[.,]\\d+)?)\\s*(?:x|×)?\\s*(' + UNITRE + ')?\\s+(.+)$', 'i'), re1b = /^(\d+(?:[.,]\d+)?)\s*(?:x|×)\s*(.+)$/i;
  var re2 = new RegExp('^(.+?)\\s*[-–:,]?\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:x|×)?\\s*(' + UNITRE + ')?$', 'i');
  if ((m = t.match(re1)) && (m[2] || /[a-zA-Zá-ž]/.test(m[3]))) { var a = unitOf(m[2], numOf(m[1])); q = a.q; u = a.u; t = m[3]; }
  else if ((m = t.match(re1b))) { q = numOf(m[1]); u = 'ks'; t = m[2]; }
  else if ((m = t.match(re2)) && m[1] && /[a-zA-Zá-ž]/.test(m[1]) && (m[3] || /[-–:,]\s*\d/.test(t) || /\s\d+(?:[.,]\d+)?$/.test(t))) { var b = unitOf(m[3], numOf(m[2])); q = b.q; u = b.u; t = m[1]; }
  t = t.replace(/[,;.:]+$/, '').trim(); if (!t) return null;
  return { n: t, q: q > 0 ? q : 1, u: u || 'ks', note: note, done: done === true };
}
function catByHeader(h) {
  var n = norm(h), cs = S().cats || [], best = null;
  cs.forEach(function (c) { var cn = norm(c.name); if (!cn || !n) return; if (cn === n || cn.indexOf(n) === 0 || n.indexOf(cn) === 0 || (n.length >= 5 && cn.indexOf(n.slice(0, 5)) >= 0)) best = best || c.id; });
  return best;
}
function normItem(o, hdrCat) {
  if (typeof o === 'string') { var p = parseLine(o); if (!p) return null; p.cat = hdrCat || catOf(p.n); return p; }
  if (!o || typeof o !== 'object') return null;
  var n = o.n || o.name || o.title || o.text || o.nazov || o.názov; if (!n) return null;
  var q = numOf(o.q != null ? o.q : (o.qty != null ? o.qty : (o.quantity != null ? o.quantity : (o.amount != null ? o.amount : (o.mnozstvo != null ? o.mnozstvo : 1))))), u = o.u || o.unit || o.jednotka || 'ks';
  var cat = o.cat || o.category || o.sekcia || o.kategoria || '', cs = (S().cats || []).map(function (c) { return c.id; });
  if (!cat || cs.indexOf(cat) < 0) cat = (cat && catByHeader(cat)) || hdrCat || catOf(String(n));
  var un = unitOf(String(u).toLowerCase(), q > 0 ? q : 1);
  var bq = o.b != null ? o.b : (o.bought_qty != null ? o.bought_qty : (o.boughtQty != null ? o.boughtQty : (o.kupene_mnozstvo != null ? o.kupene_mnozstvo : null))), isDone = !!(o.done || o.checked || (o.bought === true) || o.kupene || o.kúpené);
  if (bq == null && typeof o.bought === 'number') bq = o.bought;
  return { n: String(n).trim(), q: un.q, u: un.u, note: String(o.note || o.poznamka || o.poznámka || o.comment || '').trim(), cat: cat, done: isDone, b: bq != null && !isNaN(numOf(bq)) ? numOf(bq) : null };
}
function parseImport(text) {
  text = String(text || '').trim(); var out = { name: '', items: [], skipped: 0 };
  if (!text) return out;
  if (/^[\[{]/.test(text)) {
    try {
      var j = JSON.parse(text), arr = Array.isArray(j) ? j : (j.items || j.list || j.products || j.polozky || []);
      if (!Array.isArray(j)) out.name = String(j.name || j.title || j.n || '').trim();
      arr.forEach(function (x) { var it = normItem(x); if (it) out.items.push(it); else out.skipped++; });
      return out;
    } catch (e) { /* nie je JSON, ide ako text */ }
  }
  var lines = text.split(/\r?\n/), bul = /^\s*(?:[-*•·]|\d+[.)])\s+|^\s*(?:\[[ xX]?\]|☐|☑|✓|✔)/, hasB = lines.some(function (l) { return bul.test(l); }), hdr = '';
  lines.forEach(function (raw) {
    var l = raw.trim(); if (!l) return;
    var md = l.match(/^#{1,6}\s*(.+)$/);
    if (md) { if (!out.name && !out.items.length && !hdr && /^#\s/.test(l)) { out.name = md[1].trim(); return; } hdr = md[1].replace(/[:\s]+$/, '').trim(); return; }
    if (hasB && !bul.test(raw)) { if (!out.name && !out.items.length && !hdr) { out.name = l.replace(/[:\s]+$/, ''); } else hdr = l.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[:\s]+$/, '').trim(); return; }
    var p = parseLine(l); if (!p) { out.skipped++; return; }
    var hc = hdr ? catByHeader(hdr) : null; p.cat = hc || catOf(p.n); out.items.push(p);
  });
  return out;
}

/* ---------- pridávanie ---------- */
function addItems(lid, arr) {
  var have = {}, m = litems(), added = 0, dup = 0;
  itemsOf(lid).forEach(function (x) { have[norm(x.n) + '|' + x.u] = 1; });
  arr.forEach(function (it) {
    var k = norm(it.n) + '|' + it.u; if (have[k]) { dup++; return; } have[k] = 1;
    var id = 'i' + U().uid(); m[id] = { id: id, l: lid, n: it.n, q: it.q || 1, u: it.u || 'ks', note: it.note || '', cat: it.cat || catOf(it.n), b: it.b != null ? it.b : (it.done ? (it.q || 1) : 0), at: Date.now() }; m[id].done = m[id].b >= m[id].q ? 1 : 0; added++;
  });
  touch(lid); return { added: added, dup: dup };
}

/* ---------- pohľady ---------- */
function view() {
  var id = S().lopen, l = id && lists()[id];
  if (!l) { S().lopen = null; return overview(); }
  return detail(l);
}
function overview() {
  var ls = sortedLists(), h = '';
  h += '<div class="nbar"><button class="btn" data-lact="new">' + tab('plus') + ' Nový zoznam</button><button class="btn alt" data-lact="import" data-id="">' + tab('share') + ' Importovať</button></div>';
  if (!ls.length) return h + '<section class="card"><b>Zatiaľ žiadne zoznamy</b><p class="mut sm">Vytvorte si samostatný nákupný zoznam alebo ho naimportujte z inej aplikácie (text alebo súbor JSON). Každý zoznam je nezávislý od hlavného Nákupu a je spoločný pre domácnosť.</p></section>';
  h += '<div class="lgrid">' + ls.map(function (l) {
    var it = itemsOf(l.id), done = it.filter(function (x) { return x.done; }).length, pct = it.length ? Math.round(it.reduce(function (a, x) { return a + frac(x); }, 0) / it.length * 100) : 0;
    return '<button class="lcard" data-lact="open" data-id="' + l.id + '"><b>' + esc(l.n) + '</b><span class="mut sm">' + it.length + ' ' + (it.length === 1 ? 'položka' : it.length > 1 && it.length < 5 ? 'položky' : 'položiek') + (it.length ? ' · kúpené ' + done : '') + '</span><span class="bar"><span style="width:' + pct + '%"></span></span></button>';
  }).join('') + '</div>';
  return h;
}
function row(it) {
  var bq = boughtOf(it), part = bq > 0 && !it.done, q = it.q || 1, meta = [fq(it)];
  if (part) meta = ['kúpené ' + fnum(bq) + ' z ' + fnum(q) + ' ' + (it.u || 'ks') + ' · ešte ' + fnum(q - bq)];
  if (it.note) meta.push(it.note);
  var st = q > 1 || part ? '<span class="lstep"><button data-lact="dec" data-id="' + it.id + '" aria-label="Menej">−</button><button class="lcnt" data-lact="bq" data-id="' + it.id + '" aria-label="Kúpené množstvo">' + fnum(bq) + '<small>/' + fnum(q) + '</small></button><button data-lact="inc" data-id="' + it.id + '" aria-label="Viac">+</button></span>' : '';
  return '<div class="lrow ' + (it.done ? 'done ' : '') + (part ? 'part' : '') + '"><button class="lchk' + (it.done ? ' on' : part ? ' half' : '') + '" data-lact="tick" data-id="' + it.id + '" aria-label="Kúpené">' + (it.done ? tab('check') : '') + '</button><button class="lmain" data-lact="edit" data-id="' + it.id + '"><b>' + esc(it.n) + '</b>' + (meta.length ? '<i>' + esc(meta.join(' · ')) + '</i>' : '') + '</button>' + st + '</div>';
}
function detail(l) {
  var it = itemsOf(l.id), done = it.filter(function (x) { return x.done; }).length, partial = it.filter(function (x) { return !x.done && boughtOf(x) > 0; }).length, h = '';
  h += '<div class="lhead"><button class="hbtn" data-lact="back" aria-label="Späť na zoznamy">‹</button><div class="lname"><b>' + esc(l.n) + '</b><span class="mut sm">' + it.length + ' položiek · kúpené ' + done + (partial ? ' · rozkúpené ' + partial : '') + '</span></div><button class="hbtn" data-lact="menu" data-id="' + l.id + '" aria-label="Možnosti zoznamu">⋯</button></div>';
  h += '<form id="laf" class="ladd"><input id="la-name" placeholder="Pridať položku, napr. 2 kg jablká" autocomplete="off" enterkeyhint="done"><button type="submit" class="btn">Pridať</button></form>';
  h += '<div class="nbar"><button class="btn alt" data-lact="stock" data-id="' + l.id + '">Z Zásob</button><button class="btn alt" data-lact="import" data-id="' + l.id + '">Importovať</button></div>';
  if (!it.length) return h + '<section class="card"><b>Zoznam je prázdny</b><p class="mut sm">Pridajte položku do poľa hore, z Zásob alebo naimportujte zoznam.</p></section>';
  h += '<div class="prog"><div class="bar"><span style="width:' + Math.round(it.reduce(function (a, x) { return a + frac(x); }, 0) / it.length * 100) + '%"></span></div><span>' + done + ' z ' + it.length + '</span></div>';
  SH().order().forEach(function (sec) {
    var rs = it.filter(function (x) { return SH().catId(x.cat) === sec; }); if (!rs.length) return;
    rs.sort(function (a, b) { return (a.done - b.done) || a.n.localeCompare(b.n, 'sk'); });
    h += '<h3 class="sh">' + esc(SH().secName(sec)) + ' <em>' + rs.filter(function (x) { return !x.done; }).length + '</em></h3><div class="llist">' + rs.map(row).join('') + '</div>';
  });
  return h;
}

/* ---------- okná ---------- */
function newSheet() {
  U().openSheet('<div class="shh"><div><small>Zoznamy</small><h2>Nový zoznam</h2></div><button class="x" data-act="closesh">×</button></div><form id="lnf" class="pf"><label class="fl">Názov<input id="ln-name" autocomplete="off" placeholder="napr. Veľký nákup"></label><button type="submit" class="btn">Vytvoriť</button></form>');
}
function editSheet(id) {
  var it = litems()[id]; if (!it) return;
  U().openSheet('<div class="shh"><div><small>Položka</small><h2>' + esc(it.n) + '</h2></div><button class="x" data-act="closesh">×</button></div><form id="lef" class="pf" data-id="' + id + '"><label class="fl">Názov<input id="le-n" value="' + esc(it.n) + '" autocomplete="off"></label>' +
    '<div class="two"><label class="fl">Množstvo<input id="le-q" type="number" step="any" min="0" value="' + (it.q || 1) + '"></label><label class="fl">Jednotka<select id="le-u">' + UNITS.map(function (u) { return '<option' + (it.u === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label></div>' +
    '<label class="fl">Kúpené množstvo<input id="le-b" type="number" step="any" min="0" value="' + boughtOf(it) + '"></label><label class="fl">Kategória<select id="le-c">' + SH().catOptions(SH().catId(it.cat)) + '</select></label><label class="fl">Poznámka<input id="le-note" value="' + esc(it.note || '') + '" autocomplete="off"></label>' +
    '<div class="btns"><button type="submit" class="btn">Uložiť</button><button type="button" class="btn alt" data-lact="del" data-id="' + id + '">Zmazať</button></div></form>');
}
function boughtSheet(id) {
  var it = litems()[id]; if (!it) return; var q = it.q || 1;
  U().openSheet('<div class="shh"><div><small>Kúpené množstvo</small><h2>' + esc(it.n) + '</h2></div><button class="x" data-act="closesh">×</button></div><form id="lbf" class="pf" data-id="' + id + '"><p class="mut sm">Plán: <b>' + fnum(q) + ' ' + esc(it.u || 'ks') + '</b>. Zadajte, koľko ste skutočne kúpili. Položka ostane otvorená, kým nekúpite celý plán.</p><label class="fl">Kúpili ste (' + esc(it.u || 'ks') + ')<input id="lb-n" type="number" step="any" min="0" inputmode="decimal" value="' + boughtOf(it) + '"></label>' +
    '<div class="btns"><button type="submit" class="btn">Uložiť</button><button type="button" class="btn alt" data-lact="ball" data-id="' + id + '">Všetko (' + fnum(q) + ')</button><button type="button" class="btn alt" data-lact="bnone" data-id="' + id + '">Nič</button></div></form>');
}
function menuSheet(id) {
  var l = lists()[id]; if (!l) return;
  U().openSheet('<div class="shh"><div><small>Zoznam</small><h2>' + esc(l.n) + '</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><label class="fl">Názov<input id="lm-name" value="' + esc(l.n) + '" autocomplete="off"></label><button class="btn" data-lact="rename" data-id="' + id + '">Premenovať</button>' +
    '<button class="btn alt" data-lact="share" data-id="' + id + '">Zdieľať ako text</button><button class="btn alt" data-lact="export" data-id="' + id + '">Exportovať súbor JSON</button><button class="btn alt" data-lact="clear" data-id="' + id + '">Odstrániť kúpené položky</button><button class="btn alt" data-lact="untick" data-id="' + id + '">Zrušiť všetky odškrtnutia</button><button class="lnk" data-lact="dellist" data-id="' + id + '">Zmazať celý zoznam</button></div>');
}
function stockSheet(lid) {
  var all = SH().stock(), need = all.filter(function (x) { return x.st === 'out' || x.st === 'low'; });
  imp.lid = lid; imp.sel = {}; need.forEach(function (x) { imp.sel[x.id] = 1; });
  U().openSheet(stockHtml(lid, all));
}
function stockHtml(lid, all) {
  var cur = {}; itemsOf(lid).forEach(function (x) { cur[norm(x.n)] = 1; });
  var h = '<div class="shh"><div><small>Zoznam</small><h2>Pridať z Zásob</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><p class="mut sm">Predvolene je vybraté, čo došlo alebo dochádza. Vyberte ďalšie alebo niektoré odškrtnite.</p>';
  SH().order().forEach(function (sec) {
    var rs = all.filter(function (x) { return SH().catId(x.cat) === sec; }); if (!rs.length) return;
    h += '<details' + (rs.some(function (x) { return imp.sel[x.id]; }) ? ' open' : '') + '><summary>' + esc(SH().secName(sec)) + ' (' + rs.length + ')</summary><div class="gr">' + rs.map(function (x) { return '<label class="sw2"><input type="checkbox" data-lchk="' + x.id + '"' + (imp.sel[x.id] ? ' checked' : '') + '><span>' + esc(x.n) + (cur[norm(x.n)] ? ' <em class="tag">už v zozname</em>' : '') + '</span></label>'; }).join('') + '</div></details>';
  });
  return h + '<button class="btn" data-lact="stockgo" data-id="' + lid + '">Pridať vybrané</button></div>';
}
function importSheet(lid) {
  imp.target = lid || ''; imp.parsed = null;
  var opts = '<option value="">Nový zoznam</option>' + sortedLists().map(function (l) { return '<option value="' + l.id + '"' + (l.id === imp.target ? ' selected' : '') + '>' + esc(l.n) + '</option>'; }).join('');
  U().openSheet('<div class="shh"><div><small>Zoznamy</small><h2>Importovať zoznam</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf">' +
    '<p class="mut sm">Vložte zoznam z inej aplikácie (text alebo JSON) alebo nahrajte súbor. Rozpoznám riadky ako „- [ ] 2 kg jablká“, „Mlieko 2 ks“ aj formát JSON s položkami.</p>' +
    '<label class="fl">Do zoznamu<select id="im-t">' + opts + '</select></label><label class="fl" id="im-nw">Názov nového zoznamu<input id="im-name" autocomplete="off" placeholder="napr. Import"></label>' +
    '<textarea id="im-text" rows="8" placeholder="Mlieko 2 ks&#10;Chlieb&#10;500 g múka (hladká)"></textarea>' +
    '<label class="btn alt filebtn">Nahrať súbor (JSON alebo text)<input id="im-file" type="file" accept=".json,.txt,.md,.csv,application/json,text/plain"></label>' +
    '<label class="sw2"><input type="checkbox" id="im-keep" checked><span>Zachovať označenie kúpených, ak ho zoznam obsahuje</span></label><div id="im-sum" class="gen-box" hidden></div>' +
    '<div class="btns"><button class="btn alt" data-lact="imprev">Náhľad</button><button class="btn" data-lact="impgo">Importovať</button></div></div>');
  syncTarget();
}
function syncTarget() { var t = $('#im-t'), nw = $('#im-nw'); if (t && nw) nw.hidden = !!t.value; }
function preview() {
  var txt = ($('#im-text') || {}).value || '', r = parseImport(txt); imp.parsed = r;
  var box = $('#im-sum'); if (!box) return r;
  if (!r.items.length) { box.hidden = false; box.className = 'gen-box gen-warn'; box.textContent = 'Nenašiel som žiadne položky. Vložte riadky zoznamu alebo súbor JSON.'; return r; }
  var nm = $('#im-name'); if (nm && !nm.value && r.name) nm.value = r.name;
  var cats = {}; r.items.forEach(function (x) { cats[x.cat] = (cats[x.cat] || 0) + 1; });
  box.hidden = false; box.className = 'gen-box';
  box.innerHTML = '<b>Našiel som ' + r.items.length + ' položiek</b>' + (r.name ? ' v zozname „' + esc(r.name) + '“' : '') + '<br>' + r.items.slice(0, 8).map(function (x) { return esc(x.n) + (x.q !== 1 || x.u !== 'ks' ? ' (' + esc(fq(x)) + ')' : ''); }).join(', ') + (r.items.length > 8 ? ' a ' + (r.items.length - 8) + ' ďalších' : '') + '<br><span class="mut sm">Skupiny: ' + Object.keys(cats).map(function (c) { return esc(SH().secName(c)) + ' ' + cats[c]; }).join(' · ') + '</span>';
  return r;
}
function doImport() {
  var r = preview(); if (!r || !r.items.length) return U().toast('Nie je čo importovať.');
  var t = ($('#im-t') || {}).value, keep = ($('#im-keep') || {}).checked, lid = t;
  if (!lid) { var nm = (($('#im-name') || {}).value || '').trim() || r.name || 'Import'; lid = newList(nm); }
  var items = r.items.map(function (x) { return { n: x.n, q: x.q, u: x.u, note: x.note, cat: x.cat, done: keep ? x.done : false, b: keep ? (x.b != null ? x.b : (x.done ? x.q : 0)) : 0 }; });
  var res = addItems(lid, items); S().lopen = lid; U().closeSheet(); P().render();
  U().toast('Importované: ' + res.added + (res.dup ? ' (preskočené duplicity: ' + res.dup + ')' : '') + '.');
}
function shareText(l) {
  var it = itemsOf(l.id).filter(function (x) { return !x.done; }), out = [l.n];
  SH().order().forEach(function (sec) { var rs = it.filter(function (x) { return SH().catId(x.cat) === sec; }); if (!rs.length) return; out.push('', SH().secName(sec) + ':'); rs.forEach(function (x) { var rest = (x.q || 1) - boughtOf(x), part = boughtOf(x) > 0; out.push('• ' + x.n + ' – ' + (part ? 'ešte ' + fnum(rest) + ' ' + (x.u || 'ks') + ' (z ' + fnum(x.q) + ')' : (fq(x) || '1 ks')) + (x.note ? ' (' + x.note + ')' : '')); }); });
  return out.join('\n');
}
function exportJson(l) { return JSON.stringify({ format: 'peze-list', v: 1, name: l.n, items: itemsOf(l.id).map(function (x) { return { n: x.n, q: x.q, u: x.u, note: x.note || '', cat: x.cat, done: !!x.done, b: boughtOf(x) }; }) }, null, 1); }

/* ---------- udalosti ---------- */
document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-lact]'); if (!el) return;
  var a = el.getAttribute('data-lact'), id = el.getAttribute('data-id'), S_ = S(), it;
  if (a === 'new') newSheet();
  else if (a === 'open') { S_.lopen = id; P().render(); var sc = $('#scroll'); if (sc) sc.scrollTop = 0; }
  else if (a === 'back') { S_.lopen = null; P().render(); }
  else if (a === 'tick') { it = litems()[id]; if (it) { setBought(it, it.done ? 0 : (it.q || 1)); P().render(); } }
  else if (a === 'inc') { it = litems()[id]; if (it) { setBought(it, boughtOf(it) + 1); P().render(); } }
  else if (a === 'dec') { it = litems()[id]; if (it) { setBought(it, boughtOf(it) - 1); P().render(); } }
  else if (a === 'bq') boughtSheet(id);
  else if (a === 'ball') { it = litems()[id]; if (it) { setBought(it, it.q || 1); } U().closeSheet(); P().render(); }
  else if (a === 'bnone') { it = litems()[id]; if (it) { setBought(it, 0); } U().closeSheet(); P().render(); }
  else if (a === 'edit') editSheet(id);
  else if (a === 'del') { it = litems()[id]; if (it) { touch(it.l); delete litems()[id]; } U().closeSheet(); P().render(); }
  else if (a === 'menu') menuSheet(id);
  else if (a === 'rename') { var nn = (($('#lm-name') || {}).value || '').trim(); if (nn && lists()[id]) { lists()[id].n = nn; touch(id); } U().closeSheet(); P().render(); }
  else if (a === 'clear') { itemsOf(id).forEach(function (x) { if (x.done) delete litems()[x.id]; }); touch(id); U().closeSheet(); P().render(); U().toast('Kúpené položky odstránené.'); }
  else if (a === 'untick') { itemsOf(id).forEach(function (x) { x.b = 0; x.done = 0; }); touch(id); U().closeSheet(); P().render(); }
  else if (a === 'dellist') { itemsOf(id).forEach(function (x) { delete litems()[x.id]; }); delete lists()[id]; S_.lopen = null; U().closeSheet(); P().render(); U().toast('Zoznam zmazaný.'); }
  else if (a === 'share') { var l = lists()[id], t = shareText(l); if (navigator.share) navigator.share({ title: l.n, text: t }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { U().toast('Zoznam skopírovaný.'); }, function () { U().toast('Kopírovanie sa nepodarilo.'); }); }
  else if (a === 'export') { var l2 = lists()[id]; U().download((norm(l2.n).replace(/ /g, '-') || 'zoznam') + '.json', exportJson(l2)); }
  else if (a === 'import') importSheet(id);
  else if (a === 'imprev') preview();
  else if (a === 'impgo') doImport();
  else if (a === 'stock') stockSheet(id);
  else if (a === 'stockgo') {
    var all = SH().stock(), pick = all.filter(function (x) { return imp.sel[x.id]; });
    if (!pick.length) return U().toast('Nič nie je vybraté.');
    var res = addItems(id, pick.map(function (x) { return { n: x.n, q: x.bq || 1, u: x.u || 'ks', cat: x.cat }; }));
    U().closeSheet(); P().render(); U().toast('Pridané: ' + res.added + (res.dup ? ' (už v zozname: ' + res.dup + ')' : '') + '.');
  }
});
document.addEventListener('submit', function (e) {
  var f = e.target;
  if (f.id === 'laf') {
    e.preventDefault(); var inp = $('#la-name'), txt = inp.value.trim(); if (!txt) return;
    var p = parseLine(txt); if (!p) return; p.cat = catOf(p.n);
    var r = addItems(S().lopen, [p]); inp.value = ''; P().render(); var n = $('#la-name'); if (n) n.focus(); if (r.dup) U().toast('Táto položka už v zozname je.');
  } else if (f.id === 'lnf') {
    e.preventDefault(); var nm = $('#ln-name').value.trim(); if (!nm) return U().toast('Zadajte názov zoznamu.');
    S().lopen = newList(nm); U().closeSheet(); P().render();
  } else if (f.id === 'lbf') {
    e.preventDefault(); var bi = litems()[f.getAttribute('data-id')]; if (!bi) return; var v = numOf($('#lb-n').value); setBought(bi, isNaN(v) ? 0 : v); U().closeSheet(); P().render();
  } else if (f.id === 'lef') {
    e.preventDefault(); var it = litems()[f.getAttribute('data-id')]; if (!it) return;
    it.n = $('#le-n').value.trim() || it.n; it.q = numOf($('#le-q').value) || 1; it.u = $('#le-u').value; it.cat = $('#le-c').value; it.note = $('#le-note').value.trim(); var nb = numOf($('#le-b').value); setBought(it, isNaN(nb) ? boughtOf(it) : nb); U().closeSheet(); P().render();
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (t.id === 'im-t') syncTarget();
  else if (t.id === 'im-file' && t.files[0]) {
    var rd = new FileReader(); rd.onload = function () { var ta = $('#im-text'); if (ta) { ta.value = String(rd.result || ''); preview(); } t.value = ''; }; rd.readAsText(t.files[0]);
  } else if (t.getAttribute && t.getAttribute('data-lchk')) { if (t.checked) imp.sel[t.getAttribute('data-lchk')] = 1; else delete imp.sel[t.getAttribute('data-lchk')]; }
});

window.PEZE_LISTS = { view: view, parseImport: parseImport, parseLine: parseLine, addItems: addItems, newList: newList, exportJson: exportJson, counts: function () { return Object.keys(lists()).length; } };
})();

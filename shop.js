/* PeZe – nákup: zásoby doma, zoznam do obchodu, obchody a ich trasy, čiarové kódy. Zdieľané v domácnosti. */
(function () {
'use strict';
var P = function () { return window.PEZE; };
var S = function () { return P().S; };
var U = function () { return P().u; };
var esc = function (s) { return U().esc(s); };
var ico = function (n, c) { return U().ico(n, c); };
var tab = function (n) { return U().tab(n); };
var fx = function (n, d) { return U().fx(n, d); };
var SECNAME = {}; SECTIONS.forEach(function (x) { SECNAME[x[0]] = x[1]; });
var SECICON = { ovocie: 'apple', pecivo: 'loaf', mliecne: 'milk', maso: 'steak', ryby: 'fish', mrazene: 'frozen', spajza: 'can', korenie: 'spice', napoje: 'water', sladke: 'chocolate', doplnky: 'drink', drogeria: 'soap', domacnost: 'spray', ine: 'box' };
var ST = { have: 'Mám', low: 'Dochádza', out: 'Došlo' };
var UNITS = ['ks', 'g', 'kg', 'l', 'bal'];
var query = '', flt = 'all', scanner = null, wake = null, cache = {}, sim = [];
var shopSec = { ovocie: 'veg', pecivo: 'bread' };

/* ---------- pomocné ---------- */
function user() { return (window.PEZE_SYNC && PEZE_SYNC.user && PEZE_SYNC.user()) || 'ja'; }
function today() { return U().dkey(new Date()); }
function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
var STID = {}; STAPLES.forEach(function (x) { STID[x[0]] = x; });
function iconOf(it) { var st = !it.custom && STID[it.id]; return st ? st[3] : (it.ic || 'box'); }
function items() { return Object.keys(S().items).map(function (k) { return S().items[k]; }); }
function stateOf(it) { if (it.trk) return it.q <= 0 ? 'out' : (it.q <= (it.min || 0) ? 'low' : 'have'); return it.state || 'have'; }
function fq(q, u) {
  if (u === 'kg') return fx(q, q % 1 ? 1 : 0) + ' kg';
  if (u === 'l') return fx(q, q % 1 ? 1 : 0) + ' l';
  if (u === 'bal') return Math.max(1, Math.ceil(q - 0.001)) + ' bal.';
  return U().fmtQ(q, u);
}
function curStore() { var st = S().stores; return st.filter(function (x) { return x.id === S().cs; })[0] || st[0]; }
function orderOf(st) { var o = st.order.slice(); SECTIONS.forEach(function (x) { if (o.indexOf(x[0]) < 0) o.push(x[0]); }); return o; }
function sectionOfIng(id) {
  var c = CAT[id], t = c.t || [];
  if (c.s === 'meat') return t.indexOf('fish') >= 0 ? 'ryby' : 'maso';
  return { dairy: 'mliecne', veg: 'ovocie', bread: 'pecivo', pantry: 'spajza', supp: 'doplnky' }[c.s] || 'ine';
}
function guessSection(name) {
  var n = norm(name); if (!n) return 'ine';
  var hit = STAPLES.filter(function (s) { var m = norm(s[1]); return m.indexOf(n) >= 0 || n.indexOf(m) >= 0; })[0];
  if (hit) return hit[2];
  var kw = [['mliecne', 'mliek|jogurt|syr|tvaroh|maslo|smotan|vajc|kefir'], ['pecivo', 'chlieb|rozok|pecivo|bagety|zemla|croissant'], ['maso', 'maso|sunka|salam|klobas|slanin|kurac|moraci|hovadz|bravcov'],
    ['ryby', 'ryb|losos|tuniak|treska|sardin'], ['ovocie', 'jablk|banan|pomaranc|citron|paradaj|uhork|paprik|mrkv|zemiak|cibul|cesnak|salat|ovocie|zelenin|hrozn|jahod'], ['mrazene', 'mrazen'],
    ['napoje', 'voda|mineral|dzus|kava|caj|pivo|vino|limonad|napoj'], ['sladke', 'cokolad|susienk|chips|bonbon|zmrzlin|snack|oriesk'], ['drogeria', 'pasta|kefka|sampon|mydlo|gel|dezodor|vreckovk|wc|toalet|krem'],
    ['domacnost', 'prasok|avivaz|riad|houbk|sponge|vrecia|odpad|cistic|alobal|utierk'], ['korenie', 'olej|ocot|soľ|sol |korenie|bylinky|omacka'], ['spajza', 'ryza|cestovin|muka|cukor|vlocky|konzerv|fazul|socovic|med']];
  for (var i = 0; i < kw.length; i++) if (new RegExp(kw[i][1]).test(n)) return kw[i][0];
  return 'ine';
}
function mapCats(tags) {
  var t = (tags || []).join(' ');
  var kw = [['mliecne', /milk|dairy|yogurt|cheese|egg|butter|cream/], ['pecivo', /bread|bakery|pastr/], ['ryby', /fish|seafood|tuna|salmon/], ['maso', /meat|sausage|ham|poultry|chicken|beef|pork/],
    ['mrazene', /frozen/], ['ovocie', /fruit|vegetable|salad|potato/], ['napoje', /beverage|water|juice|coffee|tea|soda|beer|wine/], ['sladke', /snack|chocolate|candy|biscuit|sweet|cookie|chips/],
    ['korenie', /oil|spice|sauce|vinegar|condiment/], ['spajza', /pasta|rice|cereal|legume|canned|bean|flour|sugar/]];
  for (var i = 0; i < kw.length; i++) if (kw[i][1].test(t)) return kw[i][0];
  return 'spajza';
}

/* ---------- zostavenie zoznamu ---------- */
function linked(ing, need) {
  var cu = CAT[ing].u;
  var it = items().filter(function (x) { return x.ing === ing; })[0]; if (!it) return null;
  var q = need;
  if (it.u !== cu) { if (cu === 'g' && it.u === 'kg') q = need / 1000; else return null; }
  return { it: it, q: q };
}
function buildList() {
  var rows = {}, T = S().ticks || {};
  items().forEach(function (it) {
    var st = stateOf(it);
    if (st !== 'have') rows['i:' + it.id] = { key: 'i:' + it.id, kind: 'item', id: it.id, n: it.n, ic: iconOf(it), sec: it.cat, q: it.bq || 1, u: it.u, st: st, note: it.note || '', src: {} };
  });
  var pa = S().planAdd, warn = [];
  if (pa) {
    var res = U().planNeeds(pa.days, pa.persons, pa.weeks); warn = res.warn;
    Object.keys(res.tot).forEach(function (ing) {
      if (pa.skip && pa.skip[ing]) return;
      var need = res.tot[ing]; if (need <= 0.001) return;
      var l = linked(ing, need);
      if (l) {
        var n2 = l.q - (l.it.trk ? (l.it.q || 0) : 0); if (n2 <= 0.001) return;
        var k = 'i:' + l.it.id, r = rows[k];
        if (r) { r.q = Math.max(r.q, n2); r.src.plan = 1; }
        else rows[k] = { key: k, kind: 'item', id: l.it.id, n: l.it.n, ic: iconOf(l.it), sec: l.it.cat, q: n2, u: l.it.u, st: stateOf(l.it), note: l.it.note || '', src: { plan: 1 } };
      } else rows['p:' + ing] = { key: 'p:' + ing, kind: 'plan', id: ing, n: CAT[ing].n, ic: CAT[ing].ic, sec: sectionOfIng(ing), q: need, u: CAT[ing].u, st: 'plan', note: '', src: { plan: 1 } };
    });
  }
  var M = S().manual || {};
  Object.keys(M).forEach(function (id) {
    var m = M[id]; rows['m:' + id] = { key: 'm:' + id, kind: 'manual', id: id, n: m.n, ic: m.ic || SECICON[m.sec] || 'box', sec: m.sec || 'ine', q: m.q || 1, u: m.u || 'ks', st: 'manual', note: m.note || '', src: {}, bc: m.bc };
  });
  var list = Object.keys(rows).map(function (k) { var r = rows[k]; r.tick = T[k] || null; return r; });
  return { rows: list, warn: warn };
}

/* ---------- pohľady ---------- */
function view() {
  ensureAuto();
  var nv = S().nv || 'doma', L = buildList(), left = L.rows.filter(function (r) { return !r.tick; }).length;
  var h = '<div class="seg"><button class="' + (nv === 'doma' ? 'on' : '') + '" data-nact="nv" data-v="doma">Doma</button><button class="' + (nv === 'nakup' ? 'on' : '') + '" data-nact="nv" data-v="nakup">Nákup' + (L.rows.length ? ' <em>' + left + '</em>' : '') + '</button></div>';
  h += '<div class="nbar"><button class="btn" data-nact="add">' + tab('plus') + ' Pridať</button><button class="btn alt" data-nact="scan">' + tab('scan') + ' Skenovať</button><button class="btn alt icon" data-nact="cfg" aria-label="Nastavenia nákupu">' + tab('gear') + '</button></div>';
  return h + (nv === 'doma' ? domaView() : nakupView(L));
}
function tileHtml(it) {
  var st = stateOf(it), sub = it.trk ? fq(it.q, it.u) : ST[st];
  return '<div class="tile st-' + st + '"><button class="tmain" data-nact="cyc" data-id="' + it.id + '"><span class="ticon">' + ico(iconOf(it)) + '</span><b>' + esc(it.n) + '</b><i>' + esc(sub) + '</i></button><button class="tmore" data-nact="edit" data-id="' + it.id + '" aria-label="Upraviť">⋯</button></div>';
}
function domaListHtml() {
  var q = norm(query), all = items().filter(function (it) { return (!q || norm(it.n).indexOf(q) >= 0) && (flt === 'all' || stateOf(it) !== 'have'); }), h = '';
  SECTIONS.forEach(function (sc) {
    var rows = all.filter(function (it) { return it.cat === sc[0]; }); if (!rows.length) return;
    rows.sort(function (a, b) { return a.n.localeCompare(b.n, 'sk'); });
    h += '<h3 class="sh">' + sc[1] + ' <em>' + rows.length + '</em></h3><div class="tiles">' + rows.map(tileHtml).join('') + '</div>';
  });
  return h || '<p class="mut pad">Nič nezodpovedá výberu.</p>';
}
function domaView() {
  var n = items().length, low = items().filter(function (it) { return stateOf(it) !== 'have'; }).length;
  if (!n) return '<section class="card"><b>Predvyplnený katalóg</b><p class="mut sm">Pripravil som zoznam bežných tovarov (potraviny aj drogéria a domácnosť). Vyberte, čo vy bežne kupujete.</p><div class="btns"><button class="btn" data-nact="seed">Použiť odporúčaný výber</button><button class="btn alt" data-nact="pick">Vybrať ručne</button></div></section>';
  return '<div class="inl"><input id="nq" type="search" placeholder="Hľadať tovar" value="' + esc(query) + '" autocomplete="off"></div>' +
    '<div class="chipsel"><button class="sc ' + (flt === 'all' ? 'on' : '') + '" data-nact="flt" data-f="all">Všetko (' + n + ')</button><button class="sc ' + (flt === 'need' ? 'on' : '') + '" data-nact="flt" data-f="need">Dochádza a došlo (' + low + ')</button><button class="sc" data-nact="pick">Katalóg</button></div>' +
    '<p class="mut sm pad">Ťuknutím na dlaždicu meníte stav: Mám → Dochádza → Došlo. Tri bodky otvoria podrobnosti.</p><div id="doma-list">' + domaListHtml() + '</div>';
}
function rowHtml(r) {
  var who = r.tick ? '<span class="who">' + esc((r.tick.by || '?').charAt(0).toUpperCase()) + '</span>' : '';
  var q = fq(r.q, r.u), meta = [];
  if (r.src.plan) meta.push('z jedálnička');
  if (r.st === 'out') meta.push('došlo'); else if (r.st === 'low') meta.push('dochádza');
  if (r.note) meta.push(r.note);
  var stat = r.tick ? 'V košíku' : r.st === 'out' ? 'Došlo' : r.st === 'low' ? 'Dochádza' : r.src.plan ? 'Plán' : 'Pridané';
  return '<div class="nrow ' + (r.tick ? 'done' : '') + ' st-' + r.st + '"><button class="nmain" data-nact="tick" data-key="' + esc(r.key) + '"><span class="rico">' + ico(r.ic) + '</span><span class="rtxt"><b>' + esc(r.n) + '</b><i><span class="mq">' + esc(q) + (meta.length ? ' · ' : '') + '</span>' + esc(meta.join(' · ')) + '</i></span>' + who + '<span class="chk' + (r.tick ? ' on' : '') + '">' + (r.tick ? tab('check') : '') + '</span><span class="rq">' + esc(q) + '</span><span class="rs">' + stat + '</span></button><button class="tmore" data-nact="rowmenu" data-key="' + esc(r.key) + '" aria-label="Možnosti">⋯</button></div>';
}
function nakupView(L) {
  var S_ = S(), st = curStore(), tr = S_.trip, rows = L.rows, done = rows.filter(function (r) { return r.tick; }).length, h = '';
  h += '<div class="chipsel">' + S_.stores.map(function (x) { return '<button class="sc ' + (x.id === st.id ? 'on' : '') + '" data-nact="store" data-id="' + x.id + '">' + esc(x.name) + '</button>'; }).join('') + '</div>';
  if (tr) h += '<section class="card banner"><b>' + (tr.by === user() ? 'Nakupujete' : esc(tr.by) + ' práve nakupuje') + '</b><span class="mut sm">' + esc((S_.stores.filter(function (x) { return x.id === tr.store; })[0] || { name: '' }).name) + ' od ' + new Date(tr.at).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' }) + '</span></section>';
  var pa = S_.planAdd;
  h += '<div class="chipsel">' + (pa ? '<span class="sc on">Z jedálnička zapnuté</span><button class="sc" data-nact="planclear">Odstrániť</button><button class="sc" data-nact="planopen">Zmeniť</button>' : '<button class="sc" data-nact="planopen">Doplniť z jedálnička</button>') + '</div>';
  if (L.warn.length) h += '<section class="card warnbox"><b>Bez náhrady</b><p class="mut sm">' + esc(L.warn.join('; ')) + '</p></section>';
  if (!rows.length) return h + '<section class="card"><b>Zoznam je prázdny</b><p class="mut sm">Čo dochádza, označte v časti Doma. Pridať môžete aj ručne alebo naskenovať čiarový kód.</p></section>';
  h += '<div class="prog"><div class="bar"><span style="width:' + Math.round(done / rows.length * 100) + '%"></span></div><span>' + done + ' z ' + rows.length + '</span></div>';
  h += '<div class="thead tn"><span></span><span></span><span>Tovar</span><span>Množstvo</span><span>Stav</span></div>';
  orderOf(st).forEach(function (sec) {
    var rs = rows.filter(function (r) { return r.sec === sec; }); if (!rs.length) return;
    rs.sort(function (a, b) { return (!!a.tick - !!b.tick) || a.n.localeCompare(b.n, 'sk'); });
    h += '<h3 class="sh">' + (SECNAME[sec] || sec) + ' <em>' + rs.filter(function (r) { return !r.tick; }).length + '</em></h3><div class="list">' + rs.map(rowHtml).join('') + '</div>';
  });
  h += '<div class="btns pad0">' + (tr ? '<button class="btn" data-nact="finish">Dokončiť nákup</button>' : '<button class="btn" data-nact="trip">Idem nakupovať</button>') + '<button class="btn alt" data-nact="share">' + tab('share') + ' Zdieľať ako text</button></div>';
  if (tr) h += '<div class="btns"><button class="btn alt" data-nact="tripcancel">Zrušiť „idem nakupovať“</button></div>';
  return h;
}

/* ---------- jedálniček v zozname ---------- */
function ensureAuto() {
  var S_ = S();
  if (S_.nset.planMode === 'auto' && !S_.planAdd && U().dIdx(new Date()) === S_.nset.shopDow && S_.lastTrip !== today()) {
    S_.planAdd = { days: [0, 1, 2, 3, 4, 5, 6], persons: [], weeks: 1, skip: {}, auto: true };
  }
}
var pdraft = null;
function planSheet() {
  var pa = S().planAdd || { days: [0, 1, 2, 3, 4, 5, 6], persons: [], weeks: 1, skip: {} };
  pdraft = U().clone(pa);
  U().openSheet(planSheetHtml());
}
function planSheetHtml() {
  var d = pdraft;
  return '<div class="shh"><div><small>Jedálniček</small><h2>Doplniť do zoznamu</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><b>Osoby</b><div class="chipsel">' +
    S().persons.map(function (p) { var on = !d.persons.length || d.persons.indexOf(p.id) >= 0; return '<button class="sc ' + (on ? 'on' : '') + '" data-nact="pp" data-id="' + p.id + '">' + esc(p.name) + ' ×' + fx(U().mult(p)) + '</button>'; }).join('') +
    '</div><b>Dni</b><div class="chipsel">' + DAYS_SHORT.map(function (n, i) { return '<button class="sc ' + (d.days.indexOf(i) >= 0 ? 'on' : '') + '" data-nact="pd" data-i="' + i + '">' + n + '</button>'; }).join('') +
    '</div><div class="inl"><span class="mut">Týždňov:</span><button class="step" data-nact="pw" data-n="-1">−</button><b>' + d.weeks + '</b><button class="step" data-nact="pw" data-n="1">+</button></div><button class="btn" data-nact="planok">Pridať do zoznamu</button></div>';
}

/* ---------- pridanie tovaru ---------- */
function addSheet() {
  var secs = SECTIONS.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('');
  U().openSheet('<div class="shh"><div><small>Nákup</small><h2>Pridať tovar</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><label class="fl">Názov<input id="na-name" autocomplete="off" placeholder="napr. mlieko"></label><div id="na-sugg" class="items"></div>' +
    '<div class="two"><label class="fl">Množstvo<input id="na-q" type="number" step="0.1" min="0" value="1"></label><label class="fl">Jednotka<select id="na-u">' + UNITS.map(function (u) { return '<option>' + u + '</option>'; }).join('') + '</select></label></div>' +
    '<label class="fl">Oddelenie (nastaví sa automaticky)<select id="na-s">' + secs + '</select></label>' +
    '<div class="btns"><button class="btn" data-nact="addlist">Na zoznam</button><button class="btn alt" data-nact="addstock">Medzi stále tovary</button></div><button class="btn alt" data-nact="scan">' + tab('scan') + ' Naskenovať čiarový kód</button></div>');
  $('#na-s').value = 'ine';
}
function $(s) { return document.querySelector(s); }
function suggest() {
  var n = norm($('#na-name').value), box = $('#na-sugg'); if (!box) return;
  $('#na-s').value = guessSection($('#na-name').value);
  if (n.length < 2) { box.innerHTML = ''; return; }
  var mine = items().filter(function (it) { return norm(it.n).indexOf(n) >= 0; }).slice(0, 4).map(function (it) { return { k: 'i', id: it.id, n: it.n, ic: it.ic, s: ST[stateOf(it)] }; });
  var have = {}; items().forEach(function (it) { have[it.id] = 1; });
  var cat = STAPLES.filter(function (s) { return !have[s[0]] && norm(s[1]).indexOf(n) >= 0; }).slice(0, 4).map(function (s) { return { k: 's', id: s[0], n: s[1], ic: s[3], s: 'z katalógu' }; });
  box.innerHTML = mine.concat(cat).map(function (x) { return '<button class="it" data-nact="sugg" data-k="' + x.k + '" data-id="' + x.id + '">' + ico(x.ic) + '<span>' + esc(x.n) + '<i>' + x.s + '</i></span><span></span></button>'; }).join('');
}
function fromStaple(st) { return { id: st[0], n: st[1], cat: st[2], ic: st[3], u: st[4], bq: st[5], ing: st[6] || null, state: 'have', trk: 0, q: 0, min: 0 }; }
function setOut(it) { if (it.trk) it.q = 0; it.state = 'out'; }
function addList() {
  var name = $('#na-name').value.trim(); if (!name) return U().toast('Zadajte názov.');
  var m = S().manual, id = U().uid(), q = parseFloat($('#na-q').value) || 1;
  var ex = items().filter(function (it) { return norm(it.n) === norm(name); })[0];
  if (ex) { setOut(ex); } else m[id] = { n: name, q: q, u: $('#na-u').value, sec: $('#na-s').value, at: Date.now() };
  U().closeSheet(); P().render(); U().toast(ex ? ex.n + ': označené Došlo, je na zozname.' : 'Pridané na zoznam.');
}
function addStock() {
  var name = $('#na-name').value.trim(); if (!name) return U().toast('Zadajte názov.');
  var id = 'c' + U().uid(), sec = $('#na-s').value;
  S().items[id] = { id: id, custom: 1, n: name, cat: sec, ic: SECICON[sec] || 'box', u: $('#na-u').value, bq: parseFloat($('#na-q').value) || 1, ing: null, state: 'out', trk: 0, q: 0, min: 0 };
  U().closeSheet(); P().render(); U().toast('Pridané medzi stále tovary a na zoznam.');
}

/* ---------- katalóg tovarov ---------- */
function seed() { STAPLES.forEach(function (st) { if (st[7] && !S().items[st[0]]) S().items[st[0]] = fromStaple(st); }); P().render(); }
function pickSheet() {
  var h = '<div class="shh"><div><small>Katalóg</small><h2>Čo bežne kupujete</h2></div><button class="x" data-act="closesh">×</button></div><form id="pickf" class="pf">';
  SECTIONS.forEach(function (sc) {
    var rs = STAPLES.filter(function (s) { return s[2] === sc[0]; }); if (!rs.length) return;
    h += '<details open><summary>' + sc[1] + '</summary><div class="gr">' + rs.map(function (s) { return '<label class="sw2"><input type="checkbox" name="pk" value="' + s[0] + '"' + (S().items[s[0]] ? ' checked' : '') + '><span>' + esc(s[1]) + '</span></label>'; }).join('') + '</div></details>';
  });
  var cu = items().filter(function (it) { return it.custom; });
  if (cu.length) h += '<details><summary>Vlastné tovary (' + cu.length + ')</summary><div class="gr">' + cu.map(function (it) { return '<label class="sw2"><input type="checkbox" name="pc" value="' + it.id + '" checked><span>' + esc(it.n) + '</span></label>'; }).join('') + '</div></details>';
  U().openSheet(h + '<button type="submit" class="btn">Uložiť výber</button></form>');
}
function pickSave(f) {
  var sel = [].slice.call(f.querySelectorAll('input[name=pk]:checked')).map(function (i) { return i.value; });
  STAPLES.forEach(function (st) {
    var on = sel.indexOf(st[0]) >= 0, ex = S().items[st[0]];
    if (on && !ex) S().items[st[0]] = fromStaple(st); else if (!on && ex) delete S().items[st[0]];
  });
  var keep = [].slice.call(f.querySelectorAll('input[name=pc]:checked')).map(function (i) { return i.value; });
  items().filter(function (it) { return it.custom && keep.indexOf(it.id) < 0; }).forEach(function (it) { delete S().items[it.id]; });
  U().closeSheet(); P().render(); U().toast('Katalóg uložený');
}

/* ---------- podrobnosti tovaru ---------- */
function editSheet(id) {
  var it = S().items[id]; if (!it) return;
  var nf = it.nf ? nfHtml(it.nf) : '';
  U().openSheet('<div class="shh"><div><small>Tovar</small><h2>' + esc(it.n) + '</h2></div><button class="x" data-act="closesh">×</button></div><form id="editf" class="pf" data-id="' + id + '">' +
    '<div class="seg3">' + ['have', 'low', 'out'].map(function (k) { return '<button type="button" class="' + (stateOf(it) === k ? 'on st-' + k : '') + '" data-nact="setst" data-id="' + id + '" data-st="' + k + '">' + ST[k] + '</button>'; }).join('') + '</div>' +
    '<label class="fl">Názov<input id="ei-n" value="' + esc(it.n) + '"></label>' +
    '<div class="two"><label class="fl">Oddelenie<select id="ei-c">' + SECTIONS.map(function (x) { return '<option value="' + x[0] + '"' + (it.cat === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="fl">Jednotka<select id="ei-u">' + UNITS.map(function (u) { return '<option' + (it.u === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label></div>' +
    '<label class="fl">Koľko bežne kupujete<input id="ei-bq" type="number" step="0.1" min="0" value="' + (it.bq || 1) + '"></label>' +
    '<label class="sw2"><input type="checkbox" id="ei-trk"' + (it.trk ? ' checked' : '') + '><span>Sledovať množstvo doma (stav sa určí z množstva)</span></label>' +
    '<div class="two"><label class="fl">Mám doma<input id="ei-q" type="number" step="0.1" min="0" value="' + (it.q || 0) + '"></label><label class="fl">Dochádza pri (minimum)<input id="ei-min" type="number" step="0.1" min="0" value="' + (it.min || 0) + '"></label></div>' +
    '<label class="fl">Poznámka (značka, variant)<input id="ei-note" value="' + esc(it.note || '') + '"></label>' +
    '<label class="fl">Čiarový kód<input id="ei-bc" inputmode="numeric" value="' + esc(it.bc || '') + '"></label>' + nf +
    '<div class="btns"><button type="submit" class="btn">Uložiť</button><button type="button" class="btn alt" data-nact="scan">' + tab('scan') + ' Skenovať</button></div><button type="button" class="lnk" data-nact="delitem" data-id="' + id + '">Odstrániť z katalógu</button></form>');
}
function editSave(f) {
  var it = S().items[f.getAttribute('data-id')]; if (!it) return;
  var v = function (i) { return $('#' + i).value; };
  it.n = v('ei-n').trim() || it.n; it.cat = v('ei-c'); it.u = v('ei-u'); it.bq = parseFloat(v('ei-bq')) || 1; it.note = v('ei-note').trim();
  it.trk = $('#ei-trk').checked ? 1 : 0; it.q = parseFloat(v('ei-q')) || 0; it.min = parseFloat(v('ei-min')) || 0; it.bc = v('ei-bc').trim();
  if (it.trk) it.state = stateOf(it);
  U().closeSheet(); P().render(); U().toast('Uložené');
}

/* ---------- čiarové kódy a Open Food Facts ---------- */
var OFF = 'https://world.openfoodfacts.org/api/v2/';
var FIELDS = 'code,product_name,product_name_sk,brands,quantity,categories_tags,nutriments,image_front_small_url,nutriscore_grade';
function normProduct(p) {
  var n = p.nutriments || {};
  return { code: p.code, n: p.product_name_sk || p.product_name || 'Produkt ' + p.code, brand: (p.brands || '').split(',')[0].trim(), qty: p.quantity || '', cats: p.categories_tags || [], img: p.image_front_small_url || '', nutri: p.nutriscore_grade || '',
    kcal: n['energy-kcal_100g'], prot: n.proteins_100g, carb: n.carbohydrates_100g, fat: n.fat_100g, sugar: n.sugars_100g, salt: n.salt_100g };
}
function lookup(code) {
  if (cache[code]) return Promise.resolve(cache[code]);
  return fetch(OFF + 'product/' + encodeURIComponent(code) + '.json?lc=sk&fields=' + FIELDS).then(function (r) { return r.json(); }).then(function (d) {
    if (d.status !== 1 || !d.product) return null;
    d.product.code = d.product.code || code; return (cache[code] = normProduct(d.product));
  });
}
function similar(p) {
  var tag = p.cats[p.cats.length - 1]; if (!tag) return Promise.resolve([]);
  var go = function (country) {
    return fetch(OFF + 'search?categories_tags=' + encodeURIComponent(tag) + (country ? '&countries_tags=en:slovakia' : '') + '&sort_by=unique_scans_n&page_size=8&fields=' + FIELDS).then(function (r) { return r.json(); }).then(function (d) { return (d.products || []).map(normProduct); });
  };
  return go(true).then(function (r) { return r.length >= 3 ? r : go(false); });
}
function nfHtml(nf) {
  if (!nf || nf.kcal == null) return '';
  var f = function (x) { return x == null ? '–' : fx(x, 1); };
  return '<div class="nf"><b>Na 100 g</b><div><span><b>' + Math.round(nf.kcal) + '</b> kcal</span><span>bielkoviny <b>' + f(nf.prot) + '</b> g</span><span>sacharidy <b>' + f(nf.carb) + '</b> g</span><span>tuky <b>' + f(nf.fat) + '</b> g</span>' + (nf.nutri ? '<span>Nutri-Score <b>' + esc(String(nf.nutri).toUpperCase()) + '</b></span>' : '') + '</div></div>';
}
function stopScan() { if (scanner) { try { scanner.stop(); } catch (e) {} scanner = null; } }
var zxP = null;
function loadZX() {
  if (window.ZXing) return Promise.resolve(window.ZXing);
  return zxP || (zxP = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'; s.onload = function () { res(window.ZXing); }; s.onerror = function () { zxP = null; rej(new Error('Čítačku kódov sa nepodarilo načítať (potrebný internet).')); }; document.head.appendChild(s); }));
}
function scanSheet() {
  stopScan();
  U().openSheet('<div class="shh"><div><small>Čiarový kód</small><h2>Skenovanie</h2></div><button class="x" data-act="closesh">×</button></div><video id="sc-video" class="scvideo" playsinline muted></video><p class="mut sm" id="sc-msg">Zamierte kameru na čiarový kód produktu.</p>' +
    '<div class="inl"><input id="sc-code" inputmode="numeric" placeholder="alebo zadajte kód ručne"><button class="btn" data-nact="codego">Hľadať</button></div>' +
    '<label class="btn alt filebtn">Odfotiť alebo vybrať fotku kódu<input id="sc-file" type="file" accept="image/*" capture="environment"></label>');
  var msg = function (t) { var m = $('#sc-msg'); if (m) m.textContent = t; };
  var done = false, got = function (code) { if (done) return; done = true; stopScan(); productSheet(code); };
  var video = $('#sc-video'), stopped = false, stream = null, reader = null;
  scanner = { stop: function () { stopped = true; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); if (reader) try { reader.reset(); } catch (e) {} } };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return msg('Kamera nie je dostupná (vyžaduje HTTPS). Zadajte kód ručne alebo odfoťte čiarový kód.');
  if ('BarcodeDetector' in window) {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (s) {
      if (stopped) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s; video.srcObject = s; video.play();
      var det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      (function loop() { if (stopped) return; det.detect(video).then(function (r) { if (r && r.length) got(r[0].rawValue); else setTimeout(loop, 200); }).catch(function () { setTimeout(loop, 400); }); })();
    }).catch(function () { msg('Kameru sa nepodarilo spustiť. Povoľte prístup alebo zadajte kód ručne.'); });
  } else {
    loadZX().then(function (ZX) { if (stopped) return; reader = new ZX.BrowserMultiFormatReader(); reader.decodeFromVideoDevice(null, 'sc-video', function (res) { if (res) got(res.getText()); }); }).catch(function (e) { msg(e.message + ' Zadajte kód ručne.'); });
  }
}
function decodeFile(file) {
  var msg = function (t) { var m = $('#sc-msg'); if (m) m.textContent = t; };
  msg('Čítam fotku…');
  var viaZX = function () { return loadZX().then(function (ZX) { return new ZX.BrowserMultiFormatReader().decodeFromImageUrl(URL.createObjectURL(file)).then(function (r) { return r.getText(); }); }); };
  var p = 'BarcodeDetector' in window ? createImageBitmap(file).then(function (bm) { return new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }).detect(bm); }).then(function (r) { if (!r.length) throw new Error('nenájdené'); return r[0].rawValue; }) : viaZX();
  p.then(function (c) { stopScan(); productSheet(c); }).catch(function () { msg('Kód sa na fotke nepodarilo prečítať. Skúste ostrejšiu fotku alebo zadajte kód ručne.'); });
}
function productSheet(code) {
  code = String(code).replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) return U().toast('Neplatný čiarový kód.');
  var mine = items().filter(function (it) { return it.bc === code; })[0];
  U().openSheet('<div class="shh"><div><small>Čiarový kód ' + code + '</small><h2>Hľadám produkt…</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut">Načítavam z Open Food Facts…</p>');
  lookup(code).then(function (p) {
    if (!p) {
      U().openSheet('<div class="shh"><div><small>Čiarový kód ' + code + '</small><h2>Produkt sa nenašiel</h2></div><button class="x" data-act="closesh">×</button></div>' + (mine ? '<p>V katalógu už máte: <b>' + esc(mine.n) + '</b> (' + ST[stateOf(mine)] + ').</p><button class="btn" data-nact="setst" data-id="' + mine.id + '" data-st="out" data-close="1">Dať na zoznam</button>' : '<p class="mut">Databáza tento kód nepozná. Pridajte ho ručne s vlastným názvom.</p><button class="btn" data-nact="addmanualbc" data-code="' + code + '">Pridať ručne</button>'));
      return;
    }
    cur = p;
    U().openSheet('<div class="shh"><div><small>' + esc(p.brand || 'Produkt') + '</small><h2>' + esc(p.n) + '</h2></div><button class="x" data-act="closesh">×</button></div>' +
      '<div class="pinfo">' + (p.img ? '<img src="' + esc(p.img) + '" alt="" loading="lazy">' : '') + '<div class="mut sm">' + esc(p.qty) + '<br>kód ' + esc(p.code) + '</div></div>' + nfHtml(p) +
      (mine ? '<p class="sm">V katalógu už máte: <b>' + esc(mine.n) + '</b> (' + ST[stateOf(mine)] + ').</p><button class="btn" data-nact="setst" data-id="' + mine.id + '" data-st="out" data-close="1">Dať na zoznam</button>' :
        '<div class="btns"><button class="btn" data-nact="pdlist">Na zoznam</button><button class="btn alt" data-nact="pdstock">Medzi stále tovary</button></div>') +
      '<button class="btn alt" data-nact="similar">Podobné produkty</button><div id="sim" class="items"></div>');
  }).catch(function () { U().openSheet('<div class="shh"><div><small>Čiarový kód ' + code + '</small><h2>Bez spojenia</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut">Údaje o produkte sa nepodarilo načítať. Skúste to znova s internetom, alebo ho pridajte ručne.</p><button class="btn" data-nact="addmanualbc" data-code="' + code + '">Pridať ručne</button>'); });
}
var cur = null;
function addProduct(p, asStock, q) {
  var sec = mapCats(p.cats), title = p.n + (p.brand && p.n.toLowerCase().indexOf(p.brand.toLowerCase()) < 0 ? ' (' + p.brand + ')' : '');
  if (asStock) {
    var id = 'c' + U().uid();
    S().items[id] = { id: id, custom: 1, n: title, cat: sec, ic: SECICON[sec] || 'box', u: 'ks', bq: q || 1, state: 'out', trk: 0, q: 0, min: 0, bc: p.code, nf: nfOf(p), note: p.qty || '' };
  } else S().manual[U().uid()] = { n: title, q: q || 1, u: 'ks', sec: sec, bc: p.code, nf: nfOf(p), note: p.qty || '', at: Date.now() };
  U().closeSheet(); P().render(); U().toast('Pridané: ' + title);
}
function nfOf(p) { return { kcal: p.kcal, prot: p.prot, carb: p.carb, fat: p.fat, sugar: p.sugar, salt: p.salt, nutri: p.nutri }; }

/* ---------- obchody, poradie, nastavenia ---------- */
function cfgSheet() {
  var S_ = S(), h = '<div class="shh"><div><small>Nákup</small><h2>Nastavenia</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><b>Obchody a trasy</b>';
  S_.stores.forEach(function (st) {
    h += '<div class="inl"><input class="stn" data-id="' + st.id + '" value="' + esc(st.name) + '"><button class="btn alt" data-nact="order" data-id="' + st.id + '">Poradie</button>' + (S_.stores.length > 1 ? '<button class="lnk" data-nact="delstore" data-id="' + st.id + '">zmazať</button>' : '') + '</div>';
  });
  h += '<button class="btn alt" data-nact="addstore">Pridať obchod</button>' +
    '<label class="sw2"><input type="checkbox" data-nbind="learn"' + (S_.nset.learn ? ' checked' : '') + '><span>Učiť sa poradie oddelení podľa toho, ako nakupujete</span></label>' +
    '<b>Jedálniček v zozname</b><label class="sw2"><input type="radio" name="pm" value="manual" data-nbind="pm"' + (S_.nset.planMode === 'manual' ? ' checked' : '') + '><span>Pridávam ručne tlačidlom „Doplniť z jedálnička“</span></label>' +
    '<label class="sw2"><input type="radio" name="pm" value="auto" data-nbind="pm"' + (S_.nset.planMode === 'auto' ? ' checked' : '') + '><span>Automaticky v deň nákupu</span></label>' +
    '<label class="fl">Deň nákupu<select data-nbind="dow">' + DAYS.map(function (d, i) { return '<option value="' + i + '"' + (S_.nset.shopDow === i ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select></label>' +
    '<b>Katalóg</b><button class="btn alt" data-nact="pick">Vybrať tovary, ktoré kupujete</button></div>';
  U().openSheet(h);
}
function orderSheet(id) {
  var st = S().stores.filter(function (x) { return x.id === id; })[0]; if (!st) return;
  st.order = orderOf(st);
  var h = '<div class="shh"><div><small>Trasa v obchode</small><h2>' + esc(st.name) + '</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut sm">Oddelenia sa v zozname radia v tomto poradí. Zmeny sa ukladajú hneď.</p><div class="items">';
  st.order.forEach(function (sec, i) {
    h += '<div class="it2"><span class="it"><span class="ordn">' + (i + 1) + '</span><span>' + (SECNAME[sec] || sec) + '</span><span></span></span><button class="x" data-nact="mv" data-id="' + id + '" data-i="' + i + '" data-d="-1" aria-label="Vyššie">' + tab('up') + '</button><button class="x" data-nact="mv" data-id="' + id + '" data-i="' + i + '" data-d="1" aria-label="Nižšie">' + tab('down') + '</button></div>';
  });
  U().openSheet(h + '</div>');
}
function learnOrder(ticked) {
  var st = curStore(); if (!S().nset.learn) return;
  var first = {};
  ticked.forEach(function (r) { var t = r.tick.at; if (first[r.sec] == null || t < first[r.sec]) first[r.sec] = t; });
  var secs = Object.keys(first); if (secs.length < 3) return;
  var ord = orderOf(st), pos = secs.map(function (s) { return ord.indexOf(s); }).sort(function (a, b) { return a - b; });
  secs.sort(function (a, b) { return first[a] - first[b]; });
  pos.forEach(function (p, i) { ord[p] = secs[i]; });
  st.order = ord;
}

/* ---------- akcie nad zoznamom ---------- */
function rowByKey(key) { return buildList().rows.filter(function (r) { return r.key === key; })[0]; }
function rowMenu(key) {
  var r = rowByKey(key); if (!r) return;
  var h = '<div class="shh"><div><small>' + (SECNAME[r.sec] || '') + '</small><h2>' + esc(r.n) + '</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf">' +
    '<label class="fl">Množstvo<div class="inl"><input id="rm-q" type="number" step="0.1" min="0" value="' + Math.round(r.q * 100) / 100 + '"><span class="mut">' + r.u + '</span></div></label>' +
    '<label class="fl">Poznámka<input id="rm-note" value="' + esc(r.note) + '"></label><div class="btns"><button class="btn" data-nact="rmsave" data-key="' + esc(key) + '">Uložiť</button>';
  if (r.kind === 'item') h += '<button class="btn alt" data-nact="rmhave" data-key="' + esc(key) + '">Mám doma</button></div><button class="lnk" data-nact="edit" data-id="' + r.id + '">Podrobnosti tovaru</button>';
  else if (r.kind === 'plan') h += '<button class="btn alt" data-nact="rmhave" data-key="' + esc(key) + '">Mám doma</button></div>';
  else h += '<button class="btn alt" data-nact="rmdel" data-key="' + esc(key) + '">Odstrániť</button></div>';
  U().openSheet(h + '</div>');
}
function shareText() {
  var L = buildList(), st = curStore(), out = ['Nákup – ' + st.name];
  orderOf(st).forEach(function (sec) {
    var rs = L.rows.filter(function (r) { return r.sec === sec && !r.tick; }); if (!rs.length) return;
    out.push('', SECNAME[sec] + ':'); rs.forEach(function (r) { out.push('• ' + r.n + ' – ' + fq(r.q, r.u)); });
  });
  return out.join('\n');
}
function finish() {
  var L = buildList(), ticked = L.rows.filter(function (r) { return r.tick; }), open = L.rows.length - ticked.length;
  U().openSheet('<div class="shh"><div><small>Nákup</small><h2>Dokončiť nákup</h2></div><button class="x" data-act="closesh">×</button></div><p>Kúpené: <b>' + ticked.length + '</b>. Nekúpené: <b>' + open + '</b>.</p><p class="mut sm">Kúpené tovary sa vrátia medzi zásoby ako „Mám“ (pri sledovaných sa pripočíta množstvo). Nekúpené z jedálnička zostanú ako ručné položky, ostatné zostanú na zozname podľa stavu.</p><div class="btns"><button class="btn" data-nact="finok">Dokončiť</button><button class="btn alt" data-act="closesh">Späť</button></div>');
}
function doFinish() {
  var S_ = S(), L = buildList(), ticked = L.rows.filter(function (r) { return r.tick; });
  learnOrder(ticked);
  ticked.forEach(function (r) {
    if (r.kind === 'item') { var it = S_.items[r.id]; if (it) { if (it.trk) it.q = (it.q || 0) + r.q; it.state = 'have'; it.last = today(); } }
    else if (r.kind === 'manual') delete S_.manual[r.id];
  });
  L.rows.filter(function (r) { return !r.tick && r.kind === 'plan'; }).forEach(function (r) { S_.manual[U().uid()] = { n: r.n, q: Math.round(r.q * 10) / 10, u: r.u, sec: r.sec, ic: r.ic, at: Date.now() }; });
  S_.ticks = {}; S_.planAdd = null; S_.trip = null; S_.lastTrip = today();
  U().closeSheet(); P().render(); U().toast('Nákup dokončený. Zásoby sú aktualizované.');
}
function applyWake() {
  var want = S().view === 'nakup' && S().nv === 'nakup' && S().trip && S().trip.by === user();
  if (want && !wake && navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; w.addEventListener('release', function () { wake = null; }); }).catch(function () {});
  if (!want && wake) { try { wake.release(); } catch (e) {} wake = null; }
}

/* ---------- udalosti ---------- */
document.addEventListener('click', function (e) {
  var cl = e.target.closest('[data-act="closesh"]'); if (cl) stopScan();
  var el = e.target.closest('[data-nact]'); if (!el) return;
  var a = el.getAttribute('data-nact'), D = el.dataset, S_ = S(), it;
  if (a === 'nv') { S_.nv = D.v; P().render(); }
  else if (a === 'cyc') {
    it = S_.items[D.id]; if (!it) return;
    var st = stateOf(it), nx = { have: 'low', low: 'out', out: 'have' }[st];
    if (it.trk) it.q = nx === 'have' ? (it.bq || 1) : nx === 'low' ? (it.min || 0) : 0; else it.state = nx;
    P().render();
  }
  else if (a === 'edit') editSheet(D.id);
  else if (a === 'add') addSheet();
  else if (a === 'focusq') { S_.nv = 'doma'; P().render(); var qi = $('#nq'); if (qi) { qi.focus(); qi.scrollIntoView({ block: 'center' }); } }
  else if (a === 'scan') scanSheet();
  else if (a === 'cfg') cfgSheet();
  else if (a === 'pick') pickSheet();
  else if (a === 'seed') seed();
  else if (a === 'flt') { flt = D.f; P().render(); }
  else if (a === 'store') { S_.cs = D.id; P().render(); }
  else if (a === 'tick') { if (S_.ticks[D.key]) delete S_.ticks[D.key]; else S_.ticks[D.key] = { by: user(), at: Date.now() }; P().render(); }
  else if (a === 'rowmenu') rowMenu(D.key);
  else if (a === 'rmsave') {
    var r = rowByKey(D.key), q = parseFloat($('#rm-q').value) || r.q, note = $('#rm-note').value.trim();
    if (r.kind === 'item') { S_.items[r.id].bq = q; S_.items[r.id].note = note; } else if (r.kind === 'manual') { S_.manual[r.id].q = q; S_.manual[r.id].note = note; }
    U().closeSheet(); P().render();
  }
  else if (a === 'rmhave') {
    var r2 = rowByKey(D.key);
    if (r2.kind === 'item') { var i2 = S_.items[r2.id]; if (i2.trk) i2.q = Math.max(i2.q, (i2.min || 0) + 1); i2.state = 'have'; if (S_.planAdd) { S_.planAdd.skip = S_.planAdd.skip || {}; if (i2.ing) S_.planAdd.skip[i2.ing] = 1; } }
    else if (r2.kind === 'plan') { S_.planAdd.skip = S_.planAdd.skip || {}; S_.planAdd.skip[r2.id] = 1; }
    U().closeSheet(); P().render();
  }
  else if (a === 'rmdel') { delete S_.manual[D.key.slice(2)]; delete S_.ticks[D.key]; U().closeSheet(); P().render(); }
  else if (a === 'trip') { S_.trip = { by: user(), store: curStore().id, at: Date.now() }; P().render(); }
  else if (a === 'tripcancel') { S_.trip = null; P().render(); }
  else if (a === 'finish') finish();
  else if (a === 'finok') doFinish();
  else if (a === 'share') {
    var t = shareText();
    if (navigator.share) navigator.share({ title: 'Nákup', text: t }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { U().toast('Zoznam skopírovaný.'); }, function () { U().toast('Kopírovanie sa nepodarilo.'); });
  }
  else if (a === 'planopen') planSheet();
  else if (a === 'planclear') { S_.planAdd = null; P().render(); }
  else if (a === 'pp') { var ids = pdraft.persons.length ? pdraft.persons.slice() : S_.persons.map(function (x) { return x.id; }), ix = ids.indexOf(D.id); if (ix >= 0) { if (ids.length > 1) ids.splice(ix, 1); } else ids.push(D.id); pdraft.persons = ids.length === S_.persons.length ? [] : ids; $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'pd') { var di = pdraft.days.indexOf(+D.i); if (di >= 0) pdraft.days.splice(di, 1); else pdraft.days.push(+D.i); $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'pw') { pdraft.weeks = Math.min(8, Math.max(1, pdraft.weeks + +D.n)); $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'planok') { if (!pdraft.days.length) return U().toast('Vyberte aspoň jeden deň.'); S_.planAdd = pdraft; S_.planAdd.skip = S_.planAdd.skip || {}; U().closeSheet(); P().render(); }
  else if (a === 'sugg') {
    if (D.k === 'i') { setOut(S_.items[D.id]); U().closeSheet(); P().render(); U().toast('Je na zozname.'); }
    else { var st2 = STAPLES.filter(function (x) { return x[0] === D.id; })[0], ni = fromStaple(st2); setOut(ni); S_.items[ni.id] = ni; U().closeSheet(); P().render(); U().toast(ni.n + ' pridané a je na zozname.'); }
  }
  else if (a === 'addlist') addList();
  else if (a === 'addstock') addStock();
  else if (a === 'setst') {
    it = S_.items[D.id]; if (!it) return;
    if (it.trk) it.q = D.st === 'have' ? Math.max(it.q, (it.min || 0) + 1) : D.st === 'low' ? (it.min || 0) : 0; else it.state = D.st;
    if (D.close) U().closeSheet(); else editSheet(D.id);
    P().render();
  }
  else if (a === 'delitem') { delete S_.items[D.id]; U().closeSheet(); P().render(); }
  else if (a === 'codego') productSheet(($('#sc-code') || {}).value || '');
  else if (a === 'pdlist') addProduct(cur, false);
  else if (a === 'pdstock') addProduct(cur, true);
  else if (a === 'similar') {
    var box = $('#sim'); box.innerHTML = '<p class="mut sm">Hľadám…</p>';
    similar(cur).then(function (r) {
      sim = r;
      box.innerHTML = r.length ? r.map(function (p, i) { return '<button class="it" data-nact="simadd" data-i="' + i + '">' + (p.img ? '<img class="simg" src="' + esc(p.img) + '" alt="" loading="lazy">' : ico('box')) + '<span>' + esc(p.n) + '<i>' + esc(p.brand) + (p.kcal != null ? ' · ' + Math.round(p.kcal) + ' kcal/100 g' : '') + '</i></span><span>' + tab('plus') + '</span></button>'; }).join('') : '<p class="mut sm">Nenašli sa podobné produkty.</p>';
    }).catch(function () { box.innerHTML = '<p class="mut sm">Hľadanie zlyhalo. Skúste neskôr.</p>'; });
  }
  else if (a === 'simadd') addProduct(sim[+D.i], false);
  else if (a === 'addmanualbc') { U().closeSheet(); addSheet(); }
  else if (a === 'order') orderSheet(D.id);
  else if (a === 'mv') {
    var st3 = S_.stores.filter(function (x) { return x.id === D.id; })[0], i = +D.i, j = i + +D.d;
    if (j >= 0 && j < st3.order.length) { var tmp = st3.order[i]; st3.order[i] = st3.order[j]; st3.order[j] = tmp; orderSheet(D.id); P().render(); }
  }
  else if (a === 'addstore') { S_.stores.push({ id: 's' + U().uid(), name: 'Obchod ' + (S_.stores.length + 1), order: orderOf(curStore()).slice() }); cfgSheet(); P().render(); }
  else if (a === 'delstore') { S_.stores = S_.stores.filter(function (x) { return x.id !== D.id; }); if (S_.cs === D.id) S_.cs = S_.stores[0].id; cfgSheet(); P().render(); }
});
document.addEventListener('submit', function (e) {
  if (e.target.id === 'pickf') { e.preventDefault(); pickSave(e.target); }
  else if (e.target.id === 'editf') { e.preventDefault(); editSave(e.target); }
});
document.addEventListener('input', function (e) {
  if (e.target.id === 'nq') { query = e.target.value; var l = $('#doma-list'); if (l) l.innerHTML = domaListHtml(); }
  else if (e.target.id === 'na-name') suggest();
  else if (e.target.classList && e.target.classList.contains('stn')) { var st = S().stores.filter(function (x) { return x.id === e.target.dataset.id; })[0]; if (st) { st.name = e.target.value || st.name; } }
});
document.addEventListener('change', function (e) {
  var el = e.target, b = el.getAttribute && el.getAttribute('data-nbind');
  if (el.id === 'sc-file' && el.files[0]) return decodeFile(el.files[0]);
  if (el.classList && el.classList.contains('stn')) { P().render(); return; }
  if (!b) return;
  var N = S().nset;
  if (b === 'learn') N.learn = el.checked ? 1 : 0;
  else if (b === 'pm') N.planMode = el.value;
  else if (b === 'dow') N.shopDow = +el.value;
  P().render();
});

function init() { S().cs = S().cs || S().stores[0].id; }
window.PEZE_SHOP = { counts: function () { var L = buildList(); return { list: L.rows.filter(function (r) { return !r.tick; }).length, low: items().filter(function (it) { return stateOf(it) !== 'have'; }).length }; }, view: view, init: init, applyWake: applyWake, _t: { buildList: buildList, guessSection: guessSection, mapCats: mapCats, learnOrder: learnOrder, normProduct: normProduct } };
})();

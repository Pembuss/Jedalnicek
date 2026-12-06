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
var SECICON = { ovocie: 'apple', pecivo: 'loaf', mliecne: 'milk', maso: 'steak', ryby: 'fish', mrazene: 'frozen', spajza: 'can', korenie: 'spice', napoje: 'water', sladke: 'chocolate', doplnky: 'drink', dieta: 'diaper', drogeria: 'soap', domacnost: 'spray', zvierata: 'catfood', lekaren: 'pills', zahrada: 'plantpot', ine: 'box' };
/* kategórie sú upraviteľné: S.cats = [{id, name}] */
function cats() { var c = S().cats; if (!c || !c.length) { c = S().cats = SECTIONS.map(function (x) { return { id: x[0], name: x[1] }; }); } return c; }
function catId(id) { return cats().some(function (c) { return c.id === id; }) ? id : 'ine'; }
function secName(id) { var c = cats().filter(function (x) { return x.id === id; })[0]; return c ? c.name : (id === 'ine' ? 'Iné' : String(id)); }
function catIcon(id) { return SECICON[id] || 'box'; }
var ST = { have: 'Mám', low: 'Dochádza', out: 'Došlo', skip: 'Netreba' };
function isNeed(it) { var k = stateOf(it); return k === 'out' || k === 'low'; }
var UNITS = ['ks', 'g', 'kg', 'l', 'bal'];
var query = '', flt = 'all', scanner = null, wake = null, cache = {}, sim = [];
var shopSec = { ovocie: 'veg', pecivo: 'bread' };

/* ---------- miestnosti (zásoby) ---------- */
var ROOMS0 = [['chladnicka', 'Chladnička'], ['mraziak', 'Mraziak'], ['spajza', 'Špajza'], ['kupelna', 'Kúpeľňa a drogéria'], ['domacnost', 'Domácnosť a ostatné']];
var CATROOM = { ovocie: 'chladnicka', mliecne: 'chladnicka', maso: 'chladnicka', ryby: 'chladnicka', mrazene: 'mraziak', pecivo: 'spajza', spajza: 'spajza', korenie: 'spajza', napoje: 'spajza', sladke: 'spajza', doplnky: 'spajza', drogeria: 'kupelna', lekaren: 'kupelna', dieta: 'domacnost', domacnost: 'domacnost', zvierata: 'domacnost', zahrada: 'domacnost', ine: 'domacnost' };
function rooms() { var r = S().rooms; if (!r || !r.length) r = S().rooms = ROOMS0.map(function (x) { return { id: x[0], name: x[1] }; }); return r; }
function roomName(id) { var r = rooms().filter(function (x) { return x.id === id; })[0]; return r ? r.name : ''; }
function roomOf(it) {
  var rs = rooms(), has = function (id) { return rs.some(function (x) { return x.id === id; }); };
  if (it.room && has(it.room)) return it.room;
  var d = CATROOM[it.cat || 'ine']; if (d && has(d)) return d;
  return has('domacnost') ? 'domacnost' : rs[rs.length - 1].id;
}
function roomOptions(sel) { return rooms().map(function (r) { return '<option value="' + esc(r.id) + '"' + (r.id === sel ? ' selected' : '') + '>' + esc(r.name) + '</option>'; }).join(''); }

/* ---------- pomocné ---------- */
function user() { return (window.PEZE_SYNC && PEZE_SYNC.user && PEZE_SYNC.user()) || 'ja'; }
function today() { return U().dkey(new Date()); }
function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
var STID = {}; STAPLES.forEach(function (x) { STID[x[0]] = x; });
function iconOf(it) { var st = !it.custom && STID[it.id]; return st ? st[3] : (it.ic || 'box'); }
function items() { return Object.keys(S().items).map(function (k) { return S().items[k]; }); }
function stateOf(it) { if (it.state === 'skip') return 'skip'; if (it.trk) return it.q <= 0 ? 'out' : (it.q <= (it.min || 0) ? 'low' : 'have'); return it.state || 'have'; }
function fq(q, u) {
  if (u === 'kg') return fx(q, q % 1 ? 1 : 0) + ' kg';
  if (u === 'l') return fx(q, q % 1 ? 1 : 0) + ' l';
  if (u === 'bal') return Math.max(1, Math.ceil(q - 0.001)) + ' bal.';
  return U().fmtQ(q, u);
}
function curStore() { var st = S().stores; return st.filter(function (x) { return x.id === S().cs; })[0] || st[0]; }
/* obchod pre zobrazenie: pri nákupe „bez obchodu“ / „iný obchod“ sa použije predvolené poradie a nič sa nenaučí */
function viewStore() { var t = S().trip; if (t && !t.store) return { id: null, name: t.label || 'Bez obchodu', order: [] }; return curStore(); }
function orderOf(st) { var ids = cats().map(function (c) { return c.id; }), o = st.order.filter(function (x) { return ids.indexOf(x) >= 0; }); ids.forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); return o; }
function sectionOfIng(id) {
  var c = CAT[id], t = c.t || [];
  if (c.s === 'meat') return t.indexOf('fish') >= 0 ? 'ryby' : 'maso';
  return { dairy: 'mliecne', veg: 'ovocie', bread: 'pecivo', pantry: 'spajza', supp: 'doplnky' }[c.s] || 'ine';
}
/* ---------- inteligentný návrh kategórie ---------- */
function words(x) { return norm(x).split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 4; }); }
function nname(x) { return norm(x).replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function learnCat(name, cat) {
  var L = S().catlearn = S().catlearn || {}, n = nname(name); if (!n || !cat) return;
  L[n] = cat; words(name).forEach(function (w) { L[w] = cat; });
  var k = Object.keys(L); if (k.length > 700) k.slice(0, k.length - 700).forEach(function (x) { delete L[x]; });
}
var KW = [
  ['dieta', 'emu\\b|emka|emke|emku|eme\\b|dieta|detsk|plienk|nutrilon|kapsick|dojcens|babat|mliecna kasa|vlhcen'],
  ['lekaren', 'tinktur|celaskon|coldrex|liek|leukoplast|nachlad|vitamin|paralen|ibalgin|kvapky|naplast|obvaz|teplomer|capucink|kapucink'],
  ['domacnost', 'olej na|nabytok|xyladecor|dezinfekcn|prasok na pranie|pracie|avivaz|jar na|prostriedok|umyvack|wc|odpad|sacky do|vrecia|alobal|obrusk|handric|houbk|sponge|kefa na|rukavic|baliaci|lepiaca|bateri|pur pena|proti mravc|sviecka|tuhy|osviez|cistic|sprej|lestidl|kapsule'],
  ['zahrada', 'seme\\b|semeno|semena|semiac|sadenic|rastlina|bazalk|rozmarin|tymian|trava|travn|hnojiv|substrat|kvetin|zahrad|cibulky'],
  ['zvierata', 'zradl|krmiv|stelivo|piesok|\\bmacac|\\bmacka\\b|\\bpsov|freyj|silly|akvari|hlodav|vtac'],
  ['drogeria', 'zubn|kefk|sampon|kondicion|sprchac|sprchov|gel\\b|mydlo|dezodor|odlicov|tampon|vlasy|krem|vreckovk|holen|zilet|sonicare|hlavic|dezinfekcia|toalet|papier'],
  ['mrazene', 'mrazen|hranolk'],
  ['ryby', 'ryba|ryb\\b|rybi|losos|tuniak|treska|sardin|makrel|pstruh|pangas'],
  ['maso', 'maso|masa|sunka|salam|klobas|slanin|kurac|moraci|morca|hovadz|bravcov|parky|parok|spekack|mlete|nugetk|mast\\b|sviecko|kare\\b|bravcova'],
  ['mliecne', 'mliek|margarin|jogurt|syr|tvaroh|mascarpone|maslo|smotan|slahac|vajc|kefir|tofu|palmarin|drozdi|majonez|feta|niva|mozzarell'],
  ['pecivo', 'chlieb|rozok|rozky|pecivo|zemle|zemla|bagety|cestovin|spagety|rezanc|struhank|ryza|cereal|vlock|krupica|halusk|listkov|skrob|obilnin|musli'],
  ['ovocie', 'jablk|banan|pomaranc|citron|mandarin|paradaj|uhork|paprik|mrkv|zemiak|cibul|cesnak|salat|ovocie|zelenin|hrozn|jahod|cucoried|kiwi|avokad|brokolic|zeler|petrzlen|kaler|cvikl|cuket|hokaido|hokkaido|orech|spenat|hrasok|fazul'],
  ['napoje', 'voda|mineral|dzus|kava|caj\\b|caje|pivo|vino|sampansk|kofola|malinovk|limonad|napoj|sirup|granko'],
  ['sladke', 'cokolad|susienk|keks|chips|bonbon|cukrik|wafle|piskot|zmrzlin|snack|oriesk|niečo sladk|nieco sladk'],
  ['korenie', 'olej|ocot|\\bsol\\b|soli|korenie|omacka|kecup|horcica|worch|kypriaci'],
  ['spajza', 'cukor|muka|\\bmed\\b|konzerv|leco|kukuric|ryzov|riasy|nori|gulick|arasid|peanut|kvasen|kapust|kasa']
];
function suggestCat(name) {
  var n = nname(name); if (!n) return { id: 'ine', why: '' };
  var ex = items().filter(function (it) { return nname(it.n) === n; })[0]; if (ex) return { id: catId(ex.cat), why: 'už ho máte v katalógu' };
  var L = S().catlearn || {}, valid = function (id) { return cats().some(function (c) { return c.id === id; }); };
  if (L[n] && valid(L[n])) return { id: L[n], why: 'podľa vášho predošlého zaradenia' };
  var ws = words(name); for (var i = 0; i < ws.length; i++) if (L[ws[i]] && valid(L[ws[i]])) return { id: L[ws[i]], why: 'podľa vašich zaradení („' + ws[i] + '“)' };
  var hit = matchStaple(name); if (hit && valid(hit[2])) return { id: hit[2], why: 'z katalógu' };
  var nn = norm(name);
  for (var k = 0; k < KW.length; k++) if (new RegExp(KW[k][1]).test(nn) && valid(KW[k][0])) return { id: KW[k][0], why: 'podľa názvu' };
  return { id: 'ine', why: '' };
}
function guessSection(name) { return suggestCat(name).id; }
function lev1(a, b) {
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false;
  var i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
function matchStaple(name, used) {
  var n = nname(name); if (n.length < 3) return null;
  var best = null;
  STAPLES.forEach(function (st) {
    if (used && used[st[0]]) return;
    var m = nname(st[1]);
    if (m === n) { if (!best || best.r < 3) best = { st: st, r: 3 }; }
    else if (n.length >= 4 && m.length >= 4 && (m.indexOf(n + ' ') === 0 || n.indexOf(m + ' ') === 0)) { if (!best || best.r < 2) best = { st: st, r: 2 }; }
    else if (n.length >= 5 && m.length >= 5 && n.indexOf(' ') < 0 && m.indexOf(' ') < 0 && lev1(n, m)) { if (!best) best = { st: st, r: 1 }; }
  });
  return best ? best.st : null;
}
/* ---------- duplicity ---------- */
var DSTOP = { na: 1, z: 1, s: 1, so: 1, a: 1, pre: 1, od: 1, do: 1, g: 1, kg: 1, ml: 1, l: 1, ks: 1, bal: 1 };
function dstem(w) { return w.length > 5 ? w.slice(0, 5) : w; }
function dtoks(n) { var o = []; nname(n).split(' ').forEach(function (w) { if (w && !DSTOP[w] && !/^\d+$/.test(w)) o.push(dstem(w)); }); return o; }
/* 'same' = rovnaký názov, 'close' = podobný (preklep, jedno meno obsahuje druhé), '' = rôzne */
function nameSim(a, b) {
  var na = nname(a), nb = nname(b); if (!na || !nb) return '';
  if (na === nb) return 'same';
  var ta = dtoks(a), tb = dtoks(b); if (!ta.length || !tb.length) return '';
  var sa = {}, sb = {}; ta.forEach(function (w) { sa[w] = 1; }); tb.forEach(function (w) { sb[w] = 1; });
  var ka = Object.keys(sa), kb = Object.keys(sb);
  var aInB = ka.every(function (w) { return sb[w]; }), bInA = kb.every(function (w) { return sa[w]; });
  if (aInB && bInA) return 'same';
  if (aInB || bInA) return 'close';
  if (na.indexOf(' ') < 0 && nb.indexOf(' ') < 0 && na.length >= 5 && nb.length >= 5 && lev1(na, nb)) return 'close';
  return '';
}
function findSimilar(name, code, skipId) {
  var out = [];
  items().forEach(function (it) {
    if (it.id === skipId) return;
    var bcSame = code && (it.bc === code || (it.prods || []).some(function (x) { return x.bc === code; }));
    var lv = bcSame ? 'same' : nameSim(name, it.n);
    if (lv) out.push({ kind: 'item', id: it.id, n: it.n, st: stateOf(it), lv: lv, why: bcSame ? 'rovnaký čiarový kód' : lv === 'same' ? 'rovnaký názov' : 'podobný názov' });
  });
  var M = S().manual || {};
  Object.keys(M).forEach(function (id) {
    var m = M[id], bcSame = code && m.bc === code, lv = bcSame ? 'same' : nameSim(name, m.n);
    if (lv) out.push({ kind: 'manual', id: id, n: m.n, st: 'manual', lv: lv, why: bcSame ? 'rovnaký čiarový kód' : lv === 'same' ? 'rovnaký názov' : 'podobný názov' });
  });
  out.sort(function (a, b) { return (a.lv === 'same' ? 0 : 1) - (b.lv === 'same' ? 0 : 1); });
  return out;
}
var dupCtx = null;
function dupStateText(m) { return m.kind === 'manual' ? 'jednorazovo na zozname' : (m.st === 'have' ? 'máte doma' : m.st === 'skip' ? 'netreba' : m.st === 'low' ? 'dochádza' : 'je na zozname'); }
function guardDup(name, code, proceed, p) {
  var ms = findSimilar(name, code);
  if (!ms.length) return proceed();
  dupCtx = { proceed: proceed, p: p || null, name: name, ms: ms };
  var same = ms.some(function (m) { return m.lv === 'same'; });
  U().openSheet('<div class="shh"><div><small>Kontrola duplicít</small><h2>' + (same ? 'Takýto tovar už existuje' : 'Podobný tovar už existuje') + '</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><p class="sm">Pridávate „<b>' + esc(name) + '</b>“. V aplikácii už je:</p><div class="items">' +
    ms.slice(0, 6).map(function (m, i) { return '<div class="it2"><button class="it" data-nact="dupuse" data-i="' + i + '"><span class="dupw">' + (m.lv === 'same' ? '=' : '≈') + '</span><span>' + esc(m.n) + '<i>' + esc(m.why + ' · ' + dupStateText(m)) + '</i></span><span></span></button></div>'; }).join('') + '</div>' +
    '<p class="mut sm">Ťuknutím na položku použijete existujúcu' + (p ? ' a pripojíte k nej tento produkt' : '') + '. Nič sa nezduplikuje.</p>' +
    '<div class="btns"><button class="btn" data-nact="dupuse" data-i="0">Použiť existujúci</button><button class="btn alt" data-nact="dupadd">Pridať aj tak</button></div><button class="lnk" data-act="closesh">Zrušiť</button></div>');
}
function dupUse(i) {
  var c = dupCtx, m = c && c.ms[i]; if (!m) return U().closeSheet();
  var msg;
  if (m.kind === 'item') { var it = S().items[m.id]; if (it) { if (c.p) attachProduct(it, c.p); setOut(it); msg = it.n + ' je na zozname' + (c.p ? ', produkt pripojený.' : '.'); } }
  else msg = m.n + ' už je na zozname.';
  dupCtx = null; pendingBc = null; U().closeSheet(); P().render(); U().toast(msg || 'Hotovo.');
}
/* hľadanie existujúcich duplicít */
function dupGroups() {
  var its = items(), par = {};
  function f(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
  its.forEach(function (it) { par[it.id] = it.id; });
  for (var i = 0; i < its.length; i++) for (var j = i + 1; j < its.length; j++) {
    var a = its[i], b = its[j], bc = a.bc && (a.bc === b.bc || (b.prods || []).some(function (x) { return x.bc === a.bc; }));
    if (bc || nameSim(a.n, b.n)) par[f(a.id)] = f(b.id);
  }
  var g = {}; its.forEach(function (it) { var r = f(it.id); (g[r] = g[r] || []).push(it); });
  var groups = Object.keys(g).map(function (k) { return g[k]; }).filter(function (x) { return x.length > 1; });
  groups.forEach(function (x) { x.sort(function (a, b) { return ((b.prods || []).length - (a.prods || []).length) || (!b.custom - !a.custom) || a.n.length - b.n.length; }); });
  var once = [], M = S().manual || {};
  Object.keys(M).forEach(function (id) {
    var m = M[id], hit = its.filter(function (it) { return nameSim(m.n, it.n) === 'same' || (m.bc && (it.bc === m.bc || (it.prods || []).some(function (x) { return x.bc === m.bc; }))); })[0];
    if (hit) once.push({ id: id, n: m.n, item: hit });
  });
  return { groups: groups, once: once };
}
var STRANK = { skip: -1, have: 0, low: 1, out: 2 };
function mergeItems(keepId, ids) {
  var S_ = S(), k = S_.items[keepId]; if (!k) return;
  k.prods = k.prods || [];
  ids.forEach(function (id) {
    var o = S_.items[id]; if (!o || o === k) return;
    (o.prods || []).forEach(function (p) { if (!k.prods.some(function (x) { return x.bc === p.bc; })) k.prods.push(p); });
    if (o.bc && o.bc !== k.bc && !k.prods.some(function (x) { return x.bc === o.bc; })) k.prods.push({ bc: o.bc, n: o.n, brand: '', qty: o.note || '', nf: o.nf || {} });
    if (!k.bc && o.bc) k.bc = o.bc;
    if (k.trk && o.trk) k.q = (k.q || 0) + (o.q || 0);
    if (STRANK[stateOf(o)] > STRANK[stateOf(k)] && !k.trk) k.state = stateOf(o);
    Object.keys(S_.typemap || {}).forEach(function (t) { if (S_.typemap[t] === id) S_.typemap[t] = keepId; });
    delete S_.ticks['i:' + id]; delete S_.items[id];
  });
}
function dupSheet() {
  var d = dupGroups(), h = '<div class="shh"><div><small>Nákup</small><h2>Duplicity</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf">';
  if (!d.groups.length && !d.once.length) return U().openSheet(h + '<p class="mut">Nenašiel som žiadne duplicity ani podobné tovary.</p></div>');
  d.groups.forEach(function (g, gi) {
    h += '<div class="gen-box"><b>Podobné tovary (' + g.length + ')</b><div class="items">' + g.map(function (it, i) { return '<div class="it2"><span class="it">' + ico(iconOf(it)) + '<span>' + esc(it.n) + (i === 0 ? ' <em class="tag">ponechať</em>' : '') + '<i>' + esc(secName(catId(it.cat)) + ' · ' + ST[stateOf(it)] + ((it.prods || []).length ? ' · produktov ' + it.prods.length : '')) + '</i></span><span></span></span></div>'; }).join('') + '</div>' +
      '<div class="btns pad0"><button class="btn" data-nact="dupmerge" data-g="' + gi + '">Zlúčiť do „' + esc(g[0].n) + '“</button></div></div>';
  });
  d.once.forEach(function (o, oi) {
    h += '<div class="gen-box"><b>' + esc(o.n) + '</b><span class="mut sm">Jednorazová položka duplikuje tovar z katalógu „' + esc(o.item.n) + '“.</span><div class="btns pad0"><button class="btn alt" data-nact="duponce" data-i="' + oi + '">Použiť katalóg a zmazať jednorazovú</button></div></div>';
  });
  dupData = d; U().openSheet(h + '</div>');
}
var dupData = null;
var SIGW = {};
function guessIcon(name, cat) {
  var st = matchStaple(name); if (st) return st[3];
  var ws = words(name), best = null, bs = 0;
  STAPLES.forEach(function (x) {
    var xs = words(x[1]), sh = ws.filter(function (w) { return xs.some(function (z) { return z === w || (w.length >= 5 && z.length >= 5 && z.slice(0, 4) === w.slice(0, 4)); }); }).length;
    if (sh > bs) { bs = sh; best = x; }
  });
  return best && bs >= 1 ? best[3] : catIcon(cat);
}

function mapCats(tags) {
  var t = (tags || []).join(' ');
  var kw = [['dieta', /baby|infant|toddler|nutrilon/], ['zvierata', /pet-food|cat-food|dog-food|animal/], ['lekaren', /medic|vitamin|supplement|pharma/], ['drogeria', /shampoo|toothpaste|soap|deodorant|cosmetic|hygiene|skin/],
    ['domacnost', /cleaning|detergent|dish|laundry|household|toilet-paper|trash/], ['mrazene', /frozen/], ['mliecne', /milk|dairy|yogurt|cheese|egg|butter|cream|margarin|spreadable/], ['pecivo', /bread|bakery|pastr|pasta|cereal|noodle/], ['ryby', /fish|seafood|tuna|salmon/], ['maso', /meat|sausage|ham|poultry|chicken|beef|pork/],
    ['ovocie', /fruit|vegetable|salad|potato/], ['napoje', /beverage|water|juice|coffee|tea|soda|beer|wine/], ['sladke', /snack|chocolate|candy|biscuit|sweet|cookie|chips/],
    ['korenie', /oil|spice|sauce|vinegar|condiment/], ['spajza', /rice|legume|canned|bean|flour|sugar/]];
  for (var i = 0; i < kw.length; i++) if (kw[i][1].test(t)) return kw[i][0];
  return '';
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
    if (st === 'out' || st === 'low') rows['i:' + it.id] = { key: 'i:' + it.id, kind: 'item', id: it.id, n: it.n, ic: iconOf(it), sec: it.cat, q: it.bq || 1, u: it.u, st: st, note: it.note || '', brands: brandsOf(it), src: {} };
  });
  var pa = S().planAdd, warn = [];
  if (pa) {
    var res = U().planNeeds(pa.days, pa.persons, pa.weeks, pa.excl); warn = res.warn;
    Object.keys(res.tot).forEach(function (ing) {
      if (pa.skip && pa.skip[ing]) return;
      var need = res.tot[ing]; if (need <= 0.001) return;
      var l = linked(ing, need);
      if (l) {
        var n2 = l.q - (l.it.trk ? (l.it.q || 0) : 0); if (n2 <= 0.001) return;
        var k = 'i:' + l.it.id, r = rows[k];
        if (r) { r.q = Math.max(r.q, n2); r.src.plan = 1; }
        else rows[k] = { key: k, kind: 'item', id: l.it.id, n: l.it.n, ic: iconOf(l.it), sec: l.it.cat, q: n2, u: l.it.u, st: stateOf(l.it), note: l.it.note || '', brands: brandsOf(l.it), src: { plan: 1 } };
      } else rows['p:' + ing] = { key: 'p:' + ing, kind: 'plan', id: ing, n: CAT[ing].n, ic: CAT[ing].ic, sec: sectionOfIng(ing), q: need, u: CAT[ing].u, st: 'plan', note: '', src: { plan: 1 } };
    });
  }
  var M = S().manual || {};
  Object.keys(M).forEach(function (id) {
    var m = M[id]; rows['m:' + id] = { key: 'm:' + id, kind: 'manual', id: id, n: m.n, ic: m.ic || catIcon(m.sec), sec: m.sec || 'ine', q: m.q || 1, u: m.u || 'ks', st: 'manual', note: m.note || '', src: {}, bc: m.bc };
  });
  var list = Object.keys(rows).map(function (k) { var r = rows[k]; r.tick = T[k] || null; return r; });
  return { rows: list, warn: warn };
}

/* ---------- pohľady ---------- */
function whoName(by) { var p = S().persons.filter(function (x) { return x.user && by && x.user === String(by).toLowerCase(); })[0]; return p ? p.name : (by || '?'); }
function whenText(ts) {
  var d = new Date(ts), n = new Date(), hm = d.toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' }), a = U().dkey(d), y = new Date(n); y.setDate(n.getDate() - 1);
  return (a === U().dkey(n) ? 'dnes' : a === U().dkey(y) ? 'včera' : d.getDate() + '. ' + (d.getMonth() + 1) + '.') + ' o ' + hm;
}
function metaHtml() {
  var m = S().nmeta; if (!m || !m.at) return '<p class="nmeta">Zoznam zatiaľ nikto neupravoval.</p>';
  return '<p class="nmeta">Zoznam naposledy upravil(a) <b>' + esc(whoName(m.by)) + '</b> · ' + esc(whenText(m.at)) + '</p>';
}
function ackBanner() {
  var me = user(), L = S().nlog || {}, ack = (S().nack || {})[me] || 0;
  var es = Object.keys(L).map(function (k) { return L[k]; }).filter(function (e) { return e.by !== me && e.at > ack; }).sort(function (a, b) { return b.at - a.at; });
  if (!es.length) return '';
  var h = '<section class="card ackbox"><b>Zmeny od ostatných</b>', n = 0;
  es.forEach(function (e) {
    h += '<div class="ackh"><b>' + esc(whoName(e.by)) + '</b> · ' + esc(whenText(e.at)) + '</div><ul class="ackl">';
    e.t.forEach(function (x) { if (n++ < 14) h += '<li>' + esc(x) + '</li>'; });
    h += '</ul>';
  });
  if (n > 14) h += '<p class="mut sm">… a ' + (n - 14) + ' ďalších zmien</p>';
  return h + '<button class="btn" data-nact="ack">Rozumiem</button></section>';
}
function view() {
  ensureAuto();
  var nv = S().nv || 'nakup', L = buildList(), left = L.rows.filter(function (r) { return !r.tick; }).length;
  var h = '<div class="seg main"><button class="' + (nv === 'nakup' ? 'on' : '') + '" data-nact="nv" data-v="nakup">Nákup' + (L.rows.length ? ' <em>' + left + '</em>' : '') + '</button><button class="' + (nv === 'doma' ? 'on' : '') + '" data-nact="nv" data-v="doma">Zásoby</button></div>' + ackBanner();
  return h + (nv === 'doma' ? '<div class="nbar"><button class="btn" data-nact="add">' + tab('plus') + ' Pridať</button><button class="btn alt" data-nact="scan">' + tab('scan') + ' Skenovať</button><button class="btn alt icon" data-nact="cfg" aria-label="Nastavenia nákupu">' + tab('gear') + '</button></div>' + metaHtml() + domaView() : nakupView(L));
}
var SB = [['out', '!', 'Došlo'], ['low', '½', 'Dochádza'], ['have', '✓', 'Mám'], ['skip', '–', 'Netreba']];
function stockRow(it) {
  var st = stateOf(it), sub = it.trk ? fq(it.q, it.u) + ' · ' + ST[st] : ST[st];
  return '<div class="srow st-' + st + '"><button class="smain" data-nact="edit" data-id="' + it.id + '"><span class="rico">' + ico(iconOf(it)) + '</span><span class="rtxt"><b>' + esc(it.n) + '</b>' + (it.note ? '<em class="rbr">' + esc(it.note) + '</em>' : '') + '<i>' + esc(sub) + '</i></span></button>' +
    '<span class="sbtn">' + SB.map(function (b) { return '<button class="' + b[0] + (st === b[0] ? ' on' : '') + '" data-nact="stset" data-id="' + it.id + '" data-st="' + b[0] + '" aria-label="' + b[2] + '">' + b[1] + '</button>'; }).join('') + '</span></div>';
}
/* kategórie v poradí aktuálneho obchodu, aby poradie sedelo s nákupom */
function secOrder() { return orderOf(curStore()); }
function jumpHtml(secs) {
  if (secs.length < 2) return '';
  return '<div class="jump" id="jumpbar">' + secs.map(function (id) { return '<button data-nact="jump" data-sec="' + esc(id) + '" aria-label="' + esc(secName(id)) + '" title="' + esc(secName(id)) + '">' + ico(catIcon(id)) + '</button>'; }).join('') + '</div>';
}
function domaData() {
  var q = norm(query), all = items().filter(function (it) { return !q || norm(it.n).indexOf(q) >= 0; }), secs = [], h = '';
  secOrder().forEach(function (id) {
    var cr = all.filter(function (it) { return catId(it.cat) === id; }); if (!cr.length) return;
    cr.sort(function (a, b) { return a.n.localeCompare(b.n, 'sk'); }); secs.push(id);
    h += '<h3 class="sh" id="sec-' + esc(id) + '">' + esc(secName(id)) + ' <em>' + cr.length + '</em></h3><div class="slist">' + cr.map(stockRow).join('') + '</div>';
  });
  return { html: h || '<p class="mut pad">Nič nezodpovedá výberu.</p>', secs: secs };
}
function domaListHtml() { return domaData().html; }
function domaView() {
  var n = items().length, need = items().filter(isNeed).length;
  if (!n) return '<section class="card"><b>Predvyplnený katalóg</b><p class="mut sm">Pripravil som zoznam bežných tovarov (potraviny aj drogéria a domácnosť). Vyberte, čo vy bežne kupujete.</p><div class="btns"><button class="btn" data-nact="seed">Použiť odporúčaný výber</button><button class="btn alt" data-nact="pick">Vybrať ručne</button></div></section>';
  var d = domaData();
  return '<div class="stickytop"><div class="sbox"><input id="nq" type="search" placeholder="Hľadať tovar" value="' + esc(query) + '" autocomplete="off" enterkeyhint="search"><button class="clr" data-nact="clrq" aria-label="Vymazať hľadanie"' + (query ? '' : ' hidden') + '>×</button></div><div id="jumpwrap">' + jumpHtml(d.secs) + '</div></div>' +
    '<p class="mut sm pad0">Stav tovaru nastavíte tlačidlami vpravo: Došlo, Dochádza, Mám, Netreba. Ťuknutím na názov upravíte tovar.</p><div id="doma-list">' + d.html + '</div>' +
    '<div class="pill"><button class="btn" data-nact="nv" data-v="nakup"><span>Na nákup</span><span>' + need + (need === 1 ? ' tovar' : need > 1 && need < 5 ? ' tovary' : ' tovarov') + '</span></button></div>';
}
function rowHtml(r) {
  var who = r.tick ? '<span class="who">' + esc((r.tick.by || '?').charAt(0).toUpperCase()) + '</span>' : '';
  var q = fq(r.q, r.u), meta = [];
  if (r.note) meta.push(r.note);
  var stat = r.tick ? 'V košíku' : r.st === 'out' ? 'Došlo' : r.st === 'low' ? 'Dochádza' : r.src.plan ? 'Plán' : 'Pridané';
  return '<div class="nrow ' + (r.tick ? 'done' : '') + ' st-' + r.st + '"><button class="nmain" data-nact="tick" data-key="' + esc(r.key) + '"><span class="rico">' + ico(r.ic) + '</span><span class="rtxt"><b>' + esc(r.n) + '</b>' + (r.brands ? '<em class="rbr">' + esc(r.brands) + '</em>' : '') + '<i>' + stateChip(r) + ' <span class="mq">' + esc(q) + (meta.length ? ' · ' : '') + '</span>' + esc(meta.join(' · ')) + '</i></span>' + who + '<span class="chk' + (r.tick ? ' on' : '') + '">' + (r.tick ? tab('check') : '') + '</span><span class="rq">' + esc(q) + '</span><span class="rs">' + stat + '</span></button><button class="tmore" data-nact="rowmenu" data-key="' + esc(r.key) + '" aria-label="Možnosti">⋯</button></div>';
}
function stateChip(r) {
  var c = r.st === 'out' ? ['out', 'Došlo'] : r.st === 'low' ? ['low', 'Dochádza'] : r.src && r.src.plan ? ['plan', 'Z jedálnička'] : ['add', 'Pridané'];
  return '<span class="stc ' + c[0] + '">' + c[1] + '</span>';
}
function urg(r) { return r.st === 'out' ? 0 : r.st === 'low' ? 1 : 2; }
function nakupView(L) {
  var S_ = S(), st = viewStore(), tr = S_.trip, rows = L.rows, done = rows.filter(function (r) { return r.tick; }).length, h = '';
  if (tr) {
    var sn = tr.store ? ((S_.stores.filter(function (x) { return x.id === tr.store; })[0] || { name: '' }).name) : (tr.label || 'bez obchodu');
    h += '<section class="card banner trip"><b>' + (tr.by === user() ? 'Nakupujete' : esc(whoName(tr.by)) + ' práve nakupuje') + '</b><span class="mut sm">' + esc(sn) + ' od ' + new Date(tr.at).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' }) + (tr.store ? '' : ' · poradie oddelení sa neukladá') + '</span>' +
      '<div class="btns pad0"><button class="btn" data-nact="finish">Dokončiť nákup</button><button class="btn alt" data-nact="tripcancel">Zrušiť</button></div></section>';
  } else h += '<button class="btn go" data-nact="trip">' + tab('shop') + ' Idem nakupovať</button>';
  h += '<div class="nbar"><button class="btn" data-nact="add">' + tab('plus') + ' Pridať</button><button class="btn alt" data-nact="scan">' + tab('scan') + ' Skenovať</button><button class="btn alt icon" data-nact="cfg" aria-label="Nastavenia nákupu">' + tab('gear') + '</button></div>' + metaHtml();
  var pa = S_.planAdd;
  h += '<div class="chipsel">' + (pa ? '<span class="sc on">Z jedálnička zapnuté' + (pa.excl && Object.keys(pa.excl).length ? ' · vynechané jedlá ' + Object.keys(pa.excl).length : '') + '</span><button class="sc" data-nact="planclear">Odstrániť</button><button class="sc" data-nact="planopen">Zmeniť</button>' : '<button class="sc" data-nact="planopen">Doplniť z jedálnička</button>') + '</div>';
  if (L.warn.length) h += '<section class="card warnbox"><b>Bez náhrady</b><p class="mut sm">' + esc(L.warn.join('; ')) + '</p></section>';
  if (!rows.length && !items().length) return h + domaView();
  if (!rows.length) return h + '<section class="card"><b>Zoznam je prázdny</b><p class="mut sm">Čo dochádza, označte v časti Zásoby. Pridať môžete aj ručne alebo naskenovať čiarový kód.</p></section>';
  var nOut = rows.filter(function (r) { return !r.tick && r.st === 'out'; }).length, nLow = rows.filter(function (r) { return !r.tick && r.st === 'low'; }).length, nRest = rows.filter(function (r) { return !r.tick; }).length - nOut - nLow;
  h += '<div class="nsum"><span class="stc out">Došlo ' + nOut + '</span><span class="stc low">Dochádza ' + nLow + '</span><span class="stc add">Ostatné ' + nRest + '</span></div>';
  h += '<div class="prog"><div class="bar"><span style="width:' + Math.round(done / rows.length * 100) + '%"></span></div><span>' + done + ' z ' + rows.length + '</span></div>';
  h += '<div class="thead tn"><span></span><span></span><span>Tovar</span><span>Množstvo</span><span>Stav</span></div>';
  var jsecs = [], jidx = h.length;
  orderOf(st).forEach(function (sec) {
    var rs = rows.filter(function (r) { return catId(r.sec) === sec; }); if (!rs.length) return;
    rs.sort(function (a, b) { return (!!a.tick - !!b.tick) || (urg(a) - urg(b)) || a.n.localeCompare(b.n, 'sk'); });
    jsecs.push(sec);
    h += '<h3 class="sh" id="sec-' + esc(sec) + '">' + secName(sec) + ' <em>' + rs.filter(function (r) { return !r.tick; }).length + '</em></h3><div class="list">' + rs.map(rowHtml).join('') + '</div>';
  });
  if (jsecs.length > 1) h = h.slice(0, jidx) + '<div class="stickytop">' + jumpHtml(jsecs) + '</div>' + h.slice(jidx);
  h += '<div class="btns pad0"><button class="btn alt" data-nact="share">' + tab('share') + ' Zdieľať ako text</button></div>';
  return h;
}

/* ---------- jedálniček v zozname ---------- */
function ensureAuto() {
  var S_ = S();
  if (S_.nset.planMode === 'auto' && !S_.planAdd && U().dIdx(new Date()) === S_.nset.shopDow && S_.lastTrip !== today()) {
    S_.planAdd = { days: [0, 1, 2, 3, 4, 5, 6], persons: [], weeks: 1, skip: {}, auto: true }; if (P().resnap) P().resnap();
  }
}
var pdraft = null;
var mgOpen = {};
function inclPersons(d) { return d.persons.length ? S().persons.filter(function (p) { return d.persons.indexOf(p.id) >= 0; }) : S().persons; }
function mealSlots(p, days) { return SLOTS.filter(function (s) { return days.some(function (di) { return (((U().planFor(p).days[di] || {})[s[0]]) || []).length; }); }); }
function exclCount(d) { var n = 0; inclPersons(d).forEach(function (p) { d.days.forEach(function (di) { SLOTS.forEach(function (s) { if (d.excl[p.id + '|' + di + '|' + s[0]]) n++; }); }); }); return n; }
function planSheet() {
  var pa = S().planAdd || { days: [0, 1, 2, 3, 4, 5, 6], persons: [], weeks: 1, skip: {}, excl: {} };
  pdraft = U().clone(pa); pdraft.excl = pdraft.excl || {};
  U().openSheet(planSheetHtml());
}
function mealsHtml(d) {
  var days = d.days.slice().sort(function (a, b) { return a - b; });
  return inclPersons(d).map(function (p) {
    var sl = mealSlots(p, days), n = 0; days.forEach(function (di) { SLOTS.forEach(function (s) { if (d.excl[p.id + '|' + di + '|' + s[0]]) n++; }); });
    var open = mgOpen[p.id], h = '<div class="mgp"><button class="mgh" data-nact="pmopen" data-id="' + p.id + '"><b>' + esc(p.name) + '</b><span class="mut sm">' + (n ? 'vynechané jedlá: ' + n : 'všetky jedlá') + '</span><span>' + (open ? '▴' : '▾') + '</span></button>';
    if (open) {
      h += '<div class="mg" style="grid-template-columns:minmax(74px,auto) repeat(' + days.length + ',1fr)"><span></span>' + days.map(function (di) { return '<em>' + DAYS_SHORT[di] + '</em>'; }).join('');
      sl.forEach(function (s) {
        h += '<button class="mgs" data-nact="pslot" data-id="' + p.id + '" data-s="' + s[0] + '">' + s[1] + '</button>';
        days.forEach(function (di) {
          var has = (((U().planFor(p).days[di] || {})[s[0]]) || []).length, off = d.excl[p.id + '|' + di + '|' + s[0]];
          h += has ? '<button class="mgc ' + (off ? '' : 'on') + '" data-nact="pmeal" data-id="' + p.id + '" data-d="' + di + '" data-s="' + s[0] + '" aria-label="' + esc(s[1] + ' ' + DAYS[di]) + '">' + (off ? '' : '✓') + '</button>' : '<span class="mgn">·</span>';
        });
      });
      h += '</div><p class="mut sm">Ťuknutím na názov jedla vypnete alebo zapnete celý riadok. Vypnuté jedlá sa do nákupu nezapočítajú.</p>';
    }
    return h + '</div>';
  }).join('');
}
function planSheetHtml() {
  var d = pdraft; d.excl = d.excl || {};
  return '<div class="shh"><div><small>Jedálniček</small><h2>Doplniť do zoznamu</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><b>Osoby</b><div class="chipsel">' +
    S().persons.map(function (p) { var on = !d.persons.length || d.persons.indexOf(p.id) >= 0; return '<button class="sc ' + (on ? 'on' : '') + '" data-nact="pp" data-id="' + p.id + '">' + esc(p.name) + (U().ownPlan(p) ? ' (vlastný)' : ' ×' + fx(U().mult(p))) + '</button>'; }).join('') +
    '</div><b>Dni</b><div class="chipsel">' + DAYS_SHORT.map(function (n, i) { return '<button class="sc ' + (d.days.indexOf(i) >= 0 ? 'on' : '') + '" data-nact="pd" data-i="' + i + '">' + n + '</button>'; }).join('') +
    '</div><b>Jedlá osôb</b><p class="mut sm">Vypnite jedlá, ktoré osoba nejedáva doma (napr. obed v škole). Tovar pre ne sa nepridá.</p>' + mealsHtml(d) +
    '<div class="inl"><span class="mut">Týždňov:</span><button class="step" data-nact="pw" data-n="-1">−</button><b>' + d.weeks + '</b><button class="step" data-nact="pw" data-n="1">+</button></div><button class="btn" data-nact="planok">Pridať do zoznamu</button></div>';
}

/* ---------- pridanie tovaru ---------- */
var catUser = false, roomUser = false;
function catOptions(sel) { return cats().map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join(''); }
function addSheet() {
  catUser = false; roomUser = false;
  U().openSheet('<div class="shh"><div><small>Nákup</small><h2>Pridať tovar</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><label class="fl">Názov<input id="na-name" autocomplete="off" placeholder="napr. mlieko"></label><div id="na-sugg" class="items"></div>' +
    '<div class="two"><label class="fl">Množstvo<input id="na-q" type="number" step="0.1" min="0" value="1"></label><label class="fl">Jednotka<select id="na-u">' + UNITS.map(function (u) { return '<option>' + u + '</option>'; }).join('') + '</select></label></div>' +
    '<label class="fl">Kategória<select id="na-s" data-nbind="nacat">' + catOptions('ine') + '</select></label><p class="mut sm" id="na-hint"></p><p class="gen-box gen-warn sm" id="na-dup" hidden></p>' +
    '<div class="btns"><button class="btn" data-nact="addlist">Na zoznam</button><button class="btn alt" data-nact="addstock">Medzi stále tovary</button></div>' +
    '<div class="btns"><button class="btn alt" data-nact="online">Hľadať online</button><button class="btn alt" data-nact="scan">' + tab('scan') + ' Skenovať</button></div><div id="on-res" class="items"></div></div>');
}
function $(s) { return document.querySelector(s); }
function suggest() {
  var nm = $('#na-name').value, n = norm(nm), box = $('#na-sugg'); if (!box) return;
  if (!catUser) { var sg = suggestCat(nm); $('#na-s').value = sg.id; var hint = $('#na-hint'); if (hint) hint.textContent = nm.trim() && sg.why ? 'Navrhnutá kategória ' + secName(sg.id) + ' (' + sg.why + '). Môžete ju zmeniť.' : ''; }
  var dh = $('#na-dup'); if (dh) { var sm = n.length >= 3 ? findSimilar(nm, pendingBc) : []; dh.innerHTML = sm.length ? '<b>Pozor, podobné už existuje:</b> ' + sm.slice(0, 3).map(function (m) { return esc(m.n) + ' (' + esc(dupStateText(m)) + ')'; }).join(', ') : ''; dh.hidden = !sm.length; }
  if (n.length < 2) { box.innerHTML = ''; return; }
  var mine = items().filter(function (it) { return norm(it.n).indexOf(n) >= 0; }).slice(0, 4).map(function (it) { return { k: 'i', id: it.id, n: it.n, ic: iconOf(it), s: ST[stateOf(it)] }; });
  var have = {}; items().forEach(function (it) { have[it.id] = 1; });
  var cat = STAPLES.filter(function (s) { return !have[s[0]] && norm(s[1]).indexOf(n) >= 0; }).slice(0, 4).map(function (s) { return { k: 's', id: s[0], n: s[1], ic: s[3], s: 'z katalógu' }; });
  box.innerHTML = mine.concat(cat).map(function (x) { return '<button class="it" data-nact="sugg" data-k="' + x.k + '" data-id="' + x.id + '">' + ico(x.ic) + '<span>' + esc(x.n) + '<i>' + x.s + '</i></span><span></span></button>'; }).join('');
}
function fromStaple(st) { return { id: st[0], n: st[1], cat: st[2], ic: st[3], u: st[4], bq: st[5], ing: st[6] || null, state: 'have', trk: 0, q: 0, min: 0 }; }
/* nastavenie stavu tovaru jedným ťuknutím (aj pre sledované množstvo) */
function setState(it, k) {
  if (k === 'skip') { it.state = 'skip'; return; }
  if (it.trk) {
    it.state = 'have';
    if (k === 'out') it.q = 0; else if (k === 'low') { if (!(it.min > 0)) it.min = 1; it.q = it.min; } else it.q = Math.max(it.q || 0, (it.min || 0) + 1, it.bq || 1);
  } else it.state = k;
}
function setOut(it) { if (it.trk) it.q = 0; it.state = 'out'; }
function addList() {
  var name = $('#na-name').value.trim(); if (!name) return U().toast('Zadajte názov.');
  var v = { name: name, q: parseFloat($('#na-q').value) || 1, u: $('#na-u').value, sec: $('#na-s').value, bc: pendingBc };
  guardDup(name, v.bc, function () { doAddList(v); });
}
function doAddList(v) {
  S().manual[U().uid()] = { n: v.name, q: v.q, u: v.u, sec: v.sec, ic: guessIcon(v.name, v.sec), bc: v.bc || undefined, at: Date.now() }; learnCat(v.name, v.sec);
  pendingBc = null; U().closeSheet(); P().render(); U().toast('Pridané na zoznam.');
}
function addStock() {
  var name = $('#na-name').value.trim(); if (!name) return U().toast('Zadajte názov.');
  var v = { name: name, sec: $('#na-s').value, u: $('#na-u').value, bq: parseFloat($('#na-q').value) || 1, bc: pendingBc };
  guardDup(name, v.bc, function () { doAddStock(v); });
}
function doAddStock(v) {
  var id = 'c' + U().uid(), name = v.name, sec = v.sec;
  S().items[id] = { id: id, custom: 1, n: name, cat: sec, ic: guessIcon(name, sec), u: v.u, bq: v.bq, ing: null, state: 'out', trk: 0, q: 0, min: 0, bc: v.bc || undefined };
  pendingBc = null; learnCat(name, sec); U().closeSheet(); P().render(); U().toast('Pridané medzi stále tovary a na zoznam.');
}

/* ---------- katalóg tovarov ---------- */
function seed() { STAPLES.forEach(function (st) { if (st[7] && !S().items[st[0]]) S().items[st[0]] = fromStaple(st); }); P().render(); }
function pickSheet() {
  var h = '<div class="shh"><div><small>Katalóg</small><h2>Čo bežne kupujete</h2></div><button class="x" data-act="closesh">×</button></div><form id="pickf" class="pf">';
  cats().forEach(function (sc) {
    var rs = STAPLES.filter(function (s) { return catId(s[2]) === sc.id; }); if (!rs.length) return;
    h += '<details><summary>' + esc(sc.name) + ' (' + rs.length + ')</summary><div class="gr">' + rs.map(function (s) { return '<label class="sw2"><input type="checkbox" name="pk" value="' + s[0] + '"' + (S().items[s[0]] ? ' checked' : '') + '><span>' + esc(s[1]) + '</span></label>'; }).join('') + '</div></details>';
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
    '<div class="seg3">' + ['out', 'low', 'have', 'skip'].map(function (k) { return '<button type="button" class="' + (stateOf(it) === k ? 'on st-' + k : '') + '" data-nact="setst" data-id="' + id + '" data-st="' + k + '">' + ST[k] + '</button>'; }).join('') + '</div>' +
    '<label class="fl">Názov<input id="ei-n" value="' + esc(it.n) + '"></label>' +
    '<div class="two"><label class="fl">Kategória<select id="ei-c">' + catOptions(catId(it.cat)) + '</select></label>' +
    '<label class="fl">Jednotka<select id="ei-u">' + UNITS.map(function (u) { return '<option' + (it.u === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label></div>' +
    '<label class="fl">Koľko bežne kupujete<input id="ei-bq" type="number" step="0.1" min="0" value="' + (it.bq || 1) + '"></label>' +
    '<label class="sw2"><input type="checkbox" id="ei-trk"' + (it.trk ? ' checked' : '') + '><span>Sledovať množstvo doma (stav sa určí z množstva)</span></label>' +
    '<div class="two"><label class="fl">Mám doma<input id="ei-q" type="number" step="0.1" min="0" value="' + (it.q || 0) + '"></label><label class="fl">Dochádza pri (minimum)<input id="ei-min" type="number" step="0.1" min="0" value="' + (it.min || 0) + '"></label></div>' +
    '<label class="fl">Poznámka (značka, variant)<input id="ei-note" value="' + esc(it.note || '') + '"></label>' +
    '<label class="fl">Čiarový kód<input id="ei-bc" inputmode="numeric" value="' + esc(it.bc || '') + '"></label>' + nf + prodsHtml(it) +
    '<div class="btns"><button type="submit" class="btn">Uložiť</button><button type="button" class="btn alt" data-nact="scanfor" data-id="' + id + '">' + tab('scan') + ' Pridať produkt (sken)</button></div><button type="button" class="lnk" data-nact="delitem" data-id="' + id + '">Odstrániť z katalógu</button></form>');
}
function brandsOf(it) {
  var o = [], seen = {};
  (it.prods || []).forEach(function (p) { var b = p.brand || p.n; if (b && !seen[b.toLowerCase()]) { seen[b.toLowerCase()] = 1; o.push(b); } });
  return o.slice(0, 3).join(', ');
}
function prodsHtml(it) {
  var ps = it.prods || [];
  return '<b>Konkrétne produkty pod týmto druhom</b>' + (ps.length ? '<div class="items">' + ps.map(function (p, i) {
    return '<div class="it2"><span class="it">' + ico(iconOf(it)) + '<span>' + esc(p.n) + '<i>' + esc([p.brand, p.qty, p.nf && p.nf.kcal != null ? Math.round(p.nf.kcal) + ' kcal/100 g' : ''].filter(Boolean).join(' · ')) + '</i></span><span></span></span><button type="button" class="x" data-nact="delprod" data-id="' + it.id + '" data-i="' + i + '" aria-label="Odstrániť">×</button></div>';
  }).join('') + '</div>' : '<p class="mut sm">Zatiaľ žiadne. Pridajte ich skenovaním alebo hľadaním online.</p>');
}
function editSave(f) {
  var it = S().items[f.getAttribute('data-id')]; if (!it) return;
  var v = function (i) { return $('#' + i).value; };
  var oldCat = it.cat; it.n = v('ei-n').trim() || it.n; it.cat = v('ei-c'); if (it.cat !== oldCat) learnCat(it.n, it.cat); it.u = v('ei-u'); it.bq = parseFloat(v('ei-bq')) || 1; it.note = v('ei-note').trim();
  it.trk = $('#ei-trk').checked ? 1 : 0; it.q = parseFloat(v('ei-q')) || 0; it.min = parseFloat(v('ei-min')) || 0; it.bc = v('ei-bc').trim();
  if (it.trk && it.state !== 'skip') it.state = 'have';
  U().closeSheet(); P().render(); U().toast('Uložené');
}

/* ---------- čiarové kódy a Open Food Facts ---------- */
var OFFS = [['world.openfoodfacts.org', 'Potraviny'], ['world.openbeautyfacts.org', 'Kozmetika'], ['world.openproductsfacts.org', 'Domácnosť']];
var FIELDS = 'code,product_name,product_name_sk,brands,quantity,categories_tags,nutriments,image_front_small_url,nutriscore_grade';
function normProduct(p) {
  var n = p.nutriments || {};
  return { code: p.code, n: p.product_name_sk || p.product_name || 'Produkt ' + p.code, brand: (p.brands || '').split(',')[0].trim(), qty: p.quantity || '', cats: p.categories_tags || [], img: p.image_front_small_url || '', nutri: p.nutriscore_grade || '',
    kcal: n['energy-kcal_100g'], prot: n.proteins_100g, carb: n.carbohydrates_100g, fat: n.fat_100g, sugar: n.sugars_100g, salt: n.salt_100g };
}
/* hľadá kód postupne v databázach potravín, kozmetiky a domácich potrieb */
function lookup(code) {
  if (cache[code]) return Promise.resolve(cache[code]);
  var i = 0, fails = 0;
  function next() {
    if (i >= OFFS.length) return fails === OFFS.length ? Promise.reject(new Error('offline')) : Promise.resolve(null);
    var h = OFFS[i++];
    return fetch('https://' + h[0] + '/api/v2/product/' + encodeURIComponent(code) + '.json?lc=sk&fields=' + FIELDS).then(function (r) { return r.json(); }).then(function (d) {
      if (d.status === 1 && d.product) { d.product.code = d.product.code || code; var p = normProduct(d.product); p.src = h[1]; return (cache[code] = p); }
      return next();
    }, function () { fails++; return next(); });
  }
  return next();
}
/* hľadanie podľa názvu vo všetkých troch databázach */
function searchOnline(q) {
  var enc = encodeURIComponent(q), fails = 0;
  return Promise.all(OFFS.map(function (h) {
    return fetch('https://' + h[0] + '/cgi/search.pl?search_terms=' + enc + '&search_simple=1&action=process&json=1&page_size=8&lc=sk&fields=' + FIELDS).then(function (r) { return r.json(); }).then(function (d) {
      return (d.products || []).filter(function (p) { return p.code && (p.product_name_sk || p.product_name); }).map(function (p) { var x = normProduct(p); x.src = h[1]; cache[x.code] = x; return x; });
    }, function () { fails++; return []; });
  })).then(function (arrs) {
    if (fails === OFFS.length) throw new Error('offline');
    var seen = {}, out = [];
    arrs.forEach(function (a) { a.forEach(function (p) { if (!seen[p.code]) { seen[p.code] = 1; out.push(p); } }); });
    return out.slice(0, 20);
  });
}
function similar(p) {
  var tag = p.cats[p.cats.length - 1]; if (!tag) return Promise.resolve([]);
  var host = (OFFS.filter(function (h) { return h[1] === p.src; })[0] || OFFS[0])[0];
  var go = function (country) {
    return fetch('https://' + host + '/api/v2/search?categories_tags=' + encodeURIComponent(tag) + (country ? '&countries_tags=en:slovakia' : '') + '&sort_by=unique_scans_n&page_size=8&fields=' + FIELDS).then(function (r) { return r.json(); }).then(function (d) { return (d.products || []).map(normProduct); });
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
var ctxItem = null, pendingBc = null, cur = null;
function itemByCode(code) { return items().filter(function (it) { return it.bc === code || (it.prods || []).some(function (p) { return p.bc === code; }); })[0]; }
function webLink(q) { return '<button class="btn alt" data-nact="websearch" data-q="' + esc(q) + '">Hľadať na webe</button>'; }
function productSheet(code) {
  code = String(code).replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) return U().toast('Neplatný čiarový kód.');
  var mine = itemByCode(code);
  U().openSheet('<div class="shh"><div><small>Čiarový kód ' + code + '</small><h2>Hľadám produkt…</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut">Hľadám v databázach potravín, kozmetiky a domácich potrieb…</p>');
  lookup(code).then(function (p) {
    if (!p) {
      U().openSheet('<div class="shh"><div><small>Čiarový kód ' + code + '</small><h2>Produkt sa nenašiel</h2></div><button class="x" data-act="closesh">×</button></div>' + (mine ? '<p>V katalógu už máte: <b>' + esc(mine.n) + '</b> (' + ST[stateOf(mine)] + ').</p><button class="btn" data-nact="setst" data-id="' + mine.id + '" data-st="out" data-close="1">Dať na zoznam</button>' : '<p class="mut">Databázy tento kód nepoznajú. Pridajte ho ručne (kód sa uloží k tovaru) alebo si údaje vyhľadajte na webe.</p><div class="btns"><button class="btn" data-nact="addmanualbc" data-code="' + code + '">Pridať ručne</button>' + webLink(code) + '</div>'));
      return;
    }
    cur = p;
    var head = '<div class="shh"><div><small>' + esc(p.brand || 'Produkt') + (p.src ? ' · ' + esc(p.src) : '') + '</small><h2>' + esc(p.n) + '</h2></div><button class="x" data-act="closesh">×</button></div>' +
      '<div class="pinfo">' + (p.img ? '<img src="' + esc(p.img) + '" alt="" loading="lazy">' : '') + '<div class="mut sm">' + esc(p.qty) + '<br>kód ' + esc(p.code) + '</div></div>' + nfHtml(p), body;
    if (mine) body = '<p class="sm">V katalógu už máte: <b>' + esc(mine.n) + '</b> (' + ST[stateOf(mine)] + ').</p><button class="btn" data-nact="setst" data-id="' + mine.id + '" data-st="out" data-close="1">Dať na zoznam</button>';
    else if (ctxItem && S().items[ctxItem]) body = '<p class="sm">Pridať k druhu <b>' + esc(S().items[ctxItem].n) + '</b>.</p><button class="btn" data-nact="pdattach" data-id="' + ctxItem + '">Pridať k druhu</button>';
    else body = askHtml(p);
    U().openSheet(head + body + '<button class="btn alt" data-nact="similar">Podobné produkty</button><div id="sim" class="items"></div>');
  }).catch(function () { U().openSheet('<div class="shh"><div><small>Čiarový kód ' + code + '</small><h2>Bez spojenia</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut">Údaje o produkte sa nepodarilo načítať. Skúste to znova s internetom, alebo ho pridajte ručne.</p><div class="btns"><button class="btn" data-nact="addmanualbc" data-code="' + code + '">Pridať ručne</button>' + webLink(code) + '</div>'); });
}
/* vždy sa opýtať: konkrétny produkt, druh alebo pridať k existujúcemu druhu */
function askHtml(p) {
  var sg = suggestCat(p.n + ' ' + (p.brand || '')), pick = mapCats(p.cats) || (sg.id !== 'ine' ? sg.id : 'spajza'), tmap = S().typemap || {}, tid = null;
  (p.cats || []).slice().reverse().some(function (tag) { if (tmap[tag] && S().items[tmap[tag]]) { tid = tmap[tag]; return true; } return false; });
  var opts = items().slice().sort(function (a, b) { return a.n.localeCompare(b.n, 'sk'); }).map(function (it) { return '<option value="' + it.id + '"' + (it.id === tid ? ' selected' : '') + '>' + esc(it.n) + '</option>'; }).join('');
  return '<b>Ako to pridať do zoznamu?</b><button class="btn" data-nact="pdlist">Na zoznam a do katalógu (na opakované použitie)</button><button class="btn alt" data-nact="pdonce">Len na tento nákup (bez katalógu)</button>' +
    '<div class="pf"><label class="fl">Alebo len ako druh (napr. Detská výživa)<input id="pt-name" value="' + esc(tid ? S().items[tid].n : '') + '" placeholder="názov druhu" autocomplete="off"></label><label class="fl">Kategória druhu<select id="pt-cat">' + catOptions(pick) + '</select></label><button class="btn alt" data-nact="pdtype">Pridať ako druh</button></div>' +
    (opts ? '<div class="pf"><label class="fl">Alebo k existujúcemu druhu<select id="pt-sel">' + opts + '</select></label><button class="btn alt" data-nact="pdattach">Pridať k druhu</button></div>' : '');
}
function attachProduct(it, p) {
  it.prods = it.prods || [];
  if (!it.prods.some(function (x) { return x.bc === p.code; })) it.prods.push({ bc: p.code, n: p.n, brand: p.brand, qty: p.qty, nf: nfOf(p) });
  var tm = S().typemap = S().typemap || {}; (p.cats || []).slice(-2).forEach(function (t) { tm[t] = it.id; });
}
/* produkt z čiarového kódu: trvalo do katalógu (Doma) a hneď na zoznam */
function addProductToCatalog(p) {
  var title = p.n + (p.brand && p.n.toLowerCase().indexOf(p.brand.toLowerCase()) < 0 ? ' (' + p.brand + ')' : '');
  guardDup(title, p.code, function () { doAddProductToCatalog(p); }, p);
}
function doAddProductToCatalog(p) {
  var sg = suggestCat(p.n + ' ' + (p.brand || '')), sec = mapCats(p.cats) || (sg.id !== 'ine' ? sg.id : 'spajza'), title = p.n + (p.brand && p.n.toLowerCase().indexOf(p.brand.toLowerCase()) < 0 ? ' (' + p.brand + ')' : '');
  var ex = itemByCode(p.code), it = ex;
  if (!it) { var id = 'c' + U().uid(); it = S().items[id] = { id: id, custom: 1, n: title, cat: sec, ic: guessIcon(title, sec), u: 'ks', bq: 1, ing: null, state: 'have', trk: 0, q: 0, min: 0, bc: p.code, nf: nfOf(p), note: p.qty || '' }; learnCat(title, sec); }
  setOut(it); U().closeSheet(); P().render(); U().toast(ex ? 'Je na zozname: ' + it.n : 'Pridané do katalógu aj na zoznam: ' + it.n);
}
function addProduct(p, asStock, q) {
  var sg = suggestCat(p.n + ' ' + (p.brand || '')), sec = mapCats(p.cats) || (sg.id !== 'ine' ? sg.id : 'spajza'), title = p.n + (p.brand && p.n.toLowerCase().indexOf(p.brand.toLowerCase()) < 0 ? ' (' + p.brand + ')' : '');
  S().manual[U().uid()] = { n: title, q: q || 1, u: 'ks', sec: sec, ic: guessIcon(title, sec), bc: p.code, nf: nfOf(p), note: p.qty || '', at: Date.now() };
  learnCat(title, sec); U().closeSheet(); P().render(); U().toast('Pridané: ' + title);
}
function doAddType(tn, tc, p) {
  var S_ = S(), tx = items().filter(function (x) { return nname(x.n) === nname(tn); })[0];
  if (!tx) { var tid = 'c' + U().uid(); tx = S_.items[tid] = { id: tid, custom: 1, n: tn, cat: tc, ic: guessIcon(tn, tc), u: 'ks', bq: 1, ing: null, state: 'have', trk: 0, q: 0, min: 0 }; learnCat(tn, tc); }
  attachProduct(tx, p); setOut(tx);
  U().closeSheet(); P().render(); U().toast('Druh „' + tx.n + '“ je na zozname, konkrétny produkt je uložený pod ním.');
}
function nfOf(p) { return { kcal: p.kcal, prot: p.prot, carb: p.carb, fat: p.fat, sugar: p.sugar, salt: p.salt, nutri: p.nutri }; }

/* ---------- správa kategórií ---------- */
function catSheet() {
  var cs = cats(), h = '<div class="shh"><div><small>Nákup</small><h2>Kategórie</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut sm">Premenujte, zoraďte, pridajte alebo zmažte. Tovary zo zmazanej kategórie sa presunú do „Iné“.</p><div class="items">';
  cs.forEach(function (c, i) {
    h += '<div class="it2"><span class="it"><span class="ordn">' + (i + 1) + '</span><input class="catn" data-id="' + esc(c.id) + '" value="' + esc(c.name) + '" aria-label="Názov kategórie"><span></span></span><button class="x" data-nact="catmv" data-i="' + i + '" data-d="-1" aria-label="Vyššie">' + tab('up') + '</button><button class="x" data-nact="catmv" data-i="' + i + '" data-d="1" aria-label="Nižšie">' + tab('down') + '</button>' + (c.id === 'ine' ? '' : '<button class="x" data-nact="catdel" data-id="' + esc(c.id) + '" aria-label="Zmazať">×</button>') + '</div>';
  });
  U().openSheet(h + '</div><div class="inl pad0"><input id="cat-new" placeholder="nová kategória" autocomplete="off"><button class="btn" data-nact="catadd">Pridať</button></div>');
}
function roomSheet() {
  var rs = rooms(), h = '<div class="shh"><div><small>Zásoby</small><h2>Miestnosti</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut sm">Premenujte, zoraďte, pridajte alebo zmažte. Tovary zo zmazanej miestnosti sa zaradia podľa kategórie do inej miestnosti.</p><div class="items">';
  rs.forEach(function (r, i) {
    h += '<div class="it2"><span class="it"><span class="ordn">' + (i + 1) + '</span><input class="roomn" data-id="' + esc(r.id) + '" value="' + esc(r.name) + '" aria-label="Názov miestnosti"><span></span></span><button class="x" data-nact="roommv" data-i="' + i + '" data-d="-1" aria-label="Vyššie">' + tab('up') + '</button><button class="x" data-nact="roommv" data-i="' + i + '" data-d="1" aria-label="Nižšie">' + tab('down') + '</button>' + (rs.length > 1 ? '<button class="x" data-nact="roomdel" data-id="' + esc(r.id) + '" aria-label="Zmazať">×</button>' : '') + '</div>';
  });
  U().openSheet(h + '</div><div class="inl pad0"><input id="room-new" placeholder="nová miestnosť" autocomplete="off"><button class="btn" data-nact="roomadd">Pridať</button></div>');
}
function removeRoom(id) {
  var S_ = S(), moved = 0; items().forEach(function (it) { if (it.room === id) { delete it.room; moved++; } });
  S_.rooms = rooms().filter(function (r) { return r.id !== id; }); if (S_.rsel === id) S_.rsel = 'all'; return moved;
}
function removeCat(id) {
  var S_ = S(), moved = 0;
  items().forEach(function (it) { if (it.cat === id) { it.cat = 'ine'; moved++; } });
  Object.keys(S_.manual).forEach(function (k) { if (S_.manual[k].sec === id) { S_.manual[k].sec = 'ine'; moved++; } });
  S_.stores.forEach(function (st) { st.order = st.order.filter(function (x) { return x !== id; }); });
  var L = S_.catlearn || {}; Object.keys(L).forEach(function (k) { if (L[k] === id) delete L[k]; });
  S_.cats = cats().filter(function (c) { return c.id !== id; });
  return moved;
}
function ensureCat(name) {
  var n = nname(name), ex = cats().filter(function (c) { return nname(c.name) === n; })[0]; if (ex) return ex.id;
  var id = 'u' + U().uid(), cs = cats(), at = cs.map(function (c) { return c.id; }).indexOf('ine');
  cs.splice(at < 0 ? cs.length : at, 0, { id: id, name: name }); return id;
}

/* ---------- import zo zoznamu z poznámok ---------- */
var HDR = [['maso', 'maso|masov'], ['mliecne', 'mliecn|vajc'], ['pecivo', 'pecivo|obilnin'], ['ovocie', 'ovoci|zelenin'], ['spajza', 'potravin|pochutin'], ['domacnost', 'domacnost|hygien'], ['zvierata', 'zvierat'], ['lekaren', 'lekaren'], ['zahrada', 'zahrad']];
function parseList(text) {
  var groups = [], cur = null, seen = {};
  String(text || '').split(/\r?\n/).forEach(function (raw) {
    var line = raw.trim(); if (!line) return;
    var m = line.match(/^[-*•]\s*(?:\[( |x|X)?\]\s*)?(.+)$/);
    if (m) {
      var nm = m[2].trim().replace(/^(?:\[\s*[xX]?\s*\]\s*)+/, '').replace(/[,;.]+$/, '').trim(); if (!nm) return;
      var out = m[1] === ' ' || (m[1] === undefined && /^[-*•]\s*\[\s*\]/.test(line)), note = '', am = nm.match(/^(.*?)\s*(?:->|→)\s*(.+)$/);
      if (am) { nm = am[1].trim(); note = am[2].trim(); }
      var pm = nm.match(/^(.*?)\s*\((.*)\)\s*$/); if (pm && pm[1]) { nm = pm[1].trim(); note = (pm[2].trim() + (note ? '; ' + note : '')).trim(); }
      nm = nm.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+_\s+/g, ' – ').replace(/[?]+$/, '').replace(/\s{2,}/g, ' ').trim(); note = note.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s{2,}/g, ' ').trim();
      var key = nname(nm); if (!key || seen[key]) return; seen[key] = 1;
      if (!cur) { cur = { header: '', items: [] }; groups.push(cur); }
      cur.items.push({ n: nm, note: note, out: out });
    } else {
      var hd = line.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[:\s]+$/, '').trim();
      if (hd) { cur = { header: hd, items: [] }; groups.push(cur); }
    }
  });
  return groups.filter(function (g) { return g.items.length; });
}
function headerCat(h, create) {
  var nh = norm(h);
  for (var i = 0; i < HDR.length; i++) if (new RegExp(HDR[i][1]).test(nh) && cats().some(function (c) { return c.id === HDR[i][0]; })) return HDR[i][0];
  var ex = cats().filter(function (c) { return nname(c.name) === nname(h); })[0]; if (ex) return ex.id;
  return create && h ? ensureCat(h) : 'ine';
}
function importSummary(groups, outOn) {
  var n = 0, out = 0, per = [];
  groups.forEach(function (g) { n += g.items.length; var o = g.items.filter(function (x) { return x.out; }).length; out += o; per.push((g.header || 'bez nadpisu') + ': ' + g.items.length); });
  return n + ' tovarov v ' + groups.length + ' skupinách, z toho ' + out + (outOn ? ' pôjde hneď na nákupný zoznam' : ' nezaškrtnutých') + '. (' + per.join('; ') + ')';
}
function applyImport(groups, outOn) {
  var S_ = S(), used = {}, made = 0, upd = 0, outN = 0, cat0 = cats().length;
  groups.forEach(function (g) {
    var def = headerCat(g.header, true);
    g.items.forEach(function (x) {
      var ex = items().filter(function (it) { return nname(it.n) === nname(x.n); })[0];
      if (ex) { if (x.out && outOn) { setOut(ex); outN++; } if (x.note && !ex.note) ex.note = x.note; upd++; return; }
      var sg = suggestCat(x.n), cat = sg.id !== 'ine' ? sg.id : def, st = matchStaple(x.n, used), it;
      if (st && S_.items[st[0]]) { var e2 = S_.items[st[0]]; if (x.out && outN++ >= 0 && outOn) setOut(e2); upd++; used[st[0]] = 1; return; }
      if (st) { used[st[0]] = 1; it = fromStaple(st); it.n = x.n; it.cat = cat; }
      else it = { id: 'c' + U().uid(), custom: 1, n: x.n, cat: cat, ic: guessIcon(x.n, cat), u: 'ks', bq: 1, ing: null, state: 'have', trk: 0, q: 0, min: 0 };
      if (x.note) it.note = x.note;
      if (x.out && outOn) { setOut(it); outN++; }
      S_.items[it.id] = it; made++;
    });
  });
  return { made: made, upd: upd, out: outN, cats: cats().length - cat0 };
}
function importSheet() {
  U().openSheet('<div class="shh"><div><small>Nákup</small><h2>Importovať zo zoznamu</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><p class="mut sm">Vložte text zo zoznamu v poznámkach. Nadpisy sú kategórie, položky sú riadky zoznamu. Zaškrtnuté položky sa berú ako „mám“, nezaškrtnuté ako „treba kúpiť“.</p><textarea id="imp-text" rows="9" placeholder="🥩 Mäso a mäsové výrobky&#10;- Kuracie prsia&#10;- Šunka"></textarea><label class="sw2"><input type="checkbox" id="imp-out" checked><span>Nezaškrtnuté dať hneď na nákupný zoznam</span></label><p class="sm" id="imp-sum"></p><div class="btns"><button class="btn alt" data-nact="impprev">Náhľad</button><button class="btn" data-nact="impgo">Importovať</button></div></div>');
}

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
    '<b>Katalóg a kategórie</b><button class="btn alt" data-nact="pick">Vybrať tovary, ktoré kupujete</button><button class="btn alt" data-nact="cats">Upraviť kategórie</button><button class="btn alt" data-nact="dups">Hľadať duplicity' + (function () { var d = dupGroups(); var n = d.groups.length + d.once.length; return n ? ' (' + n + ')' : ''; })() + '</button><button class="btn alt" data-nact="impopen">Importovať zo zoznamu (text)</button></div>';
  U().openSheet(h);
}
function orderSheet(id) {
  var st = S().stores.filter(function (x) { return x.id === id; })[0]; if (!st) return;
  st.order = orderOf(st);
  var h = '<div class="shh"><div><small>Trasa v obchode</small><h2>' + esc(st.name) + '</h2></div><button class="x" data-act="closesh">×</button></div><p class="mut sm">Oddelenia sa v zozname radia v tomto poradí. Zmeny sa ukladajú hneď.</p><div class="items">';
  st.order.forEach(function (sec, i) {
    h += '<div class="it2"><span class="it"><span class="ordn">' + (i + 1) + '</span><span>' + secName(sec) + '</span><span></span></span><button class="x" data-nact="mv" data-id="' + id + '" data-i="' + i + '" data-d="-1" aria-label="Vyššie">' + tab('up') + '</button><button class="x" data-nact="mv" data-id="' + id + '" data-i="' + i + '" data-d="1" aria-label="Nižšie">' + tab('down') + '</button></div>';
  });
  U().openSheet(h + '</div>');
}
function tripSheet() {
  var S_ = S(), cs = curStore(), h = '<div class="shh"><div><small>Nákup</small><h2>Kde nakupujete?</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><p class="mut sm">Poradie oddelení v zozname sa prispôsobí vybranému obchodu a učí sa z toho, ako nakupujete.</p><div class="items">';
  S_.stores.forEach(function (x) { h += '<button class="it ' + (x.id === cs.id ? 'sel' : '') + '" data-nact="tripgo" data-id="' + x.id + '"><span class="dupw">' + tab('shop') + '</span><span>' + esc(x.name) + '<i>' + (x.id === cs.id ? 'naposledy použitý' : 'uložený obchod') + '</i></span><span></span></button>'; });
  h += '</div><b>Iný obchod alebo bez obchodu</b><p class="mut sm">Poradie oddelení sa v týchto prípadoch neuloží do žiadneho z vašich obchodov.</p><div class="inl"><input id="tr-name" placeholder="názov obchodu (voliteľné)" autocomplete="off"><button class="btn alt" data-nact="tripother">Iný obchod</button></div><button class="btn alt" data-nact="tripnone">Bez obchodu</button></div>';
  U().openSheet(h);
}
function learnOrder(ticked) {
  var st = curStore(); if (!S().nset.learn || (S().trip && !S().trip.store)) return;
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
  var h = '<div class="shh"><div><small>' + secName(r.sec) + '</small><h2>' + esc(r.n) + '</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf">' +
    '<label class="fl">Množstvo<div class="inl"><input id="rm-q" type="number" step="0.1" min="0" value="' + Math.round(r.q * 100) / 100 + '"><span class="mut">' + r.u + '</span></div></label>' +
    '<label class="fl">Poznámka<input id="rm-note" value="' + esc(r.note) + '"></label>' + (r.kind === 'plan' ? '' : '<label class="fl">Kategória<select id="rm-cat">' + catOptions(catId(r.sec)) + '</select></label>') + '<div class="btns"><button class="btn" data-nact="rmsave" data-key="' + esc(key) + '">Uložiť</button>';
  if (r.kind === 'item') h += '<button class="btn alt" data-nact="rmhave" data-key="' + esc(key) + '">Mám doma</button></div><button class="lnk" data-nact="edit" data-id="' + r.id + '">Podrobnosti tovaru</button>';
  else if (r.kind === 'plan') h += '<button class="btn alt" data-nact="rmhave" data-key="' + esc(key) + '">Mám doma</button></div>';
  else h += '<button class="btn alt" data-nact="rmdel" data-key="' + esc(key) + '">Odstrániť</button></div>';
  U().openSheet(h + '</div>');
}
function shareText() {
  var L = buildList(), st = viewStore(), out = ['Nákup – ' + st.name];
  orderOf(st).forEach(function (sec) {
    var rs = L.rows.filter(function (r) { return catId(r.sec) === sec && !r.tick; }); if (!rs.length) return;
    out.push('', secName(sec) + ':'); rs.forEach(function (r) { out.push('• ' + r.n + ' – ' + fq(r.q, r.u)); });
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
  var cl = e.target.closest('[data-act="closesh"]'); if (cl) { stopScan(); ctxItem = null; }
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
  else if (a === 'add') { pendingBc = null; ctxItem = null; addSheet(); }
  else if (a === 'focusq') { S_.nv = 'doma'; P().render(); var qi = $('#nq'); if (qi) { qi.focus(); qi.scrollIntoView({ block: 'center' }); } }
  else if (a === 'scan') { ctxItem = null; scanSheet(); }
  else if (a === 'cfg') cfgSheet();
  else if (a === 'pick') pickSheet();
  else if (a === 'seed') seed();
  else if (a === 'jump') { jumpTo(D.sec); }
  else if (a === 'clrq') { query = ''; var qi2 = $('#nq'); if (qi2) { qi2.value = ''; qi2.focus(); } refreshStock(); }
  else if (a === 'stset') { it = S_.items[D.id]; if (!it) return; setState(it, D.st); P().render(); }
  else if (a === 'store') { S_.cs = D.id; P().render(); }
  else if (a === 'tick') { if (S_.ticks[D.key]) delete S_.ticks[D.key]; else S_.ticks[D.key] = { by: user(), at: Date.now() }; P().render(); }
  else if (a === 'rowmenu') rowMenu(D.key);
  else if (a === 'rmsave') {
    var r = rowByKey(D.key), q = parseFloat($('#rm-q').value) || r.q, note = $('#rm-note').value.trim();
    var cs = $('#rm-cat') ? $('#rm-cat').value : null;
    if (r.kind === 'item') { var ri = S_.items[r.id]; ri.bq = q; ri.note = note; if (cs && cs !== ri.cat) { ri.cat = cs; learnCat(ri.n, cs); } } else if (r.kind === 'manual') { var rmn = S_.manual[r.id]; rmn.q = q; rmn.note = note; if (cs && cs !== rmn.sec) { rmn.sec = cs; learnCat(rmn.n, cs); } }
    U().closeSheet(); P().render();
  }
  else if (a === 'rmhave') {
    var r2 = rowByKey(D.key);
    if (r2.kind === 'item') { var i2 = S_.items[r2.id]; if (i2.trk) i2.q = Math.max(i2.q, (i2.min || 0) + 1); i2.state = 'have'; if (S_.planAdd) { S_.planAdd.skip = S_.planAdd.skip || {}; if (i2.ing) S_.planAdd.skip[i2.ing] = 1; } }
    else if (r2.kind === 'plan') { S_.planAdd.skip = S_.planAdd.skip || {}; S_.planAdd.skip[r2.id] = 1; }
    U().closeSheet(); P().render();
  }
  else if (a === 'rmdel') { delete S_.manual[D.key.slice(2)]; delete S_.ticks[D.key]; U().closeSheet(); P().render(); }
  else if (a === 'trip') tripSheet();
  else if (a === 'tripgo') { S_.cs = D.id; S_.trip = { by: user(), store: D.id, at: Date.now() }; U().closeSheet(); P().render(); }
  else if (a === 'tripother') { S_.trip = { by: user(), store: null, label: (($('#tr-name') || {}).value || '').trim() || 'Iný obchod', at: Date.now() }; U().closeSheet(); P().render(); }
  else if (a === 'tripnone') { S_.trip = { by: user(), store: null, label: '', at: Date.now() }; U().closeSheet(); P().render(); }
  else if (a === 'ack') { var me = user(); S_.nack = S_.nack || {}; S_.nack[me] = Date.now(); P().render(); }
  else if (a === 'tripcancel') { S_.trip = null; P().render(); }
  else if (a === 'finish') finish();
  else if (a === 'finok') doFinish();
  else if (a === 'share') {
    var t = shareText();
    if (navigator.share) navigator.share({ title: 'Nákup', text: t }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { U().toast('Zoznam skopírovaný.'); }, function () { U().toast('Kopírovanie sa nepodarilo.'); });
  }
  else if (a === 'planopen') planSheet();
  else if (a === 'pmopen') { mgOpen[D.id] = !mgOpen[D.id]; $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'pmeal') { var kx = D.id + '|' + D.d + '|' + D.s; if (pdraft.excl[kx]) delete pdraft.excl[kx]; else pdraft.excl[kx] = 1; $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'pslot') {
    var pp0 = U().person(D.id), dd = pdraft.days.filter(function (di) { return (((U().planFor(pp0).days[di] || {})[D.s]) || []).length; }), allOn = dd.every(function (di) { return !pdraft.excl[D.id + '|' + di + '|' + D.s]; });
    dd.forEach(function (di) { var k2 = D.id + '|' + di + '|' + D.s; if (allOn) pdraft.excl[k2] = 1; else delete pdraft.excl[k2]; });
    $('.sheet').innerHTML = planSheetHtml();
  }
  else if (a === 'planclear') { S_.planAdd = null; P().render(); }
  else if (a === 'pp') { var ids = pdraft.persons.length ? pdraft.persons.slice() : S_.persons.map(function (x) { return x.id; }), ix = ids.indexOf(D.id); if (ix >= 0) { if (ids.length > 1) ids.splice(ix, 1); } else ids.push(D.id); pdraft.persons = ids.length === S_.persons.length ? [] : ids; $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'pd') { var di = pdraft.days.indexOf(+D.i); if (di >= 0) pdraft.days.splice(di, 1); else pdraft.days.push(+D.i); $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'pw') { pdraft.weeks = Math.min(8, Math.max(1, pdraft.weeks + +D.n)); $('.sheet').innerHTML = planSheetHtml(); }
  else if (a === 'planok') { if (!pdraft.days.length) return U().toast('Vyberte aspoň jeden deň.'); S_.planAdd = pdraft; S_.planAdd.skip = S_.planAdd.skip || {}; if (!Object.keys(pdraft.excl || {}).length) delete S_.planAdd.excl; U().closeSheet(); P().render(); }
  else if (a === 'sugg') {
    if (D.k === 'i') { setOut(S_.items[D.id]); U().closeSheet(); P().render(); U().toast('Je na zozname.'); }
    else { var st2 = STAPLES.filter(function (x) { return x[0] === D.id; })[0], ni = fromStaple(st2); setOut(ni); S_.items[ni.id] = ni; U().closeSheet(); P().render(); U().toast(ni.n + ' pridané a je na zozname.'); }
  }
  else if (a === 'addlist') addList();
  else if (a === 'addstock') addStock();
  else if (a === 'setst') {
    it = S_.items[D.id]; if (!it) return;
    setState(it, D.st);
    if (D.close) U().closeSheet(); else editSheet(D.id);
    P().render();
  }
  else if (a === 'delitem') { delete S_.items[D.id]; U().closeSheet(); P().render(); }
  else if (a === 'codego') productSheet(($('#sc-code') || {}).value || '');
  else if (a === 'pdlist') addProductToCatalog(cur);
  else if (a === 'pdonce') { var pt0 = cur.n + (cur.brand ? ' (' + cur.brand + ')' : ''); guardDup(pt0, cur.code, function () { addProduct(cur, false); }, cur); }
  else if (a === 'dupuse') dupUse(+D.i);
  else if (a === 'dupadd') { var dc = dupCtx; dupCtx = null; if (dc) dc.proceed(); }
  else if (a === 'dups') dupSheet();
  else if (a === 'dupmerge') { var gg = dupData.groups[+D.g]; mergeItems(gg[0].id, gg.slice(1).map(function (x) { return x.id; })); dupSheet(); P().render(); U().toast('Zlúčené do „' + gg[0].n + '“.'); }
  else if (a === 'duponce') { var oo = dupData.once[+D.i]; if (oo) { setOut(oo.item); delete S_.manual[oo.id]; delete S_.ticks['m:' + oo.id]; } dupSheet(); P().render(); }
  else if (a === 'pdstock') addProduct(cur, true);
  else if (a === 'similar') {
    var box = $('#sim'); box.innerHTML = '<p class="mut sm">Hľadám…</p>';
    similar(cur).then(function (r) {
      sim = r;
      box.innerHTML = r.length ? r.map(function (p, i) { return '<button class="it" data-nact="simadd" data-i="' + i + '">' + (p.img ? '<img class="simg" src="' + esc(p.img) + '" alt="" loading="lazy">' : ico('box')) + '<span>' + esc(p.n) + '<i>' + esc(p.brand) + (p.kcal != null ? ' · ' + Math.round(p.kcal) + ' kcal/100 g' : '') + '</i></span><span>' + tab('plus') + '</span></button>'; }).join('') : '<p class="mut sm">Nenašli sa podobné produkty.</p>';
    }).catch(function () { box.innerHTML = '<p class="mut sm">Hľadanie zlyhalo. Skúste neskôr.</p>'; });
  }
  else if (a === 'simadd') addProduct(sim[+D.i], false);
  else if (a === 'addmanualbc') { U().closeSheet(); pendingBc = D.code; addSheet(); var hn = $('#na-hint'); if (hn) hn.textContent = 'Čiarový kód ' + D.code + ' sa uloží k tovaru.'; }
  else if (a === 'order') orderSheet(D.id);
  else if (a === 'online') {
    var qn = ($('#na-name') || {}).value || '', box2 = $('#on-res'); if (!box2) return;
    if (qn.trim().length < 2) { box2.innerHTML = '<p class="mut sm">Najprv napíšte názov produktu (aspoň 2 znaky).</p>'; return; }
    box2.innerHTML = '<p class="mut sm">Hľadám „' + esc(qn.trim()) + '“ v databázach potravín, kozmetiky a domácich potrieb…</p>';
    searchOnline(qn.trim()).then(function (r) {
      box2.innerHTML = (r.length ? r.map(function (p) { return '<button class="it" data-nact="onpick" data-code="' + esc(p.code) + '">' + (p.img ? '<img class="simg" src="' + esc(p.img) + '" alt="" loading="lazy">' : ico(catIcon(mapCats(p.cats) || 'ine'))) + '<span>' + esc(p.n) + '<i>' + esc([p.brand, p.qty, p.kcal != null ? Math.round(p.kcal) + ' kcal/100 g' : '', p.src].filter(Boolean).join(' · ')) + '</i></span><span>' + tab('plus') + '</span></button>'; }).join('') : '<p class="mut sm">Nič sa nenašlo. Databázy sú voľné a nie sú úplné, pridajte to ručne tlačidlom „Na zoznam“ alebo ' + '</p>') + '<div class="btns pad0">' + webLink(qn.trim()) + '</div>';
    }).catch(function () { box2.innerHTML = '<p class="mut sm">Hľadanie online sa nepodarilo (bez spojenia?).</p><div class="btns">' + webLink(qn.trim()) + '</div>'; });
  }
  else if (a === 'onpick') productSheet(D.code);
  else if (a === 'websearch') { try { window.open('https://www.google.com/search?q=' + encodeURIComponent(D.q), '_blank'); } catch (e) {} }
  else if (a === 'scanfor') { ctxItem = D.id; scanSheet(); }
  else if (a === 'delprod') { var dp = S_.items[D.id]; if (dp && dp.prods) { dp.prods.splice(+D.i, 1); } editSheet(D.id); P().render(); }
  else if (a === 'pdtype') {
    var tn = ($('#pt-name') || {}).value || '', tc = ($('#pt-cat') || {}).value || 'ine'; tn = tn.trim();
    if (!tn) return U().toast('Zadajte názov druhu, napr. Detská výživa.');
    var pc = cur;
    if (items().some(function (x) { return nname(x.n) === nname(tn); })) doAddType(tn, tc, pc);
    else guardDup(tn, null, function () { doAddType(tn, tc, pc); }, pc);
  }
  else if (a === 'pdattach') {
    var aid = D.id || (($('#pt-sel') || {}).value), at = S_.items[aid];
    if (!at) return U().toast('Vyberte druh.');
    attachProduct(at, cur); setOut(at); ctxItem = null;
    U().closeSheet(); P().render(); U().toast('Produkt pridaný k druhu „' + at.n + '“, ten je na zozname.');
  }
  else if (a === 'cats') catSheet();
  else if (a === 'rooms') roomSheet();
  else if (a === 'roommv') { var rr = rooms(), ri = +D.i, rj = ri + +D.d; if (rj >= 0 && rj < rr.length) { var rt = rr[ri]; rr[ri] = rr[rj]; rr[rj] = rt; roomSheet(); P().render(); } }
  else if (a === 'roomdel') { var mvr = removeRoom(D.id); roomSheet(); P().render(); U().toast('Miestnosť zmazaná' + (mvr ? ', ' + mvr + ' tovarov presunutých' : '') + '.'); }
  else if (a === 'roomadd') { var rn = (($('#room-new') || {}).value || '').trim(); if (!rn) return U().toast('Zadajte názov miestnosti.'); rooms().push({ id: 'r' + U().uid(), name: rn }); roomSheet(); P().render(); }
  else if (a === 'catmv') { var cs = cats(), ci = +D.i, cj = ci + +D.d; if (cj >= 0 && cj < cs.length) { var ct = cs[ci]; cs[ci] = cs[cj]; cs[cj] = ct; catSheet(); P().render(); } }
  else if (a === 'catdel') { var mv = removeCat(D.id); catSheet(); P().render(); U().toast('Kategória zmazaná' + (mv ? ', ' + mv + ' tovarov presunutých do „Iné“' : '') + '.'); }
  else if (a === 'catadd') { var cn = (($('#cat-new') || {}).value || '').trim(); if (!cn) return U().toast('Zadajte názov kategórie.'); ensureCat(cn); catSheet(); P().render(); }
  else if (a === 'impopen') importSheet();
  else if (a === 'impprev') { var g1 = parseList(($('#imp-text') || {}).value); $('#imp-sum').textContent = g1.length ? importSummary(g1, $('#imp-out').checked) : 'V texte som nenašiel žiadne položky (hľadám riadky zoznamu začínajúce „-“).'; }
  else if (a === 'impgo') {
    var g2 = parseList(($('#imp-text') || {}).value); if (!g2.length) return U().toast('V texte nie sú žiadne položky.');
    var rs = applyImport(g2, $('#imp-out').checked);
    U().closeSheet(); P().render(); U().toast('Import hotový: ' + rs.made + ' nových tovarov, ' + rs.upd + ' existujúcich, ' + rs.out + ' na nákup' + (rs.cats ? ', ' + rs.cats + ' nových kategórií' : '') + '.');
  }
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
  if (e.target.id === 'nq') { query = e.target.value; refreshStock(); }
  else if (e.target.id === 'na-name') suggest();
  else if (e.target.classList && e.target.classList.contains('roomn')) { var rc = rooms().filter(function (c) { return c.id === e.target.dataset.id; })[0]; if (rc) rc.name = e.target.value || rc.name; }
  else if (e.target.classList && e.target.classList.contains('catn')) { var cc = cats().filter(function (c) { return c.id === e.target.dataset.id; })[0]; if (cc) cc.name = e.target.value || cc.name; }
  else if (e.target.classList && e.target.classList.contains('stn')) { var st = S().stores.filter(function (x) { return x.id === e.target.dataset.id; })[0]; if (st) { st.name = e.target.value || st.name; } }
});
document.addEventListener('change', function (e) {
  var el = e.target, b = el.getAttribute && el.getAttribute('data-nbind');
  if (el.id === 'sc-file' && el.files[0]) return decodeFile(el.files[0]);
  if (el.classList && (el.classList.contains('stn') || el.classList.contains('catn') || el.classList.contains('roomn'))) { P().render(); return; }
  if (b === 'nacat') { catUser = true; var hh = $('#na-hint'); if (hh) hh.textContent = ''; return; }
  if (!b) return;
  var N = S().nset;
  if (b === 'learn') N.learn = el.checked ? 1 : 0;
  else if (b === 'pm') N.planMode = el.value;
  else if (b === 'dow') N.shopDow = +el.value;
  P().render();
});

function refreshStock() {
  var d = domaData(), l = $('#doma-list'), jw = $('#jumpwrap'), c = $('.sbox .clr');
  if (l) l.innerHTML = d.html; if (jw) jw.innerHTML = jumpHtml(d.secs); if (c) c.hidden = !query;
  spy();
}
function jumpTo(sec) {
  var sc = $('#scroll'), el = document.getElementById('sec-' + sec), st = $('.stickytop'); if (!sc || !el) return;
  var top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - (st ? st.offsetHeight : 0) - 4;
  sc.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}
/* zvýrazní tlačidlo kategórie, v ktorej sa práve nachádzate (nič neskrýva) */
function spy() {
  var sc = $('#scroll'), jb = $('#jumpbar'), st = $('.stickytop'); if (!sc || !jb) return;
  var lim = sc.getBoundingClientRect().top + (st ? st.offsetHeight : 0) + 12, cur = null;
  document.querySelectorAll('#view h3.sh[id^="sec-"]').forEach(function (h) { if (h.getBoundingClientRect().top <= lim) cur = h.id.slice(4); });
  jb.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-sec') === cur); });
  var tt = $('#totop'); if (tt) { var show = S().view === 'nakup' && sc.scrollTop > 280; tt.hidden = !show; tt.classList.toggle('up', S().nv === 'doma'); }
}
var spyT = null;
function initScroll() {
  var sc = $('#scroll'); if (!sc) return;
  sc.addEventListener('scroll', function () { if (spyT) return; spyT = requestAnimationFrame(function () { spyT = null; spy(); }); }, { passive: true });
  var tt = $('#totop'); if (tt) tt.addEventListener('click', function () { sc.scrollTo({ top: 0, behavior: 'smooth' }); });
}
function init() { initScroll(); rooms(); S().cs = S().cs || S().stores[0].id; cats(); S().catlearn = S().catlearn || {}; S().typemap = S().typemap || {}; }
window.PEZE_SHOP = { spy: function () { spy(); }, _imp: { parseList: parseList, applyImport: applyImport, suggestCat: suggestCat, guessIcon: guessIcon, matchStaple: matchStaple }, counts: function () { var L = buildList(); return { list: L.rows.filter(function (r) { return !r.tick; }).length, low: items().filter(function (it) { return stateOf(it) !== 'have'; }).length }; }, view: view, init: init, applyWake: applyWake, _t: { buildList: buildList, guessSection: guessSection, mapCats: mapCats, learnOrder: learnOrder, normProduct: normProduct } };
})();

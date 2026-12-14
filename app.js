/* PeZe – jedálniček, upozornenia, nákup, zámeny. Lokálna aplikácia bez servera (synchronizácia sa pridá neskôr). */
(function () {
'use strict';
var KEY = 'peze.v1';
var THEMES = {
  zahrada: { name: 'Záhrada', desc: 'Mäkké tvary, svieža zelená, citrónový akcent.', color: '#f1f4ea', sw: ['#2f6b4f', '#d9e86b', '#f1f4ea'] },
  trening: { name: 'Tréning', desc: 'Tmavá indigová, koralový akcent, prstenec dňa.', color: '#1b1f3a', sw: ['#1b1f3a', '#ff7a59', '#f2e3c8'] },
  ladova: { name: 'Ľadová', desc: 'Mäkké svetlé plochy, tyrkysový akcent, záložky ako v zložke.', color: '#e4e9ee', sw: ['#e4e9ee', '#1fa8e6', '#3b4553'] },
  medena: { name: 'Medená', desc: 'Tmavozelená a kovová meď, tenké písmo.', color: '#0d3b32', sw: ['#0d3b32', '#c98a5e', '#ecd8c4'] },
  kosik: { name: 'Košík', desc: 'Šedý minimalizmus ako v obchode, mriežka kategórií.', color: '#f2f2f2', sw: ['#f2f2f2', '#454545', '#e0e0e0'] },
  listok: { name: 'Jedálny lístok', desc: 'Ostré linky, kobaltová modrá, pastelové štítky.', color: '#f7f6f2', sw: ['#f7f6f2', '#2f4bd8', '#ffd23f'] }
};
var ACT = [['1.2', 'Sedavé (bez cvičenia)'], ['1.375', 'Ľahká aktivita (1–3× týždenne)'], ['1.55', 'Stredná aktivita (3–5× týždenne)'], ['1.725', 'Vysoká aktivita (6–7× týždenne)']];
var $ = function (s, r) { return (r || document).querySelector(s); };
var uid = function () { return 'p' + Math.random().toString(36).slice(2, 8); };
var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
var fx = function (n, d) { return Number(n).toFixed(d == null ? 2 : d).replace('.', ','); };

/* ---------- stav ---------- */
function newPerson(name, base) {
  return { id: uid(), name: name, base: !!base, age: '', sex: 'm', height: '', weight: '', act: '1.375', goal: 'lose', rate: '0.5', special: false, mult: '', reason: 'pref', ex: { tags: [], ings: [] }, subs: {}, weights: [] };
}
function defaults() {
  var p = newPerson('Osoba 1', true);
  return {
    theme: 'zahrada', plan: clone(DEMO_PLAN), planDemo: true, persons: [p], active: p.id,
    times: clone(DEFAULT_TIMES),
    rem: { on: { b: 1, s1: 1, l: 1, s2: 1, d: 1, n: 1 }, lead: 15, weigh: 1, weighTime: '07:30', train: 0, trainTime: '17:00' },
    train: { on: 0, hours: 1 },
    log: {}, water: {}, pantry: {}, shop: { days: [0, 1, 2, 3, 4, 5, 6], persons: [], weeks: 1 }, fired: {}, view: 'dnes', wd: null,
    items: {}, manual: {}, ticks: {}, stores: [{ id: 's1', name: 'Hlavný obchod', order: SECTIONS.map(function (x) { return x[0]; }) }],
    nset: { planMode: 'manual', shopDow: 5, learn: 1 }, planAdd: null, trip: null, lastTrip: '', nv: 'nakup', cats: SECTIONS.map(function (x) { return { id: x[0], name: x[1] }; }), catlearn: {}, typemap: {}, pplans: {}, nmeta: null, planOv: {}, nlog: {}, nack: {}, rooms: null, cards: {}, lists: {}, litems: {}, lopen: null
  };
}
var S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
if (!S || !S.persons || !S.plan) S = defaults();
(function () { var d = defaults(); ['items', 'manual', 'ticks', 'stores', 'nset', 'planAdd', 'trip', 'lastTrip', 'nv', 'shop', 'cats', 'catlearn', 'typemap', 'pplans', 'nmeta', 'planOv', 'nlog', 'nack', 'rooms', 'cards', 'lists', 'litems', 'lopen'].forEach(function (k) { if (S[k] === undefined) S[k] = d[k]; }); })();
var SHOPKEYS = ['items', 'manual', 'ticks', 'stores', 'planAdd', 'trip', 'cats'], shopSnap = null, shopObj = null;
function shopJson() { return JSON.stringify(SHOPKEYS.map(function (k) { return S[k]; })); }
/* stručný obraz zoznamu na porovnanie: čo presne sa zmenilo */
var STN = { have: 'Mám', low: 'Dochádza', out: 'Došlo', skip: 'Netreba' };
function shopSummary() {
  var o = { it: {}, mn: {}, tk: {}, pa: !!S.planAdd, tr: S.trip ? 1 : 0 };
  Object.keys(S.items || {}).forEach(function (k) { var i = S.items[k], st = i.trk ? (i.q <= 0 ? 'out' : (i.q <= (i.min || 0) ? 'low' : 'have')) : (i.state || 'have'); o.it[k] = [i.n, st]; });
  Object.keys(S.manual || {}).forEach(function (k) { o.mn[k] = S.manual[k].n; });
  Object.keys(S.ticks || {}).forEach(function (k) { var n = k.slice(0, 2) === 'i:' ? (S.items[k.slice(2)] || {}).n : k.slice(0, 2) === 'm:' ? (S.manual[k.slice(2)] || {}).n : (CAT[k.slice(2)] || {}).n; o.tk[k] = n || '?'; });
  return o;
}
function resnap() { shopSnap = shopJson(); shopObj = shopSummary(); }
resnap();
function diffShop(a, b) {
  var t = [];
  Object.keys(b.it).forEach(function (k) {
    if (!a.it[k]) t.push('Nový tovar: ' + b.it[k][0] + (b.it[k][1] !== 'have' ? ' (' + STN[b.it[k][1]] + ')' : ''));
    else if (a.it[k][1] !== b.it[k][1]) t.push(b.it[k][0] + ': ' + STN[a.it[k][1]] + ' → ' + STN[b.it[k][1]]);
  });
  Object.keys(a.it).forEach(function (k) { if (!b.it[k]) t.push('Odstránený tovar: ' + a.it[k][0]); });
  Object.keys(b.mn).forEach(function (k) { if (!(k in a.mn)) t.push('Pridané na zoznam: ' + b.mn[k]); });
  Object.keys(a.mn).forEach(function (k) { if (!(k in b.mn)) t.push('Zmazané zo zoznamu: ' + a.mn[k]); });
  var on = Object.keys(b.tk).filter(function (k) { return !(k in a.tk); }).map(function (k) { return b.tk[k]; });
  var off = Object.keys(a.tk).filter(function (k) { return !(k in b.tk); }).map(function (k) { return a.tk[k]; });
  if (on.length) t.push('V košíku: ' + on.slice(0, 4).join(', ') + (on.length > 4 ? ' a ' + (on.length - 4) + ' ďalších' : ''));
  if (off.length) t.push('Vrátené z košíka: ' + off.slice(0, 4).join(', ') + (off.length > 4 ? ' a ' + (off.length - 4) + ' ďalších' : ''));
  if (b.pa && !a.pa) t.push('Doplnené z jedálnička'); if (!b.pa && a.pa) t.push('Jedálniček odstránený zo zoznamu');
  if (b.tr && !a.tr) t.push('Začal(a) nakupovať'); if (!b.tr && a.tr) t.push('Skončil(a) nakupovanie');
  return t;
}
function logChange(texts) {
  var me = (window.PEZE_SYNC && window.PEZE_SYNC.user && window.PEZE_SYNC.user()) || 'ja', now = Date.now(), L = S.nlog = S.nlog || {}, mine = null;
  Object.keys(L).forEach(function (k) { if (L[k].by === me && now - L[k].at < 120000 && (!mine || L[k].at > L[mine].at)) mine = k; });
  if (mine) { texts.forEach(function (x) { if (L[mine].t.indexOf(x) < 0) L[mine].t.push(x); }); L[mine].t = L[mine].t.slice(-20); L[mine].at = now; }
  else L[now.toString(36) + Math.random().toString(36).slice(2, 5)] = { by: me, at: now, t: texts.slice(0, 20) };
  var ks = Object.keys(L).sort(function (x, y) { return L[y].at - L[x].at; });
  ks.forEach(function (k, i) { if (i >= 60 || L[k].at < now - 14 * 86400000) delete L[k]; });
}
function touchMeta() {
  try {
    var sj = shopJson();
    if (shopSnap !== null && sj !== shopSnap) {
      var me = (window.PEZE_SYNC && window.PEZE_SYNC.user && window.PEZE_SYNC.user()) || 'ja', nb = shopSummary();
      S.nmeta = { by: me, at: Date.now() };
      var t = shopObj ? diffShop(shopObj, nb) : []; if (t.length) logChange(t);
      shopObj = nb;
    }
    shopSnap = sj;
  } catch (e) {}
}
function save() {
  touchMeta();
  try { if (window.PEZE && window.PEZE.onSave) window.PEZE.onSave(); } catch (e) {}
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}

/* ---------- dátum a čas ---------- */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function dkey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function dIdx(d) { return (d.getDay() + 6) % 7; }
function mins(t) { var a = t.split(':'); return +a[0] * 60 + +a[1]; }
function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function until(m) {
  var d = m - nowMin(); if (d <= 0) return 'teraz';
  if (d < 60) return 'o ' + d + ' min';
  return 'o ' + Math.floor(d / 60) + ' h' + (d % 60 ? ' ' + (d % 60) + ' min' : '');
}
function planFor(p) { return (p && S.pplans && S.pplans[p.id]) || S.plan; }
function ownPlan(p) { return !!(p && S.pplans && S.pplans[p.id]); }
function person(id) { return S.persons.filter(function (p) { return p.id === (id || S.active); })[0] || S.persons[0]; }

/* ---------- výpočet porcie ---------- */
function target(p) {
  var w = +p.weight, h = +p.height, a = +p.age;
  if (p.special || !w || !h || !a || a < 18) return null;
  var bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'm' ? 5 : -161);
  var tdee = bmr * (+p.act || 1.375), t = tdee, floor = Math.max(bmr, p.sex === 'm' ? 1500 : 1200);
  if (p.goal === 'lose') { var def = Math.min((+p.rate / 100) * w * 7700 / 7, tdee * 0.25); t = Math.max(tdee - def, floor); }
  if (p.goal === 'gain') t = tdee + 300;
  return { bmr: bmr, tdee: tdee, t: t };
}
function baseTarget() { var b = S.persons.filter(function (p) { return p.base; })[0]; return b ? target(b) : null; }
function mult(p) {
  if (p.mult !== '' && !isNaN(+p.mult) && +p.mult > 0) return +p.mult;
  if (p.base) return 1;
  var t = target(p), b = baseTarget();
  if (!t || !b) return 1;
  return Math.min(2, Math.max(0.5, t.t / b.t));
}
function waterGoal(p) {
  var w = +p.weight; var l = w ? 0.033 * w : 2.2;
  if (S.train.on) l += +S.train.hours || 1;
  return Math.round(l * 10) / 10;
}

/* ---------- suroviny, obmedzenia, zámeny ---------- */
function excluded(p, id) {
  if (p.ex.ings.indexOf(id) >= 0) return true;
  var t = CAT[id].t || [];
  return t.some(function (x) { return p.ex.tags.indexOf(x) >= 0; });
}
var KPREF = { mliecne: ['rastlinne', 'vajce', 'hydina', 'ryba'], ryba: ['hydina', 'vajce', 'rastlinne'], hydina: ['ryba', 'vajce', 'rastlinne'], vajce: ['mliecne', 'rastlinne', 'hydina'], rastlinne: ['vajce', 'mliecne', 'hydina'], pecivo: ['priloha'], priloha: ['pecivo'], ovocie: ['sladke'] };
function candidates(p, id) {
  var c = CAT[id]; if (c.g === 'O') return [];
  var out = CAT_ORDER.filter(function (k) { return k !== id && CAT[k].g === c.g && !excluded(p, k); });
  var pref = KPREF[c.k] || [];
  var rank = function (x) { var k = CAT[x].k; return k === c.k ? -1 : (pref.indexOf(k) >= 0 ? pref.indexOf(k) : 99); };
  out.sort(function (a, b) { return rank(a) - rank(b); });
  return out;
}
function cvt(id, q, from, to) {
  if (!from || from === to) return q;
  var g = CAT[id].gPer;
  if (from === 'g' && g) return q / g;
  if (to === 'g' && g) return q * g;
  return q;
}
function toGrams(id, q, u) { var c = CAT[id]; if (u === 'g') return q; if (c.gPer && u === c.u) return q * c.gPer; return null; }
function effItem(p, it) {
  var own = ownPlan(p);
  var id = it.i, from = null, q = it.q, u = it.u || CAT[id].u;
  var ov = p.subs[id];
  if (ov && CAT[ov] && !excluded(p, ov)) from = id, id = ov;
  else if (excluded(p, id)) { var c = candidates(p, id); if (c.length) { from = id; id = c[0]; } else return { blocked: true, id: id, q: 0, u: u, note: it.note }; }
  if (from) {
    var gr = toGrams(from, q, u);
    q = gr != null && CAT[id].gPer && CAT[id].u !== 'g' ? gr / CAT[id].gPer : (gr != null ? gr : q);
    u = CAT[id].u;
  }
  var m = CAT[id].g === 'O' || own ? 1 : mult(p);
  return { id: id, from: from, q: q * m, u: u, note: from ? '' : it.note, orig: it };
}
/* jednorazové zmeny jedál: S.planOv['dátum|osoba|jedlo'] = [suroviny]; platia len v ten deň */
var OV_OFF = false;
function dateOfDi(di) { var d = new Date(); d.setDate(d.getDate() - dIdx(d) + di); return dkey(d); }
function ovKey(di, slot, p) { return dateOfDi(di) + '|' + p.id + '|' + slot; }
function slotArr(di, slot, p) {
  var ov = !OV_OFF && S.planOv && S.planOv[ovKey(di, slot, p)];
  return ov || (planFor(p).days[di] || {})[slot] || [];
}
function pruneOv() { var lim = dkey(new Date(Date.now() - 21 * 86400000)); Object.keys(S.planOv || {}).forEach(function (k) { if (k.slice(0, 10) < lim) delete S.planOv[k]; }); }
function mealItems(di, slot, p) {
  var arr = slotArr(di, slot, p);
  return arr.map(function (it) { return effItem(p, it); });
}
var UN = { 'plátok': ['plátok', 'plátky', 'plátkov'], 'lyžica': ['lyžica', 'lyžice', 'lyžíc'], odmerka: ['odmerka', 'odmerky', 'odmeriek'] };
function fmtQ(q, u) {
  if (u === 'g') return q >= 1000 ? fx(Math.round(q / 50) * 50 / 1000) + ' kg' : (q < 20 ? Math.round(q) : Math.round(q / 5) * 5) + ' g';
  if (u === 'ks') { var h = Math.round(q * 2) / 2; return fx(h, h % 1 ? 1 : 0) + ' ks'; }
  var n = Math.max(1, Math.ceil(q - 0.001)), f = UN[u] || [u, u, u];
  return n + ' ' + (n === 1 ? f[0] : n < 5 ? f[1] : f[2]);
}
function ico(n, c) { return '<svg class="ic ' + (c || '') + '" viewBox="0 0 48 48"><use href="#i-' + n + '"/></svg>'; }
function tab(n) { return '<svg class="ti" viewBox="0 0 24 24"><use href="#t-' + n + '"/></svg>'; }
function logKey(date, slot, pid) { return date + '|' + pid + '|' + slot; }

/* ---------- jedlá dňa ---------- */
function dayMeals(di, p) {
  return SLOTS.map(function (s) {
    var items = mealItems(di, s[0], p);
    return items.length ? { slot: s[0], name: s[1], t: S.times[s[0]], items: items } : null;
  }).filter(Boolean);
}
function summary(items) {
  var n = items.filter(function (i) { return i.id && i.id !== 'napoj' && !i.blocked; }).slice(0, 3).map(function (i) { return CAT[i.id].n.toLowerCase(); });
  return n.length ? n.join(' · ') : 'proteínový nápoj';
}
function mainIcon(items) {
  var x = items.filter(function (i) { return i.id && i.id !== 'napoj' && !i.blocked; })[0];
  return x ? CAT[x.id].ic : 'drink';
}
function itemLine(it) {
  if (it.blocked) return '<span class="warn">' + esc(CAT[it.id].n) + ' – bez náhrady</span>';
  var s = esc(CAT[it.id].n) + ' <b>' + fmtQ(it.q, it.u) + '</b>';
  return s;
}

/* ---------- vykresľovanie ---------- */
function render() {
  touchMeta();
  document.documentElement.setAttribute('data-theme', S.theme);
  var mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = THEMES[S.theme].color;
  var titles = { dnes: 'Dnes', tyzden: 'Týždeň', nakup: 'Nákup', zoznamy: 'Zoznamy', ludia: 'Ľudia', viac: 'Viac' };
  var p = person(), d = new Date();
  var sub = S.view === 'dnes' ? DAYS[dIdx(d)] + ' · ' + d.getDate() + '. ' + (d.getMonth() + 1) + '.' : S.view === 'ludia' ? 'Porcie a obmedzenia' : S.view === 'nakup' ? 'Zásoby a zoznam pre domácnosť' : S.view === 'zoznamy' ? 'Samostatné nákupné zoznamy' : S.view === 'tyzden' ? 'Cyklus od pondelka' : 'Vzhľad a nastavenia';
  var acts = '';
  if (S.view === 'nakup') acts = '<button class="hbtn" data-nact="focusq" aria-label="Hľadať">' + tab('search') + '</button><button class="fab" data-nact="add" aria-label="Pridať tovar">' + tab('plus') + '</button>';
  else if (S.view === 'zoznamy') acts = '<button class="fab" data-lact="new" aria-label="Nový zoznam">' + tab('plus') + '</button>';
  else if (S.view === 'ludia') acts = '<button class="fab" data-act="addp" aria-label="Pridať osobu">' + tab('plus') + '</button>';
  $('#top').innerHTML = '<div class="ttl"><small>' + esc(sub) + '</small><h1>' + titles[S.view] + '</h1></div><div class="hact">' + acts + '</div>' +
    '<button class="av" data-act="pmenu" aria-label="Vybrať osobu">' + esc((p.name || '?').charAt(0).toUpperCase()) + (S.persons.length > 1 ? '<i>' + S.persons.length + '</i>' : '') + '</button>';
  $('#view').innerHTML = VIEWS[S.view]();
  if (S.view === 'viac' && layoutOf() === 'market') [].forEach.call($('#view').children, function (el) { if (el.classList.contains('card')) { el.classList.add('acc'); var b = el.querySelector(':scope > b'); if (b && S.accopen && S.accopen[b.textContent]) el.classList.add('acc-open'); } });
  $('#tabs').innerHTML = [['dnes', 'today', 'Dnes'], ['tyzden', 'week', 'Týždeň'], ['nakup', 'shop', 'Nákup'], ['zoznamy', 'lists', 'Zoznamy'], ['ludia', 'people', 'Ľudia'], ['viac', 'more', 'Viac']].map(function (t) {
    return '<button class="' + (S.view === t[0] ? 'on' : '') + '" data-act="go" data-v="' + t[0] + '">' + tab(t[1]) + '<span>' + t[2] + '</span></button>';
  }).join('');
  save();
  var vv = window.PEZE_VERSION || {}, ve = $('#ver'); if (ve) ve.textContent = 'PeZe ' + (vv.v || '?') + (vv.build ? ' · ' + vv.build : '');
  if (window.PEZE_SHOP) { PEZE_SHOP.applyWake(); PEZE_SHOP.spy(); }
}

function mealRow(m, date, p) {
  var st = S.log[logKey(date, m.slot, p.id)];
  var sw = m.items.some(function (i) { return i.from; });
  return '<button class="row ' + (st || '') + '" data-act="meal" data-slot="' + m.slot + '" data-d="' + m.di + '">' +
    '<span class="rico">' + ico(mainIcon(m.items)) + '</span>' +
    '<span class="rtxt"><b>' + m.name + (sw ? '<em class="tag">zámena</em>' : '') + '</b><i>' + esc(summary(m.items)) + '</i></span>' +
    '<span class="rt">' + m.t + '</span><span class="chk' + (st ? ' on' : '') + '">' + (st === 'skip' ? '–' : (st ? tab('check') : '')) + '</span></button>';
}
function plateHtml(items) {
  return '<div class="plate">' + items.filter(function (i) { return i.id && !i.blocked; }).slice(0, 4).map(function (i) {
    return '<div><span>' + ico(CAT[i.id].ic) + '</span><small>' + esc(CAT[i.id].n.split(' (')[0].split(' ').slice(0, 2).join(' ')) + '<br>' + fmtQ(i.q, i.u) + '</small></div>';
  }).join('') + '</div>';
}

function waterCard(p, date) {
  var k = date + '|' + p.id, ml = S.water[k] || 0, goal = waterGoal(p), pc = Math.min(100, ml / (goal * 1000) * 100);
  return '<section class="card water"><div class="wh"><b>Pitný režim</b><span>' + fx(ml / 1000, 1) + ' z ' + fx(goal, 1) + ' l</span></div>' +
    '<div class="bar"><span style="width:' + pc + '%"></span></div>' +
    '<div class="wb"><button data-act="water" data-ml="200">+ 200 ml</button><button data-act="water" data-ml="330">+ 330 ml</button><button data-act="water" data-ml="500">+ 500 ml</button><button data-act="water" data-ml="-200" class="ghost">− 200</button></div></section>';
}
function weighCard(p) {
  var w = p.weights.length ? p.weights[p.weights.length - 1].kg : '';
  return '<section class="card"><b>Piatkové vážanie</b><p class="mut">Váž sa nalačno po ranej toalete.</p><div class="inl"><input id="wkg" type="number" inputmode="decimal" step="0.1" placeholder="kg" value="' + w + '"><button class="btn" data-act="addw">Uložiť váhu</button></div></section>';
}

/* ---------- rozloženie obrazovky podľa vzhľadu ---------- */
function layoutOf() { return ({ ladova: 'table', medena: 'cards', kosik: 'market' })[S.theme] || 'classic'; }
function heroHtml(c) {
  var p = c.p, nxt = c.nxt, ms = c.ms, done = c.done, di = c.di;
  if (!nxt) return '<section class="hero fin"><div class="hl"><small>Dnes</small><div class="hname">Hotovo</div><div class="hmsg">Všetky jedlá sú vybavené. Zajtra pokračujeme.</div></div><div class="ring" style="--p:100"><div><small>' + done + ' z ' + ms.length + '</small><b>✓</b><span>splnené</span></div></div></section>';
  var pct = Math.round(done / ms.length * 100);
  return '<section class="hero"><div class="hl"><small>Nasleduje</small><div class="hname">' + nxt.name + '</div><div class="ht">' + nxt.t + '</div>' +
    '<div class="hmsg">' + until(mins(nxt.t)) + '</div></div>' +
    '<div class="ring" style="--p:' + pct + '"><div><small>' + done + ' z ' + ms.length + '</small><b>' + nxt.t + '</b><span>' + until(mins(nxt.t)) + '</span></div></div>' +
    plateHtml(nxt.items) +
    '<div class="chips">' + (nxt.items.some(function (i) { return i.id === 'napoj'; }) ? '<span>Najprv NÁPOJ</span>' : '') + '<span>×' + fx(mult(p)) + ' ' + esc(p.name) + '</span></div>' +
    '<div class="btns"><button class="btn" data-act="done" data-slot="' + nxt.slot + '" data-d="' + di + '">Zjedené</button><button class="btn alt" data-act="meal" data-slot="' + nxt.slot + '" data-d="' + di + '">Detail</button></div></section>';
}
function dnesClassic(c) {
  return heroHtml(c) + '<div class="list">' + c.ms.map(function (m) { return mealRow(m, c.date, c.p); }).join('') + '</div>' + waterCard(c.p, c.date);
}
/* Ľadová: tabuľka s filtrom ako záložky v zložke, stavom a bodkami postupu */
function tblRow(m, date, p, toggle) {
  var st = S.log[logKey(date, m.slot, p.id)], sw = m.items.some(function (i) { return i.from; }), at = ' data-slot="' + m.slot + '" data-d="' + m.di + '"';
  return '<div class="trow ' + (st || '') + '">' + (toggle ? '<button class="tchk' + (st === 'done' ? ' on' : '') + '" data-act="done"' + at + ' aria-label="Zjedené">' + (st === 'done' ? tab('check') : '') + '</button>' : '<span class="tchk off"></span>') +
    '<span class="tt">' + m.t + '</span><button class="tn" data-act="meal"' + at + '><b>' + m.name + (sw ? '<em class="tag">zámena</em>' : '') + '</b><i>' + esc(summary(m.items)) + '</i></button>' +
    '<span class="ts ' + (st || 'todo') + '">' + (st === 'done' ? 'Zjedené' : st === 'skip' ? 'Preskočené' : 'Čaká') + '</span><button class="tin" data-act="meal"' + at + ' aria-label="Detail">i</button></div>';
}
function tblHead() { return '<div class="thead"><span></span><span>Čas</span><span>Jedlo</span><span>Stav</span><span></span></div>'; }
function dnesTable(c) {
  var f = S.mf || 'all', st = function (m) { return S.log[logKey(c.date, m.slot, c.p.id)]; };
  var todo = c.ms.filter(function (m) { return !st(m); }).length, rows = c.ms.filter(function (m) { return f === 'all' || (f === 'done' ? st(m) : !st(m)); });
  var h = heroHtml(c) + '<section class="tbl"><div class="ftabs">' + [['all', 'Všetky', c.ms.length], ['todo', 'Čaká', todo], ['done', 'Vybavené', c.ms.length - todo]].map(function (t) { return '<button class="ft ' + (f === t[0] ? 'on' : '') + '" data-act="mf" data-f="' + t[0] + '">' + t[1] + ' <em>' + t[2] + '</em></button>'; }).join('') + '</div>' + tblHead() +
    (rows.length ? rows.map(function (m) { return tblRow(m, c.date, c.p, true); }).join('') : '<p class="mut pad">Nič v tomto zozname.</p>') +
    '<div class="pdots">' + c.ms.map(function (m) { return '<i class="' + (st(m) ? 'on' : '') + '"></i>'; }).join('') + '</div></section>';
  return h + waterCard(c.p, c.date);
}
/* Medená: veľké medené karty, dlaždice so súhrnom a biely zoznam so šípkami */
function dnesCards(c) {
  var nxt = c.nxt, p = c.p, k = c.date + '|' + p.id, ml = S.water[k] || 0, goal = waterGoal(p), cnt = window.PEZE_SHOP ? PEZE_SHOP.counts() : { list: 0, low: 0 };
  var h = nxt ? '<section class="ccard"><span class="cico">' + ico(mainIcon(nxt.items)) + '</span><div class="ctx"><small>Nasleduje</small><b>' + nxt.name + '</b><span>' + nxt.t + ' · ' + until(mins(nxt.t)) + '</span><i>' + esc(summary(nxt.items)) + '</i></div><button class="cbtn" data-act="done" data-slot="' + nxt.slot + '" data-d="' + c.di + '" aria-label="Zjedené">' + tab('check') + '</button></section>'
    : '<section class="ccard"><span class="cico">' + tab('check') + '</span><div class="ctx"><small>Dnes</small><b>Hotovo</b><span>Všetky jedlá sú vybavené.</span></div></section>';
  h += '<section class="ccard cw"><span class="cico">' + tab('drop') + '</span><div class="ctx"><small>Pitný režim</small><b>' + fx(ml / 1000, 1) + ' / ' + fx(goal, 1) + ' l</b><div class="bar"><span style="width:' + Math.min(100, ml / (goal * 1000) * 100) + '%"></span></div></div><div class="cpills"><button data-act="water" data-ml="200">+200</button><button data-act="water" data-ml="330">+330</button></div></section>';
  h += '<div class="stats"><button class="stat" data-act="go" data-v="tyzden"><b>' + c.done + '/' + c.ms.length + '</b><span>Zjedené</span></button><button class="stat" data-act="go" data-v="nakup"><b>' + cnt.list + '</b><span>V nákupe</span></button><button class="stat" data-act="go" data-v="nakup"><b>' + cnt.low + '</b><span>Dochádza</span></button><button class="stat" data-act="go" data-v="viac"><b>' + (p.weights.length ? fx(p.weights[p.weights.length - 1].kg, 1) : '–') + '</b><span>Váha kg</span></button></div>';
  return h + '<h3 class="sh2">Dnešné jedlá</h3><div class="list">' + c.ms.map(function (m) { return mealRow(m, c.date, p); }).join('') + '</div>';
}
/* Košík: vyhľadávanie, banner, vodorovný rad kariet jedál a „peňaženka“ pitného režimu */
function dnesMarket(c) {
  var p = c.p, k = c.date + '|' + p.id, ml = S.water[k] || 0, goal = waterGoal(p);
  var h = '<button class="msearch" data-nact="focusq">' + tab('search') + '<span>Hľadať tovar alebo jedlo…</span></button>' + heroHtml(c) +
    '<div class="sechead"><b>Dnešné jedlá</b><button data-act="go" data-v="tyzden">Zobraziť všetko</button></div><div class="hscroll">' +
    c.ms.map(function (m) {
      var st = S.log[logKey(c.date, m.slot, p.id)], at = ' data-slot="' + m.slot + '" data-d="' + m.di + '"';
      return '<div class="mcard ' + (st || '') + '"><span class="mt">' + m.t + '</span><button class="mmain" data-act="meal"' + at + '><span class="mi">' + ico(mainIcon(m.items)) + '</span><b>' + m.name + '</b><i>' + esc(summary(m.items)) + '</i></button><button class="mplus" data-act="done"' + at + ' aria-label="Zjedené">' + (st === 'done' ? tab('check') : '+') + '</button></div>';
    }).join('') + '</div>' +
    '<section class="wallet"><small>Pitný režim</small><b>' + fx(ml / 1000, 1) + ' l</b><span class="mut sm">cieľ ' + fx(goal, 1) + ' l</span><div class="chipgrid"><button data-act="water" data-ml="100">+100</button><button data-act="water" data-ml="200">+200</button><button data-act="water" data-ml="330">+330</button><button data-act="water" data-ml="500">+500</button></div></section>';
  return h;
}

var VIEWS = {
  dnes: function () {
    var p = person(), d = new Date(), date = dkey(d), di = dIdx(d), ms = dayMeals(di, p);
    ms.forEach(function (m) { m.di = di; });
    var now = nowMin(), done = ms.filter(function (m) { return S.log[logKey(date, m.slot, p.id)]; }).length;
    var c = { p: p, date: date, di: di, ms: ms, done: done, nxt: ms.filter(function (m) { return !S.log[logKey(date, m.slot, p.id)] && mins(m.t) >= now - 30; })[0] };
    var L = layoutOf(), h = L === 'table' ? dnesTable(c) : L === 'cards' ? dnesCards(c) : L === 'market' ? dnesMarket(c) : dnesClassic(c);
    if (di === 4) h += weighCard(p);
    if (S.planDemo) h += '<section class="card note"><b>Ukážkový plán</b><p class="mut">Zobrazuje sa vymyslený plán. Váš jedálniček nahráte v Viac → Plán.</p></section>';
    return h;
  },
  tyzden: function () {
    var p = person(), today = dIdx(new Date()), wd = S.wd == null ? today : S.wd, d = new Date();
    var mon = new Date(d); mon.setDate(d.getDate() - today);
    var cur = new Date(mon); cur.setDate(mon.getDate() + wd);
    var ms = dayMeals(wd, p); ms.forEach(function (m) { m.di = wd; });
    var days = DAYS_SHORT.map(function (n, i) { return '<button class="dchip ' + (i === wd ? 'on' : '') + (i === today ? ' td' : '') + '" data-act="wd" data-i="' + i + '"><span>' + n + '</span></button>'; }).join('');
    var h = '<div class="days">' + days + '</div><h2 class="dt">' + DAYS[wd] + ', ' + (wd + 1) + '. deň cyklu</h2>';
    var ln = planFor(p).days[wd].lnote; if (ln) h += '<p class="mut pad">' + esc(ln) + '</p>';
    if (layoutOf() === 'table') h += '<section class="tbl">' + tblHead() + ms.map(function (m) { return tblRow(m, dkey(cur), p, wd === today); }).join('') + '</section>';
    else h += '<div class="list">' + ms.map(function (m) { return mealRow(m, dkey(cur), p); }).join('') + '</div>';
    return h;
  },
  nakup: function () { return window.PEZE_SHOP ? PEZE_SHOP.view() : ''; },
  zoznamy: function () { return window.PEZE_LISTS ? PEZE_LISTS.view() : ''; },
  ludia: function () {
    var h = (layoutOf() === 'table' ? '<div class="thead tp"><span>Osoba</span><span>Porcia</span></div>' : '') + '<div class="list">';
    S.persons.forEach(function (p) {
      var t = target(p), m = mult(p), exn = p.ex.tags.length + p.ex.ings.length;
      h += '<div class="card person"><div class="pr"><span class="avl">' + esc(p.name.charAt(0).toUpperCase()) + '</span><div><b>' + esc(p.name) + (p.base ? ' <em class="tag">referenčná</em>' : '') + '</b><i>porcia ×' + fx(m) + (t ? ' · ~' + Math.round(t.t) + ' kcal/deň' : '') + '</i></div></div>' +
        '<div class="mut sm">' + (exn ? 'Obmedzenia: ' + p.ex.tags.map(function (x) { return TAGS[x]; }).concat(p.ex.ings.map(function (x) { return CAT[x] ? CAT[x].n : x; })).join(', ') : 'Bez obmedzení') + '</div>' +
        '<div class="mut sm">Jedálniček: ' + (ownPlan(p) ? '<b>individuálny</b> (' + esc(S.pplans[p.id].name || 'bez názvu') + ')' : 'referenčný × porcia') + '</div>' +
        '<div class="btns"><button class="btn alt" data-act="editp" data-id="' + p.id + '">Upraviť</button><button class="btn alt" data-gact="plans" data-id="' + p.id + '">Jedálniček</button><button class="btn alt" data-act="setactive" data-id="' + p.id + '">' + (p.id === S.active ? 'Aktívna' : 'Zobraziť plán') + '</button></div></div>';
    });
    return h + '</div><div class="pad"><button class="btn" data-act="addp">Pridať osobu</button></div><p class="mut pad sm">Porcia sa počíta z veku, váhy, výšky, aktivity a cieľa voči referenčnej osobe (tej, pre ktorú je plán napísaný). Hodnotu môžete prepísať ručne. Je to orientačný odhad, nie lekárska rada.</p>';
  },
  viac: function () { return moreView(); }
};

/* ---------- potreby z jedálnička (využíva ich nákupný zoznam) ---------- */
function planNeeds(days, pids, weeks, excl) {
  var persons = S.persons.filter(function (p) { return pids && pids.length ? pids.indexOf(p.id) >= 0 : true; });
  var tot = {}, warn = []; excl = excl || {};
  persons.forEach(function (p) {
    var pl = planFor(p);
    days.forEach(function (di) {
      SLOTS.forEach(function (s) {
        if (excl[p.id + '|' + di + '|' + s[0]]) return;
        var base = (pl.days[di] || {})[s[0]] || [], first = slotArr(di, s[0], p);
        function add(list, k) { list.forEach(function (it) {
          var e = effItem(p, it);
          if (e.blocked) { var w = p.name + ': ' + CAT[e.id].n; if (warn.indexOf(w) < 0) warn.push(w); return; }
          tot[e.id] = (tot[e.id] || 0) + cvt(e.id, e.q, e.u, CAT[e.id].u) * k;
        }); }
        add(first, 1); if ((weeks || 1) > 1) add(base, (weeks || 1) - 1);
      });
    });
  });
  return { tot: tot, warn: warn };
}

/* ---------- viac ---------- */
function moreView() {
  var p = person(), h = '';
  h += '<section class="card"><b>Vzhľad</b><div class="themes">' + Object.keys(THEMES).map(function (k) {
    var t = THEMES[k];
    return '<button class="tcard ' + (S.theme === k ? 'on' : '') + '" data-act="theme" data-t="' + k + '"><span class="sw">' + t.sw.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</span><b>' + t.name + '</b><small>' + t.desc + '</small></button>';
  }).join('') + '</div></section>';

  h += '<section class="card"><b>Čas jedál</b><p class="mut sm">Časy v pláne sú orientačné. Zachovajte pravidelnosť a odstupy.</p><div class="tg">' + SLOTS.map(function (s) {
    return '<label>' + s[1] + '<input type="time" data-bind="time" data-k="' + s[0] + '" value="' + S.times[s[0]] + '"></label>';
  }).join('') + '</div></section>';

  h += '<section class="card"><b>Upozornenia</b><p class="mut sm">Upozornenia v aplikácii fungujú, kým je otvorená. Na iPhone pridajte appku na plochu (Zdieľať → Pridať na plochu). Spoľahlivé upozornenia na pozadí pribudnú so synchronizáciou. Medzitým môžete exportovať pripomienky do kalendára.</p>' +
    '<div class="tg">' + SLOTS.map(function (s) { return '<label class="sw2"><input type="checkbox" data-bind="remon" data-k="' + s[0] + '"' + (S.rem.on[s[0]] ? ' checked' : '') + '><span>' + s[1] + '</span></label>'; }).join('') + '</div>' +
    '<label class="fl">NÁPOJ pripomenúť vopred (min)<input type="number" min="0" max="60" data-bind="lead" value="' + S.rem.lead + '"></label>' +
    '<label class="sw2"><input type="checkbox" data-bind="weigh"' + (S.rem.weigh ? ' checked' : '') + '><span>Piatok: vážanie o <input type="time" data-bind="weighTime" value="' + S.rem.weighTime + '"></span></label>' +
    '<label class="sw2"><input type="checkbox" data-bind="train"' + (S.rem.train ? ' checked' : '') + '><span>Tréning o <input type="time" data-bind="trainTime" value="' + S.rem.trainTime + '"> (hodinu pred ním nejesť)</span></label>' +
    '<label class="sw2"><input type="checkbox" data-bind="trainw"' + (S.train.on ? ' checked' : '') + '><span>Pitný režim: tréning <input type="number" min="0.5" max="4" step="0.5" style="width:70px" data-bind="trainh" value="' + S.train.hours + '"> h denne</span></label>' +
    '<div class="btns"><button class="btn" data-act="perm">Povoliť upozornenia</button><button class="btn alt" data-act="ics">Exportovať do kalendára</button></div><p class="mut sm" id="permst">' + permText() + '</p></section>';

  h += (window.PEZE_CARDS ? PEZE_CARDS.card() : '');
  h += (window.PEZE_SYNC ? PEZE_SYNC.card() : '');
  h += weightSection(p);

  h += '<section class="card"><b>Plán</b><p class="mut sm">Aktuálny: ' + esc(S.plan.name || 'bez názvu') + (S.planDemo ? ' (ukážka)' : '') + '. Súbor s jedálničkom je súkromný a nahráva sa len tu, do vášho zariadenia.</p><div class="btns"><label class="btn alt filebtn">Importovať plán<input type="file" accept="application/json,.json" data-bind="impplan"></label><button class="btn alt" data-act="expplan">Exportovať plán</button></div><button class="lnk" data-act="demoplan">Vrátiť ukážkový plán</button></section>';
  h += '<section class="card"><b>Dáta</b><div class="btns"><button class="btn alt" data-act="expall">Zálohovať všetko</button><label class="btn alt filebtn">Obnoviť zo zálohy<input type="file" accept="application/json,.json" data-bind="impall"></label></div></section>';
  var vi = window.PEZE_VERSION || {}, sa = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
  h += '<section class="card"><b>Verzia aplikácie</b><p><b>' + esc(vi.v || '?') + '</b> · zostavenie ' + esc(vi.build || '?') + (vi.rev ? ' (' + esc(vi.rev) + ')' : '') + '</p><p class="mut sm">' + (sa ? 'Spustené z plochy' : 'Spustené v prehliadači') + ' · ' + esc(location.host || 'lokálne') + '</p><div class="btns"><button class="btn" data-act="verchk">Skontrolovať aktualizáciu</button><button class="btn alt" data-act="verreload">Obnoviť appku</button><button class="btn alt" data-act="touchtest">Test dotyku</button></div><p class="sm" id="verst"></p></section>';
  h += '<section class="card note"><b>Dôležité</b><p class="mut sm">PeZe je pomôcka na organizáciu jedálnička a nenahrádza radu lekára alebo nutričného terapeuta. Náhrady surovín sú návrhy v rámci rovnakej skupiny. Pri alergiách, ochoreniach, tehotenstve a u detí sa riaďte odporúčaniami odborníka.</p></section>';
  return h;
}
function permText() {
  if (!('Notification' in window)) return 'Tento prehliadač nepodporuje upozornenia.';
  return { granted: 'Upozornenia sú povolené.', denied: 'Upozornenia sú zablokované v nastaveniach iPhonu.', 'default': 'Upozornenia zatiaľ nie sú povolené.' }[Notification.permission];
}
function weightSection(p) {
  var w = p.weights, h = '<section class="card"><b>Váha: ' + esc(p.name) + '</b>';
  if (w.length > 1) {
    var min = Math.min.apply(null, w.map(function (x) { return x.kg; })) - 1, max = Math.max.apply(null, w.map(function (x) { return x.kg; })) + 1;
    var pts = w.map(function (x, i) { return (10 + i * 280 / (w.length - 1)) + ',' + (100 - (x.kg - min) / (max - min) * 90); });
    h += '<svg class="chart" viewBox="0 0 300 110"><polyline fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" points="' + pts.join(' ') + '"/>' + pts.map(function (q) { var a = q.split(','); return '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="3.5" fill="var(--accent)"/>'; }).join('') + '</svg>';
    h += '<p class="mut sm">Od štartu: ' + fx(w[w.length - 1].kg - w[0].kg, 1) + ' kg (' + w[0].d + ' → ' + w[w.length - 1].d + ')</p>';
  } else h += '<p class="mut sm">Pridajte aspoň dve váženia a zobrazí sa graf.</p>';
  h += '<div class="inl"><input id="wkg2" type="number" inputmode="decimal" step="0.1" placeholder="kg"><button class="btn" data-act="addw2">Pridať dnes</button></div></section>';
  return h;
}
/* ---------- okná ---------- */
function openSheet(html) {
  var w = $('#sheetwrap'); w.innerHTML = '<div class="shbg" data-act="closesh"></div><div class="sheet" role="dialog">' + html + '</div>'; w.hidden = false; document.body.classList.add('lock');
}
function closeSheet() { var w = $('#sheetwrap'); w.hidden = true; w.innerHTML = ''; document.body.classList.remove('lock'); }
function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 4500); }

function openMeal(di, slot) {
  var p = person(), items = mealItems(di, slot, p), name = SLOTS.filter(function (s) { return s[0] === slot; })[0][1];
  var date = dkey(new Date()), st = S.log[logKey(date, slot, p.id)], today = dIdx(new Date()) === di;
  var h = '<div class="shh"><div><small>' + DAYS[di] + ' · ' + S.times[slot] + '</small><h2>' + name + '</h2></div><button class="x" data-act="closesh" aria-label="Zavrieť">×</button></div>';
  h += '<div class="items">' + items.map(function (it, i) {
    var src = slotArr(di, slot, p)[i];
    if (it.blocked) return '<div class="it blk">' + ico(CAT[it.id].ic) + '<span>' + itemLine(it) + '</span></div>';
    return '<button class="it" data-act="sub" data-id="' + src.i + '">' + ico(CAT[it.id].ic) + '<span>' + itemLine(it) + (it.from ? '<em class="tag">namiesto: ' + esc(CAT[it.from].n) + '</em>' : '') + (it.note ? '<i>' + esc(it.note) + '</i>' : '') + '</span>' + (CAT[src.i].g !== 'O' ? '<span class="sw">' + tab('swap') + '</span>' : '') + '</button>';
  }).join('') + '</div>';
  var ln = slot === 'l' && planFor(p).days[di].lnote; if (ln) h += '<p class="mut sm pad0">' + esc(ln) + '</p>';
  h += '<p class="mut sm pad0">Gramáž mäsa a rýb je v surovom stave. ' + (ownPlan(p) ? 'Individuálny jedálniček osoby ' + esc(p.name) + ' (porcia ×1).' : 'Porcia ×' + fx(mult(p)) + ' (' + esc(p.name) + ').') + ' Ťuknutím na surovinu vyberiete náhradu.</p>';
  if (today) h += '<div class="btns"><button class="btn" data-act="done" data-slot="' + slot + '" data-d="' + di + '">' + (st === 'done' ? 'Zrušiť zjedené' : 'Zjedené') + '</button><button class="btn alt" data-act="skip" data-slot="' + slot + '" data-d="' + di + '">' + (st === 'skip' ? 'Zrušiť preskočenie' : 'Preskočiť') + '</button></div>';
  if (S.planOv && S.planOv[ovKey(di, slot, p)]) h += '<p class="mut sm pad0"><em class="tag">jednorazová zmena</em> platí len ' + dateOfDi(di).split('-').reverse().map(Number).slice(0, 2).join('. ') + '. Ďalší týždeň sa vráti pôvodné jedlo.</p>';
  h += '<button class="lnk pad0" data-act="pedit" data-slot="' + slot + '" data-d="' + di + '">Upraviť jedlo</button>';
  openSheet(h);
}
function openSub(id) {
  var p = person(), c = CAT[id], cand = candidates(p, id), cur = p.subs[id] || (excluded(p, id) && cand[0]) || id;
  var health = p.reason === 'health' && p.ex.tags.concat(p.ex.ings).length;
  var h = '<div class="shh"><div><small>Náhrada v skupine ' + GROUPS[c.g].toLowerCase() + '</small><h2>' + esc(c.n) + '</h2></div><button class="x" data-act="closesh">×</button></div>';
  h += '<div class="items"><button class="it ' + (cur === id ? 'sel' : '') + '" data-act="pickSub" data-id="' + id + '" data-to="">' + ico(c.ic) + '<span>' + esc(c.n) + ' <i>pôvodná surovina</i>' + (excluded(p, id) ? '<em class="tag">nevhodná pre ' + esc(p.name) + '</em>' : '') + '</span></button>' +
    cand.map(function (k) { return '<button class="it ' + (cur === k ? 'sel' : '') + '" data-act="pickSub" data-id="' + id + '" data-to="' + k + '">' + ico(CAT[k].ic) + '<span>' + esc(CAT[k].n) + (CAT[k].k === c.k ? ' <i>podobná</i>' : '') + '</span></button>'; }).join('') + '</div>';
  if (health) h += '<p class="warnbox pad0 sm">Pri zdravotných obmedzeniach je náhrada len pomôcka. Poraďte sa s lekárom alebo nutričným terapeutom.</p>';
  h += '<p class="mut sm pad0">Zámena platí pre ' + esc(p.name) + ' vo všetkých jedlách s touto surovinou. Množstvo sa prepočíta, skontrolujte gramáž podľa plánu.</p>';
  openSheet(h);
}
function personForm(p) {
  var isNew = !S.persons.some(function (x) { return x.id === p.id; });
  var tags = Object.keys(TAGS).map(function (k) { return '<label class="sw2"><input type="checkbox" name="pt" value="' + k + '"' + (p.ex.tags.indexOf(k) >= 0 ? ' checked' : '') + '><span>' + TAGS[k] + '</span></label>'; }).join('');
  var ings = ['P', 'S', 'Z'].map(function (g) {
    return '<div class="gr"><b>' + GROUPS[g] + '</b>' + CAT_ORDER.filter(function (k) { return CAT[k].g === g; }).map(function (k) { return '<label class="sw2"><input type="checkbox" name="pi" value="' + k + '"' + (p.ex.ings.indexOf(k) >= 0 ? ' checked' : '') + '><span>' + esc(CAT[k].n) + '</span></label>'; }).join('') + '</div>';
  }).join('');
  var h = '<div class="shh"><div><small>' + (isNew ? 'Nová osoba' : 'Úprava') + '</small><h2>' + esc(p.name || 'Osoba') + '</h2></div><button class="x" data-act="closesh">×</button></div><form id="pf" class="pf" data-id="' + p.id + '" data-new="' + (isNew ? 1 : 0) + '">' +
    '<label class="fl">Meno<input id="pf-name" value="' + esc(p.name) + '"></label>' +
    '<label class="fl">Prihlasovacie meno (voliteľné, po prihlásení sa zobrazí táto osoba)<input id="pf-user" value="' + esc(p.user || '') + '" autocapitalize="none" autocomplete="off"></label>' +
    '<div class="two"><label class="fl">Vek<input id="pf-age" type="number" inputmode="numeric" value="' + p.age + '"></label><label class="fl">Pohlavie<select id="pf-sex"><option value="m"' + (p.sex === 'm' ? ' selected' : '') + '>muž</option><option value="f"' + (p.sex === 'f' ? ' selected' : '') + '>žena</option></select></label></div>' +
    '<div class="two"><label class="fl">Výška (cm)<input id="pf-h" type="number" inputmode="numeric" value="' + p.height + '"></label><label class="fl">Váha (kg)<input id="pf-w" type="number" step="0.1" inputmode="decimal" value="' + p.weight + '"></label></div>' +
    '<label class="fl">Aktivita<select id="pf-act">' + ACT.map(function (a) { return '<option value="' + a[0] + '"' + (String(p.act) === a[0] ? ' selected' : '') + '>' + a[1] + '</option>'; }).join('') + '</select></label>' +
    '<div class="two"><label class="fl">Cieľ<select id="pf-goal"><option value="lose"' + (p.goal === 'lose' ? ' selected' : '') + '>Zníženie hmotnosti</option><option value="keep"' + (p.goal === 'keep' ? ' selected' : '') + '>Udržiavanie</option><option value="gain"' + (p.goal === 'gain' ? ' selected' : '') + '>Naberanie</option></select></label>' +
    '<label class="fl">Tempo (% hmotn./týždeň)<select id="pf-rate">' + ['0.25', '0.5', '0.75', '1'].map(function (r) { return '<option value="' + r + '"' + (String(p.rate) === r ? ' selected' : '') + '>' + fx(r) + ' %</option>'; }).join('') + '</select></label></div>' +
    '<label class="sw2"><input type="checkbox" id="pf-special"' + (p.special ? ' checked' : '') + '><span>Tehotenstvo, dojčenie alebo ochorenie (bez výpočtu, poraďte sa s lekárom)</span></label>' +
    '<label class="fl">Porcia ručne (×, prázdne = automaticky)<input id="pf-mult" type="number" step="0.05" min="0.3" max="2.5" value="' + p.mult + '"></label>' +
    '<label class="sw2"><input type="checkbox" id="pf-base"' + (p.base ? ' checked' : '') + '><span>Referenčná osoba (pre ňu je plán napísaný, porcia ×1)</span></label>' +
    '<b>Nechce alebo nesmie jesť</b><label class="fl">Dôvod<select id="pf-reason"><option value="pref"' + (p.reason !== 'health' ? ' selected' : '') + '>Preferencia</option><option value="health"' + (p.reason === 'health' ? ' selected' : '') + '>Zdravotný (alergia, diéta)</option></select></label>' +
    '<div class="tg">' + tags + '</div><details><summary>Konkrétne suroviny</summary>' + ings + '</details>' +
    '<p class="mut sm">Vek do 18 rokov, tehotenstvo a ochorenia: porcia sa nepočíta, nastavte ju ručne po porade s lekárom.</p>' +
    '<div class="btns"><button type="submit" class="btn">Uložiť</button>' + (!isNew && S.persons.length > 1 ? '<button type="button" class="btn alt" data-act="delp" data-id="' + p.id + '">Odstrániť</button>' : '') + '</div></form>';
  openSheet(h);
}
function savePerson(f) {
  var id = f.getAttribute('data-id'), isNew = f.getAttribute('data-new') === '1';
  var p = isNew ? newPerson('', false) : person(id); if (isNew) p.id = id;
  var g = function (s) { return $(s, f).value; };
  p.name = g('#pf-name').trim() || 'Osoba'; p.user = g('#pf-user').trim().toLowerCase(); p.age = g('#pf-age'); p.sex = g('#pf-sex'); p.height = g('#pf-h'); p.weight = g('#pf-w');
  p.act = g('#pf-act'); p.goal = g('#pf-goal'); p.rate = g('#pf-rate'); p.special = $('#pf-special', f).checked; p.mult = g('#pf-mult'); p.reason = g('#pf-reason');
  p.ex.tags = [].slice.call(f.querySelectorAll('input[name=pt]:checked')).map(function (i) { return i.value; });
  p.ex.ings = [].slice.call(f.querySelectorAll('input[name=pi]:checked')).map(function (i) { return i.value; });
  if (isNew) S.persons.push(p);
  if ($('#pf-base', f).checked) S.persons.forEach(function (x) { x.base = x.id === p.id; });
  else if (p.base) p.base = false;
  if (!S.persons.some(function (x) { return x.base; })) S.persons[0].base = true;
  closeSheet(); render(); toast('Uložené');
}

function openPlanEdit(di, slot) {
  var arr = slotArr(di, slot, person()), hasOv = !!(S.planOv && S.planOv[ovKey(di, slot, person())]), dd = dateOfDi(di).split('-').reverse().map(Number).slice(0, 2).join('. ') + '.', nm = SLOTS.filter(function (s) { return s[0] === slot; })[0][1];
  var opts = CAT_ORDER.map(function (k) { return '<option value="' + k + '">' + esc(CAT[k].n) + ' (' + CAT[k].u + ')</option>'; }).join('');
  var h = '<div class="shh"><div><small>' + DAYS[di] + ' · úprava plánu</small><h2>' + nm + '</h2></div><button class="x" data-act="closesh" aria-label="Zavrieť">×</button></div><form id="pef" class="pf" data-d="' + di + '" data-slot="' + slot + '">';
  h += arr.map(function (it, i) {
    return '<div class="pe-row"><span class="pe-n">' + ico(CAT[it.i].ic) + esc(CAT[it.i].n) + '</span><input type="number" step="any" min="0" name="q' + i + '" value="' + it.q + '" aria-label="Množstvo"><span class="mut sm">' + (it.u || CAT[it.i].u) + '</span><label class="sw2"><input type="checkbox" name="d' + i + '"><span>zmazať</span></label></div>';
  }).join('') || '<p class="mut sm">Jedlo je prázdne.</p>';
  h += '<b>Pridať surovinu</b><div class="inl"><select name="addi"><option value="">– vyberte –</option>' + opts + '</select><input type="number" step="any" min="0" name="addq" placeholder="množstvo" style="max-width:110px"></div>' +
    '<b>Kde sa zmena uloží</b><label class="sw2"><input type="radio" name="scope" value="once" checked><span>Len jednorazovo: ' + DAYS[di].toLowerCase() + ' ' + dd + ' Ďalší týždeň sa vráti pôvodné jedlo.</span></label>' +
    '<label class="sw2"><input type="radio" name="scope" value="plan"><span>Pre celý jedálniček: každý ' + DAYS[di].toLowerCase() + ' (' + (ownPlan(person()) ? 'jedálniček osoby ' + esc(person().name) : 'referenčný plán') + ')</span></label>' +
    '<p class="mut sm">Zálohu celého plánu urobíte vo Viac → Plán.</p><button type="submit" class="btn">Uložiť</button>' + (hasOv ? '<button type="button" class="btn alt" data-act="peundo" data-d="' + di + '" data-slot="' + slot + '">Zrušiť jednorazovú zmenu</button>' : '') + '</form>';
  openSheet(h);
}
function savePlanEdit() {
  var f = $('#pef'); if (!f) return;
  var di = +f.getAttribute('data-d'), slot = f.getAttribute('data-slot'), pl = planFor(person()), arr = slotArr(di, slot, person()), out = [];
  arr.forEach(function (it, i) {
    if (f.elements['d' + i].checked) return;
    var q = parseFloat(f.elements['q' + i].value), n = clone(it); if (q >= 0) n.q = q; out.push(n);
  });
  var ai = f.elements.addi.value, aq = parseFloat(f.elements.addq.value);
  if (ai && aq > 0) out.push({ i: ai, q: aq });
  var scope = (f.elements.scope && f.elements.scope.value) || 'plan', k = ovKey(di, slot, person());
  if (scope === 'once') { S.planOv = S.planOv || {}; S.planOv[k] = out; pruneOv(); closeSheet(); render(); toast('Zmena platí len ' + dateOfDi(di).split('-').reverse().map(Number).slice(0, 2).join('. ') + '.'); return; }
  pl.days[di][slot] = out; if (pl === S.plan) S.planDemo = false; if (S.planOv) delete S.planOv[k];
  closeSheet(); render(); toast('Jedlo upravené v celom jedálničku');
}
function openPersonMenu() {
  var h = '<div class="shh"><div><small>Osoba</small><h2>Zobraziť plán pre</h2></div><button class="x" data-act="closesh" aria-label="Zavrieť">×</button></div><div class="items">';
  S.persons.forEach(function (p) {
    h += '<div class="it2"><button class="it ' + (p.id === S.active ? 'sel' : '') + '" data-act="setactive2" data-id="' + p.id + '"><span class="avl">' + esc((p.name || '?').charAt(0).toUpperCase()) + '</span><span>' + esc(p.name) + (p.base ? ' <em class="tag">referenčná</em>' : '') + '<i>porcia ×' + fx(mult(p)) + '</i></span><span>' + (p.id === S.active ? '✓' : '') + '</span></button><button class="x" data-act="ren" data-id="' + p.id + '" aria-label="Premenovať">✎</button></div>';
  });
  h += '</div><div class="btns pad0"><button class="btn alt" data-act="go" data-v="ludia">Spravovať ľudí</button></div>';
  openSheet(h);
}
function openRename(id) {
  var p = person(id);
  openSheet('<div class="shh"><div><small>Premenovať</small><h2>' + esc(p.name) + '</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf"><label class="fl">Meno<input id="rn-name" value="' + esc(p.name) + '" autocomplete="off"></label><button class="btn" data-act="rensave" data-id="' + id + '">Uložiť</button></div>');
}

/* ---------- akcie ---------- */
function setLog(di, slot, v) {
  var p = person(), k = logKey(dkey(new Date()), slot, p.id);
  if (S.log[k] === v) delete S.log[k]; else S.log[k] = v;
}
function addWeight(kg) {
  var p = person(), v = parseFloat(String(kg).replace(',', '.')); if (!v || v < 20 || v > 400) return toast('Zadajte váhu v kg.');
  var d = dkey(new Date()); p.weights = p.weights.filter(function (x) { return x.d !== d; }); p.weights.push({ d: d, kg: v }); p.weights.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  p.weight = String(v); render(); toast('Váha uložená');
}
function download(name, text, type) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function readFile(inp, cb) {
  var f = inp.files[0]; if (!f) return; var r = new FileReader();
  r.onload = function () { try { cb(JSON.parse(r.result)); } catch (e) { toast('Súbor sa nepodarilo prečítať.'); } inp.value = ''; }; r.readAsText(f);
}
function importPlan(o, pid) {
  if (!o || !Array.isArray(o.days) || o.days.length !== 7) return toast('Plán musí obsahovať 7 dní.');
  var unk = {};
  o.days.forEach(function (d) { SLOTS.forEach(function (s) { (d[s[0]] || []).forEach(function (it) { if (!CAT[it.i]) unk[it.i] = 1; }); }); });
  if (Object.keys(unk).length) return toast('Neznáme suroviny: ' + Object.keys(unk).join(', '));
  if (pid) { S.pplans[pid] = o; render(); toast('Jedálniček nahraný: ' + (o.name || '')); return; }
  S.plan = o; S.planDemo = false; render(); toast('Plán nahraný: ' + (o.name || ''));
}
function icsText() { OV_OFF = true; try { return icsText0(); } finally { OV_OFF = false; } }
function icsText0() {
  var d = new Date(), off = (8 - (d.getDay() || 7)) % 7 || 7, ref = new Date(d.getFullYear(), d.getMonth(), d.getDate() + off);
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PeZe//SK', 'CALSCALE:GREGORIAN'], p = person();
  function stamp(dt, m) { return dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate()) + 'T' + pad(Math.floor(m / 60)) + pad(m % 60) + '00'; }
  for (var di = 0; di < 7; di++) {
    var day = new Date(ref); day.setDate(ref.getDate() + di);
    dayMeals(di, p).forEach(function (m) {
      if (!S.rem.on[m.slot]) return;
      var t = mins(m.t);
      L.push('BEGIN:VEVENT', 'UID:peze-' + di + '-' + m.slot + '@peze', 'DTSTAMP:' + stamp(new Date(), 0), 'DTSTART:' + stamp(day, t), 'DTEND:' + stamp(day, t + 20), 'RRULE:FREQ=WEEKLY', 'SUMMARY:' + m.name + ' – ' + summary(m.items), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + m.name, 'TRIGGER:-PT' + (m.items.some(function (i) { return i.id === 'napoj'; }) ? (+S.rem.lead || 0) : 0) + 'M', 'END:VALARM', 'END:VEVENT');
    });
  }
  if (S.rem.weigh) { var fr = new Date(ref); fr.setDate(ref.getDate() + 4); L.push('BEGIN:VEVENT', 'UID:peze-weigh@peze', 'DTSTAMP:' + stamp(new Date(), 0), 'DTSTART:' + stamp(fr, mins(S.rem.weighTime)), 'DTEND:' + stamp(fr, mins(S.rem.weighTime) + 15), 'RRULE:FREQ=WEEKLY', 'SUMMARY:Vážanie (nalačno)', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Vážanie', 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT'); }
  L.push('END:VCALENDAR'); return L.join('\r\n');
}

/* ---------- upozornenia ---------- */
function todayEvents() {
  var d = new Date(), di = dIdx(d), ev = [], p = person();
  dayMeals(di, p).forEach(function (m) {
    if (!S.rem.on[m.slot]) return;
    var t = mins(m.t), hasD = m.items.some(function (i) { return i.id === 'napoj'; });
    if (hasD && +S.rem.lead > 0) ev.push({ id: 'drink-' + m.slot, t: t - S.rem.lead, title: 'NÁPOJ pred jedlom', body: m.name + ' o ' + m.t + '. Najprv vypite NÁPOJ.' });
    ev.push({ id: 'meal-' + m.slot, t: t, title: m.name + ' · ' + m.t, body: summary(m.items) });
  });
  if (di === 4 && S.rem.weigh) ev.push({ id: 'weigh', t: mins(S.rem.weighTime), title: 'Vážanie', body: 'Zváž sa nalačno po ranej toalete.' });
  if (S.rem.train) { var tt = mins(S.rem.trainTime); ev.push({ id: 'train', t: tt, title: 'Tréning', body: 'Hodinu pred tréningom nejedzte.' }); ev.push({ id: 'trainpre', t: tt - 60, title: 'Posledné jedlo pred tréningom', body: 'Za hodinu je tréning, už nejedzte.' }); }
  return ev;
}
function fire(ev) {
  toast(ev.title + ': ' + ev.body);
  if ('Notification' in window && Notification.permission === 'granted') {
    try { navigator.serviceWorker.ready.then(function (r) { r.showNotification(ev.title, { body: ev.body, icon: 'icons/icon-192.png', tag: ev.id }); }); } catch (e) { try { new Notification(ev.title, { body: ev.body }); } catch (x) {} }
  }
}
function tick() {
  var date = dkey(new Date()), n = nowMin(), ch = false;
  todayEvents().forEach(function (e) {
    var k = date + '|' + e.id;
    if (n >= e.t && n < e.t + 3 && !S.fired[k]) { S.fired[k] = 1; fire(e); ch = true; }
  });
  Object.keys(S.fired).forEach(function (k) { if (k.slice(0, 10) !== date) { delete S.fired[k]; ch = true; } });
  if (ch) save();
  if (S.view === 'dnes' && $('#sheetwrap').hidden && !/INPUT|SELECT/.test(document.activeElement.tagName)) render();
}

function hhmm(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
/* týždenný rozpis pre push zo servera (rovnaká logika ako lokálne upozornenia) */
function reminderRules() {
  var p = person(), rules = [];
  for (var di = 0; di < 7; di++) {
    dayMeals(di, p).forEach(function (m) {
      if (!S.rem.on[m.slot]) return;
      var t = mins(m.t), hasD = m.items.some(function (i) { return i.id === 'napoj'; });
      if (hasD && +S.rem.lead > 0 && t - S.rem.lead >= 0) rules.push({ id: 'drink-' + m.slot + '-' + di, dow: di, t: hhmm(t - S.rem.lead), title: 'NÁPOJ pred jedlom', body: m.name + ' o ' + m.t + '. Najprv vypite NÁPOJ.' });
      rules.push({ id: 'meal-' + m.slot + '-' + di, dow: di, t: hhmm(t), title: m.name + ' · ' + m.t, body: summary(m.items) });
    });
    if (S.rem.train) {
      var tt = mins(S.rem.trainTime);
      rules.push({ id: 'train-' + di, dow: di, t: hhmm(tt), title: 'Tréning', body: 'Hodinu pred tréningom nejedzte.' });
      if (tt >= 60) rules.push({ id: 'trainpre-' + di, dow: di, t: hhmm(tt - 60), title: 'Posledné jedlo pred tréningom', body: 'Za hodinu je tréning, už nejedzte.' });
    }
  }
  if (S.rem.weigh) rules.push({ id: 'weigh', dow: 4, t: S.rem.weighTime, title: 'Vážanie', body: 'Zváž sa nalačno po ranej toalete.' });
  return rules;
}
window.PEZE = { get S() { return S; }, render: render, toast: toast, rules: reminderRules,
  u: { esc: esc, fx: fx, ico: ico, tab: tab, uid: uid, dkey: dkey, dIdx: dIdx, openSheet: openSheet, closeSheet: closeSheet, fmtQ: fmtQ, toast: toast, planNeeds: planNeeds, person: person, mult: mult, clone: clone, planFor: planFor, ownPlan: ownPlan, target: target, excluded: excluded, candidates: candidates, download: download, importPlan: importPlan, render: render },
  linkUser: function (u) { u = String(u || '').toLowerCase(); var p = S.persons.filter(function (x) { return x.user && x.user === u; })[0]; if (p && S.active !== p.id) { S.active = p.id; render(); } }, resnap: resnap, onSave: function () { if (window.PEZE_SYNC) window.PEZE_SYNC.onSave(); } };

/* ---------- udalosti ---------- */
document.addEventListener('click', function (e) {
  var ab = e.target.closest('.acc > b'); if (ab) { S.accopen = S.accopen || {}; S.accopen[ab.textContent] = !S.accopen[ab.textContent]; render(); return; }
  var el = e.target.closest('[data-act]'); if (!el) return;
  var a = el.getAttribute('data-act'), D = el.dataset, p = person();
  if (a === 'go') { closeSheet(); S.view = D.v; render(); var sc = $('#scroll'); if (sc) sc.scrollTop = 0; }
  else if (a === 'verchk') {
    var vs = $('#verst'), cur = window.PEZE_VERSION || {};
    if (vs) vs.textContent = 'Kontrolujem…';
    fetch('version.js?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (t) {
      var v = (t.match(/v:\s*'([^']+)'/) || [])[1], b = (t.match(/build:\s*'([^']+)'/) || [])[1];
      if (vs) vs.textContent = (v === cur.v && b === cur.build) ? 'Používate najnovšiu verziu (' + v + ').' : 'Na serveri je novšia verzia ' + v + ' (' + b + '). Ťuknite na Obnoviť appku.';
    }).catch(function () { if (vs) vs.textContent = 'Kontrola sa nepodarila. Skontrolujte pripojenie.'; });
  }
  else if (a === 'verreload') {
    var done = function () { location.reload(); };
    Promise.resolve(window.caches ? caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n); })); }) : 0)
      .then(function () { return navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }) : 0; })
      .then(done, done);
  }
  else if (a === 'mf') { S.mf = D.f; render(); }
  else if (a === 'pedit') openPlanEdit(+D.d, D.slot);
  else if (a === 'peundo') { if (S.planOv) delete S.planOv[ovKey(+D.d, D.slot, person())]; closeSheet(); render(); toast('Jednorazová zmena zrušená'); }
  else if (a === 'pesave') savePlanEdit();
  else if (a === 'pmenu') openPersonMenu();
  else if (a === 'setactive2') { S.active = D.id; closeSheet(); render(); toast('Zobrazené: ' + person().name); }
  else if (a === 'ren') openRename(D.id);
  else if (a === 'rensave') { var rp = person(D.id), nn = ($('#rn-name') || {}).value || ''; if (nn.trim()) rp.name = nn.trim(); closeSheet(); render(); toast('Meno uložené'); }
  else if (a === 'meal') openMeal(+D.d, D.slot);
  else if (a === 'done') { setLog(+D.d, D.slot, 'done'); closeSheet(); render(); }
  else if (a === 'skip') { setLog(+D.d, D.slot, 'skip'); closeSheet(); render(); }
  else if (a === 'closesh') closeSheet();
  else if (a === 'sub') openSub(D.id);
  else if (a === 'pickSub') { if (D.to) p.subs[D.id] = D.to; else delete p.subs[D.id]; closeSheet(); render(); }
  else if (a === 'wd') { S.wd = +D.i; render(); }
  else if (a === 'water') { var k = dkey(new Date()) + '|' + p.id; S.water[k] = Math.max(0, (S.water[k] || 0) + +D.ml); render(); }
  else if (a === 'addw') addWeight($('#wkg').value);
  else if (a === 'addw2') addWeight($('#wkg2').value);
  else if (a === 'theme') { S.theme = D.t; render(); }
  else if (a === 'editp') personForm(person(D.id));
  else if (a === 'addp') personForm(newPerson('', false));
  else if (a === 'setactive') { S.active = D.id; S.view = 'dnes'; render(); }
  else if (a === 'delp') { delete S.pplans[D.id]; S.persons = S.persons.filter(function (x) { return x.id !== D.id; }); if (!S.persons.some(function (x) { return x.base; })) S.persons[0].base = true; S.active = S.persons[0].id; closeSheet(); render(); }
  else if (a === 'addpan') { var q = parseFloat($('#panq').value); if (q > 0) { var id = $('#pansel').value; S.pantry[id] = (S.pantry[id] || 0) + q; render(); } }
  else if (a === 'delpan') { delete S.pantry[D.id]; render(); }
  else if (a === 'perm') { if (!('Notification' in window)) return toast('Upozornenia nie sú podporované.'); Notification.requestPermission().then(function () { var t = $('#permst'); if (t) t.textContent = permText(); }); }
  else if (a === 'ics') download('peze-pripomienky.ics', icsText(), 'text/calendar');
  else if (a === 'touchtest') touchTest();
  else if (a === 'expplan') download('plan.json', JSON.stringify(S.plan, null, 1));
  else if (a === 'demoplan') { S.plan = clone(DEMO_PLAN); S.planDemo = true; render(); }
  else if (a === 'expall') download('peze-zaloha.json', JSON.stringify(S));
});
document.addEventListener('submit', function (e) { if (e.target.id === 'pf') { e.preventDefault(); savePerson(e.target); } else if (e.target.id === 'pef') { e.preventDefault(); savePlanEdit(); } });
document.addEventListener('change', function (e) {
  var el = e.target, b = el.getAttribute('data-bind'); if (!b) return;
  if (b === 'time') S.times[el.dataset.k] = el.value || DEFAULT_TIMES[el.dataset.k];
  else if (b === 'remon') S.rem.on[el.dataset.k] = el.checked ? 1 : 0;
  else if (b === 'lead') S.rem.lead = Math.max(0, +el.value || 0);
  else if (b === 'weigh') S.rem.weigh = el.checked ? 1 : 0;
  else if (b === 'weighTime') S.rem.weighTime = el.value || '07:30';
  else if (b === 'train') S.rem.train = el.checked ? 1 : 0;
  else if (b === 'trainTime') S.rem.trainTime = el.value || '17:00';
  else if (b === 'trainw') S.train.on = el.checked ? 1 : 0;
  else if (b === 'trainh') S.train.hours = +el.value || 1;
  else if (b === 'impplan') return readFile(el, importPlan);
  else if (b === 'imppp') { var ppid = el.getAttribute('data-id'); return readFile(el, function (o) { importPlan(o, ppid); if (window.PEZE_GEN) PEZE_GEN.plans(ppid); }); }
  else if (b === 'impall') return readFile(el, function (o) { if (o && o.persons && o.plan) { S = o; render(); toast('Záloha obnovená'); } else toast('Neplatná záloha.'); });
  save();
});

/* výška aplikácie = skutočne viditeľná plocha; stránku nikdy nenecháme posunúť (inak sa dotyk a obraz rozídu) */
function fitViewport() {
  var vv = window.visualViewport, h = Math.round((vv && vv.height) || window.innerHeight);
  if (h > 200) document.documentElement.style.setProperty('--appH', h + 'px');
  var nv = document.getElementById('tabs'); if (nv && nv.offsetHeight) document.documentElement.style.setProperty('--navh', (nv.offsetHeight + parseFloat(getComputedStyle(nv).marginBottom || 0)) + 'px');
  if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  var de = document.documentElement, b = document.body; if (de.scrollTop) de.scrollTop = 0; if (b.scrollTop) b.scrollTop = 0;
}
['resize', 'scroll', 'orientationchange', 'pageshow', 'focusout'].forEach(function (ev) { window.addEventListener(ev, function () { setTimeout(fitViewport, ev === 'focusout' ? 250 : 0); }); });
if (window.visualViewport) { visualViewport.addEventListener('resize', fitViewport); visualViewport.addEventListener('scroll', fitViewport); }
document.addEventListener('visibilitychange', function () { if (!document.hidden) fitViewport(); });
/* pri písaní schováme spodnú lištu a tlačidlá, aby pole a výsledky neboli pod klávesnicou */
(function () {
  var t = null, ed = function (e) { return e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !/^(checkbox|radio|file|button|submit|range)$/.test(e.target.type || ''); };
  document.addEventListener('focusin', function (e) { if (ed(e)) { clearTimeout(t); document.documentElement.classList.add('typing'); } });
  document.addEventListener('focusout', function (e) { if (ed(e)) { clearTimeout(t); t = setTimeout(function () { if (!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) document.documentElement.classList.remove('typing'); }, 200); } });
})();
fitViewport();

/* test dotyku (Viac → Test dotyku): červený kruh sa má zobraziť presne pod prstom */
function touchTest() {
  var w = document.createElement('div'); w.className = 'tt';
  var pr = document.createElement('div'); pr.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:env(safe-area-inset-bottom)'; w.appendChild(pr);
  var sat = document.createElement('div'); sat.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:env(safe-area-inset-top)'; w.appendChild(sat);
  w.insertAdjacentHTML('beforeend', '<div class="inf"></div><div class="dot" hidden></div><button class="cl">Zavrieť test</button>');
  document.body.appendChild(w);
  var inf = w.querySelector('.inf'), dot = w.querySelector('.dot'), vv = window.visualViewport;
  function base() { return 'okno ' + innerWidth + '×' + innerHeight + ' · viditeľné ' + Math.round(vv ? vv.width : 0) + '×' + Math.round(vv ? vv.height : 0) + ' · obrazovka ' + screen.width + '×' + screen.height + '\nposun okna ' + Math.round(scrollY) + ' · vv offset ' + Math.round(vv ? vv.offsetTop : 0) + '/' + Math.round(vv ? vv.pageTop : 0) + ' · okraj hore ' + sat.offsetHeight + ' dole ' + pr.offsetHeight + ' · standalone ' + (navigator.standalone ? 'áno' : 'nie') + '\n'; }
  inf.textContent = base() + 'Ťuknite kamkoľvek. Kruh sa má zjaviť pod prstom.';
  function mv(e) { var t = (e.touches && e.touches[0]) || e; dot.hidden = false; dot.style.left = t.clientX + 'px'; dot.style.top = t.clientY + 'px'; inf.textContent = base() + 'dotyk clientY ' + Math.round(t.clientY) + ' · pageY ' + Math.round(t.pageY) + ' · screenY ' + Math.round(t.screenY); }
  w.addEventListener('touchstart', mv, { passive: true }); w.addEventListener('touchmove', mv, { passive: true }); w.addEventListener('mousedown', mv);
  w.querySelector('.cl').addEventListener('click', function (e) { e.stopPropagation(); w.remove(); });
}

['gesturestart', 'gesturechange', 'gestureend'].forEach(function (g) { document.addEventListener(g, function (e) { e.preventDefault(); }, { passive: false }); });
document.addEventListener('touchmove', function (e) { if (e.scale && e.scale !== 1) e.preventDefault(); }, { passive: false });
render();
if (window.PEZE_SHOP) window.PEZE_SHOP.init();
if (window.PEZE_SYNC) window.PEZE_SYNC.init();
tick(); setInterval(tick, 20000);
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
})();

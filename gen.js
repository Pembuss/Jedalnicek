/* PeZe – jedálničky osôb: individuálny alebo referenčný, ručná úprava, import/export a generátor
   individuálneho jedálnička podľa verejných odporúčaní (WHO, EFSA, odborné spoločnosti).
   Nie je to lekárska rada. */
(function () {
'use strict';
var P = function () { return window.PEZE; };
var S = function () { return P().S; };
var U = function () { return P().u; };
var esc = function (s) { return U().esc(s); };
var fx = function (n, d) { return U().fx(n, d); };
function $(s) { return document.querySelector(s); }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

/* energia kcal, bielkoviny, sacharidy, tuky, vláknina na 100 g (orientačné hodnoty z bežných potravinových tabuliek) */
var NUT = {
  olivovy_olej: [884, 0, 0, 100, 0], kuracie_prsia: [120, 22.5, 0, 2.6, 0], morcacie_prsia: [114, 24, 0, 1.5, 0], libove_maso: [150, 21, 0, 7, 0],
  kuracia_sunka: [100, 17, 2, 2.5, 0], kuracia_pecen: [119, 17, 1, 4.8, 0], tuniak: [116, 26, 0, 1, 0], treska: [82, 18, 0, 0.7, 0], pangasius: [90, 15, 0, 3, 0],
  losos: [208, 20, 0, 13, 0], sardinky: [160, 17, 2, 9, 0], vajce: [143, 12.6, 0.7, 9.5, 0], tofu: [76, 8, 1.9, 4.8, 0.3], socovica: [116, 9, 20, 0.4, 7.9],
  fazula: [127, 8.7, 22.8, 0.5, 6.4], cizrna: [164, 8.9, 27, 2.6, 7.6], tvaroh: [72, 12, 3.5, 0.5, 0], cottage: [82, 12, 3, 2.5, 0], jogurt: [58, 5, 7, 1.5, 0],
  smakoun: [130, 9, 3, 9, 0], syr_nizkotucny: [170, 26, 2, 6, 0], mozzarella: [170, 22, 1, 8, 0], eidam: [230, 32, 0.5, 10, 0], taveny_syr: [250, 13, 6, 19, 0],
  lamankovy_chlieb: [280, 11, 50, 3, 4], celozrnny_chlieb: [240, 9, 43, 2.5, 7], celozrnne_pecivo: [260, 10, 47, 3, 6], knackebrot: [340, 11, 66, 2, 12],
  ryza: [350, 7, 78, 0.6, 1.3], zemiaky: [77, 2, 17, 0.1, 2.2], pohanka: [340, 13, 70, 3, 10], cestoviny: [350, 12, 72, 1.5, 3], ovsene_vlocky: [370, 13, 60, 7, 10],
  ovocie: [52, 0.4, 12, 0.2, 2], jablko: [52, 0.3, 14, 0.2, 2.4], banan: [89, 1.1, 23, 0.3, 2.6], kompot: [60, 0.3, 15, 0.1, 1], horka_cokolada: [580, 7, 40, 42, 10],
  zelenina: [30, 1.5, 5, 0.3, 2.5], rajcina: [18, 0.9, 3.9, 0.2, 1.2], paprika: [31, 1, 6, 0.3, 2.1], cibula: [40, 1.1, 9, 0.1, 1.7], cesnak: [149, 6.4, 33, 0.5, 2.1],
  mrkva: [41, 0.9, 10, 0.2, 2.8], zampiony: [22, 3.1, 3.3, 0.3, 1], pazitka: [30, 3.3, 4.4, 0.7, 2.5], orechy: [640, 15, 14, 58, 7], mlieko: [46, 3.4, 4.8, 1.5, 0]
};
var FISH = { tuniak: 1, treska: 1, pangasius: 1, losos: 1, sardinky: 1 }, OILY = { losos: 1, sardinky: 1 }, LEG = { socovica: 1, fazula: 1, cizrna: 1 };
var BAD = { horka_cokolada: 1, kompot: 1, napoj: 1, lecitin: 1, kuracia_sunka: 1, taveny_syr: 1, smakoun: 1, kuracia_pecen: 1 };

var SOURCES = [
  'WHO: Healthy diet (2020) – ovocie a zelenina ≥ 400 g denne, voľné cukry < 10 % energie, soľ < 5 g, tuky 20–35 % energie, nasýtené < 10 %.',
  'EFSA: Dietary Reference Values (2010–2017) – referenčné príjmy bielkovín, tukov, sacharidov a vlákniny podľa veku.',
  'FAO/WHO/UNU (2004) a Schofieldove rovnice – energetická potreba detí a mladistvých; Mifflin–St Jeor – potreba energie dospelých.',
  'Odporúčané výživové dávky pre obyvateľov Slovenskej republiky (MZ SR) – národný rámec pre zloženie stravy.',
  'WCRF/AICR – červené mäso najviac približne 350–500 g týždenne, spracované mäso čo najmenej; ryby aspoň 2× týždenne, z toho 1× mastná.',
  'ESPEN a PROT-AGE – bielkoviny pre seniorov 1,0–1,2 g/kg; ACSM/AND/DC – pri tréningu 1,2–2,0 g/kg.'
];

/* ---------- potreby osoby ---------- */
function targets(p, o) {
  var age = +p.age, w = +p.weight, h = +p.height, kid = age < 18, notes = [], t = { kid: kid };
  if (p.special) return { err: 'Pri tehotenstve, dojčení alebo ochorení generátor nepoužívame. Jedálniček zostavte s lekárom alebo dietológom.' };
  if (!age || !w) return { err: 'Doplňte osobe vek a váhu (Ľudia → Upraviť).' };
  if (age < 1) return { err: 'Do 1 roka dieťaťu jedálniček negenerujeme. Dojčenie a príkrmy riaďte podľa pediatra.' };
  if (!kid && !h) return { err: 'Doplňte osobe výšku (Ľudia → Upraviť).' };
  var male = p.sex === 'm', e;
  if (kid) {
    var bmr = age < 3 ? (male ? 60.9 * w - 54 : 61 * w - 51) : age < 10 ? (male ? 22.7 * w + 495 : 22.5 * w + 499) : (male ? 17.5 * w + 651 : 12.2 * w + 746);
    var pal = clamp((+p.act || 1.375) + 0.15, 1.45, 1.8);
    e = bmr * pal; t.bmr = bmr;
    notes.push('Dieťa: cieľom je zdravý rast, preto sa redukcia ani naberanie nepoužívajú.');
    if (age < 3) notes.push('Do 3 rokov podávajte jedlo vo vhodnej štruktúre (nakrájané, mäkké) a konzultujte s pediatrom.');
  } else {
    var tt = U().target(p); if (!tt) return { err: 'Údaje osoby nestačia na výpočet.' };
    e = tt.t; t.bmr = tt.bmr;
    var bmi = w / Math.pow(h / 100, 2); t.bmi = bmi;
    if (p.goal === 'lose' && bmi < 20) { e = tt.tdee; notes.push('BMI ' + fx(bmi, 1) + ' je nízke, preto sa namiesto redukcie plánuje udržiavanie.'); }
    else if (bmi < 18.5) notes.push('BMI ' + fx(bmi, 1) + ' je pod 18,5. Poraďte sa s lekárom.');
    else if (bmi >= 35) notes.push('BMI ' + fx(bmi, 1) + ' je vysoké. Redukciu je vhodné viesť s lekárom.');
  }
  t.e = Math.round(e / 10) * 10;
  var perKg = kid ? (age < 4 ? 1.14 : age < 11 ? 0.95 : 0.9) : (p.goal === 'lose' && (t.bmi || 25) >= 20 ? 1.2 : p.goal === 'gain' ? 1.4 : 1.0);
  if (!kid && age >= 65) perKg = Math.max(perKg, 1.1);
  if (!kid && S().train && S().train.on) perKg += 0.2;
  t.pg = Math.min(perKg * w, 0.3 * t.e / 4); t.perKg = t.pg / w;
  t.fatE = kid && age < 4 ? 0.35 : 0.3; t.f = t.e * t.fatE / 9;
  t.fib = kid ? (age < 4 ? 10 : age < 7 ? 14 : age < 11 ? 16 : age < 15 ? 19 : 21) : 25;
  t.veg = kid ? (age < 4 ? 250 : age < 11 ? 350 : 450) : 500;
  t.notes = notes;
  return t;
}

/* ---------- jedálniček na deň ---------- */
var LP = ['kuracie_prsia', 'treska', 'socovica', 'morcacie_prsia', 'losos', 'cizrna', 'libove_maso'];
var LC = ['ryza', 'zemiaky', 'pohanka', 'cestoviny', 'ryza', 'zemiaky', 'pohanka'];
var DP = ['vajce', 'fazula', 'cottage', 'tuniak', 'tofu', 'tvaroh', 'vajce'];
var DC = ['celozrnny_chlieb', 'pohanka', 'celozrnne_pecivo', 'celozrnny_chlieb', 'zemiaky', 'knackebrot', 'celozrnny_chlieb'];
var BP = ['jogurt', 'vajce', 'tvaroh', 'vajce', 'cottage', 'vajce', 'tvaroh'];
var BC = ['ovsene_vlocky', 'celozrnny_chlieb', 'ovsene_vlocky', 'celozrnny_chlieb', 'ovsene_vlocky', 'celozrnne_pecivo', 'ovsene_vlocky'];
var S1P = ['jogurt', 'cottage', 'jogurt', 'tvaroh', 'jogurt', 'cottage', 'jogurt'];
var S2P = ['syr_nizkotucny', 'mozzarella', 'eidam', 'syr_nizkotucny', 'mozzarella', 'eidam', 'syr_nizkotucny'];
var FR = ['ovocie', 'jablko', 'banan', 'ovocie', 'jablko', 'banan', 'ovocie'];
var VG = ['mrkva', 'paprika', 'mrkva', 'paprika', 'mrkva', 'paprika', 'mrkva'];

function mk(p, o) {
  var age = +p.age, kid = age < 18;
  function pk(id) {
    var ok = function (x) { return !BAD[x] && !(x === 'orechy' && age < 5) && !(x === 'tuniak' && kid) && !U().excluded(p, x); };
    if (ok(id)) return id;
    var c = U().candidates(p, id).filter(ok);
    return c.length ? c[0] : null;
  }
  return pk;
}
function buildDay(p, di, pk, o, t) {
  var age = +p.age, kid = age < 18, it = [];
  function kc(slot, id, kcal, role) { var x = pk(id); if (x && NUT[x]) it.push({ id: x, slot: slot, role: role, g: kcal * 100 / NUT[x][0] }); }
  function gr(slot, id, g, role, w) { var x = pk(id); if (x && NUT[x]) it.push({ id: x, slot: slot, role: role, g: g, w: w || 1 }); }
  var bp = pk(BP[di]);
  kc('b', BP[di], 200, 'pro'); kc('b', BC[di], 300, 'carb'); gr('b', FR[di], 100, 'fruit', 0.4);
  if (bp === 'vajce') gr('b', 'rajcina', 50, 'veg', 0.1);
  kc('s1', S1P[di], 120, 'pro'); gr('s1', FR[(di + 1) % 7], 100, 'fruit', 0.6);
  if (age >= 5) gr('s1', 'orechy', 15, 'fat'); else kc('s1', 'knackebrot', 90, 'carb');
  kc('l', LP[di], 280, 'pro'); kc('l', LC[di], 380, 'carb'); gr('l', 'zelenina', 150, 'veg', 0.4); gr('l', 'olivovy_olej', 10, 'fat');
  kc('s2', S2P[di], 100, 'pro'); kc('s2', 'knackebrot', 100, 'carb'); gr('s2', VG[di], 60, 'veg', 0.15);
  kc('d', DP[di], 280, 'pro'); kc('d', DC[di], 270, 'carb'); gr('d', di % 2 ? 'paprika' : 'zelenina', 150, 'veg', 0.35); gr('d', 'olivovy_olej', 5, 'fat');
  if (kid) gr('s2', 'mlieko', 200, 'fix');
  if (o.meals === 3) it.forEach(function (x) { if (x.slot === 's1') x.slot = 'b'; else if (x.slot === 's2') x.slot = 'd'; });
  // zelenina a ovocie majú pevný súčet
  var vw = 0, fw = 0; it.forEach(function (x) { if (x.role === 'veg') vw += x.w; if (x.role === 'fruit') fw += x.w; });
  it.forEach(function (x) { if (x.role === 'veg') x.g = t.veg * 1.04 * 0.6 * x.w / vw; if (x.role === 'fruit') x.g = t.veg * 1.04 * 0.4 * x.w / fw; });
  return it;
}
function sum(items, k) { var r = 0; items.forEach(function (x) { r += NUT[x.id][k] * x.g / 100; }); return r; }
function tot(items) { return { kcal: sum(items, 0), p: sum(items, 1), c: sum(items, 2), f: sum(items, 3), fib: sum(items, 4) }; }
function solve(items, t) {
  var role = function (r) { return items.filter(function (x) { return x.role === r; }); };
  function scale(a, f) { a.forEach(function (x) { x.g *= f; }); }
  for (var i = 0; i < 40; i++) {
    var T = tot(items), pr = role('pro'), pp = sum(pr, 1);
    if (pp > 0) scale(pr, Math.pow(clamp((t.pg - (T.p - pp)) / pp, 0.5, 1.8), 0.6));
    T = tot(items); var fr = role('fat'), ff = sum(fr, 3);
    if (ff > 0) { scale(fr, Math.pow(clamp((t.f - (T.f - ff)) / ff, 0.3, 3), 0.6)); fr.forEach(function (x) { x.g = Math.min(x.g, x.id === 'orechy' ? 40 : 30); }); }
    T = tot(items); var cr = role('carb'), ec = sum(cr, 0);
    if (ec > 0) scale(cr, Math.pow(clamp((ec + t.e - T.kcal) / ec, 0.25, 3), 0.8));
  }
}
function toUnit(id, g) { var c = CAT[id]; if (c.u === 'g') return Math.max(g >= 20 ? Math.round(g / 5) * 5 : Math.round(g), 1); var gp = c.gPer; if (!gp) return null; var q = g / gp; return c.u === 'ks' && gp >= 100 ? Math.max(0.5, Math.round(q * 2) / 2) : Math.max(1, Math.round(q)); }
function gramsOf(id, q) { var c = CAT[id]; return c.u === 'g' ? q : q * c.gPer; }

function generate(p, o) {
  var t = targets(p, o); if (t.err) return t;
  var pk = mk(p, o), days = [], all = [];
  for (var di = 0; di < 7; di++) {
    var it = buildDay(p, di, pk, o, t); solve(it, t);
    var d = { b: [], s1: [], l: [], s2: [], d: [], n: [] }, fin = [];
    it.forEach(function (x) {
      var q = toUnit(x.id, x.g); if (q == null) return;
      var cur = d[x.slot].filter(function (y) { return y.i === x.id; })[0];
      if (cur) cur.q += q; else d[x.slot].push({ i: x.id, q: q });
    });
    ['b', 's1', 'l', 's2', 'd'].forEach(function (s) { d[s].forEach(function (y) { fin.push({ id: y.i, g: gramsOf(y.i, y.q) }); }); });
    days.push(d); all.push({ tot: tot(fin), fin: fin });
  }
  var n = function (f) { var r = 0; all.forEach(function (a) { r += f(a); }); return r / 7; };
  var avg = { kcal: n(function (a) { return a.tot.kcal; }), p: n(function (a) { return a.tot.p; }), c: n(function (a) { return a.tot.c; }), f: n(function (a) { return a.tot.f; }), fib: n(function (a) { return a.tot.fib; }) };
  avg.veg = n(function (a) { var r = 0; a.fin.forEach(function (x) { if (/^(zelenina|rajcina|paprika|mrkva|ovocie|jablko|banan)$/.test(x.id)) r += x.g; }); return r; });
  var fish = 0, oily = 0, leg = 0, red = 0, proc = 0;
  days.forEach(function (d) { ['l', 'd'].forEach(function (s) { d[s].forEach(function (y) { if (FISH[y.i]) fish++; if (OILY[y.i]) oily++; if (LEG[y.i]) leg++; if (y.i === 'libove_maso') red++; if (y.i === 'kuracia_sunka') proc++; }); }); });
  var kidAge = +p.age < 18, noFish = Object.keys(FISH).every(function (x) { return U().excluded(p, x); });
  var rows = [
    ['Energia (kcal/deň)', Math.round(t.e), Math.round(avg.kcal), Math.abs(avg.kcal - t.e) <= t.e * 0.06],
    ['Bielkoviny (g/deň)', '≥ ' + Math.round(t.pg), Math.round(avg.p), avg.p >= t.pg * 0.9 && avg.p * 4 / avg.kcal <= 0.3],
    ['Tuky (% energie)', '20–35' + (+p.age < 4 ? ' (do 40)' : ''), Math.round(avg.f * 9 / avg.kcal * 100), avg.f * 9 / avg.kcal >= 0.2 && avg.f * 9 / avg.kcal <= (+p.age < 4 ? 0.4 : 0.35)],
    ['Sacharidy (% energie)', '45–60', Math.round(avg.c * 4 / avg.kcal * 100), avg.c * 4 / avg.kcal >= 0.4 && avg.c * 4 / avg.kcal <= 0.62],
    ['Vláknina (g/deň)', '≥ ' + t.fib, Math.round(avg.fib), avg.fib >= t.fib],
    ['Zelenina a ovocie (g/deň)', '≥ ' + t.veg, Math.round(avg.veg), avg.veg >= t.veg * 0.95],
    ['Ryby (jedlá/týždeň)', noFish ? 'osoba ryby nejí' : '≥ 2' + (kidAge ? '' : ', z toho 1× mastná'), fish + (oily ? ' (mastná ' + oily + '×)' : ''), noFish || (fish >= 2 && (kidAge || oily >= 1))],
    ['Strukoviny (jedlá/týždeň)', '≥ 2', leg, leg >= 2],
    ['Červené mäso (jedlá/týždeň)', '≤ 2', red, red <= 2],
    ['Spracované mäso (jedlá/týždeň)', '0', proc, proc === 0]
  ];
  var plan = { name: 'Individuálny jedálniček – ' + p.name, version: 1, gen: { at: Date.now(), kcal: t.e, p: Math.round(t.pg), meals: o.meals }, days: days };
  return { plan: plan, rows: rows, t: t, avg: avg };
}

/* ---------- okná ---------- */
var st = { pid: null, meals: 5, ack: false, res: null };
function person() { return U().person(st.pid); }
function plansHtml() {
  var p = person(), own = U().ownPlan(p), m = U().mult(p);
  return '<div class="shh"><div><small>Jedálniček osoby</small><h2>' + esc(p.name) + '</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf">' +
    '<div class="gen-box"><b>' + (own ? 'Individuálny jedálniček' : 'Referenčný jedálniček') + '</b>' + (own ? esc(S().pplans[p.id].name || 'bez názvu') + '. Porcia sa neprepočítava (×1).' : 'Používa sa spoločný plán × porcia ' + fx(m) + '.') + '</div>' +
    '<div class="btns"><button class="btn" data-gact="genopen" data-id="' + p.id + '">Generovať podľa odporúčaní</button></div>' +
    '<div class="btns"><label class="btn alt filebtn">Importovať súbor<input type="file" accept="application/json,.json" data-bind="imppp" data-id="' + p.id + '"></label><button class="btn alt" data-gact="exp" data-id="' + p.id + '">Exportovať</button></div>' +
    '<div class="btns"><button class="btn alt" data-gact="copy" data-id="' + p.id + '">Vytvoriť kópiu z referenčného (× ' + fx(m) + ') a upraviť ručne</button></div>' +
    (own ? '<div class="btns"><button class="btn alt" data-gact="edit" data-id="' + p.id + '">Upraviť jedlá v týždni</button><button class="btn alt" data-gact="ref" data-id="' + p.id + '">Vrátiť na referenčný</button></div>' : '') +
    '<p class="mut sm">Individuálny jedálniček je určený len pre túto osobu. Porcie v ňom platia presne tak, ako sú napísané. Nákup z jedálnička ho používa automaticky.</p></div>';
}
function genHtml() {
  var p = person(), t = targets(p, st), h = '<div class="shh"><div><small>Generátor jedálnička</small><h2>' + esc(p.name) + '</h2></div><button class="x" data-act="closesh">×</button></div><div class="pf">';
  if (t.err) return h + '<div class="gen-box gen-warn"><b>Nedá sa vygenerovať</b>' + esc(t.err) + '</div><div class="btns"><button class="btn alt" data-gact="plans" data-id="' + p.id + '">Späť</button></div></div>';
  h += '<div class="gen-box"><b>Orientačné ciele na deň</b>Energia ' + t.e + ' kcal · bielkoviny ' + Math.round(t.pg) + ' g (' + fx(t.perKg, 1) + ' g/kg) · tuky ' + Math.round(t.f) + ' g · vláknina ≥ ' + t.fib + ' g · zelenina a ovocie ≥ ' + t.veg + ' g</div>';
  t.notes.forEach(function (n) { h += '<div class="gen-box gen-warn">' + esc(n) + '</div>'; });
  h += '<div class="gen-box gen-warn"><b>Dôležité upozornenie</b>Generátor je pomôcka a nie lekárska rada. Pri tehotenstve, dojčení, ochoreniach (napr. cukrovka, ochorenia obličiek, poruchy príjmu potravy), potravinových alergiách a pri deťoch sa poraďte s lekárom, dietológom alebo pediatrom. Obmedzenia osoby sa rešpektujú, no alergény vždy overte na etikete.</div>';
  h += '<div class="chipsel"><button class="sc ' + (st.meals === 5 ? 'on' : '') + '" data-gact="meals" data-n="5">5 jedál denne</button><button class="sc ' + (st.meals === 3 ? 'on' : '') + '" data-gact="meals" data-n="3">3 jedlá denne</button></div>';
  h += '<label class="sw2"><input type="checkbox" data-gbind="ack"' + (st.ack ? ' checked' : '') + '><span>Beriem na vedomie, že ide o orientačný návrh</span></label>';
  h += '<div class="btns"><button class="btn" data-gact="run" data-id="' + p.id + '">Vygenerovať náhľad</button><button class="btn alt" data-gact="plans" data-id="' + p.id + '">Späť</button></div>';
  if (st.res && st.res.plan) {
    var r = st.res;
    h += '<div class="gen-box"><b>Náhľad: ' + esc(r.plan.name) + '</b><table class="gen-tbl"><tr><th>Ukazovateľ</th><th>Cieľ</th><th>Návrh</th><th></th></tr>' +
      r.rows.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(String(x[1])) + '</td><td>' + esc(String(x[2])) + '</td><td class="' + (x[3] ? 'gen-ok' : 'gen-no') + '">' + (x[3] ? '✓' : '!') + '</td></tr>'; }).join('') + '</table></div>';
    h += '<div class="btns"><button class="btn" data-gact="use" data-id="' + p.id + '">Použiť pre ' + esc(p.name) + '</button></div>' + (U().ownPlan(p) ? '<p class="mut sm">Nahradí doterajší individuálny jedálniček.</p>' : '');
  }
  h += '<details><summary>Z čoho vychádza</summary>' + SOURCES.map(function (x) { return '<p class="gen-src">' + esc(x) + '</p>'; }).join('') + '<p class="gen-src">Nutričné hodnoty surovín sú orientačné priemery z tabuliek, množstvá sú v surovom stave. Soľ a voľné cukry sa nevyhodnocujú (jedlá sa solia minimálne, sladkosti nie sú súčasťou).</p></details></div>';
  return h;
}
function show(html) { var sh = $('.sheet'); if (sh && !$('#sheetwrap').hidden) sh.innerHTML = html; else U().openSheet(html); }
function plans(pid) { st.pid = pid; show(plansHtml()); }

function copyScaled(p) {
  var src = U().clone(U().planFor(p)), m = U().mult(p);
  src.name = 'Kópia – ' + p.name;
  src.days.forEach(function (d) {
    SLOTS.forEach(function (s) {
      (d[s[0]] || []).forEach(function (it) {
        if (CAT[it.i].g === 'O') return;
        var q = it.q * m, u = it.u || CAT[it.i].u;
        it.q = u === 'g' ? Math.max(5, Math.round(q / 5) * 5) : Math.max(0.5, Math.round(q * 2) / 2);
      });
    });
  });
  return src;
}

document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-gact]'); if (!el) return;
  var a = el.getAttribute('data-gact'), D = el.dataset, S_ = S();
  if (a === 'plans') plans(D.id);
  else if (a === 'genopen') { st.pid = D.id; st.res = null; st.ack = false; show(genHtml()); }
  else if (a === 'meals') { st.meals = +D.n; st.res = null; show(genHtml()); }
  else if (a === 'run') {
    if (!st.ack) return U().toast('Najprv potvrďte upozornenie.');
    st.res = generate(person(), st); show(genHtml());
  }
  else if (a === 'use') { if (!st.res || !st.res.plan) return; S_.pplans[D.id] = st.res.plan; st.res = null; U().closeSheet(); P().render(); U().toast('Individuálny jedálniček uložený.'); }
  else if (a === 'exp') { var p0 = U().person(D.id); U().download('jedalnicek-' + (p0.name || 'osoba').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json', JSON.stringify(U().planFor(p0), null, 1)); }
  else if (a === 'copy') { var p1 = U().person(D.id); S_.pplans[D.id] = copyScaled(p1); S_.active = D.id; show(plansHtml()); P().render(); U().toast('Kópia vytvorená. Jedlá upravíte v Týždni.'); }
  else if (a === 'ref') { delete S_.pplans[D.id]; show(plansHtml()); P().render(); U().toast('Osoba používa referenčný jedálniček.'); }
  else if (a === 'edit') { S_.active = D.id; S_.view = 'tyzden'; U().closeSheet(); P().render(); }
});
document.addEventListener('change', function (e) {
  var el = e.target.closest('[data-gbind]'); if (!el) return;
  if (el.getAttribute('data-gbind') === 'ack') st.ack = el.checked;
});

window.PEZE_GEN = { plans: plans, generate: generate, targets: targets, _st: st };
})();

/* PeZe – klubové a vernostné karty: uloženie čísla (skenom alebo ručne) a zobrazenie čiarového alebo QR kódu
   na prečítanie skenerom v obchode. Karty sú spoločné pre celú domácnosť. */
(function () {
'use strict';
var P = function () { return window.PEZE; };
var S = function () { return P().S; };
var U = function () { return P().u; };
var esc = function (s) { return U().esc(s); };
function $(s) { return document.querySelector(s); }

/* ---------- kódovanie čiarových kódov ---------- */
var L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
function inv(s) { return s.replace(/./g, function (c) { return c === '0' ? '1' : '0'; }); }
var R = L.map(inv), G = R.map(function (s) { return s.split('').reverse().join(''); });
var PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function eanCheck(d, w3first) { var s = 0; for (var i = 0; i < d.length; i++) s += +d[i] * ((i % 2 === 0) === w3first ? 3 : 1); return (10 - s % 10) % 10; }
function modulesToBars(bits) { var out = [], cur = bits[0], n = 0; for (var i = 0; i < bits.length; i++) { if (bits[i] === cur) n++; else { out.push([cur === '1', n]); cur = bits[i]; n = 1; } } out.push([cur === '1', n]); return out; }
function ean13(d) {
  var p = PAR[+d[0]], s = '101';
  for (var i = 1; i <= 6; i++) s += (p[i - 1] === 'L' ? L : G)[+d[i]];
  s += '01010'; for (i = 7; i <= 12; i++) s += R[+d[i]];
  return s + '101';
}
function ean8(d) { var s = '101'; for (var i = 0; i < 4; i++) s += L[+d[i]]; s += '01010'; for (i = 4; i < 8; i++) s += R[+d[i]]; return s + '101'; }
var C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
function code128(txt) {
  var vals = [], numeric = /^\d+$/.test(txt) && txt.length % 2 === 0, i;
  if (numeric) { vals.push(105); for (i = 0; i < txt.length; i += 2) vals.push(+txt.substr(i, 2)); }
  else { vals.push(104); for (i = 0; i < txt.length; i++) { var c = txt.charCodeAt(i) - 32; if (c < 0 || c > 95) throw new Error('Kód obsahuje znak, ktorý Code 128 nepodporuje.'); vals.push(c); } }
  var sum = vals[0]; for (i = 1; i < vals.length; i++) sum += vals[i] * i; vals.push(sum % 103); vals.push(106);
  var bars = []; vals.forEach(function (v) { C128[v].split('').forEach(function (w, k) { bars.push([k % 2 === 0, +w]); }); });
  return bars;
}
var C39 = { '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn', '$': 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn' };
function code39(txt) {
  var t = '*' + txt.toUpperCase() + '*', bars = [];
  t.split('').forEach(function (ch, ci) {
    var p = C39[ch]; if (!p) throw new Error('Kód obsahuje znak, ktorý Code 39 nepodporuje.');
    p.split('').forEach(function (w, k) { bars.push([k % 2 === 0, w === 'w' ? 3 : 1]); });
    if (ci < t.length - 1) bars.push([false, 1]);
  });
  return bars;
}
/* určí najvhodnejší typ podľa čísla */
function guessFmt(num) {
  if (/^\d{13}$/.test(num) && eanCheck(num.slice(0, 12), false) === +num[12]) return 'ean13';
  if (/^\d{12}$/.test(num) && eanCheck(num.slice(0, 11), true) === +num[11]) return 'upca';
  if (/^\d{8}$/.test(num) && eanCheck(num.slice(0, 7), true) === +num[7]) return 'ean8';
  return 'code128';
}
var FMTS = [['auto', 'Automaticky'], ['code128', 'Code 128'], ['ean13', 'EAN-13'], ['ean8', 'EAN-8'], ['upca', 'UPC-A'], ['code39', 'Code 39'], ['qr', 'QR kód']];
/* vráti { kind:'bars', bars, len } alebo { kind:'qr', n, get } */
function encode(num, fmt) {
  num = String(num || '').trim(); if (!num) throw new Error('Zadajte číslo karty.');
  if (!fmt || fmt === 'auto') fmt = guessFmt(num);
  if (fmt === 'qr') { var q = qrcode(0, 'M'); q.addData(num); q.make(); return { kind: 'qr', n: q.getModuleCount(), get: function (r, c) { return q.isDark(r, c); }, fmt: fmt }; }
  var bars;
  if (fmt === 'ean13' || fmt === 'upca') {
    var d = num; if (fmt === 'upca') { if (!/^\d{11,12}$/.test(d)) throw new Error('UPC-A má 12 číslic.'); if (d.length === 11) d += eanCheck(d, true); d = '0' + d; }
    else { if (!/^\d{12,13}$/.test(d)) throw new Error('EAN-13 má 13 číslic.'); if (d.length === 12) d += eanCheck(d, false); }
    bars = modulesToBars(ean13(d));
  } else if (fmt === 'ean8') {
    if (!/^\d{7,8}$/.test(num)) throw new Error('EAN-8 má 8 číslic.'); var e = num.length === 7 ? num + eanCheck(num, true) : num; bars = modulesToBars(ean8(e));
  } else if (fmt === 'code39') bars = code39(num);
  else bars = code128(num);
  var len = 0; bars.forEach(function (b) { len += b[1]; });
  return { kind: 'bars', bars: bars, len: len, fmt: fmt };
}
function svgOf(num, fmt) {
  var enc = encode(num, fmt), out;
  if (enc.kind === 'qr') {
    var n = enc.n, qz = 4, size = n + qz * 2, p = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (enc.get(r, c)) p += 'M' + (c + qz) + ' ' + (r + qz) + 'h1v1h-1z';
    return '<svg class="cd-svg qr" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges" role="img" aria-label="QR kód karty"><rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + p + '" fill="#000"/></svg>';
  }
  var x = 10, w = enc.len + 20, rects = '';
  enc.bars.forEach(function (b) { if (b[0]) rects += '<rect x="' + x + '" y="0" width="' + b[1] + '" height="100"/>'; x += b[1]; });
  return '<svg class="cd-svg bar" viewBox="0 0 ' + w + ' 100" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Čiarový kód karty"><rect width="' + w + '" height="100" fill="#fff"/><g fill="#000">' + rects + '</g></svg>';
}

/* ---------- údaje ---------- */
function cards() { var c = S().cards; if (!c) c = S().cards = {}; return c; }
function list() { return Object.keys(cards()).map(function (k) { return cards()[k]; }).sort(function (a, b) { return (b.used || 0) - (a.used || 0) || a.n.localeCompare(b.n, 'sk'); }); }
var PRESETS = ['Lidl Plus', 'Kaufland Card', 'Tesco Clubcard', 'Billa Club', 'COOP Jednota', 'Fresh', 'Terno', 'dm', 'Teta', 'Dr.Max', 'BENU', 'Mall.sk', 'IKEA Family', 'Hornbach', 'Alza'];
function hue(n) { var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) % 360; return h; }
function chip(c) { return '<span class="cd-chip" style="background:hsl(' + hue(c.n) + ',55%,45%)">' + esc((c.n || '?').charAt(0).toUpperCase()) + '</span>'; }

/* ---------- karta vo Viac ---------- */
function card() {
  var l = list();
  return '<section class="card"><b>Klubové karty</b><p class="mut sm">Vernostné a členské karty pre celú domácnosť. Ťuknutím zobrazíte kód na prečítanie pokladňou.</p>' +
    (l.length ? '<div class="cd-grid">' + l.map(function (c) { return '<button class="cd-tile" data-kact="show" data-id="' + c.id + '">' + chip(c) + '<span>' + esc(c.n) + '</span></button>'; }).join('') + '</div>' : '<p class="mut sm">Zatiaľ žiadne karty.</p>') +
    '<div class="btns"><button class="btn" data-kact="add">Pridať kartu</button>' + (l.length ? '<button class="btn alt" data-kact="manage">Upraviť</button>' : '') + '</div></section>';
}

/* ---------- zobrazenie kódu ---------- */
var wake = null;
function show(id) {
  var c = cards()[id]; if (!c) return;
  var svg; try { svg = svgOf(c.num, c.fmt); } catch (e) { return U().toast(e.message); }
  c.used = Date.now(); P().render();
  var w = document.createElement('div'); w.className = 'cd-over'; w.setAttribute('role', 'dialog');
  w.innerHTML = '<div class="cd-top"><b>' + esc(c.n) + '</b><button class="cd-x" data-kact="hide" aria-label="Zavrieť">×</button></div><div class="cd-code">' + svg + '</div><div class="cd-num">' + esc(c.num) + '</div><p class="cd-hint">Pred pokladňou zvýšte jas displeja. Obrazovka ostane zapnutá.' + (c.note ? '<br>' + esc(c.note) : '') + '</p>';
  document.body.appendChild(w);
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () {});
}
function hide() { var o = $('.cd-over'); if (o) o.remove(); if (wake) { try { wake.release(); } catch (e) {} wake = null; } }

/* ---------- pridanie a úprava ---------- */
var scanStop = null;
function stopScan() { if (scanStop) { try { scanStop(); } catch (e) {} scanStop = null; } }
function formHtml(c) {
  c = c || {}; var isNew = !c.id;
  return '<div class="shh"><div><small>Klubové karty</small><h2>' + (isNew ? 'Nová karta' : esc(c.n)) + '</h2></div><button class="x" data-act="closesh">×</button></div><form id="cdf" class="pf" data-id="' + esc(c.id || '') + '">' +
    '<label class="fl">Názov karty<input id="cd-n" value="' + esc(c.n || '') + '" autocomplete="off" placeholder="napr. Lidl Plus"></label>' +
    (isNew ? '<div class="chips">' + PRESETS.map(function (p) { return '<button type="button" class="sc" data-kact="preset" data-n="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div>' : '') +
    '<label class="fl">Číslo karty<input id="cd-num" value="' + esc(c.num || '') + '" autocomplete="off" autocapitalize="characters" placeholder="číslo pod čiarovým kódom"></label>' +
    '<button type="button" class="btn alt" data-kact="scan">Naskenovať kartu kamerou</button>' +
    '<label class="fl">Typ kódu<select id="cd-f">' + FMTS.map(function (f) { return '<option value="' + f[0] + '"' + ((c.fmt || 'auto') === f[0] ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('') + '</select></label>' +
    '<label class="fl">Poznámka (voliteľné)<input id="cd-note" value="' + esc(c.note || '') + '" autocomplete="off"></label>' +
    '<div id="cd-prev" class="cd-prev"></div><p class="mut sm" id="cd-msg"></p>' +
    '<div class="btns"><button type="submit" class="btn">Uložiť</button>' + (isNew ? '' : '<button type="button" class="btn alt" data-kact="del" data-id="' + esc(c.id) + '">Zmazať</button>') + '</div></form>';
}
function preview() {
  var num = ($('#cd-num') || {}).value, f = ($('#cd-f') || {}).value, box = $('#cd-prev'), msg = $('#cd-msg'); if (!box) return;
  if (!num || !num.trim()) { box.innerHTML = ''; if (msg) msg.textContent = ''; return; }
  try { box.innerHTML = svgOf(num.trim(), f); if (msg) msg.textContent = ''; } catch (e) { box.innerHTML = ''; if (msg) msg.textContent = e.message; }
}
function add() { stopScan(); U().openSheet(formHtml()); }
function edit(id) { var c = cards()[id]; if (!c) return; U().openSheet(formHtml(c)); preview(); }
function manage() {
  var l = list();
  U().openSheet('<div class="shh"><div><small>Klubové karty</small><h2>Upraviť karty</h2></div><button class="x" data-act="closesh">×</button></div><div class="items">' + l.map(function (c) { return '<button class="it" data-kact="edit" data-id="' + c.id + '">' + chip(c) + '<span>' + esc(c.n) + '<i>' + esc(c.num) + '</i></span><span></span></button>'; }).join('') + '</div>');
}
function save(f) {
  var n = $('#cd-n').value.trim(), num = $('#cd-num').value.trim().replace(/\s+/g, ''), fm = $('#cd-f').value, id = f.getAttribute('data-id');
  if (!n) return U().toast('Zadajte názov karty.');
  try { encode(num, fm); } catch (e) { return U().toast(e.message); }
  var c = id ? cards()[id] : null; if (!c) { id = 'k' + U().uid(); c = cards()[id] = { id: id, at: Date.now() }; }
  c.n = n; c.num = num; c.fmt = fm; c.note = $('#cd-note').value.trim();
  U().closeSheet(); P().render(); U().toast('Karta uložená.');
}
function del(id) { delete cards()[id]; U().closeSheet(); P().render(); U().toast('Karta zmazaná.'); }

/* ---------- skenovanie kamerou ---------- */
var zxP = null;
function loadZX() {
  if (window.ZXing) return Promise.resolve(window.ZXing);
  return zxP || (zxP = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'; s.onload = function () { res(window.ZXing); }; s.onerror = function () { zxP = null; rej(new Error('Čítačku kódov sa nepodarilo načítať. Zadajte číslo ručne.')); }; document.head.appendChild(s); }));
}
var BD = { ean_13: 'ean13', ean_8: 'ean8', upc_a: 'upca', code_128: 'code128', code_39: 'code39', qr_code: 'qr' };
var ZF = { EAN_13: 'ean13', EAN_8: 'ean8', UPC_A: 'upca', CODE_128: 'code128', CODE_39: 'code39', QR_CODE: 'qr' };
function scan() {
  stopScan();
  var keep = { n: ($('#cd-n') || {}).value || '', note: ($('#cd-note') || {}).value || '' };
  U().openSheet('<div class="shh"><div><small>Klubové karty</small><h2>Skenovanie karty</h2></div><button class="x" data-kact="back" aria-label="Späť">×</button></div><video id="cd-video" class="scvideo" playsinline muted></video><p class="mut sm" id="cd-smsg">Zamierte kameru na čiarový alebo QR kód karty.</p><button class="btn alt" data-kact="back">Späť na zadanie čísla</button>');
  window._cdKeep = keep;
  var msg = function (t) { var m = $('#cd-smsg'); if (m) m.textContent = t; };
  var stopped = false, stream = null, reader = null, done = false;
  scanStop = function () { stopped = true; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); if (reader) try { reader.reset(); } catch (e) {} };
  var got = function (v, f) { if (done) return; done = true; applyScan2(v, f); };
  function applyScan2(v, f) {
    stopScan(); U().openSheet(formHtml({ n: window._cdKeep.n, num: v, fmt: f || 'auto', note: window._cdKeep.note })); preview(); U().toast('Karta načítaná.');
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return msg('Kamera nie je dostupná (vyžaduje HTTPS). Zadajte číslo ručne.');
  var video = $('#cd-video');
  if ('BarcodeDetector' in window) {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (s) {
      if (stopped) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s; video.srcObject = s; video.play();
      var det = new BarcodeDetector({ formats: Object.keys(BD) });
      (function loop() { if (stopped) return; det.detect(video).then(function (r) { if (r && r.length) got(r[0].rawValue, BD[r[0].format]); else setTimeout(loop, 200); }).catch(function () { setTimeout(loop, 400); }); })();
    }).catch(function () { msg('Kameru sa nepodarilo spustiť. Povoľte prístup alebo zadajte číslo ručne.'); });
  } else {
    loadZX().then(function (ZX) {
      if (stopped) return; reader = new ZX.BrowserMultiFormatReader();
      reader.decodeFromVideoDevice(null, 'cd-video', function (res) { if (res) got(res.getText(), ZF[ZX.BarcodeFormat[res.getBarcodeFormat()]]); });
    }).catch(function (e) { msg(e.message); });
  }
}

document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-kact]'); if (!el) return;
  var a = el.getAttribute('data-kact'), id = el.getAttribute('data-id');
  if (a === 'show') show(id);
  else if (a === 'hide') hide();
  else if (a === 'add') add();
  else if (a === 'manage') manage();
  else if (a === 'edit') edit(id);
  else if (a === 'del') del(id);
  else if (a === 'preset') { var n = $('#cd-n'); if (n) n.value = el.getAttribute('data-n'); }
  else if (a === 'scan') scan();
  else if (a === 'back') { stopScan(); var k = window._cdKeep || {}; U().openSheet(formHtml({ n: k.n, note: k.note })); }
});
document.addEventListener('input', function (e) { if (e.target.id === 'cd-num') preview(); });
document.addEventListener('change', function (e) { if (e.target.id === 'cd-f') preview(); });
document.addEventListener('submit', function (e) { if (e.target.id === 'cdf') { e.preventDefault(); save(e.target); } });
document.addEventListener('click', function (e) { if (e.target.closest('[data-act="closesh"]')) stopScan(); });

window.PEZE_CARDS = { card: card, svgOf: svgOf, encode: encode, guessFmt: guessFmt, show: show };
})();

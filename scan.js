/* PeZe – spoločné skenovanie čiarových a QR kódov kamerou.
   Kameru otvárame sami (getUserMedia), obraz ukazujeme v <video> a kód hľadáme buď cez BarcodeDetector,
   alebo cez knižnicu ZXing nad snímkami z videa. Stav (žiadam o prístup, beží, chyba) hlásime používateľovi. */
(function () {
'use strict';
var zxP = null;
function loadZX() {
  if (window.ZXing) return Promise.resolve(window.ZXing);
  return zxP || (zxP = new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
    s.onload = function () { res(window.ZXing); }; s.onerror = function () { zxP = null; rej(new Error('zxing')); }; document.head.appendChild(s);
  }));
}
function errText(e) {
  var n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Prístup ku kamere je zakázaný. Povoľte kameru pre túto appku v nastaveniach telefónu (iPhone: Nastavenia → Safari → Kamera) a skúste znova.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Kamera sa nenašla.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'Kameru práve používa iná aplikácia. Zavrite ju a skúste znova.';
  return 'Kameru sa nepodarilo spustiť' + (n ? ' (' + n + ')' : '') + '.';
}
/* formats: názvy ako 'ean_13', 'qr_code'; onCode(text, 'EAN_13'); onMsg(text). Vráti { stop() } */
function start(video, formats, onCode, onMsg) {
  var stopped = false, stream = null, timer = null, watch = null, got = false;
  function stop() { stopped = true; clearTimeout(timer); clearTimeout(watch); if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } try { video.srcObject = null; } catch (e) {} }
  function found(text, fmt) { if (got || stopped) return; got = true; stop(); onCode(text, String(fmt || '').toUpperCase()); }
  var api = { stop: stop };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { onMsg('Kamera nie je dostupná (vyžaduje HTTPS). Zadajte kód ručne.'); return api; }
  video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.setAttribute('muted', ''); video.setAttribute('autoplay', '');
  video.muted = true; video.playsInline = true; video.autoplay = true;
  video.onclick = function () { try { video.play(); } catch (e) {} };
  onMsg('Žiadam o prístup ku kamere… Ak sa zobrazí otázka, povoľte ju.');
  var wanted = { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };
  navigator.mediaDevices.getUserMedia(wanted).catch(function (e) {
    if (e && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError')) return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    throw e;
  }).then(function (s) {
    if (stopped) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
    stream = s; video.srcObject = s;
    var pl = video.play(); if (pl && pl.catch) pl.catch(function () { onMsg('Ťuknite na čierny obraz, aby sa kamera spustila.'); });
    onMsg('Kamera sa spúšťa…');
    var shown = false;
    function live() { if (shown || stopped) return; shown = true; onMsg('Kamera beží. Zamierte ju na kód a držte ju v pokoji.'); }
    video.onplaying = live; video.onloadeddata = function () { if (video.videoWidth) live(); };
    watch = setTimeout(function () { if (!stopped && !(video.videoWidth > 0)) onMsg('Obraz z kamery sa nezobrazil. Zavrite okno a skúste skenovanie znova, alebo zadajte kód ručne.'); }, 3500);
    decode();
  }).catch(function (e) { if (!stopped) onMsg(errText(e)); });

  function decode() {
    var useDetector = 'BarcodeDetector' in window;
    if (useDetector) {
      var make = window.BarcodeDetector.getSupportedFormats ? window.BarcodeDetector.getSupportedFormats() : Promise.resolve(formats);
      make.then(function (sup) {
        var f = formats.filter(function (x) { return sup.indexOf(x) >= 0; }); if (!f.length) return zx();
        var det = new window.BarcodeDetector({ formats: f }), fails = 0;
        (function loop() {
          if (stopped) return;
          if (!video.videoWidth) { timer = setTimeout(loop, 200); return; }
          det.detect(video).then(function (r) { if (r && r.length) found(r[0].rawValue, r[0].format); else timer = setTimeout(loop, 160); }).catch(function () { if (++fails > 5) zx(); else timer = setTimeout(loop, 300); });
        })();
      }).catch(zx);
    } else zx();
  }
  function zx() {
    loadZX().then(function (ZX) {
      if (stopped) return;
      var hints = new Map(), want = formats.map(function (f) { return ZX.BarcodeFormat[f.toUpperCase()]; }).filter(function (x) { return x != null; });
      hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS, want); hints.set(ZX.DecodeHintType.TRY_HARDER, true);
      var reader = new ZX.MultiFormatReader(); reader.setHints(hints);
      var cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      (function loop() {
        if (stopped) return;
        if (video.videoWidth) {
          var sc = Math.min(1, 900 / video.videoWidth); cv.width = Math.round(video.videoWidth * sc); cv.height = Math.round(video.videoHeight * sc);
          g.drawImage(video, 0, 0, cv.width, cv.height);
          try { var r = reader.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.HTMLCanvasElementLuminanceSource(cv)))); found(r.getText(), ZX.BarcodeFormat[r.getBarcodeFormat()]); return; } catch (e) { /* kód v zábere nie je */ }
        }
        timer = setTimeout(loop, 140);
      })();
    }).catch(function () { if (!stopped) onMsg('Čítačku kódov sa nepodarilo načítať (potrebné je pripojenie na internet). Zadajte kód ručne.'); });
  }
  return api;
}
/* dekódovanie kódu z fotky (záložný postup, keď kamera nefunguje) */
function decodeFile(file, formats) {
  return new Promise(function (res, rej) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var sc = Math.min(1, 1400 / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      loadZX().then(function (ZX) {
        var hints = new Map(); hints.set(ZX.DecodeHintType.POSSIBLE_FORMATS, formats.map(function (f) { return ZX.BarcodeFormat[f.toUpperCase()]; }).filter(function (x) { return x != null; })); hints.set(ZX.DecodeHintType.TRY_HARDER, true);
        var r = new ZX.MultiFormatReader(); r.setHints(hints);
        try { var d = r.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.HTMLCanvasElementLuminanceSource(cv)))); res({ text: d.getText(), format: ZX.BarcodeFormat[d.getBarcodeFormat()] }); } catch (e) { rej(new Error('nenájdené')); }
      }).catch(function () { rej(new Error('zxing')); });
    };
    img.onerror = function () { rej(new Error('obrázok')); }; img.src = url;
  });
}
window.PEZE_SCAN = { start: start, decodeFile: decodeFile };
})();

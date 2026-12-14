/* PeZe – prihlásenie (meno a heslo), synchronizácia a push upozornenia cez Supabase.
   Bez vyplneného config.js appka beží len lokálne. Používa len fetch (žiadna knižnica). */
(function () {
'use strict';
var CFG = window.PEZE_CFG || {};
var ON = !!(CFG.url && CFG.anon);
var AUTHK = 'peze.auth', PUSHK = 'peze.push';
var KEYS = ['plan', 'planDemo', 'persons', 'times', 'log', 'water', 'pantry', 'items', 'manual', 'ticks', 'stores', 'nset', 'planAdd', 'trip', 'lastTrip', 'cats', 'catlearn', 'typemap', 'pplans', 'nmeta', 'planOv', 'nlog', 'nack', 'rooms', 'cards', 'lists', 'litems'];
var MAPKEYS = ['log', 'water', 'pantry', 'items', 'manual', 'ticks', 'catlearn', 'typemap', 'pplans', 'planOv', 'nlog', 'nack', 'cards', 'lists', 'litems']; // zlučujú sa po záznamoch, aby sa zápisy viacerých členov nestratili
var base = {};
var auth = null, cloud = null, admin = null, snap = {}, ready = false, pushOn = false;
var st = { msg: '', busy: false, email: '', last: 0, users: null };
var tPush = null, tRules = null, lastRules = '';
var P = function () { return window.PEZE; };
var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
try { auth = JSON.parse(localStorage.getItem(AUTHK)); } catch (e) { auth = null; }
try { pushOn = localStorage.getItem(PUSHK) === '1'; } catch (e) {}

/* ---------- sieť ---------- */
function saveAuth() { try { if (auth) localStorage.setItem(AUTHK, JSON.stringify(auth)); else localStorage.removeItem(AUTHK); } catch (e) {} }
function setSession(j) {
  auth = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 30000, uid: j.user && j.user.id, email: j.user && j.user.email };
  saveAuth();
}
function gotrue(path, body, token) {
  var h = { apikey: CFG.anon, 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  else if (CFG.anon.indexOf('sb_') !== 0) h.Authorization = 'Bearer ' + CFG.anon; // nové kľúče sb_publishable_ nie sú JWT
  return fetch(CFG.url + '/auth/v1/' + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}) })
    .then(function (r) { return r.text().then(function (t) { var j = t ? JSON.parse(t) : {}; if (!r.ok) throw new Error(j.msg || j.error_description || j.message || ('Chyba ' + r.status)); return j; }); });
}
function refresh() {
  if (!auth || !auth.refresh_token) return Promise.reject(new Error('Prihláste sa znova.'));
  return gotrue('token?grant_type=refresh_token', { refresh_token: auth.refresh_token }).then(setSession).catch(function (e) { auth = null; saveAuth(); throw e; });
}
function api(path, opt, retried) {
  if (!auth) return Promise.reject(new Error('Nie ste prihlásený.'));
  var pre = auth.expires_at < Date.now() ? refresh() : Promise.resolve();
  return pre.then(function () {
    opt = opt || {};
    var h = { apikey: CFG.anon, Authorization: 'Bearer ' + auth.access_token, 'Content-Type': 'application/json' };
    Object.keys(opt.headers || {}).forEach(function (k) { h[k] = opt.headers[k]; });
    return fetch(CFG.url + '/rest/v1/' + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined });
  }).then(function (r) {
    if (r.status === 401 && !retried) return refresh().then(function () { return api(path, opt, true); });
    return r.text().then(function (t) {
      var j = t ? JSON.parse(t) : null;
      if (!r.ok) throw new Error((j && (j.message || j.hint)) || ('Chyba ' + r.status));
      return j;
    });
  });
}

/* ---------- synchronizácia (posledná zmena kľúča vyhráva) ---------- */
function payload() {
  var S = P().S, d = { _ts: {} }, now = Date.now();
  KEYS.forEach(function (k) { d[k] = S[k]; d._ts[k] = (S._ts && S._ts[k]) || now; });
  return d;
}
function onSave() {
  if (!ON || !ready) return;
  var S = P().S; S._ts = S._ts || {};
  var changed = false;
  KEYS.forEach(function (k) {
    var s = JSON.stringify(S[k]);
    if (s !== snap[k]) { snap[k] = s; S._ts[k] = Date.now(); changed = true; }
  });
  if (changed && auth) { clearTimeout(tPush); tPush = setTimeout(function () { push(0); }, 2500); }
  if (pushOn && auth) { clearTimeout(tRules); tRules = setTimeout(uploadRules, 4000); }
}
function pull() {
  if (!ON || !auth) return Promise.resolve();
  var S = P().S;
  return api('households?select=id,rev,data&limit=1').then(function (rows) {
    if (!rows.length) throw new Error('Váš účet zatiaľ nepatrí do žiadnej domácnosti. Požiadajte správcu.');
    var r = rows[0], rd = r.data || {}, rts = rd._ts || {}, took = false, mine = false;
    S._ts = S._ts || {};
    if (!rd._ts) { KEYS.forEach(function (k) { S._ts[k] = Date.now(); snap[k] = JSON.stringify(S[k]); }); mine = true; }
    else KEYS.forEach(function (k) {
      var lt = S._ts[k] || 0, rt = rts[k] || 0, remoteHas = rd[k] !== undefined;
      var localDirty = base[k] !== undefined && snap[k] !== base[k];
      var remoteChanged = remoteHas && base[k] !== undefined && JSON.stringify(rd[k]) !== base[k];
      if (MAPKEYS.indexOf(k) >= 0 && localDirty && remoteChanged) {
        var m = JSON.parse(JSON.stringify(rd[k])), lo = S[k] || {}, bo = JSON.parse(base[k]) || {};
        Object.keys(lo).forEach(function (x) { if (JSON.stringify(lo[x]) !== JSON.stringify(bo[x])) m[x] = lo[x]; });
        Object.keys(bo).forEach(function (x) { if (!(x in lo)) delete m[x]; });
        S[k] = m; S._ts[k] = Math.max(lt, rt) + 1; snap[k] = JSON.stringify(m); took = true; mine = true;
      } else if (rt > lt && remoteHas) {
        S[k] = rd[k]; S._ts[k] = rt; snap[k] = JSON.stringify(rd[k]); base[k] = snap[k]; took = true;
      } else if (lt > rt) mine = true;
      else if (remoteHas) base[k] = JSON.stringify(rd[k]);
    });
    cloud = { hid: r.id, rev: r.rev };
    if (took) {
      if (!S.persons.some(function (p) { return p.id === S.active; })) S.active = S.persons[0].id;
      if (P().resnap) P().resnap();
      P().render();
    }
    st.last = Date.now();
    return mine ? push(0) : null;
  });
}
function push(n) {
  if (!ON || !auth || !cloud) return Promise.resolve();
  if (n > 2) return Promise.reject(new Error('Synchronizácia sa nepodarila (konflikt).'));
  return api('households?id=eq.' + cloud.hid + '&rev=eq.' + cloud.rev, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: { data: payload(), rev: cloud.rev + 1 } }).then(function (r) {
    if (!r.length) return pull().then(function () { return push(n + 1); });
    cloud.rev = r[0].rev; st.last = Date.now();
    KEYS.forEach(function (k) { base[k] = JSON.stringify(P().S[k]); });
  });
}

/* ---------- prihlásenie ---------- */
function handleHash() {
  if (!/access_token=/.test(location.hash)) return Promise.resolve();
  var q = {}; location.hash.slice(1).split('&').forEach(function (x) { var a = x.split('='); q[a[0]] = decodeURIComponent(a[1] || ''); });
  history.replaceState(null, '', location.pathname + location.search);
  return fetch(CFG.url + '/auth/v1/user', { headers: { apikey: CFG.anon, Authorization: 'Bearer ' + q.access_token } }).then(function (r) { return r.json(); }).then(function (u) {
    setSession({ access_token: q.access_token, refresh_token: q.refresh_token, expires_in: +q.expires_in || 3600, user: u });
  }).catch(function () {});
}
function u8(b64) {
  var p = '='.repeat((4 - b64.length % 4) % 4), s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

/* ---------- push ---------- */
function uploadRules() {
  if (!auth || !pushOn) return Promise.resolve();
  var rules = P().rules(), key = JSON.stringify(rules);
  if (key === lastRules) return Promise.resolve();
  var tz = 'Europe/Bratislava'; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) {}
  return api('reminders?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: { user_id: auth.uid, tz: tz, rules: rules } }).then(function () { lastRules = key; });
}
function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return Promise.reject(new Error('Tento prehliadač nepodporuje push. Na iPhone pridajte appku na plochu (iOS 16.4 a novší).'));
  if (!CFG.vapid) return Promise.reject(new Error('V config.js chýba verejný kľúč VAPID.'));
  return Notification.requestPermission().then(function (perm) {
    if (perm !== 'granted') throw new Error('Upozornenia nie sú povolené.');
    return navigator.serviceWorker.ready;
  }).then(function (reg) {
    return reg.pushManager.getSubscription().then(function (s) { return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(CFG.vapid) }); });
  }).then(function (sub) {
    var j = sub.toJSON();
    return api('push_subs?on_conflict=endpoint', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: { user_id: auth.uid, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth } });
  }).then(function () { pushOn = true; try { localStorage.setItem(PUSHK, '1'); } catch (e) {} lastRules = ''; return uploadRules(); });
}
function disablePush() {
  pushOn = false; try { localStorage.setItem(PUSHK, '0'); } catch (e) {}
  var done = function () { return api('reminders?user_id=eq.' + auth.uid, { method: 'DELETE' }); };
  if (!('serviceWorker' in navigator)) return done();
  return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
    if (!sub) return null;
    var ep = sub.endpoint;
    return sub.unsubscribe().then(function () { return api('push_subs?endpoint=eq.' + encodeURIComponent(ep), { method: 'DELETE' }); });
  }).then(done);
}

/* ---------- účty (meno + heslo) ---------- */
// Prihlasovacie meno sa na serveri uloží ako pseudo-adresa meno@peze.invalid, žiadne e-maily sa neposielajú.
var mail = function (u) { return String(u).trim().toLowerCase() + '@peze.invalid'; };
var uname = function (e) { return String(e || '').split('@')[0]; };
var okName = function (u) { return /^[a-z0-9._-]{3,30}$/i.test(String(u).trim()); };
function fresh() { return auth && auth.expires_at < Date.now() ? refresh() : Promise.resolve(); }
function admFn(action, data) {
  return fresh().then(function () {
    return fetch(CFG.url + '/functions/v1/admin-users', { method: 'POST', headers: { apikey: CFG.anon, Authorization: 'Bearer ' + auth.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action }, data || {})) });
  }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('Chyba ' + r.status)); return j; }); });
}
function login(u, pw) {
  if (!okName(u)) return Promise.reject(new Error('Meno má 3 až 30 znakov (písmená, číslice, bodka, pomlčka, podčiarkovník).'));
  return gotrue('token?grant_type=password', { email: mail(u), password: pw }).then(setSession).catch(function (e) {
    throw new Error(/invalid|credentials/i.test(e.message) ? 'Nesprávne meno alebo heslo.' : e.message);
  }).then(function () { admin = null; return pull(); }).then(function () { P().linkUser(uname(auth.email)); });
}
function changePw(pw) {
  if (String(pw).length < 8) return Promise.reject(new Error('Heslo musí mať aspoň 8 znakov.'));
  return fresh().then(function () {
    return fetch(CFG.url + '/auth/v1/user', { method: 'PUT', headers: { apikey: CFG.anon, Authorization: 'Bearer ' + auth.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
  }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.msg || j.message || 'Heslo sa nepodarilo zmeniť.'); }); });
}
function loadUsers() { return admFn('list').then(function (j) { st.users = j.users; }); }
function whoami() { if (admin !== null || !auth) return; admin = false; admFn('whoami').then(function (j) { admin = !!j.admin; if (admin) { loadUsers().then(function () { P().render(); }); } P().render(); }).catch(function () {}); }

/* ---------- vzhľad karty ---------- */
function usersHtml() {
  var h = '<b>Správa používateľov</b><p class="mut sm">Každý používateľ má vlastné meno a heslo. Všetci zdieľajú jednu domácnosť (plán, osoby, nákup).</p>';
  (st.users || []).forEach(function (u) {
    h += '<div class="prow"><span>' + esc(u.username) + (u.admin ? ' <em class="tag">správca</em>' : '') + '</span><button class="lnk" data-sact="upw" data-id="' + u.id + '">nové heslo</button>' + (u.id === auth.uid ? '<span></span>' : '<button class="lnk" data-sact="udel" data-id="' + u.id + '">zmazať</button>') + '</div>';
  });
  h += '<div class="inl wrapx"><input id="su-name" placeholder="nové meno" autocapitalize="none" autocomplete="off"><input id="su-pass" type="text" placeholder="dočasné heslo (min. 8 znakov)" autocomplete="off"><button class="btn" data-sact="uadd">Pridať</button></div>';
  return h;
}
function card() {
  var h = '<section class="card"><b>Účet a synchronizácia</b>';
  if (!ON) return h + '<p class="mut sm">Nie je nastavená. Vyplňte <code>config.js</code>. Dovtedy appka beží len v tomto zariadení.</p></section>';
  if (!auth) {
    h += '<p class="mut sm">Prihláste sa menom a heslom, ktoré vám pridelil správca. Dáta sa budú synchronizovať medzi vašimi zariadeniami.</p>' +
      '<div class="pf"><input id="sy-user" placeholder="meno" autocapitalize="none" autocomplete="username" value="' + esc(st.email) + '"><input id="sy-pass" type="password" placeholder="heslo" autocomplete="current-password"><button class="btn" data-sact="login"' + (st.busy ? ' disabled' : '') + '>Prihlásiť</button></div>';
  } else {
    whoami();
    h += '<p class="mut sm">Prihlásený: <b>' + esc(uname(auth.email)) + '</b><br>' + (st.last ? 'Posledná synchronizácia: ' + new Date(st.last).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' }) : 'Zatiaľ nesynchronizované') + '</p>' +
      '<div class="btns"><button class="btn" data-sact="sync"' + (st.busy ? ' disabled' : '') + '>Synchronizovať</button><button class="btn alt" data-sact="out">Odhlásiť</button></div>' +
      '<b>Zmena hesla</b><div class="inl"><input id="sy-newpw" type="password" placeholder="nové heslo (min. 8 znakov)" autocomplete="new-password"><button class="btn alt" data-sact="chpw">Zmeniť</button></div>' +
      '<b>Upozornenia na pozadí</b><p class="mut sm">Server pošle upozornenie v čase jedla aj vtedy, keď je appka zatvorená. Na iPhone musí byť appka pridaná na plochu.</p>' +
      '<div class="btns">' + (pushOn ? '<button class="btn alt" data-sact="pushoff">Vypnúť upozornenia na pozadí</button>' : '<button class="btn" data-sact="pushon">Zapnúť upozornenia na pozadí</button>') + '</div>';
    if (admin) h += usersHtml();
  }
  if (st.msg) h += '<p class="sm">' + esc(st.msg) + '</p>';
  return h + '</section>';
}
function busy(p, ok) {
  st.busy = true; st.msg = '';
  return p.then(function () { if (ok) st.msg = ok; }).catch(function (e) { st.msg = e.message || String(e); }).then(function () { st.busy = false; P().render(); });
}
function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-sact]'); if (!el || !ON) return;
  var a = el.getAttribute('data-sact'), id = el.getAttribute('data-id');
  if (a === 'login') { st.email = val('sy-user').trim(); busy(login(st.email, val('sy-pass')), 'Prihlásený.'); }
  else if (a === 'sync') busy(pull().then(function () { return push(0); }), 'Synchronizované.');
  else if (a === 'out') { var tok = auth && auth.access_token; auth = null; cloud = null; admin = null; st.users = null; saveAuth(); st.msg = 'Odhlásený. Dáta zostali v tomto zariadení.'; if (tok) gotrue('logout', {}, tok).catch(function () {}); P().render(); }
  else if (a === 'chpw') busy(changePw(val('sy-newpw')), 'Heslo bolo zmenené.');
  else if (a === 'pushon') busy(enablePush(), 'Upozornenia na pozadí sú zapnuté.');
  else if (a === 'pushoff') busy(disablePush(), 'Upozornenia na pozadí sú vypnuté.');
  else if (a === 'uadd') {
    var n = val('su-name').trim(), pw = val('su-pass');
    if (!okName(n)) return busy(Promise.reject(new Error('Meno má 3 až 30 znakov (písmená, číslice, bodka, pomlčka, podčiarkovník).')));
    busy(admFn('create', { username: n.toLowerCase(), password: pw }).then(loadUsers), 'Používateľ ' + n + ' bol vytvorený. Odovzdajte mu meno a dočasné heslo, nech si ho zmení.');
  } else if (a === 'udel') busy(admFn('delete', { id: id }).then(loadUsers), 'Používateľ bol zmazaný aj s dátami.');
  else if (a === 'upw') { var np = window.prompt ? window.prompt('Nové dočasné heslo (min. 8 znakov):') : ''; if (np) busy(admFn('password', { id: id, password: np }), 'Heslo bolo zmenené.'); }
});
function $(s) { return document.querySelector(s); }

function init() {
  if (!ON) return;
  var S = P().S; S._ts = S._ts || {};
  KEYS.forEach(function (k) { snap[k] = JSON.stringify(S[k]); });
  ready = true;
  handleHash().then(function () { P().render(); return pull(); }).then(function () { if (auth) P().linkUser(uname(auth.email)); P().render(); return pushOn ? uploadRules() : null; }).catch(function (e) { st.msg = e.message; });
  setInterval(function () { if (!document.hidden) pull().catch(function () {}); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) pull().catch(function () {}); });
}
window.PEZE_SYNC = { card: card, init: init, onSave: onSave, user: function () { return auth ? uname(auth.email) : ''; }, _test: { payload: payload } };
})();

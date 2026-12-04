(function () {
  "use strict";
  var VERSION = "0.3.0", API = "";
  var $ = function (i) { return document.getElementById(i); };
  var S = { email: "", id: "", token: "", kp: null, avatar: "", contacts: {}, names: {}, msgs: {}, peer: null, ttl: 0, since: 0, cur: "home", timer: null, busy: false, hiddenAt: 0 };
  var TTL = [0, 3600, 86400];
  var ACC = [["#6C5CE7", "#00A8A0"], ["#E84393", "#FD9644"], ["#0984E3", "#00CEC9"], ["#27AE60", "#BADC58"], ["#2D3436", "#7F8C8D"]];
  var BGS = ["none", "linear-gradient(160deg,#E8E4FF,#D9F5F2)", "linear-gradient(160deg,#FFE9F1,#FFF3E0)", "linear-gradient(160deg,#E3F2FF,#E6FBF3)", "#0B0B16", "repeating-linear-gradient(45deg,rgba(108,92,231,.09) 0 12px,transparent 12px 24px)"];

  function ls(k, v) {
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    return null;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function digits(s) {
    return String(s).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 1776; }).replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 1632; }).replace(/\D/g, "");
  }
  function errText(code) { var k = "e_" + code; return T(k) !== k ? T(k) : T("e_network"); }

  // ---------- ظاهر ----------
  var U = ls("sisi_ui") || { theme: "system", accent: 0, bg: 0, lang: "fa", bgImg: "" };
  function saveUI() { ls("sisi_ui", U); }
  function applyUI() {
    var r = document.documentElement;
    if (U.theme === "system") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", U.theme);
    var a = ACC[U.accent] || ACC[0];
    r.style.setProperty("--violet", a[0]); r.style.setProperty("--teal", a[1]);
    var bg = U.bg === -1 && U.bgImg ? "url(" + U.bgImg + ") center/cover" : (BGS[U.bg] || "none");
    r.style.setProperty("--chatbg", bg);
  }
  function swatches() {
    var A = $("accents"), B = $("bgs"); A.textContent = ""; B.textContent = "";
    ACC.forEach(function (a, i) {
      var b = el("button", i === U.accent ? "on" : ""); b.type = "button"; b.style.background = "linear-gradient(135deg," + a[0] + "," + a[1] + ")";
      b.addEventListener("click", function () { U.accent = i; saveUI(); applyUI(); swatches(); }); A.appendChild(b);
    });
    BGS.forEach(function (g, i) {
      var b = el("button", i === U.bg ? "on" : ""); b.type = "button"; b.style.background = g === "none" ? "var(--surface)" : g; b.style.border = "1.5px solid var(--line)";
      b.addEventListener("click", function () { U.bg = i; saveUI(); applyUI(); swatches(); }); B.appendChild(b);
    });
    var p = el("button", "ph" + (U.bg === -1 ? " on" : ""), T("bgPhoto")); p.type = "button";
    p.addEventListener("click", function () { $("f-bg").click(); }); B.appendChild(p);
  }
  function refreshText() {
    window.applyLang(U.lang);
    $("b-pin").textContent = lock() ? T("removeLock") : T("setLock");
    $("b-ttl").textContent = T("ttl" + S.ttl);
    $("ab-ver").textContent = T("version") + " " + VERSION;
    $("sel-lang").value = U.lang; $("sel-theme").value = U.theme;
    if (window.sisiRelabel) window.sisiRelabel();
    swatches();
    if (S.id) { render(); if (S.peer) headChat(); }
  }
  function img(file, max, q, sq) {
    return new Promise(function (res) {
      var r = new FileReader();
      r.onload = function () {
        var im = new Image();
        im.onload = function () {
          var w = im.width, h = im.height, sx = 0, sy = 0;
          if (sq) { var m = Math.min(w, h); sx = (w - m) / 2; sy = (h - m) / 2; w = h = m; }
          var s = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas");
          c.width = Math.round(w * s); c.height = Math.round(h * s);
          c.getContext("2d").drawImage(im, sx, sy, w, h, 0, 0, c.width, c.height);
          res(c.toDataURL("image/jpeg", q));
        };
        im.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }

  // ---------- رمزنگاری سرتاسری ----------
  //#crypto
  var b64 = function (b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); };
  var unb64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open("sisi", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("k"); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = rej;
    });
  }
  function kv(k, v) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var s = db.transaction("k", v === undefined ? "readonly" : "readwrite").objectStore("k");
        var q = v === undefined ? s.get(k) : s.put(v, k);
        q.onsuccess = function () { res(q.result); };
        q.onerror = rej;
      });
    });
  }
  function ensureKeys() {
    return kv("kp:" + S.email).then(function (kp) {
      if (kp) return kp;
      return crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveKey"]).then(function (k) {
        return crypto.subtle.exportKey("raw", k.publicKey).then(function (raw) {
          var o = { priv: k.privateKey, pub: b64(raw) };
          return kv("kp:" + S.email, o).then(function () { return o; });
        });
      });
    });
  }
  function shared(peerPub) {
    return crypto.subtle.importKey("raw", unb64(peerPub), { name: "ECDH", namedCurve: "P-256" }, false, []).then(function (pk) {
      return crypto.subtle.deriveKey({ name: "ECDH", public: pk }, S.kp.priv, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    });
  }
  function enc(peerPub, text) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return shared(peerPub).then(function (k) {
      return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, new TextEncoder().encode(text));
    }).then(function (ct) { return b64(iv) + "." + b64(ct); });
  }
  function dec(peerPub, packed) {
    var p = String(packed).split(".");
    return shared(peerPub).then(function (k) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(p[0]) }, k, unb64(p[1]));
    }).then(function (pt) { return new TextDecoder().decode(pt); }).catch(function () { return null; });
  }
  function fp(a, b) {
    var s = [a, b].sort().join("|");
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function (h) {
      var x = Array.prototype.map.call(new Uint8Array(h).slice(0, 10), function (n) { return ("0" + n.toString(16)).slice(-2); }).join("");
      return x.match(/.{4}/g).join(" ");
    });
  }
  //#end

  function api(m, p, b) {
    return fetch(API + p, { method: m, headers: { "content-type": "application/json", authorization: "Bearer " + S.token }, body: b ? JSON.stringify(b) : undefined })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: "network" }; })
      .then(function (r) { if (r.error === "unauthorized") out(); return r; });
  }
  function out() { clearTimeout(S.timer); S.id = ""; window.sisiLogout(); }
  function save() { ls("m:" + S.email, S.msgs); ls("s:" + S.email, S.since); }
  function dname(c) { return S.names[c.id] || c.email; }
  function avEl(c, big) {
    var a = el("div", "av" + (big ? " big" : ""));
    if (c.avatar) { var i = el("img"); i.src = c.avatar; i.alt = ""; a.appendChild(i); } else a.textContent = (dname(c)[0] || "?").toUpperCase();
    return a;
  }

  // ---------- ناوبری (دکمه‌ی بازگشت اندروید هم کار می‌کند) ----------
  function go(id) { if (id !== "lock") S.cur = id; window.sisiShow(id); }
  function nav(id) { history.pushState({ s: id }, ""); go(id); }
  function leaveChat() { S.peer = null; $("msgs").dataset.init = ""; go("home"); render(); }
  window.addEventListener("popstate", function () {
    if (!S.id) return;
    if (S.cur === "about") go("settings");
    else if (S.cur === "chat") leaveChat();
    else if (S.cur === "settings") go("home");
  });
  ["b-cback", "b-cback2", "b-sback", "b-sback0", "b-aback", "b-aback0"].forEach(function (id) {
    $(id).addEventListener("click", function () { history.back(); });
  });

  // ---------- قفل برنامه ----------
  var Bio = null;
  try { if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) Bio = Capacitor.registerPlugin("BiometricAuthNative"); } catch (e) {}
  var lock = function () { return ls("sisi_lock"); };
  function bioOK() { return Bio ? Bio.checkBiometry().then(function (r) { return !!r.isAvailable; }).catch(function () { return false; }) : Promise.resolve(false); }
  function bioAuth() {
    return Bio.authenticate({ reason: T("bioReason"), cancelTitle: T("cancel"), allowDeviceCredential: false, androidTitle: T("bio") })
      .then(function () { return true; }).catch(function () { return false; });
  }
  function pbk(pin, salt) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]).then(function (k) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: 150000 }, k, 256);
    }).then(b64);
  }
  var LM = { mode: "unlock", first: "", done: null };
  function lockUI(mode, done) {
    LM.mode = mode; LM.done = done; LM.first = "";
    $("lk-in").value = ""; $("lk-err").textContent = ""; $("lk-title").textContent = T(mode);
    var useBio = mode === "unlock" && lock() && lock().bio && Bio;
    $("lk-bio").hidden = !useBio; $("lk-cancel").hidden = mode === "unlock";
    window.sisiShow("lock");
    if (useBio) tryBio(); else $("lk-in").focus();
  }
  function tryBio() { bioAuth().then(function (ok) { if (ok) LM.done(); }); }
  $("lk-bio").addEventListener("click", tryBio);
  $("lk-cancel").addEventListener("click", function () { go("settings"); });
  $("f-lock").addEventListener("submit", function (e) {
    e.preventDefault();
    var pin = digits($("lk-in").value), err = $("lk-err");
    if (pin.length < 4) { err.textContent = T("pinShort"); return; }
    if (LM.mode === "unlock") {
      pbk(pin, lock().salt).then(function (h) { if (h === lock().hash) LM.done(); else { err.textContent = T("pinWrong"); $("lk-in").value = ""; } });
    } else if (LM.mode === "set1") {
      var d = LM.done; lockUI("set2", d); LM.first = pin;
    } else if (pin !== LM.first) {
      err.textContent = T("pinMismatch"); setTimeout(function () { lockUI("set1", null); }, 900);
    } else {
      var salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      pbk(pin, salt).then(function (h) { ls("sisi_lock", { salt: salt, hash: h, bio: false }); openSettings(true); });
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { S.hiddenAt = Date.now(); return; }
    if (S.id && lock() && Date.now() - S.hiddenAt > 30000) lockUI("unlock", function () { go(S.cur); });
    else if (S.id) sync();
  });

  // ---------- تنظیمات ----------
  function drawProfile() {
    var a = $("st-av"); a.textContent = "";
    if (S.avatar) { var i = el("img"); i.src = S.avatar; i.alt = ""; a.appendChild(i); } else a.textContent = (S.email[0] || "?").toUpperCase();
    $("b-avrm").hidden = !S.avatar;
  }
  function openSettings(replace) {
    $("st-email").textContent = S.email; drawProfile(); refreshText();
    $("bio-row").hidden = true;
    if (lock()) bioOK().then(function (ok) { $("bio-row").hidden = !ok; $("bio").checked = !!(lock() && lock().bio); });
    fp(S.kp.pub, S.kp.pub).then(function (f) { $("st-fp").textContent = T("myKey") + f; });
    if (replace) go("settings"); else nav("settings");
  }
  $("b-set").addEventListener("click", function () { openSettings(false); });
  $("b-about").addEventListener("click", function () { nav("about"); });
  $("b-pin").addEventListener("click", function () { if (lock()) { ls("sisi_lock", null); openSettings(true); } else lockUI("set1", null); });
  $("bio").addEventListener("change", function () {
    var c = $("bio").checked, l = lock();
    if (!l) return;
    if (!c) { l.bio = false; ls("sisi_lock", l); return; }
    bioAuth().then(function (ok) { l.bio = ok; ls("sisi_lock", l); $("bio").checked = ok; });
  });
  $("b-out").addEventListener("click", function () { api("POST", "/api/logout").then(out); });
  $("sel-lang").addEventListener("change", function () { U.lang = $("sel-lang").value; saveUI(); refreshText(); });
  $("sel-theme").addEventListener("change", function () { U.theme = $("sel-theme").value; saveUI(); applyUI(); });
  $("b-av").addEventListener("click", function () { $("f-av").click(); });
  $("f-av").addEventListener("change", function () {
    var f = $("f-av").files[0]; if (!f) return;
    img(f, 160, 0.75, true).then(function (d) { return api("PUT", "/api/profile", { avatar: d }).then(function (r) { if (r.ok) { S.avatar = d; drawProfile(); } }); });
    $("f-av").value = "";
  });
  $("b-avrm").addEventListener("click", function () { api("PUT", "/api/profile", { avatar: "" }).then(function (r) { if (r.ok) { S.avatar = ""; drawProfile(); } }); });
  $("f-bg").addEventListener("change", function () {
    var f = $("f-bg").files[0]; if (!f) return;
    img(f, 900, 0.6, false).then(function (d) { U.bgImg = d; U.bg = -1; saveUI(); applyUI(); swatches(); });
    $("f-bg").value = "";
  });
  function invite() {
    var text = T("inviteText") + "\nhttps://github.com/hashemisrh/sisi-messenger/releases/latest";
    if (navigator.share) navigator.share({ text: text }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { alert(T("copied")); }, function () { prompt("", text); });
    else prompt("", text);
  }
  $("b-inv").addEventListener("click", invite);
  $("b-inv2").addEventListener("click", invite);

  // ---------- مخاطبان و فهرست ----------
  function loadContacts() {
    return api("GET", "/api/contacts").then(function (r) { if (r.ok) r.contacts.forEach(function (c) { S.contacts[c.id] = c; }); });
  }
  function msgsOf(id) {
    return Object.keys(S.msgs).map(function (k) { return S.msgs[k]; }).filter(function (m) { return m.peer === id; }).sort(function (a, b) { return a.ts - b.ts; });
  }
  function render() {
    var now = Date.now();
    Object.keys(S.msgs).forEach(function (k) { if (S.msgs[k].exp && S.msgs[k].exp < now) delete S.msgs[k]; });
    var rows = Object.keys(S.contacts).map(function (id) {
      var ms = msgsOf(id);
      return { c: S.contacts[id], last: ms[ms.length - 1], unread: ms.filter(function (m) { return !m.out && !m.read; }).length };
    }).sort(function (a, b) { return (b.last ? b.last.ts : 0) - (a.last ? a.last.ts : 0); });
    var L = $("list"); L.textContent = "";
    rows.forEach(function (r) {
      var it = el("div", "item"), mid = el("div", "mid");
      it.appendChild(avEl(r.c));
      var nm = el("b", "nm", dname(r.c)); if (!S.names[r.c.id]) nm.style.direction = "ltr"; mid.appendChild(nm);
      if (S.names[r.c.id]) mid.appendChild(el("span", "em", r.c.email));
      mid.appendChild(el("span", "pv", r.last ? r.last.text : T("startChat")));
      it.appendChild(mid);
      if (r.unread) it.appendChild(el("span", "badge", String(r.unread)));
      it.addEventListener("click", function () { openChat(r.c.id); });
      L.appendChild(it);
    });
    $("empty").hidden = rows.length > 0;
    if (S.peer && S.cur === "chat") renderChat();
  }
  $("b-add").addEventListener("click", function () { $("f-add").hidden = !$("f-add").hidden; $("e-add").textContent = ""; if (!$("f-add").hidden) $("add-email").focus(); });
  $("f-add").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = $("add-email").value.trim().toLowerCase(), n = $("add-name").value.trim();
    api("POST", "/api/contacts", { email: v }).then(function (r) {
      if (!r.ok) { $("e-add").textContent = errText(r.error); return; }
      S.contacts[r.contact.id] = r.contact;
      if (n) { S.names[r.contact.id] = n; ls("n:" + S.email, S.names); }
      $("add-email").value = ""; $("add-name").value = ""; $("f-add").hidden = true; render(); openChat(r.contact.id);
    });
  });

  // ---------- گفتگو ----------
  function headChat() {
    var c = S.contacts[S.peer]; if (!c) return;
    $("c-name").textContent = dname(c); $("c-sub").textContent = c.email; $("b-ttl").textContent = T("ttl" + S.ttl);
  }
  function openChat(id) {
    S.peer = id; $("e-chat").textContent = ""; headChat(); nav("chat"); renderChat();
    loadContacts().then(function () { if (S.peer === id) { headChat(); $("e-chat").textContent = S.contacts[id].publicKey ? "" : T("noKey"); } });
    markRead();
  }
  $("c-who").addEventListener("click", function () {
    var c = S.contacts[S.peer]; if (!c) return;
    var n = prompt(T("rename"), S.names[c.id] || "");
    if (n === null) return;
    n = n.trim(); if (n) S.names[c.id] = n; else delete S.names[c.id];
    ls("n:" + S.email, S.names); headChat(); render();
  });
  function renderChat() {
    var box = $("msgs"), near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    box.textContent = "";
    msgsOf(S.peer).forEach(function (m) {
      var b = el("div", "bub " + (m.out ? "out" : "in")), t = el("div", "t", m.text);
      t.dir = "auto"; b.appendChild(t);
      var meta = el("div", "meta", new Date(m.ts).toLocaleTimeString(getLang() === "en" ? "en-GB" : "fa-IR", { hour: "2-digit", minute: "2-digit" }) + (m.exp ? " ⏱" : ""));
      if (m.out) meta.appendChild(el("span", "tick" + (m.read ? " read" : ""), m.del || m.read ? " ✓✓" : " ✓"));
      b.appendChild(meta); box.appendChild(b);
    });
    if (near || !box.dataset.init) { box.scrollTop = box.scrollHeight; box.dataset.init = "1"; }
  }
  $("b-ttl").addEventListener("click", function () { S.ttl = (S.ttl + 1) % 3; $("b-ttl").textContent = T("ttl" + S.ttl); });
  $("b-fp").addEventListener("click", function () {
    var c = S.contacts[S.peer];
    if (!c || !c.publicKey) return;
    fp(S.kp.pub, c.publicKey).then(function (f) { alert(T("secCode") + "\n\n" + f + "\n\n" + T("secHint")); });
  });
  $("f-send").addEventListener("submit", function (e) {
    e.preventDefault();
    var t = $("msg").value.trim(), c = S.contacts[S.peer];
    if (!t || !c) return;
    if (!c.publicKey) { $("e-chat").textContent = T("noKey"); return; }
    $("msg").value = ""; $("msg").focus();
    enc(c.publicKey, t).then(function (ct) { return api("POST", "/api/messages", { to: c.id, ciphertext: ct, ttlSeconds: TTL[S.ttl] }); }).then(function (r) {
      if (!r.ok) { $("msg").value = t; $("e-chat").textContent = T("sendFail"); return; }
      $("e-chat").textContent = "";
      S.msgs[r.id] = { id: r.id, peer: c.id, out: true, text: t, ts: r.createdAt, exp: TTL[S.ttl] ? r.createdAt + TTL[S.ttl] * 1000 : null };
      save(); render(); setTimeout(sync, 700);
    });
  });
  function markRead() {
    if (!S.peer || S.cur !== "chat" || document.hidden) return;
    var ids = msgsOf(S.peer).filter(function (m) { return !m.out && !m.read; }).map(function (m) { return m.id; });
    if (!ids.length) return;
    api("POST", "/api/messages/read", { ids: ids }).then(function (r) {
      if (r.ok) { ids.forEach(function (i) { if (S.msgs[i]) S.msgs[i].read = Date.now(); }); save(); render(); }
    });
  }

  // ---------- همگام‌سازی (در گفتگوی باز سریع‌تر) ----------
  function sync() {
    if (document.hidden || S.busy || !S.id) return;
    S.busy = true;
    api("GET", "/api/messages/sync?since=" + Math.max(0, S.since - 1)).then(function (r) {
      if (!r.ok) return;
      var jobs = r.messages.map(function (m) {
        var mine = m.from === S.id, peer = mine ? m.to : m.from, old = S.msgs[m.id];
        if (old) { old.del = m.deliveredAt; old.read = m.readAt; return null; }
        var need = S.contacts[peer] ? Promise.resolve() : loadContacts();
        return need.then(function () {
          var c = S.contacts[peer];
          return c && c.publicKey ? dec(c.publicKey, m.ciphertext) : null;
        }).then(function (t) {
          S.msgs[m.id] = { id: m.id, peer: peer, out: mine, text: t === null ? T("unreadable") : t, ts: m.createdAt, del: m.deliveredAt, read: m.readAt, exp: m.expiresAt };
        });
      });
      return Promise.all(jobs).then(function () {
        r.messages.forEach(function (m) { if (m.updatedAt > S.since) S.since = m.updatedAt; });
        save(); render(); markRead();
      });
    }).then(function () { S.busy = false; }, function () { S.busy = false; });
  }
  function loop() {
    clearTimeout(S.timer);
    S.timer = setTimeout(function () { sync(); loop(); }, S.cur === "chat" ? 1500 : 4000);
  }

  // ---------- شروع ----------
  function boot() {
    go("home");
    api("GET", "/api/me").then(function (r) {
      if (!r.ok) return;
      S.id = r.user.id; S.avatar = r.user.avatar || "";
      return ensureKeys().then(function (kp) {
        S.kp = kp; return api("PUT", "/api/key", { publicKey: kp.pub });
      }).then(loadContacts).then(function () { render(); sync(); loop(); });
    });
  }
  window.sisiStart = function (email) {
    S.email = email; S.token = localStorage.getItem("sisi_token") || "";
    S.msgs = ls("m:" + email) || {}; S.since = ls("s:" + email) || 0; S.names = ls("n:" + email) || {}; S.contacts = {};
    API = window.SISI_API; refreshText();
    if (lock()) lockUI("unlock", boot); else boot();
  };
  applyUI();
})();

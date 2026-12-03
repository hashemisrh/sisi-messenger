(function () {
  "use strict";
  var API = "";
  var $ = function (i) { return document.getElementById(i); };
  var S = { email: "", id: "", token: "", kp: null, contacts: {}, msgs: {}, peer: null, ttl: 0, since: 0, cur: "home", timer: null, busy: false, hiddenAt: 0 };
  var TTL = [0, 3600, 86400], TTL_LABEL = ["⏱ خاموش", "⏱ ۱ ساعت", "⏱ ۲۴ ساعت"];
  var ERR = { not_found: "این ایمیل هنوز در sisi ثبت‌نام نکرده است.", self: "این ایمیل خودت است.", invalid_email: "ایمیل معتبر نیست.", network: "اتصال برقرار نشد." };

  function ls(k, v) {
    try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    return null;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function digits(s) {
    return String(s).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 1776; }).replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 1632; }).replace(/\D/g, "");
  }
  function go(id) { if (id !== "lock") S.cur = id; window.sisiShow(id); }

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
  // هر دستگاه یک جفت‌کلید دارد؛ کلید خصوصی غیرقابل‌استخراج است و هرگز از دستگاه بیرون نمی‌رود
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
  function out() { clearInterval(S.timer); S.id = ""; window.sisiLogout(); }
  function save() { ls("m:" + S.email, S.msgs); ls("s:" + S.email, S.since); }

  // ---------- قفل برنامه ----------
  var Bio = null;
  try { if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) Bio = Capacitor.registerPlugin("BiometricAuthNative"); } catch (e) {}
  var lock = function () { return ls("sisi_lock"); };
  function bioOK() { return Bio ? Bio.checkBiometry().then(function (r) { return !!r.isAvailable; }).catch(function () { return false; }) : Promise.resolve(false); }
  function bioAuth() {
    return Bio.authenticate({ reason: "ورود به sisi", cancelTitle: "انصراف", allowDeviceCredential: false, androidTitle: "ورود با اثر انگشت" })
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
    $("lk-in").value = ""; $("lk-err").textContent = "";
    $("lk-title").textContent = { unlock: "رمز را وارد کن", set1: "رمز جدید (۴ تا ۶ رقم)", set2: "رمز را دوباره بنویس" }[mode];
    $("lk-bio").hidden = !(mode === "unlock" && lock() && lock().bio && Bio);
    $("lk-cancel").hidden = mode === "unlock";
    window.sisiShow("lock");
    if (mode === "unlock" && lock() && lock().bio && Bio) tryBio(); else $("lk-in").focus();
  }
  function tryBio() { bioAuth().then(function (ok) { if (ok) LM.done(); }); }
  $("lk-bio").addEventListener("click", tryBio);
  $("lk-cancel").addEventListener("click", function () { openSettings(); });
  $("f-lock").addEventListener("submit", function (e) {
    e.preventDefault();
    var pin = digits($("lk-in").value), err = $("lk-err");
    if (pin.length < 4) { err.textContent = "رمز باید ۴ تا ۶ رقم باشد."; return; }
    if (LM.mode === "unlock") {
      pbk(pin, lock().salt).then(function (h) { if (h === lock().hash) LM.done(); else { err.textContent = "رمز درست نیست."; $("lk-in").value = ""; } });
    } else if (LM.mode === "set1") {
      LM.first = pin; lockUI("set2", LM.done); LM.first = pin;
    } else if (pin !== LM.first) {
      err.textContent = "رمزها یکی نبود. دوباره شروع کن."; setTimeout(function () { lockUI("set1", LM.done); }, 900);
    } else {
      var salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      pbk(pin, salt).then(function (h) { ls("sisi_lock", { salt: salt, hash: h, bio: false }); openSettings(); });
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { S.hiddenAt = Date.now(); return; }
    if (S.id && lock() && Date.now() - S.hiddenAt > 30000) lockUI("unlock", function () { go(S.cur); });
    else if (S.id) sync();
  });

  // ---------- تنظیمات ----------
  function openSettings() {
    $("st-email").textContent = S.email;
    $("b-pin").textContent = lock() ? "حذف رمز قفل" : "تنظیم رمز قفل برنامه";
    $("bio-row").hidden = true;
    if (lock()) bioOK().then(function (ok) { $("bio-row").hidden = !ok; $("bio").checked = !!(lock() && lock().bio); });
    fp(S.kp.pub, S.kp.pub).then(function (f) { $("st-fp").textContent = "اثر انگشت کلید شما: " + f; });
    go("settings");
  }
  $("b-set").addEventListener("click", openSettings);
  $("b-sback").addEventListener("click", function () { go("home"); });
  $("b-pin").addEventListener("click", function () {
    if (lock()) { ls("sisi_lock", null); openSettings(); } else lockUI("set1", null);
  });
  $("bio").addEventListener("change", function () {
    var c = $("bio").checked, l = lock();
    if (!l) return;
    if (!c) { l.bio = false; ls("sisi_lock", l); return; }
    bioAuth().then(function (ok) { l.bio = ok; ls("sisi_lock", l); $("bio").checked = ok; });
  });
  $("b-out").addEventListener("click", function () { api("POST", "/api/logout").then(out); });

  // ---------- مخاطبان و فهرست ----------
  function loadContacts() {
    return api("GET", "/api/contacts").then(function (r) {
      if (r.ok) r.contacts.forEach(function (c) { S.contacts[c.id] = c; });
    });
  }
  function msgsOf(id) {
    return Object.keys(S.msgs).map(function (k) { return S.msgs[k]; })
      .filter(function (m) { return m.peer === id; }).sort(function (a, b) { return a.ts - b.ts; });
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
      it.appendChild(el("div", "av", r.c.email[0].toUpperCase()));
      var nm = el("b", "nm", r.c.email); nm.dir = "ltr"; mid.appendChild(nm);
      mid.appendChild(el("span", "pv", r.last ? r.last.text : "گفتگو را شروع کن"));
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
    var v = $("add-email").value.trim().toLowerCase();
    api("POST", "/api/contacts", { email: v }).then(function (r) {
      if (!r.ok) { $("e-add").textContent = ERR[r.error] || ERR.network; return; }
      S.contacts[r.contact.id] = r.contact; $("add-email").value = ""; $("f-add").hidden = true; render(); openChat(r.contact.id);
    });
  });

  // ---------- گفتگو ----------
  function openChat(id) {
    S.peer = id; $("e-chat").textContent = "";
    $("c-name").textContent = S.contacts[id].email; $("b-ttl").textContent = TTL_LABEL[S.ttl];
    go("chat"); renderChat();
    loadContacts().then(function () { if (S.peer === id) $("e-chat").textContent = S.contacts[id].publicKey ? "" : "این مخاطب هنوز اپ را باز نکرده؛ تا آن موقع نمی‌توانی برایش پیام رمزشده بفرستی."; });
    markRead();
  }
  function renderChat() {
    var box = $("msgs"), near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    box.textContent = "";
    msgsOf(S.peer).forEach(function (m) {
      var b = el("div", "bub " + (m.out ? "out" : "in")), t = el("div", "t", m.text);
      t.dir = "auto"; b.appendChild(t);
      var meta = el("div", "meta", new Date(m.ts).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }) + (m.exp ? " ⏱" : ""));
      if (m.out) { var tk = el("span", "tick" + (m.read ? " read" : ""), m.del || m.read ? " ✓✓" : " ✓"); meta.appendChild(tk); }
      b.appendChild(meta); box.appendChild(b);
    });
    if (near || !box.dataset.init) { box.scrollTop = box.scrollHeight; box.dataset.init = "1"; }
  }
  $("b-cback").addEventListener("click", function () { S.peer = null; $("msgs").dataset.init = ""; go("home"); render(); });
  $("b-ttl").addEventListener("click", function () { S.ttl = (S.ttl + 1) % 3; $("b-ttl").textContent = TTL_LABEL[S.ttl]; });
  $("b-fp").addEventListener("click", function () {
    var c = S.contacts[S.peer];
    if (!c || !c.publicKey) return;
    fp(S.kp.pub, c.publicKey).then(function (f) { alert("کد امنیتی این گفتگو:\n\n" + f + "\n\nاگر همین کد روی گوشی مخاطب هم دیده شود، گفتگوی شما امن است."); });
  });
  $("f-send").addEventListener("submit", function (e) {
    e.preventDefault();
    var t = $("msg").value.trim(), c = S.contacts[S.peer];
    if (!t || !c) return;
    if (!c.publicKey) { $("e-chat").textContent = "این مخاطب هنوز کلیدی ندارد."; return; }
    $("msg").value = "";
    enc(c.publicKey, t).then(function (ct) { return api("POST", "/api/messages", { to: c.id, ciphertext: ct, ttlSeconds: TTL[S.ttl] }); }).then(function (r) {
      if (!r.ok) { $("msg").value = t; $("e-chat").textContent = "ارسال نشد. دوباره امتحان کن."; return; }
      $("e-chat").textContent = "";
      S.msgs[r.id] = { id: r.id, peer: c.id, out: true, text: t, ts: r.createdAt, exp: TTL[S.ttl] ? r.createdAt + TTL[S.ttl] * 1000 : null };
      save(); render();
    });
  });

  function markRead() {
    if (!S.peer || S.cur !== "chat" || document.hidden) return;
    var ids = msgsOf(S.peer).filter(function (m) { return !m.out && !m.read; }).map(function (m) { return m.id; });
    if (!ids.length) return;
    api("POST", "/api/messages/read", { ids: ids }).then(function (r) {
      if (r.ok) { ids.forEach(function (i) { S.msgs[i].read = Date.now(); }); save(); render(); }
    });
  }

  // ---------- همگام‌سازی ----------
  function sync() {
    if (document.hidden || S.busy || !S.id) return;
    S.busy = true;
    api("GET", "/api/messages/sync?since=" + Math.max(0, S.since - 1)).then(function (r) {
      if (!r.ok) { S.busy = false; return; }
      var jobs = r.messages.map(function (m) {
        var mine = m.from === S.id, peer = mine ? m.to : m.from, old = S.msgs[m.id];
        if (old) { old.del = m.deliveredAt; old.read = m.readAt; return null; }
        var need = S.contacts[peer] ? Promise.resolve() : loadContacts();
        return need.then(function () {
          var c = S.contacts[peer];
          return c && c.publicKey ? dec(c.publicKey, m.ciphertext) : null;
        }).then(function (t) {
          S.msgs[m.id] = { id: m.id, peer: peer, out: mine, text: t === null ? "🔒 این پیام قابل خواندن نیست" : t, ts: m.createdAt, del: m.deliveredAt, read: m.readAt, exp: m.expiresAt };
        });
      });
      return Promise.all(jobs).then(function () {
        r.messages.forEach(function (m) { if (m.updatedAt > S.since) S.since = m.updatedAt; });
        save(); render(); markRead();
      });
    }).then(function () { S.busy = false; }, function () { S.busy = false; });
  }

  // ---------- شروع ----------
  function boot() {
    go("home");
    api("GET", "/api/me").then(function (r) {
      if (!r.ok) return;
      S.id = r.user.id;
      return ensureKeys().then(function (kp) {
        S.kp = kp;
        return api("PUT", "/api/key", { publicKey: kp.pub });
      }).then(loadContacts).then(function () {
        render(); sync();
        clearInterval(S.timer); S.timer = setInterval(sync, 4000);
      });
    });
  }
  window.sisiStart = function (email) {
    S.email = email; S.token = localStorage.getItem("sisi_token") || "";
    S.msgs = ls("m:" + email) || {}; S.since = ls("s:" + email) || 0; S.contacts = {};
    API = window.SISI_API;
    if (lock()) lockUI("unlock", boot); else boot();
  };
})();

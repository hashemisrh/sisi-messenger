(function () {
  "use strict";
  var VERSION = "0.5.18", API = "";
  var $ = function (i) { return document.getElementById(i); };
  var S = { email: "", id: "", token: "", kp: null, avatar: "", contacts: {}, names: {}, msgs: {}, peer: null, ttl: 0, since: 0, cur: "home", timer: null, busy: false, hiddenAt: 0 };
  var IS_NATIVE = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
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
    [["b-home-menu","mainMenu"],["b-attach","attachments"],["b-sticker","sticker"],["b-send","send"]].forEach(function (item) {
      $(item[0]).setAttribute("aria-label",T(item[1]));
      $(item[0]).title=T(item[1]);
    });
    $("b-pin").textContent = lock() ? T("removeLock") : T("setLock");
    $("b-ttl").textContent = T("ttl" + S.ttl);
    $("ab-ver").textContent = T("version") + " " + VERSION;
    $("ab-diag").textContent = "app " + VERSION + " | native: " + IS_NATIVE + " | SisiNative: " + !!Nat;
    labelVoiceButton();
    $("sel-lang").value = U.lang; $("sel-theme").value = U.theme;
    if (window.sisiRelabel) window.sisiRelabel();
    swatches();
    drawNet(); drawBackupBar();
    if (S.id) { render(); if (S.peer) headChat(); }
  }
  function img(file, max, q, sq) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onerror = rej;
      r.onload = function () {
        var im = new Image();
        im.onerror = rej;
        im.onload = function () {
          var w = im.width, h = im.height, sx = 0, sy = 0;
          if (sq) { var m = Math.min(w, h); sx = (w - m) / 2; sy = (h - m) / 2; w = h = m; }
          var s = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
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
  var b64 = function (b) {
    var bytes = new Uint8Array(b), binary = "";
    for (var i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  };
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
        var tx = db.transaction("k", v === undefined ? "readonly" : "readwrite");
        var store = tx.objectStore("k");
        var q = v === undefined ? store.get(k) : v === null ? store.delete(k) : store.put(v, k);
        tx.oncomplete = function () { db.close(); res(q.result); };
        tx.onabort = function () { db.close(); rej(tx.error); };
      });
    });
  }
  function newKeys() {
    return crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]).then(function (k) {
      return crypto.subtle.exportKey("raw", k.publicKey).then(function (raw) {
        var o = { priv: k.privateKey, pub: b64(raw) };
        return kv("kp:" + S.email, o).then(function () { return o; });
      });
    });
  }
  function wrapKey(pw, salt) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]).then(function (k) {
      return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: 200000 }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    });
  }
  // پشتیبان رمزشده با رمز بازیابی؛ سرور فقط یک متن نامفهوم نگه می‌دارد
  function makeBackup(pw) {
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    return Promise.all([wrapKey(pw, salt), crypto.subtle.exportKey("pkcs8", S.kp.priv)]).then(function (a) {
      var plain = new TextEncoder().encode(JSON.stringify({ k: b64(a[1]), p: S.kp.pub }));
      return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, a[0], plain);
    }).then(function (ct) { return b64(salt) + "." + b64(iv) + "." + b64(ct); });
  }
  function openBackup(pw, blob) {
    var p = String(blob).split(".");
    return wrapKey(pw, unb64(p[0])).then(function (k) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(p[1]) }, k, unb64(p[2]));
    }).then(function (pt) {
      var o = JSON.parse(new TextDecoder().decode(pt));
      return crypto.subtle.importKey("pkcs8", unb64(o.k), { name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]).then(function (priv) { return { priv: priv, pub: o.p }; });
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

  var NET = { fails: 0, off: false };
  function drawNet() {
    var off = NET.off || !navigator.onLine;
    Array.prototype.forEach.call(document.querySelectorAll(".neti"), function (n) { n.classList.toggle("off", off); });
    Array.prototype.forEach.call(document.querySelectorAll(".netbar.net"), function (n) { n.hidden = !off; n.textContent = navigator.onLine ? T("netServer") : T("netOff"); });
  }
  function netState(ok) { NET.fails = ok ? 0 : NET.fails + 1; NET.off = NET.fails >= 2; drawNet(); }
  window.addEventListener("online", function () { NET.fails = 0; NET.off = false; drawNet(); if (S.id) sync(); });
  window.addEventListener("offline", drawNet);
  function req(m, p, b, auth) {
    var longTransfer = p.startsWith("/api/messages/file") || p.includes("&file=1") || b && b.kind === "file";
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, longTransfer ? 90000 : 15000);
    var h = { "content-type": "application/json" }; if (auth) h.authorization = "Bearer " + S.token;
    return fetch(API + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (r) { clearTimeout(to); netState(true); return r; }, function () { clearTimeout(to); netState(false); return { ok: false, error: "network" }; });
  }
  function api(m, p, b) { return req(m, p, b, true).then(function (r) { if (r.error === "unauthorized") out(); return r; }); }
  function anon(p, b) { return req("POST", p, b, false); }
  function out() { recentAttachments = []; reactionCache.clear(); reactionRequest++; reactionPeer = ""; reactionsAvailable = false; readyForNotification = false; pendingNotificationPeer = ""; stopRecording(true); clearTimeout(S.timer); S.id = ""; if (Nat) Nat.stop().catch(noop); window.sisiLogout(); }
  function photoKey(email, id) { return "photo:" + email + ":" + id; }
  function audioKey(email, id) { return "audio:" + email + ":" + id; }
  function fileKey(email, id) { return "file:" + email + ":" + id; }
  function forgetMessage(id) {
    if (S.msgs[id] && S.msgs[id].file) kv(fileKey(S.email,id),null).catch(noop);
    if (S.msgs[id] && S.msgs[id].audio) kv(audioKey(S.email, id), null).catch(noop);
    if (S.msgs[id] && S.msgs[id].photo) kv(photoKey(S.email, id), null).catch(noop);
    delete S.msgs[id];
  }
  function save() { ls("m:" + S.email, S.msgs); ls("s:" + S.email, S.since); }
  function dname(c) { return c.group ? c.title : S.names[c.id] || c.email; }
  function zoomAvatar(src, messageId) {
    $("zoom-img").src = src;
    $("zoom").dataset.messageId = messageId || "";
    $("zoom").hidden = false;
  }
  $("zoom").addEventListener("click", function () { $("zoom").hidden = true; });
  function avEl(c, big) {
    var a = el("div", "av" + (big ? " big" : ""));
    if (c.avatar) { var i = el("img"); i.src = c.avatar; i.alt = ""; a.appendChild(i); a.addEventListener("click", function (e) { e.stopPropagation(); zoomAvatar(c.avatar); }); } else a.textContent = (dname(c)[0] || "?").toUpperCase();
    return a;
  }

  // ---------- ناوبری (دکمه‌ی بازگشت اندروید هم کار می‌کند) ----------
  function go(id) { if (id !== "lock") S.cur = id; window.sisiShow(id); }
  function nav(id) { if (!IS_NATIVE) history.pushState({ s: id }, ""); go(id); }
  function leaveChat() { stopRecording(true); S.peer = null; $("msgs").dataset.init = ""; go("home"); render(); }
  // یک مرحله به عقب؛ اگر کاری برای انجام نبود false برمی‌گرداند (یعنی خروج از اپ)
  function goBack() {
    if ($("sticker-picker").open) { $("sticker-picker").close(); return true; }
    if ($("group-picker").open) { $("group-picker").close(); return true; }
    if ($("group-profile").open) { $("group-profile").close(); return true; }
    if ($("lock").classList.contains("active")) {
      if (LM.mode === "unlock") return false;
      if (LM.mode === "recover") lockUI("unlock", LM.done);
      else openSettings(true);
      return true;
    }
    if (!$("zoom").hidden) { $("zoom").hidden = true; return true; }
    if (!$("sheet").hidden) { $("sheet").hidden = true; return true; }
    if ($("s-code").classList.contains("active")) { $("b-back").click(); return true; }
    if (!S.id) return false;
    if (S.cur === "chat") { leaveChat(); return true; }
    if (S.cur === "settings") { go("home"); return true; }
    if (S.cur === "about") { go("settings"); return true; }
    if (S.cur === "s-rec") { if (REC.mode === "create") go(REC.from || "home"); return true; }
    return false;
  }
  window.addEventListener("popstate", function () { goBack(); });
  ["b-cback", "b-cback2", "b-sback", "b-sback0", "b-aback", "b-aback0"].forEach(function (id) { $(id).addEventListener("click", goBack); });
  window.sisiBack = function () { return goBack(); };

  // ---------- قفل برنامه ----------
  var Nat = null;
  if (IS_NATIVE) {
    Nat = Capacitor.Plugins && Capacitor.Plugins.SisiNative;
    if (!Nat && typeof Capacitor.registerPlugin === "function") {
      Nat = Capacitor.registerPlugin("SisiNative");
    }
  }
  var Bio = Nat;
  var lock = function () { return ls("sisi_lock"); };
  function bioInfo() {
    if (!Bio) return Promise.resolve({ ok: false, msg: T("bioMissing") });
    return Bio.bioCheck().then(function (r) { return r.available ? { ok: true, msg: T("bioReady") } : { ok: false, msg: T("bioNo") + (r.reason ? " (" + r.reason + ")" : "") }; })
      .catch(function (e) { return { ok: false, msg: T("bioNo") + " (" + ((e && (e.message || e.code)) || "?") + ")" }; });
  }
  function bioAuth() {
    return Bio.bioAuth({ title: T("bioReason"), cancel: T("cancel") }).then(function () { return true; }).catch(function () { return false; });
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
    $("lk-bio").hidden = !useBio; $("lk-cancel").hidden = mode === "unlock"; $("lk-forgot").hidden = mode !== "unlock";
    window.sisiShow("lock");
    if (useBio) tryBio(); else $("lk-in").focus();
  }
  var bioPending = false;
  function tryBio() {
    if (bioPending || !Bio || LM.mode !== "unlock" || !lock() || !lock().bio) return;
    var done = LM.done;
    bioPending = true;
    bioAuth().then(function (ok) {
      bioPending = false;
      if (LM.done !== done || LM.mode !== "unlock" || !$("lock").classList.contains("active")) return;
      if (ok) done();
      else $("lk-in").focus();
    });
  }
  $("lk-bio").addEventListener("click", tryBio);
  $("lk-cancel").addEventListener("click", function () { if (LM.mode === "recover") lockUI("unlock", LM.done); else go("settings"); });
  $("lk-forgot").addEventListener("click", function () {
    var d = LM.done; $("lk-err").textContent = "";
    anon("/api/otp/request", { email: S.email }).then(function (r) {
      if (!r.ok) { $("lk-err").textContent = errText(r.error); return; }
      lockUI("recover", d);
    });
  });
  $("f-lock").addEventListener("submit", function (e) {
    e.preventDefault();
    var pin = digits($("lk-in").value), err = $("lk-err");
    if (LM.mode === "recover") {
      anon("/api/otp/verify", { email: S.email, code: pin }).then(function (r) {
        if (!r.ok) { err.textContent = errText(r.error); return; }
        S.token = r.token; try { localStorage.setItem("sisi_token", r.token); } catch (x) {}
        ls("sisi_lock", null); alert(T("lockRemoved")); LM.done();
      });
      return;
    }
    if (pin.length < 4) { err.textContent = T("pinShort"); return; }
    if (LM.mode === "unlock") {
      pbk(pin, lock().salt).then(function (h) { if (h === lock().hash) LM.done(); else { err.textContent = T("pinWrong"); $("lk-in").value = ""; } });
    } else if (LM.mode === "set1") {
      var d = LM.done; lockUI("set2", d); LM.first = pin;
    } else if (pin !== LM.first) {
      err.textContent = T("pinMismatch"); setTimeout(function () { lockUI("set1", LM.done); }, 900);
    } else {
      var salt = b64(crypto.getRandomValues(new Uint8Array(16)));
      pbk(pin, salt).then(function (h) { ls("sisi_lock", { salt: salt, hash: h, bio: false }); openSettings(true); if (LM.done) LM.done(); });
    }
  });
  var deviceUnlockPending = false;
  function relock() {
    if (S.id && lock() && !$("lock").classList.contains("active")) {
      if ($("sticker-picker").open) $("sticker-picker").close();
      if ($("group-picker").open) $("group-picker").close();
      if ($("group-profile").open) $("group-profile").close();
      $("sheet").hidden = true;
      lockUI("unlock", function () { go(S.cur); openNotification(); sync(); });
    }
  }
  window.sisiDeviceUnlocked = function () {
    if (document.hidden) deviceUnlockPending = true;
    else relock();
  };
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { S.hiddenAt = Date.now(); return; }
    var lockOnReturn = IS_NATIVE ? deviceUnlockPending : S.hiddenAt && Date.now() - S.hiddenAt > 30000;
    deviceUnlockPending = false;
    if (lockOnReturn) relock();
    else if (S.id) { if (readyForNotification) requestAlerts(); openNotification(); sync(); }
  });

  // ---------- تنظیمات ----------
  function drawProfile() {
    var a = $("st-av"); a.textContent = "";
    if (S.avatar) { var i = el("img"); i.src = S.avatar; i.alt = ""; i.addEventListener("click", function () { zoomAvatar(S.avatar); }); a.appendChild(i); } else a.textContent = (S.email[0] || "?").toUpperCase();
    $("b-avrm").hidden = !S.avatar;
  }
  function openSettings(replace) {
    $("st-email").textContent = S.email; drawProfile(); refreshText();
    var native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
    $("bio-row").hidden = !native; $("st-bio").hidden = !native; $("bio").checked = !!(lock() && lock().bio);
    if (native) bioInfo().then(function (i) { $("st-bio").textContent = i.msg; $("bio").disabled = !i.ok; });
    $("st-backup").textContent = S.hasBackup ? "✓" : "";
    $("notif-box").hidden = !Nat;
    $("sel-notif").checked = U.notif !== 0;
    fp(S.kp.pub, S.kp.pub).then(function (f) { $("st-fp").textContent = T("myKey") + f; });
    if (replace) go("settings"); else nav("settings");
  }
  $("b-home-menu").addEventListener("click", function () {
    sheet(T("mainMenu"), [
      [T("settings"), function () { openSettings(false); }, false, "settings"],
      [T("addContact"), function () { $("b-add").click(); }, false, "addPerson"],
      [T("groupLabel"), function () { $("b-groups").click(); }, false, "group"],
      [T("invite"), invite, false, "share"]
    ], true);
  });
  $("b-about").addEventListener("click", function () { nav("about"); });
  $("b-pin").addEventListener("click", function () { if (lock()) { ls("sisi_lock", null); openSettings(true); } else lockUI("set1", null); });
  function enableBio() {
    var l = lock();
    $("bio").disabled = true;
    bioAuth().then(function (ok) {
      if (ok && lock() && lock().hash === l.hash) {
        l.bio = true;
        ls("sisi_lock", l);
      }
      $("bio").checked = !!(lock() && lock().bio);
      $("bio").disabled = false;
    });
  }
  $("bio").addEventListener("change", function () {
    var l = lock();
    if (!$("bio").checked) { if (l) { l.bio = false; ls("sisi_lock", l); } return; }
    if (!l) { lockUI("set1", enableBio); return; }
    enableBio();
  });
  $("b-out").addEventListener("click", function () { api("POST", "/api/logout", { pushToken: S.pushToken || "" }).then(out); });
  $("sel-lang").addEventListener("change", function () { U.lang = $("sel-lang").value; saveUI(); refreshText(); requestAlerts(); });
  $("sel-theme").addEventListener("change", function () { U.theme = $("sel-theme").value; saveUI(); applyUI(); });
  $("b-av").addEventListener("click", function () { $("f-av").click(); });
  $("f-av").addEventListener("change", function () {
    var f = $("f-av").files[0]; if (!f) return;
    img(f, 320, 0.7, true).then(function (d) { return api("PUT", "/api/profile", { avatar: d }).then(function (r) { if (r.ok) { S.avatar = d; drawProfile(); } }); });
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
    return api("GET", "/api/contacts").then(function (r) {
      if (!r.ok) return;
      var m = {}; r.contacts.forEach(function (c) { m[c.id] = c; });
      S.contacts = Object.assign(m, groups); ls("c:" + S.email, S.contacts);
    });
  }
  function msgsOf(id) {
    return Object.keys(S.msgs).map(function (k) { return S.msgs[k]; }).filter(function (m) { return m.peer === id; }).sort(function (a, b) { return a.ts - b.ts; });
  }
  function isUnread(m) { return !m.out && !m.read && (!m.exp || m.exp > Date.now()); }
  function updateMessageAlert(timestamps) {
    if (!Nat || U.notif === 0 || !S.id || document.hidden) return;
    var unread = Object.values(S.msgs).filter(function (m) { return !m.group && isUnread(m); });
    var newest = unread.reduce(function (latest, message) {
      return !latest || message.ts > latest.ts ? message : latest;
    }, null);
    var contact = newest && S.contacts[newest.peer];
    Nat.notifyMessages({ timestamps: timestamps || [], unread: unread.length, lang: getLang(),
      peer: newest ? newest.peer : "", sender: contact ? dname(contact) : "" }).catch(noop);
  }
  var readyForNotification = false, pendingNotificationPeer = "";
  function openNotification() {
    if (!Nat || !readyForNotification || document.hidden || $("lock").classList.contains("active")) return;
    Nat.takeNotificationPeer().then(function (result) {
      if (result.invite) joinGroup(result.invite);
      if (result.peer) pendingNotificationPeer = result.peer;
      var peer = pendingNotificationPeer;
      if (!peer || !S.id) return;
      var account = S.id;
      var contacts = S.contacts[peer] ? Promise.resolve() : loadContacts();
      return contacts.then(function () {
        if (S.id === account && S.contacts[peer] && !$("lock").classList.contains("active")) {
          pendingNotificationPeer = "";
          if (S.cur !== "chat" || S.peer !== peer) openChat(peer);
          sync();
        }
      });
    }).catch(noop);
  }
  window.sisiOpenNotification = openNotification;
  function render() {
    var now = Date.now();
    Object.keys(S.msgs).forEach(function (k) { if (S.msgs[k].exp && S.msgs[k].exp < now) forgetMessage(k); });
    var rows = Object.keys(S.contacts).map(function (id) {
      var ms = msgsOf(id);
      return { c: S.contacts[id], last: ms[ms.length - 1], unread: ms.filter(isUnread).length };
    }).sort(function (a, b) { return (b.last ? b.last.ts : 0) - (a.last ? a.last.ts : 0); });
    var L = $("list"); L.textContent = "";
    rows.forEach(function (r) {
      var it = el("div", "item"), mid = el("div", "mid");
      it.appendChild(avEl(r.c));
      var nameRow = el("div", "name-row");
      var nm = el("b", "nm", dname(r.c));
      if (!r.c.group && !S.names[r.c.id]) nm.dir = "ltr";
      nameRow.appendChild(nm);
      if (r.c.group) {
        var marker = el("span", "group-marker");
        marker.setAttribute("role", "img");
        marker.setAttribute("aria-label", T("groupLabel"));
        marker.title = T("groupLabel");
        marker.appendChild(actionIcon("group"));
        nameRow.appendChild(marker);
      }
      if (r.unread) {
        var count = r.unread.toLocaleString(getLang() === "en" ? "en-GB" : "fa-IR");
        var badge = el("span", "badge", count);
        badge.setAttribute("aria-label", T("unreadCount").replace("{count}", count));
        nameRow.appendChild(badge);
      }
      mid.appendChild(nameRow);
      if (S.names[r.c.id]) mid.appendChild(el("span", "em", r.c.email));
      mid.appendChild(el("span", "pv", r.last ? (r.last.file ? (r.last.fileName || T("fileMessage")) : r.last.audio ? T("audioMessage") : r.last.photo ? T("photoMessage") : stickerNumber(r.last.text) ? T("sticker") : r.last.text) : r.c.group ? T("groupLabel") : T("startChat")));
      it.appendChild(mid);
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
    $("c-name").textContent = dname(c); $("c-sub").textContent = c.group ? T("groupLabel") : c.email;
    $("b-ttl").hidden = !!c.group;
    $("b-voice").hidden = !!c.group && !groupMediaAvailable;
    labelVoiceButton(); updateAttachmentButton(); $("c-av").textContent = ""; $("c-av").appendChild(avEl(c)); $("b-ttl").textContent = T("ttl" + S.ttl);
  }
  function openChat(id) {
    if (S.peer !== id) { stopRecording(true); $("msgs").dataset.init = ""; }
    S.peer = id; $("e-chat").textContent = ""; headChat(); nav("chat"); renderChat(); refreshReactions(true);
    if (!S.contacts[id].group) loadContacts().then(function () { if (S.peer === id && S.contacts[id]) { headChat(); $("e-chat").textContent = S.contacts[id].publicKey ? "" : T("noKey"); } });
    markRead();
  }
  function renameContact() {
    var c = S.contacts[S.peer]; if (!c) return;
    var n = prompt(T("rename"), S.names[c.id] || "");
    if (n === null) return;
    n = n.trim(); if (n) S.names[c.id] = n; else delete S.names[c.id];
    ls("n:" + S.email, S.names); headChat(); render();
  }
  $("c-who").addEventListener("click", function () { if (groups[S.peer]) showGroupProfile(S.peer); else renameContact(); });

  var actionIcons = {
    copy: "M8 8h12v12H8z M16 4H4v12",
    forward: "M14 4l7 7-7 7v-4h-3a8 8 0 0 0-7 4v-3a8 8 0 0 1 8-8h2z",
    share: "M12 15V3m-4 4 4-4 4 4 M5 11v9h14v-9",
    trash: "M4 7h16 M6 7l1 13h10l1-13 M9 7V4h6v3 M10 10v6m4-6v6",
    everyone: "M4 7h16 M6 7l1 13h10l1-13 M9 7V4h6v3 M10 11l4 4m0-4-4 4",
    settings: "M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4",
    camera: "M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
    photo: "M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 6M8 8h.01",
    file: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6",
    audio: "M9 6v11m0-11 10-2v11M9 17c0 3-6 4-6 1 0-2 2-3 6-3m10 0c0 3-6 4-6 1 0-2 2-3 6-3",
    group: "M15 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM4 20v-1a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6v1M17 5a3 3 0 0 1 0 6m3 2a5 5 0 0 1 2 4",
    addPerson: "M14 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM3 19a6 6 0 0 1 6-6h4m5 1v6m-3-3h6",
    check: "m5 12 4 4L19 6",
    person: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21a8 8 0 0 1 16 0"
  };
  function actionIcon(name) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", actionIcons[name]);
    svg.appendChild(path);
    return svg;
  }
  function sheet(title, items, menu) {
    $("reaction-options").replaceChildren();
    $("attachment-recent").replaceChildren();
    $("sheet").classList.remove("attachment-sheet");
    $("sh-title").textContent = title || ""; var box = $("sh-btns"); box.textContent = "";
    $("sheet").classList.toggle("message-actions", !!menu);
    items.forEach(function (it) {
      var b = el("button", "btn alt" + (it[2] ? " danger" : ""), it[0]); b.type = "button";
      if (it[3]) b.prepend(actionIcon(it[3]));
      b.addEventListener("click", function () { $("sheet").hidden = true; it[1](); }); box.appendChild(b);
    });
    $("sheet").hidden = false;
  }
  $("sh-cancel").addEventListener("click", function () { $("sheet").hidden = true; });
  $("sheet").addEventListener("contextmenu", function (event) {
    if (this.classList.contains("message-actions")) event.preventDefault();
  });
  $("sh-back").addEventListener("click", function () { $("sheet").hidden = true; });
  function hold(b, m) {
    var tm;
    b.addEventListener("contextmenu", function (e) { e.preventDefault(); msgMenu(m); });
    b.addEventListener("touchstart", function () { tm = setTimeout(function () { msgMenu(m); }, 500); }, { passive: true });
    ["touchend", "touchmove", "touchcancel"].forEach(function (ev) { b.addEventListener(ev, function () { clearTimeout(tm); }, { passive: true }); });
  }
  function msgMenu(m) {
    var selection = window.getSelection();
    if (selection && !selection.isCollapsed) selection.removeAllRanges();
    var actions = [
      [T("forwardMessage"), function () { pickForwardContact(m); }, false, "forward"],
      [T("shareMessage"), function () { shareMessage(m); }, false, "share"],
      [T("delMe"), function () { delMsg(m, "me"); }, true, "trash"],
      [T("delAll"), function () { delMsg(m, "all"); }, true, "everyone"]
    ];
    if (!m.photo && !m.audio && !m.file && !stickerNumber(m.text)) actions.unshift([T("copy"), function () {
      if (navigator.clipboard) navigator.clipboard.writeText(m.text).catch(actionFailed);
    }, false, "copy"]);
    if (m.group) {
      actions = actions.filter(function (action) { return !action[2]; });
      if (groupModeration && groups[m.peer] && groups[m.peer].admin) {
        actions.push([T("delAll"), function () { deleteGroupMessage(m); }, true, "everyone"]);
      }
    }
    if (stickerNumber(m.text)) actions = actions.filter(function (action) { return action[3] !== "share"; });
    sheet(T("messageActions"), actions, true);
    if (reactionsAvailable) drawReactionOptions(m);
  }
  function actionFailed() { $("e-chat").textContent = T("sendFail"); }
  function messageMedia(m) {
    if (!m.photo && !m.audio && !m.file) return Promise.resolve(null);
    return kv(m.file ? fileKey(S.email,m.id) : m.photo ? photoKey(S.email, m.id) : audioKey(S.email, m.id)).then(function (data) {
      if (!data) throw new Error("media unavailable");
      return data;
    });
  }
  function pickForwardContact(m) {
    var contacts = Object.values(S.contacts).filter(function (c) { return m.file ? (c.group ? groupFilesAvailable : filesAvailable) : !c.group || groupMediaAvailable || !(m.photo || m.audio); }).sort(function (a, b) { return dname(a).localeCompare(dname(b), getLang()); });
    sheet(contacts.length ? T("forwardTo") : T("forwardNoContacts"), contacts.map(function (contact) {
      return [dname(contact), function () { forwardMessage(m, contact); }, false, "person"];
    }), true);
  }
  function forwardMessage(m, contact) {
    var account = S.id;
    if (!account || !(contact.group || contact.publicKey)) { $("e-chat").textContent = T("noKey"); return; }
    messageMedia(m).then(function (data) {
      if (S.id !== account) return;
      var seconds = m.exp ? Math.floor((m.exp - Date.now()) / 1000) : 0;
      if (m.exp && seconds < 1) throw new Error("message expired");
      if (m.file) return sendFileData(Promise.resolve(data), contact);
      if (m.photo) {
        if (!(contact.group ? groupMediaAvailable : photosAvailable) || sendingPhoto) throw new Error("photo unavailable");
        return sendPhotoData(Promise.resolve(data), contact, seconds);
      }
      if (m.audio) {
        if (!(contact.group ? groupMediaAvailable : audioAvailable) || sendingAudio) throw new Error("audio unavailable");
        var split = data.indexOf(",");
        return sendAudio(new Blob([unb64(data.slice(split + 1))], {
          type: data.slice(5, split - 7)
        }), contact);
      }
      if (contact.group) return sendGroupText(contact.id, m.text);
      return enc(contact.publicKey, m.text).then(function (ciphertext) {
        if (S.id !== account) return;
        return api("POST", "/api/messages", { to: contact.id, ciphertext: ciphertext, ttlSeconds: seconds }).then(function (r) {
          if (!r.ok) throw new Error("forward failed");
          if (S.id !== account) return;
          S.msgs[r.id] = { id: r.id, peer: contact.id, out: true, text: m.text, ts: r.createdAt,
            exp: seconds ? r.createdAt + seconds * 1000 : null };
          save(); render(); sync();
          return true;
        });
      });
    }).then(function (sent) {
      if (sent && S.id === account) $("e-chat").textContent = T("forwardDone");
    }).catch(actionFailed);
  }
  function shareMessage(m) {
    if (m.file) { openFileMessage(m); return; }
    var account = S.id;
    function share(data) {
      if (S.id !== account || !account || m.exp && m.exp <= Date.now()) return;
      if (Nat) return Nat.shareMessage(data ? { data: data } : { text: m.text });
      var payload = { text: m.text };
      if (data) {
        var split = data.indexOf(","), type = data.slice(5, split - 7).split(";")[0];
        var ext = type === "image/jpeg" ? "jpg" : type === "audio/mpeg" ? "mp3" : type.split("/")[1];
        payload = { files: [new File([unb64(data.slice(split + 1))], "sisi." + ext, { type: type })] };
      }
      if (!navigator.share || data && (!navigator.canShare || !navigator.canShare(payload))) {
        throw new Error("sharing unavailable");
      }
      return navigator.share(payload);
    }
    function failed(err) {
      if (err.name !== "AbortError") $("e-chat").textContent = T("shareUnavailable");
    }
    if (m.photo || m.audio) messageMedia(m).then(share).catch(failed);
    else {
      try { Promise.resolve(share(null)).catch(failed); }
      catch (err) { failed(err); }
    }
  }
  function delMsg(m, scope) {
    api("POST", "/api/messages/delete", { ids: [m.id], scope: scope }).then(function (r) {
      if (!r.ok) { $("e-chat").textContent = errText(r.error); return; }
      forgetMessage(m.id); save(); render(); updateMessageAlert();
    });
  }
  function purgeLocal(id) { Object.keys(S.msgs).forEach(function (k) { if (S.msgs[k].peer === id) forgetMessage(k); }); save(); }
  function delChat(scope) {
    var id = S.peer; if (!confirm(T("sure"))) return;
    api("POST", "/api/chats/delete", { peer: id, scope: scope }).then(function (r) {
      if (!r.ok) { $("e-chat").textContent = errText(r.error); return; }
      purgeLocal(id); leaveChat(); updateMessageAlert();
    });
  }
  function delContact() {
    var id = S.peer; if (!confirm(T("sure"))) return;
    api("POST", "/api/chats/delete", { peer: id, scope: "me" }).then(function () { return api("POST", "/api/contacts/delete", { id: id }); }).then(function (r) {
      if (!r.ok) { $("e-chat").textContent = errText(r.error); return; }
      purgeLocal(id); delete S.contacts[id]; delete S.names[id];
      ls("n:" + S.email, S.names); ls("c:" + S.email, S.contacts); leaveChat(); updateMessageAlert();
    });
  }
  function showSec() {
    var c = S.contacts[S.peer];
    if (!c || !c.publicKey) return;
    fp(S.kp.pub, c.publicKey).then(function (f) { alert(T("secCode") + "\n\n" + f + "\n\n" + T("secHint")); });
  }
  $("b-menu").addEventListener("click", function () {
    var c = S.contacts[S.peer]; if (!c) return;
    if (c.group) { showGroupProfile(c.id); return; }
    sheet(dname(c), [
      [T("renameContact"), renameContact],
      [T("secBtn"), showSec],
      [T("delChatMe"), function () { delChat("me"); }, true],
      [T("delChatAll"), function () { delChat("all"); }, true],
      [T("delContact"), delContact, true]
    ]);
  });
  function renderChat() {
    var box = $("msgs"), near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    var players = new Map(Array.from(box.querySelectorAll("audio[data-message-id]"), function (player) {
      return [player.dataset.messageId, player];
    }));
    box.textContent = "";
    var english = getLang() === "en";
    var dateLabel = new Intl.DateTimeFormat(english ? "en-GB" : "fa-IR", {
      calendar: english ? "gregory" : "persian", year: "numeric", month: "long", day: "numeric"
    });
    var previousDay;
    msgsOf(S.peer).forEach(function (m) {
      var date = new Date(m.ts);
      if (Number.isFinite(date.getTime())) {
        var day = date.toDateString();
        if (day !== previousDay) {
          box.appendChild(el("div", "chat-date", dateLabel.format(date)));
          previousDay = day;
        }
      }
      var b = el("div", "bub " + (m.out ? "out" : "in")), t = el("div", "t", m.text);
      t.dir = "auto"; b.appendChild(t);
      var sticker = stickerNumber(m.text);
      if (sticker) { b.classList.add("sticker-bubble"); t.replaceChildren(stickerArt(sticker)); }
      if (m.photo) {
        t.textContent = T("photoMessage");
        kv(photoKey(S.email, m.id)).then(function (data) {
          if (!t.isConnected || !data) return;
          var image = el("img", "chat-photo");
          image.src = data; image.alt = T("photoMessage");
          image.addEventListener("click", function () { zoomAvatar(data, m.id); });
          t.replaceChildren(image);
          if (near) box.scrollTop = box.scrollHeight;
        }).catch(noop);
      }
      if (m.audio) {
        t.textContent = T("audioMessage");
        var player = players.get(m.id);
        if (player) t.replaceChildren(player);
        else kv(audioKey(S.email, m.id)).then(function (data) {
          if (!t.isConnected) return;
          if (!data) { t.textContent = T("audioUnavailable"); return; }
          var audio = el("audio", "chat-audio");
          audio.dataset.messageId = m.id;
          audio.controls = true; audio.preload = "metadata"; audio.src = data;
          audio.setAttribute("aria-label", T("audioMessage"));
          t.replaceChildren(audio);
          if (near) box.scrollTop = box.scrollHeight;
        }).catch(noop);
      }
      var meta = el("div", "meta", date.toLocaleTimeString(english ? "en-GB" : "fa-IR", { hour: "2-digit", minute: "2-digit" }) + (m.exp ? " ⏱" : ""));
      if (m.out) meta.appendChild(el("span", "tick" + (m.read ? " read" : ""), m.del || m.read ? " ✓✓" : " ✓"));
      if (m.file) {
        var fileButton = el("button", "message-file", m.fileName || T("fileMessage"));
        fileButton.type = "button";
        fileButton.title = T("openFile");
        fileButton.addEventListener("click", function () { openFileMessage(m); });
        t.replaceChildren(fileButton);
      }
      if (m.group && !m.out) {
        var sender = S.contacts[m.senderId];
        b.insertBefore(el("b", "group-sender", sender ? dname(sender) : m.sender), t);
      }
      b.appendChild(meta);
      var reactions = el("div", "message-reactions");
      reactions.dataset.reactionId = m.id;
      b.appendChild(reactions);
      drawReactionBadges(reactions, m);
      hold(b, m); box.appendChild(b);
    });
    if (near || !box.dataset.init) { box.scrollTop = box.scrollHeight; box.dataset.init = "1"; }
  }
  $("b-ttl").addEventListener("click", function () { S.ttl = (S.ttl + 1) % 3; $("b-ttl").textContent = T("ttl" + S.ttl); });
  function grow() {
    var m = $("msg");
    m.style.height = "auto";
    m.style.height = Math.min(m.scrollHeight,120)+"px";
    $("b-send").hidden = !m.value.trim();
  }
  $("msg").addEventListener("input", grow);
  $("msg").addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("f-send").requestSubmit(); } });
  $("f-send").addEventListener("submit", function (e) {
    e.preventDefault();
    sendChatText($("msg").value.trim(), true);
  });
  function sendChatText(t, fromComposer) {
    var c = S.contacts[S.peer], account = S.id;
    if (!t || !c) return;
    if (c.group) {
      if (fromComposer) { $("msg").value = ""; grow(); }
      sendGroupText(c.id, t).catch(function () {
        if (fromComposer && S.id === account && S.peer === c.id && !$("msg").value) { $("msg").value = t; grow(); }
      });
      return;
    }
    if (!c.publicKey) { $("e-chat").textContent = T("noKey"); return; }
    if (fromComposer) { $("msg").value = ""; grow(); $("msg").focus(); }
    enc(c.publicKey, t).then(function (ct) { return api("POST", "/api/messages", { to: c.id, ciphertext: ct, ttlSeconds: TTL[S.ttl] }); }).then(function (r) {
      if (S.id !== account) return;
      if (!r.ok) {
        if (fromComposer && S.peer === c.id && !$("msg").value) { $("msg").value = t; grow(); }
        $("e-chat").textContent = T("sendFail"); return;
      }
      $("e-chat").textContent = "";
      S.msgs[r.id] = { id: r.id, peer: c.id, out: true, text: t, ts: r.createdAt, exp: TTL[S.ttl] ? r.createdAt + TTL[S.ttl] * 1000 : null };
      save(); render(); setTimeout(sync, 700);
    }).catch(actionFailed);
  }
  var stickerPrefix = "[[sisi:celebrate1:";
  function stickerNumber(text) {
    var match = /^\[\[sisi:celebrate1:(\d{1,2})\]\]$/.exec(text || "");
    var id = match && Number(match[1]);
    return id >= 1 && id <= 30 ? id : 0;
  }
  function stickerArt(id) {
    var art = el("span", "sticker-art");
    art.style.backgroundPosition = ((id - 1) % 6 * 20) + "% " + (Math.floor((id - 1) / 6) * 25) + "%";
    art.setAttribute("role","img");
    art.setAttribute("aria-label",T("stickerMood" + Math.floor((id - 1) / 6)));
    return art;
  }
  $("b-sticker").addEventListener("click", function () {
    var box = $("sticker-grid");
    if (!box.childNodes.length) {
      for (let id=1; id<=30; id++) {
        var button = el("button", "sticker-pick");
        button.type = "button";
        button.appendChild(stickerArt(id));
        button.addEventListener("click", function () {
          $("sticker-picker").close();
          sendChatText(stickerPrefix + id + "]]", false);
        });
        box.appendChild(button);
      }
    }
    $("sticker-picker").showModal();
  });
  $("sticker-close").addEventListener("click", function () { $("sticker-picker").close(); });

  var reactionIcons = {like:"👍",dislike:"👎",red:"❤️",purple:"💜",blue:"💙",green:"💚",thanks:"🙏",flower:"🌷",party:"🎉"};
  var reactionsAvailable = false, reactionCache = new Map(), reactionPeer = "", reactionRequest = 0, reactionPollAt = 0;
  function reactionId(message) { return message.group ? message.id.slice(3) : message.id; }
  function fetchReactionRows(peer, group, ids) {
    return api("POST","/api/reactions",{peer:peer,group:group,ids:ids});
  }
  function refreshReactions(force) {
    if (!reactionsAvailable || S.cur!=="chat" || !S.peer || document.hidden ||
        $("lock").classList.contains("active") || !force && Date.now()-reactionPollAt<5500) return;
    if (S.peer!==reactionPeer) { reactionPeer=S.peer; reactionCache.clear(); }
    var peer=S.peer, account=S.id, ticket=++reactionRequest;
    var ids=msgsOf(peer).slice(-250).map(reactionId);
    if (!ids.length) return;
    reactionPollAt=Date.now();
    fetchReactionRows(peer,!!groups[peer],ids).then(function (r) {
      if (!r.ok || S.id!==account || S.peer!==peer || ticket!==reactionRequest) return;
      ids.forEach(function (id) { reactionCache.delete(id); });
      r.reactions.forEach(function (row) {
        if (!reactionCache.has(row.message_id)) reactionCache.set(row.message_id,[]);
        reactionCache.get(row.message_id).push(row);
      });
      paintReactions();
    }).catch(noop);
  }
  function paintReactions() {
    $("msgs").querySelectorAll("[data-reaction-id]").forEach(function (node) {
      var m=S.msgs[node.dataset.reactionId];
      if (m) drawReactionBadges(node,m);
    });
  }
  function drawReactionBadges(node,m) {
    node.replaceChildren();
    (reactionPeer===m.peer ? reactionCache.get(reactionId(m)) || [] : []).forEach(function (row) {
      var badge=el("button",row.mine ? "reaction-badge mine" : "reaction-badge",reactionIcons[row.reaction] + " " + row.total.toLocaleString(getLang()));
      badge.type="button";
      badge.setAttribute("aria-pressed",String(!!row.mine));
      badge.addEventListener("click",function () { setMessageReaction(m,row.reaction,!!row.mine); });
      node.appendChild(badge);
    });
  }
  function drawReactionOptions(m) {
    var box=$("reaction-options"), account=S.id;
    function draw(rows) {
      box.replaceChildren();
      Object.entries(reactionIcons).forEach(function (entry) {
        var own=rows.some(function (row) { return row.mine && row.reaction===entry[0]; });
        var button=el("button","reaction-option",entry[1]); button.type="button";
        button.setAttribute("aria-pressed",String(own));
        button.addEventListener("click",function () { $("sheet").hidden=true; setMessageReaction(m,entry[0],own); });
        box.appendChild(button);
      });
    }
    var cached=reactionPeer===m.peer && reactionCache.get(reactionId(m));
    if (cached) { draw(cached); return; }
    var holder=el("div","reaction-loading",T("reactionLoading"));
    box.appendChild(holder);
    fetchReactionRows(m.peer,!!m.group,[reactionId(m)]).then(function (r) {
      if (r.ok && S.id===account && holder.isConnected && !$("sheet").hidden) draw(r.reactions);
      else holder.remove();
    }).catch(function () { holder.remove(); });
  }
  function setMessageReaction(m,reaction,mine) {
    if (!reactionsAvailable) return;
    var account=S.id, id=reactionId(m);
    reactionRequest++;
    api("POST","/api/reactions",{peer:m.peer,group:!!m.group,id:id,reaction:mine ? null : reaction}).then(function (r) {
      if (!r.ok) throw new Error("reaction failed");
      return fetchReactionRows(m.peer,!!m.group,[id]);
    }).then(function (r) {
      if (!r.ok || S.id!==account || S.peer!==m.peer) return;
      reactionRequest++; reactionPeer=m.peer;
      reactionCache.set(id,r.reactions); paintReactions();
    }).catch(actionFailed);
  }

  var sendingPhoto = false, photosAvailable = false;
  var recentAttachments = [];
  function attachmentChoices() {
    var group=!!groups[S.peer];
    return {photo:group ? groupMediaAvailable : photosAvailable,
      audio:group ? groupMediaAvailable : audioAvailable, file:group ? groupFilesAvailable : filesAvailable};
  }
  $("b-attach").addEventListener("click",function () {
    var peer=S.peer, allowed=attachmentChoices(), actions=[];
    if (allowed.photo && !sendingPhoto) {
      actions.push([T("choosePhoto"),function () { $("f-photo").click(); },false,"photo"]);
      actions.push([T("takePhoto"),function () { $("f-camera").click(); },false,"camera"]);
    }
    if (allowed.file && !sendingFile) actions.push([T("fileMessage"),function () { $("f-file").click(); },false,"file"]);
    if (allowed.audio && !sendingAudio) actions.push([T("chooseAudio"),function () { $("f-audio").click(); },false,"audio"]);
    sheet(T(actions.length ? "attachments" : "attachmentsUnavailable"),actions,true);
    $("sheet").classList.add("attachment-sheet");
    if (!allowed.photo || sendingPhoto || !recentAttachments.length) return;
    var area=$("attachment-recent"), preview=el("div","attachment-gallery");
    area.appendChild(el("div","attachment-heading",T("recentPhotos")));
    recentAttachments.forEach(function (data) {
      var button=el("button","attachment-thumb"), image=el("img");
      button.type="button"; image.src=data; image.alt=T("photoMessage");
      button.appendChild(image);
      button.addEventListener("click",function () {
        var contact=S.contacts[peer];
        if (!contact || S.peer!==peer || sendingPhoto || !attachmentChoices().photo) return;
        $("sheet").hidden=true;
        if (!contact.group && !contact.publicKey) { $("e-chat").textContent=T("noKey"); return; }
        sendPhotoData(Promise.resolve(data),contact,TTL[S.ttl]);
      });
      preview.appendChild(button);
    });
    area.appendChild(preview);
  });
  function sendSelectedPhoto() {
    var file = this.files[0], contact = S.contacts[S.peer];
    this.value = "";
    if (!file || !contact || sendingPhoto || !(contact.group ? groupMediaAvailable : photosAvailable)) return;
    if (!contact.group && !contact.publicKey) { $("e-chat").textContent = T("noKey"); return; }
    sendPhotoData(img(file, 640, .72, false).then(function (data) {
      return data.length <= 69000 ? data : img(file, 400, .58, false);
    }), contact, TTL[S.ttl]);
  }
  function sendPhotoData(prepared, contact, ttl) {
    var email = S.email;
    sendingPhoto = true;
    $("e-chat").textContent = "";
    var id = crypto.randomUUID();
    var key = photoKey(email, id);
    var validated = prepared.then(function (data) {
      if (!data.startsWith("data:image/jpeg;base64,") || data.length > 69000 || S.email !== email || !S.id) {
        throw new Error("invalid photo");
      }
      recentAttachments = [data].concat(recentAttachments.filter(function (photo) { return photo!==data; })).slice(0,12);
      return data;
    });
    var sent = contact.group
      ? validated.then(function (data) { return sendGroupMedia(contact.id, "photo", data); })
      : validated.then(function (data) {
        return kv(key, data).then(function () { return enc(contact.publicKey, data); });
      }).then(function (ciphertext) {
      if (S.email !== email || !S.id) return;
      var body = { kind: "photo", id: id, to: contact.id, ciphertext: ciphertext, ttlSeconds: ttl };
      return api("POST", "/api/messages", body).then(function (r) {
        return r.error === "network" && S.email === email && S.id ? api("POST", "/api/messages", body) : r;
      }).then(function (r) {
        if (!r.ok) {
          if (r.error !== "network") kv(key, null).catch(noop);
          throw new Error("photo send failed");
        }
        if (S.email !== email || !S.id) return;
        if (!S.msgs[id]) {
          S.msgs[id] = { id: id, peer: contact.id, out: true, photo: true, ts: r.createdAt, exp: ttl ? r.createdAt + ttl * 1000 : null };
        }
        save(); render(); setTimeout(sync, 700); return true;
      });
    });
    return sent.catch(function () {
      if (S.email === email && (!contact.group || !$("e-chat").textContent)) actionFailed();
    }).then(function (sent) {
      sendingPhoto = false;

      return sent;
    });
  }
  $("f-photo").addEventListener("change", sendSelectedPhoto);
  $("f-camera").addEventListener("change", sendSelectedPhoto);
  function receivePhoto(m, mine, peer, account) {
    var key = photoKey(S.email, m.id), payload = m.ciphertext.slice(6);
    if (!payload) return Promise.resolve();
    return kv(key).then(function (data) {
      if (data) return true;
      var need = S.contacts[peer] ? Promise.resolve() : loadContacts();
      return need.then(function () {
        var c = S.contacts[peer];
        return c && c.publicKey ? dec(c.publicKey, payload) : null;
      }).then(function (image) {
        if (!image || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)) return false;
        return kv(key, image).then(function () { return true; });
      });
    }).then(function (stored) {
      if (!stored || mine || m.deliveredAt || S.id !== account) return;
      return api("POST", "/api/messages/photo-saved", { id: m.id }).then(function (r) {
        if (!r.ok) throw new Error("photo receipt failed");
      });
    });
  }
  var maxAudioBytes = 3 * 1024 * 1024;
  var audioAvailable = false, sendingAudio = false, requestingMic = false, recording = null;
  function labelVoiceButton() {
    var button = $("b-voice");
    var label = T(recording ? "sendRecording" : "audioMessage");
    button.setAttribute("aria-label", label);
    button.title = label;
    button.classList.toggle("recording", !!recording);
    button.classList.toggle("sending", sendingAudio);
    $("voice-status").textContent = sendingAudio ? T("sendingVoice") : recording ? T("recordingVoice") : "";
    button.disabled = !(groups[S.peer] ? groupMediaAvailable : audioAvailable) || sendingAudio || requestingMic;
  }
  function stopRecording(discard) {
    if (!recording) return;
    recording.discard = discard;
    if (recording.recorder.state !== "inactive") recording.recorder.stop();
  }
  function recordAudio() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      $("e-chat").textContent = T("micUnavailable"); return;
    }
    var peer = S.peer, email = S.email;
    requestingMic = true; labelVoiceButton();
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (S.peer !== peer || S.email !== email || !S.id || document.hidden || $("lock").classList.contains("active")) {
        stream.getTracks().forEach(function (track) { track.stop(); });
        return;
      }
      var recorder;
      try { recorder = new MediaRecorder(stream); }
      catch (err) { stream.getTracks().forEach(function (track) { track.stop(); }); throw err; }
      var session = { recorder: recorder, discard: false }, chunks = [], bytes = 0;
      recorder.ondataavailable = function (event) {
        if (!event.data.size) return;
        chunks.push(event.data); bytes += event.data.size;
        if (bytes >= maxAudioBytes - 65536 && recording === session && recorder.state === "recording") stopRecording(false);
      };
      recorder.onstop = function () {
        stream.getTracks().forEach(function (track) { track.stop(); });
        if (recording !== session) return;
        recording = null; labelVoiceButton();
        if (!session.discard && S.peer === peer && S.email === email && S.id && bytes) {
          sendAudio(new Blob(chunks, { type: recorder.mimeType || chunks[0].type }));
        }
      };
      recorder.onerror = function () {
        session.discard = true; stream.getTracks().forEach(function (track) { track.stop(); });
        recording = null; labelVoiceButton(); $("e-chat").textContent = T("micUnavailable");
      };
      try { recorder.start(500); }
      catch (err) { stream.getTracks().forEach(function (track) { track.stop(); }); throw err; }
      recording = session;
    }).catch(function () { $("e-chat").textContent = T("micUnavailable"); }).then(function () {
      requestingMic = false; labelVoiceButton();
    });
  }
  function audioData(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  function validAudio(data) {
    return typeof data === "string" && data.length <= 4194600 &&
      /^data:audio\/[a-z0-9.+-]+(?:;codecs=[a-z0-9., +_-]+)?;base64,[A-Za-z0-9+/]+={0,2}$/i.test(data);
  }
  function normalizeAudioFile(file) {
    if (file.type && file.type !== "application/octet-stream") return file;
    var ext = (file.name || "").split(".").pop().toLowerCase();
    var types = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav",
      ogg: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", flac: "audio/flac", amr: "audio/amr" };
    return types[ext] ? file.slice(0, file.size, types[ext]) : file;
  }
  function sendAudio(file, contact) {
    contact = contact || S.contacts[S.peer];
    var email = S.email;
    if (!file || !contact || !(contact.group ? groupMediaAvailable : audioAvailable) || sendingAudio) return;
    if (!file.size || file.size > maxAudioBytes) { $("e-chat").textContent = T("audioLimit"); return; }
    if (!contact.group && !contact.publicKey) { $("e-chat").textContent = T("noKey"); return; }
    file = normalizeAudioFile(file);
    if (!/^audio\//i.test(file.type)) { $("e-chat").textContent = T("audioInvalid"); return; }
    sendingAudio = true; labelVoiceButton(); $("e-chat").textContent = "";
    var id = crypto.randomUUID(), key = audioKey(email, id);
    var validated = audioData(file).then(function (data) {
      if (!validAudio(data)) throw new Error("invalid audio");
      if (S.email !== email || !S.id) return;
      return data;
    });
    var sent = contact.group
      ? validated.then(function (data) { if (data) return sendGroupMedia(contact.id, "audio", data); })
      : validated.then(function (data) {
        if (data) return kv(key, data).then(function () { return enc(contact.publicKey, data); });
      }).then(function (ciphertext) {
      if (!ciphertext || S.email !== email || !S.id) return;
      var body = { id: id, to: contact.id, ciphertext: ciphertext };
      return api("POST", "/api/messages/audio", body).then(function (r) {
        return r.error === "network" && S.email === email && S.id ? api("POST", "/api/messages/audio", body) : r;
      }).then(function (r) {
        if (!r.ok) {
          if (r.error !== "network") kv(key, null).catch(noop);
          throw new Error("audio send failed");
        }
        if (S.email !== email || !S.id) return;
        if (!S.msgs[id]) S.msgs[id] = { id: id, peer: contact.id, out: true, audio: true, ts: r.createdAt };
        save(); render(); setTimeout(sync, 700); return true;
      });
    });
    return sent.catch(function () {
      if (S.email === email && (!contact.group || !$("e-chat").textContent)) actionFailed();
    }).then(function (sent) { sendingAudio = false; labelVoiceButton(); return sent; });
  }
  $("b-voice").addEventListener("click", function () {
    if (recording) { stopRecording(false); return; }
    recordAudio();
  });
  $("f-audio").addEventListener("change", function () {
    var file = this.files[0]; this.value = ""; sendAudio(file);
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) stopRecording(true); });

  function receiveAudio(m, mine, peer, account) {
    var key = audioKey(S.email, m.id);
    return kv(key).then(function (stored) {
      if (stored) return true;
      if (m.createdAt < Date.now() - 30 * 86400000) return false;
      return api("GET", "/api/messages/audio?id=" + encodeURIComponent(m.id)).then(function (r) {
        if (r.error === "audio_unavailable") return false;
        if (!r.ok) throw new Error("audio download failed");
        var need = S.contacts[peer] ? Promise.resolve() : loadContacts();
        return need.then(function () {
          var contact = S.contacts[peer];
          return contact && contact.publicKey ? dec(contact.publicKey, r.ciphertext) : null;
        }).then(function (data) {
          if (!validAudio(data)) return false;
          return kv(key, data).then(function () { return true; });
        });
      });
    }).then(function (stored) {
      if (!stored || mine || m.deliveredAt || S.id !== account) return;
      return api("POST", "/api/messages/audio-saved", { id: m.id }).then(function (r) {
        if (!r.ok) throw new Error("audio receipt failed");
      });
    });
  }
  var readPending = false;
  var maxFileBytes = 10 * 1024 * 1024, sendingFile = false, filesAvailable = false;
  function updateAttachmentButton() {
    var allowed=attachmentChoices();
    $("b-attach").disabled = !(allowed.photo || allowed.audio || allowed.file);
  }
  $("f-file").addEventListener("change", function () {
    var file = this.files[0], contact = S.contacts[S.peer];
    this.value = "";
    if (!file || !contact) return;
    if (!file.size || file.size > maxFileBytes) { $("e-chat").textContent = T("fileLimit"); return; }
    sendFileData(file.arrayBuffer().then(function (bytes) {
      return { name: file.name.slice(0,200), bytes: bytes };
    }), contact).catch(noop);
  });
  function packFile(file) {
    if (!file || !file.name || file.name.length > 200 || !file.bytes || !file.bytes.byteLength || file.bytes.byteLength > maxFileBytes) {
      throw new Error("invalid file");
    }
    var name = new TextEncoder().encode(file.name);
    var packed = new Uint8Array(2 + name.length + file.bytes.byteLength);
    new DataView(packed.buffer).setUint16(0,name.length);
    packed.set(name,2);
    packed.set(new Uint8Array(file.bytes),2 + name.length);
    return packed;
  }
  function unpackFile(data) {
    if (data.byteLength < 4) throw new Error("invalid file");
    var length = new DataView(data).getUint16(0);
    if (!length || length > 800 || length + 2 >= data.byteLength || data.byteLength - length - 2 > maxFileBytes) {
      throw new Error("invalid file");
    }
    var name = new TextDecoder().decode(new Uint8Array(data,2,length));
    return { name: name.replace(/[\x00-\x1f\x7f\/\\]/g,"_"), bytes: data.slice(2+length) };
  }
  function privateFileCrypt(contactKey,id,input,decrypt) {
    return shared(contactKey).then(function (key) {
      var split = decrypt ? input.split(".") : null;
      var iv = decrypt ? unb64(split[0]) : crypto.getRandomValues(new Uint8Array(12));
      var params = {name:"AES-GCM",iv:iv,additionalData:new TextEncoder().encode("file:"+id)};
      if (decrypt) return crypto.subtle.decrypt(params,key,unb64(split[1])).then(unpackFile);
      return crypto.subtle.encrypt(params,key,packFile(input)).then(function (ct) { return b64(iv)+"."+b64(ct); });
    });
  }
  function sendFileData(prepared, contact) {
    if (sendingFile || !(contact.group ? groupFilesAvailable : filesAvailable)) return Promise.resolve(false);
    var account = S.id, email = S.email, id = crypto.randomUUID(), key = fileKey(email,id);
    sendingFile = true; updateAttachmentButton(); $("e-chat").textContent = T("sendingFile");
    return prepared.then(function (file) {
      if (S.id !== account) return false;
      if (contact.group) return sendGroupMedia(contact.id,"file",file);
      if (!contact.publicKey) throw new Error("contact key unavailable");
      return kv(key,file).then(function () { return privateFileCrypt(contact.publicKey,id,file,false); }).then(function (ciphertext) {
        if (S.id !== account) return false;
        var body = {id:id,to:contact.id,ciphertext:ciphertext};
        return api("POST","/api/messages/file",body).then(function (r) {
          return r.error==="network" && S.id===account ? api("POST","/api/messages/file",body) : r;
        }).then(function (r) {
          if (!r.ok) {
            if (r.error!=="network") kv(key,null).catch(noop);
            throw new Error("send failed");
          }
          if (S.id!==account) return false;
          if (!S.msgs[id]) S.msgs[id]={id:id,peer:contact.id,out:true,file:true,fileName:file.name,ts:r.createdAt};
          save(); render(); sync();
          return true;
        });
      });
    }).then(function (sent) {
      if (S.id===account) $("e-chat").textContent = "";
      return sent;
    }, function (err) {
      if (S.id===account) actionFailed();
      throw err;
    }).finally(function () { sendingFile=false; updateAttachmentButton(); });
  }
  function receiveFile(m,mine,peer,account) {
    var key = fileKey(S.email,m.id);
    return kv(key).then(function (stored) {
      if (stored) return stored;
      if (m.createdAt < Date.now()-30*86400000) return null;
      return api("GET","/api/messages/file?id="+encodeURIComponent(m.id)).then(function (r) {
        if (r.error==="media_unavailable") return null;
        if (!r.ok) throw new Error("file download failed");
        return (S.contacts[peer] ? Promise.resolve() : loadContacts()).then(function () {
          var contact=S.contacts[peer];
          if (!contact || !contact.publicKey || S.id!==account) return null;
          return privateFileCrypt(contact.publicKey,m.id,r.ciphertext,true).then(function (file) {
            return kv(key,file).then(function () { return file; });
          }, function () { return null; });
        });
      });
    }).then(function (stored) {
      if (!stored || S.id!==account) return;
      if (mine || m.deliveredAt) return stored.name;
      return api("POST","/api/messages/file-saved",{id:m.id}).then(function (r) {
        if (!r.ok) throw new Error("file acknowledgement failed");
        return stored.name;
      });
    });
  }
  function openFileMessage(message) {
    var account=S.id;
    messageMedia(message).then(function (file) {
      if (S.id!==account) return;
      var blob = new Blob([file.bytes],{type:"application/octet-stream"});
      if (Nat) {
        return audioData(blob).then(function (data) {
          if (S.id===account) return Nat.shareMessage({data:data,name:file.name});
        });
      }
      var href=URL.createObjectURL(blob), link=el("a");
      link.href=href; link.download=file.name; link.click();
      setTimeout(function () { URL.revokeObjectURL(href); },30000);
    }).catch(function () { if (S.id===account) $("e-chat").textContent=T("fileUnavailable"); });
  }
  function markRead() {
    if (readPending || !S.peer || S.cur !== "chat" || document.hidden || $("lock").classList.contains("active")) return;
    var ids = msgsOf(S.peer).filter(function (m) { return isUnread(m) && (m.group ? !m.pendingMedia : !(m.photo || m.audio || m.file) || m.del || (m.audio || m.file || m.photo) && m.ts < Date.now() - 30 * 86400000); }).slice(0, 100).map(function (m) { return m.id; });
    if (!ids.length) return;
    var account = S.id;
    readPending = true;
    var path = groups[S.peer] ? "/api/groups/read?id=" + encodeURIComponent(S.peer) : "/api/messages/read";
    api("POST", path, { ids: groups[S.peer] ? ids.map(function (id) { return id.slice(3); }) : ids }).then(function (r) {
      readPending = false;
      if (!r.ok || S.id !== account) return;
      var now = Date.now();
      ids.forEach(function (id) { if (S.msgs[id]) S.msgs[id].read = now; });
      save(); render(); updateMessageAlert();
    }, function () { readPending = false; });
  }

  // ---------- همگام‌سازی (در گفتگوی باز سریع‌تر) ----------
  function sync() {
    if (document.hidden || S.busy || !S.id) return;
    S.busy = true;
    var account = S.id;
    api("GET", "/api/messages/sync?since=" + Math.max(0, S.since - 1)).then(function (r) {
      if (!r.ok || S.id !== account) return;
      reactionsAvailable = r.reactions === true;
      photosAvailable = r.photos === true;
      audioAvailable = r.audio === true; labelVoiceButton();
      filesAvailable = r.files === true; updateAttachmentButton();

      var changed = false, newIncoming = [], retryMedia = false;
      var audioQueue = Promise.resolve();
      var jobs = r.messages.map(function (m) {
        var mine = m.from === S.id, peer = mine ? m.to : m.from, old = S.msgs[m.id];
        if (m.deletedAt) { if (old) { forgetMessage(m.id); changed = true; } return null; }
        if (old && old.read && !m.readAt) m.readAt = old.read;
        var audio = m.ciphertext === "audio:", file = m.ciphertext === "file:";
        if (audio || file || typeof m.ciphertext === "string" && m.ciphertext.startsWith("photo:")) {
          var receipt;
          if (audio || file) {
            receipt = audioQueue.then(function () {
              if (S.id !== account || old && old.del) return;
              return file ? receiveFile(m,mine,peer,account) : receiveAudio(m,mine,peer,account);
            });
            audioQueue = receipt.catch(noop);
          } else {
            receipt = receivePhoto(m, mine, peer, account);
          }
          return receipt.catch(function () {
            retryMedia = true;
          }).then(function (fileName) {
            if (S.id !== account) return;
            if (!old && !mine && !m.readAt) newIncoming.push(m.createdAt);
            if (!old || old.del !== m.deliveredAt || old.read !== m.readAt || fileName && fileName !== old.fileName) {
              S.msgs[m.id] = { id: m.id, peer: peer, out: mine, photo: !audio && !file, audio: audio, file: file, fileName: fileName || (old && old.fileName), ts: m.createdAt, del: m.deliveredAt, read: m.readAt, exp: m.expiresAt };
              changed = true;
            }
          });
        }
        if (old) { if (old.del !== m.deliveredAt || old.read !== m.readAt) { old.del = m.deliveredAt; old.read = m.readAt; changed = true; } return null; }
        changed = true;
        if (!mine && !m.readAt && (!m.expiresAt || m.expiresAt > Date.now())) newIncoming.push(m.createdAt);
        var need = S.contacts[peer] ? Promise.resolve() : loadContacts();
        return need.then(function () {
          var c = S.contacts[peer];
          return c && c.publicKey ? dec(c.publicKey, m.ciphertext) : null;
        }).then(function (t) {
          S.msgs[m.id] = { id: m.id, peer: peer, out: mine, text: t === null ? T("unreadable") : t, ts: m.createdAt, del: m.deliveredAt, read: m.readAt, exp: m.expiresAt };
        });
      });
      return Promise.all(jobs).then(function () {
        if (S.id !== account) return;
        if (!retryMedia) r.messages.forEach(function (m) { if (m.updatedAt > S.since) S.since = m.updatedAt; });
        if (changed) { save(); render(); } else ls("s:" + S.email, S.since);
        if (pendingNotificationPeer && S.contacts[pendingNotificationPeer]) openNotification();
        updateMessageAlert(newIncoming);
        markRead();
        if (!retryMedia && r.messages.length >= 200) setTimeout(sync, 50);
      });
    }).then(function () { S.busy = false; }, function () { S.busy = false; });
  }
  function loop() {
    clearTimeout(S.timer);
    S.timer = setTimeout(function () { sync(); syncGroups(); refreshReactions(); loop(); }, S.cur === "chat" ? 1500 : 4000);
  }

  // ---------- شروع ----------
  var REC = { mode: "create", done: null, from: "home" };
  function recUI(mode, done) {
    REC.mode = mode; REC.done = done;
    $("rec-in").value = ""; $("e-rec").textContent = "";
    $("rec-title").textContent = T(mode === "create" ? "recCreateTitle" : "recRestoreTitle");
    $("rec-lead").textContent = T(mode === "create" ? "recCreateLead" : "recRestoreLead");
    $("rec-skip").textContent = mode === "create" ? T("cancel") : T("recSkip");
    window.sisiShow("s-rec"); $("rec-in").focus();
  }
  function startBackup() { REC.from = S.cur; if (!IS_NATIVE) history.pushState({ s: "rec" }, ""); S.cur = "s-rec"; recUI("create", null); }
  $("b-backup").addEventListener("click", startBackup);
  $("bk-bar").addEventListener("click", startBackup);
  function drawBackupBar() { $("bk-bar").hidden = !S.id || S.hasBackup; }
  $("rec-skip").addEventListener("click", function () { if (REC.mode === "restore") REC.done(null); else goBack(); });
  $("f-rec").addEventListener("submit", function (e) {
    e.preventDefault();
    var pw = $("rec-in").value, err = $("e-rec"); err.textContent = "";
    if (pw.length < 6) { err.textContent = T("recShort"); return; }
    if (REC.mode === "create") {
      makeBackup(pw).then(function (blob) { return api("PUT", "/api/keybackup", { backup: blob }); }).then(function (r) {
        if (!r.ok) { err.textContent = T("recFail"); return; }
        S.hasBackup = true; drawBackupBar(); alert(T("backupDone")); goBack();
      }, function () { err.textContent = T("recFail"); });
    } else {
      api("GET", "/api/keybackup").then(function (r) {
        if (!r.ok || !r.backup) { err.textContent = T("recFail"); return; }
        return openBackup(pw, r.backup).then(function (kp) { return kv("kp:" + S.email, kp).then(function () { REC.done(kp); }); }, function () { err.textContent = T("recWrong"); });
      });
    }
  });
  function getKeys(hasBackup) {
    return kv("kp:" + S.email).then(function (kp) {
      if (kp) return kp;
      return (hasBackup ? new Promise(function (res) { recUI("restore", res); }) : Promise.resolve(null)).then(function (k2) { return k2 || newKeys(); });
    });
  }
  var groups = {}, groupCursor = 0, groupListAt = 0, groupSyncing = false, groupMediaAvailable = false, groupFilesAvailable = false;
  var groupModeration = false, groupDeletedCursor = 0, confirmedGroupDeletes = new Set();

  function deleteGroupMessage(message) {
    if (!confirm(T("confirmDeleteGroupMessage"))) return;
    var account = S.id, email = S.email;
    groupCommand("delete-message",message.peer,{message:message.id.slice(3)}).then(function () {
      if (S.id !== account) return;
      confirmedGroupDeletes.add(message.id);
      removeGroupMessages([message.id]);
      save(); render();
      return clearGroupMedia(email,[message.id]).catch(noop).then(syncGroups);
    }).catch(function (err) {
      if (S.id === account) $("e-chat").textContent = err.message === "forbidden" ? T("groupDeleteForbidden") : groupErrorText(err.message);
    });
  }
  function removeGroupMessages(ids) {
    var zoom = $("zoom");
    ids.forEach(function (id) {
      delete S.msgs[id];
      if (zoom.dataset.messageId === id) {
        zoom.hidden = true;
        zoom.dataset.messageId = "";
        $("zoom-img").removeAttribute("src");
      }
    });
  }
  function clearGroupMedia(email, ids) {
    if (!ids.length) return Promise.resolve();
    return idb().then(function (db) {
      return new Promise(function (resolve,reject) {
        var transaction = db.transaction("k","readwrite"), media = transaction.objectStore("k");
        ids.forEach(function (id) {
          media.delete(photoKey(email,id));
          media.delete(audioKey(email,id));
          media.delete(fileKey(email,id));
        });
        transaction.oncomplete = function () { db.close(); resolve(); };
        transaction.onabort = function () { db.close(); reject(transaction.error); };
      });
    });
  }
  function groupPath(action, id) { return "/api/groups" + (action ? "/" + action : "") + (id ? "?id=" + encodeURIComponent(id) : ""); }
  function loadGroups() {
    groupListAt = Date.now();
    var account = S.id;
    return api("GET", groupPath()).then(function (r) {
      if (!r.ok || S.id !== account) return;
      var changedMedia = groupMediaAvailable !== (r.media === true) || groupFilesAvailable !== (r.files === true);
      groupFilesAvailable = r.files === true;
      groupModeration = r.moderation === true;
      groupMediaAvailable = r.media === true;
      var next = {};
      r.groups.forEach(function (group) {
        group.group = true;
        next[group.id] = group;
      });
      var changed = JSON.stringify(groups) !== JSON.stringify(next);
      Object.keys(S.contacts).forEach(function (id) { if (S.contacts[id].group) delete S.contacts[id]; });
      groups = next;
      Object.assign(S.contacts, groups);
      if (changed || changedMedia) {
        if (S.cur === "chat" && S.peer && !S.contacts[S.peer]) leaveChat();
        else { render(); if (groups[S.peer]) headChat(); }
      }
    });
  }
  function syncGroups() {
    if (!S.id || !S.kp || document.hidden || groupSyncing) return;
    groupSyncing = true;
    var account = S.id;
    (Date.now() - groupListAt > 15000 ? loadGroups() : Promise.resolve()).then(function () {
      if (S.id !== account || !Object.keys(groups).length) return;
      return api("GET", groupPath("sync") + "?since=" + groupCursor + "&deletedSince=" + groupDeletedCursor);
    }).then(function (r) {
      if (!r || !r.ok || S.id !== account) return;
      var deleted = r.deleted || [];
      if (!r.messages.length && !deleted.length) return;
      var removedIds = deleted.map(function (row) { return "gm-" + row.message_id; });
      var removed = new Set(removedIds), email = S.email;
      removeGroupMessages(removedIds);
      var retryMedia = false, chain = Promise.resolve();
      r.messages.forEach(function (row) {
        chain = chain.then(function () {
          if (S.id !== account) return;
          var key = "gm-" + row.id, old = S.msgs[key];
          if (removed.has(key) || confirmedGroupDeletes.has(key)) return;
          if (old && !old.pendingMedia) { if (row.read_at) old.read = row.read_at; return; }
          var media = row.kind === "photo" || row.kind === "audio" || row.kind === "file";
          var content = media ? receiveGroupMedia(row, key, account) : dec(row.sender_key, row.ciphertext);
          return content.catch(function () {
            if (media) retryMedia = true;
            return null;
          }).then(function (text) {
            if (S.id !== account || confirmedGroupDeletes.has(key)) return;
            S.msgs[key] = { id:key, group:true, peer:row.group_id, out:row.sender_id===account, senderId:row.sender_id,
              sender:row.sender || T("groupLabel"), photo:row.kind==="photo", audio:row.kind==="audio", file:row.kind==="file", fileName:row.kind==="file" ? text : null,
              pendingMedia:media && text===null, text:media ? "" : text===null ? T("unreadable") : text,
              ts:row.created_at, read:row.read_at || (old && old.read) };
          });
        });
      });
      return chain.then(function () {
        if (S.id !== account) return;
        save(); render(); markRead();
        if (!retryMedia && r.messages.length) {
          groupCursor = r.messages[r.messages.length - 1].seq;
          ls("gs:" + email, groupCursor);
        }
        return clearGroupMedia(email,removedIds).then(function () {
          if (S.id !== account) return;
          if (deleted.length) {
            groupDeletedCursor = deleted[deleted.length - 1].seq;
            ls("gd:" + email, groupDeletedCursor);
            removedIds.forEach(function (id) { confirmedGroupDeletes.delete(id); });
          }
          if (deleted.length === 100 || !retryMedia && r.messages.length === 100) setTimeout(syncGroups,50);
        });
      });
    }).then(function () { groupSyncing = false; }, function () { groupSyncing = false; });
  }
  function groupEnvelopes(id, plaintext, account) {
    return api("GET", groupPath("info", id)).then(function (r) {
      if (!r.ok || S.id !== account) throw new Error("group_changed");
      if (r.members.some(function (member) { return !member.public_key; })) throw new Error("group_keys");
      return Promise.all(r.members.map(function (member) {
        return enc(member.public_key, plaintext).then(function (ciphertext) { return [member.id, ciphertext]; });
      })).then(Object.fromEntries);
    });
  }
  function sendGroupText(id, text) {
    return postGroupMessage(id, text, "", null);
  }
  function sendGroupMedia(id, kind, data) {
    return postGroupMessage(id, "", kind, data);
  }
  function groupMediaCrypt(raw, id, kind, input, decrypt) {
    return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [decrypt ? "decrypt" : "encrypt"]).then(function (key) {
      var split = decrypt ? input.split(".") : null;
      var iv = decrypt ? unb64(split[0]) : crypto.getRandomValues(new Uint8Array(12));
      var params = {name:"AES-GCM",iv:iv,additionalData:new TextEncoder().encode(id + ":" + kind)};
      if (decrypt) return crypto.subtle.decrypt(params,key,unb64(split[1])).then(function (plain) { return kind==="file" ? plain : new TextDecoder().decode(plain); });
      return crypto.subtle.encrypt(params,key,kind==="file" ? packFile(input) : new TextEncoder().encode(input)).then(function (cipher) {
        return b64(iv) + "." + b64(cipher);
      });
    });
  }
  function postGroupMessage(id, text, kind, data) {
    var account = S.id, email = S.email, mediaId = kind ? crypto.randomUUID() : null;
    var key = kind ? (kind === "file" ? fileKey : kind === "photo" ? photoKey : audioKey)(email,"gm-" + mediaId) : null;
    var raw = kind ? crypto.getRandomValues(new Uint8Array(32)) : null;
    var envelope = kind ? b64(raw) : text;
    return groupEnvelopes(id,envelope,account).then(function (envelopes) {
      if (S.id !== account) throw new Error("group_changed");
      if (!kind) return {envelopes:envelopes};
      return kv(key,data).then(function () { return groupMediaCrypt(raw,mediaId,kind,data,false); }).then(function (ciphertext) {
        return {envelopes:envelopes,kind:kind,id:mediaId,media:ciphertext};
      });
    }).then(function (body) {
      if (S.id !== account) throw new Error("group_changed");
      var path = groupPath("send",id);
      return api("POST",path,body).then(function (r) {
        return kind && r.error==="network" && S.id===account ? api("POST",path,body) : r;
      });
    }).then(function (r) {
      if (!r.ok) {
        if (key && r.error!=="network") kv(key,null).catch(noop);
        throw new Error(r.error);
      }
      if (S.id !== account) return false;
      $("e-chat").textContent = "";
      var local = "gm-" + r.id;
      if (!S.msgs[local]) S.msgs[local] = {id:local,group:true,peer:id,out:true,text:text,
        photo:kind==="photo",audio:kind==="audio",file:kind==="file",fileName:kind==="file" ? data.name : null,ts:r.createdAt};
      save(); render(); syncGroups();
      return true;
    }).catch(function (err) {
      if (S.id===account) $("e-chat").textContent = groupErrorText(err.message);
      throw err;
    });
  }
  function receiveGroupMedia(row, local, account) {
    var photo = row.kind === "photo";
    var file = row.kind === "file";
    var key = (file ? fileKey : photo ? photoKey : audioKey)(S.email,local);
    return kv(key).then(function (stored) {
      if (stored) return file ? stored.name : true;
      if (row.media_expires_at <= Date.now()) return false;
      return dec(row.sender_key,row.ciphertext).then(function (secret) {
        if (!secret || S.id!==account) return false;
        return api("GET",groupPath("media",row.group_id) + "&message=" + encodeURIComponent(row.id) + (file ? "&file=1" : "")).then(function (r) {
          if (r.error==="media_unavailable" || r.error==="not_found") return false;
          if (!r.ok) throw new Error("media download failed");
          return groupMediaCrypt(unb64(secret),row.id,row.kind,r.ciphertext,true).then(function (data) {
            if (file) {
              var attachment = unpackFile(data);
              return kv(key,attachment).then(function () { return attachment.name; });
            }
            var valid = photo ? data.length<=69000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(data) : validAudio(data);
            if (!valid || S.id!==account) return false;
            return kv(key,data).then(function () { return true; });
          }, function () { return false; });
        });
      });
    }).then(function (stored) {
      if (file) return typeof stored === "string" ? stored : "";
      if (!stored || !photo || row.sender_id===account || S.id!==account || row.media_expires_at<=Date.now()) return "";
      return groupCommand("media-saved",row.group_id,{message:row.id}).then(function () { return ""; });
    });
  }
  function groupErrorText(code) {
    return ["invalid_invite", "group_full", "last_admin", "group_changed", "group_keys", "invalid_group"].includes(code)
      ? T(code) : T("sendFail");
  }
  function groupCommand(action, id, body) {
    return api("POST", groupPath(action, id), body).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      return r;
    });
  }
  function joinGroup(input) {
    var token = /(?:^|\/)([a-f0-9]{64})\/?$/i.exec(String(input || "").trim());
    if (!token) { alert(T("invalid_invite")); return; }
    if (!confirm(T("confirmJoin"))) return;
    groupCommand("join", null, {token:token[1].toLowerCase()}).then(function (r) {
      return loadGroups().then(function () { if (groups[r.id]) openChat(r.id); syncGroups(); });
    }).catch(function (err) { alert(groupErrorText(err.message)); });
  }
  $("b-groups").addEventListener("click", function () {
    sheet(T("groupLabel"), [
      [T("createGroup"), function () { editGroup(null); }],
      [T("joinGroup"), function () { var input = prompt(T("pasteInvite")); if (input) joinGroup(input); }]
    ]);
  });
  var editingGroup = null, groupPhoto = "", groupPhotoJob = null;
  function editGroup(group) {
    editingGroup = group;
    groupPhoto = group ? group.avatar : "";
    groupPhotoJob = null;
    $("group-heading").textContent = T(group ? "editGroup" : "createGroup");
    $("group-title").value = group ? group.title : "";
    $("group-description").value = group ? group.description : "";
    $("group-photo").value = "";
    $("group-error").textContent = "";
    drawGroupPhoto();
    $("group-profile").showModal();
  }
  function drawGroupPhoto() {
    var preview = $("group-preview");
    preview.hidden = !groupPhoto;
    if (groupPhoto) preview.src = groupPhoto;
    else preview.removeAttribute("src");
    $("group-remove-photo").hidden = !groupPhoto;
  }
  $("group-close").addEventListener("click", function () { $("group-profile").close(); });
  $("group-remove-photo").addEventListener("click", function () {
    groupPhotoJob = null; groupPhoto = ""; $("group-photo").value = ""; drawGroupPhoto();
  });
  $("group-photo").addEventListener("change", function () {
    var file = this.files[0]; if (!file) return;
    var job = img(file, 240, .65, true);
    groupPhotoJob = job;
    job.then(function (data) {
      if (groupPhotoJob !== job) return;
      if (data.length > 48000) return img(file, 160, .55, true);
      return data;
    }).then(function (data) {
      if (groupPhotoJob !== job) return;
      groupPhotoJob = null;
      if (data && data.length <= 48000) { groupPhoto = data; drawGroupPhoto(); }
      else $("group-error").textContent = T("invalid_group");
    }).catch(function () {
      if (groupPhotoJob === job) { groupPhotoJob = null; $("group-error").textContent = T("invalid_group"); }
    });
  });
  $("group-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var submit = $("group-save");
    if (submit.disabled || groupPhotoJob) return;
    var id = editingGroup && editingGroup.id;
    submit.disabled = true;
    groupCommand(id ? "profile" : "", id, {
      title: $("group-title").value, description: $("group-description").value, avatar: groupPhoto
    }).then(function (r) {
      $("group-profile").close();
      return loadGroups().then(function () { if (groups[r.id]) openChat(r.id); });
    }).catch(function (err) { $("group-error").textContent = groupErrorText(err.message); })
      .then(function () { submit.disabled = false; });
  });
  function showGroupProfile(id) {
    api("GET", groupPath("info", id)).then(function (r) {
      if (!r.ok || S.peer !== id) return;
      var g = r.group, actions = [[T("groupMembers") + " (" + r.members.length + ")", function () { showGroupMembers(g, r.members); }]];
      if (g.admin) {
        actions.push([T("editGroup"), function () { editGroup(g); }]);
        actions.push([T("addGroupMember"), function () { showMemberPicker(id, r.members); }, false, "addPerson"]);
        actions.push([T("groupInvite"), function () {
          var link = API + "/join/" + g.invite;
          if (Nat) Nat.shareMessage({text:link}).catch(function () { prompt(T("groupInvite"), link); });
          else prompt(T("groupInvite"), link);
        }]);
        actions.push([T("resetInvite"), function () {
          if (confirm(T("confirmResetInvite"))) groupCommand("invite", id, {}).then(function () { showGroupProfile(id); })
            .catch(function (err) { alert(groupErrorText(err.message)); });
        }]);
      }
      sheet(g.title, actions, true);
      if (g.description) $("sh-title").appendChild(el("div", "group-info-description", g.description));
    });
  }
  var memberPicker = null;
  function showMemberPicker(id, members) {
    var recent = new Map();
    Object.values(S.msgs).forEach(function (message) {
      recent.set(message.peer, Math.max(recent.get(message.peer) || 0, message.ts));
    });
    var contacts = Object.values(S.contacts).filter(function (contact) { return !contact.group && contact.id !== S.id && contact.email; });
    contacts.sort(function (a, b) {
      return (recent.get(b.id) || 0) - (recent.get(a.id) || 0) || dname(a).localeCompare(dname(b), getLang());
    });
    memberPicker = {
      id: id, account: S.id, contacts: contacts,
      members: new Set(members.map(function (member) { return member.email.toLowerCase(); })),
      pending: new Set()
    };
    $("group-picker-search").value = "";
    $("group-picker-status").textContent = "";
    renderMemberPicker();
    $("group-picker").showModal();
  }
  function renderMemberPicker() {
    var state = memberPicker;
    if (!state) return;
    var box = $("group-picker-list"), query = $("group-picker-search").value.trim().toLowerCase();
    box.textContent = "";
    var visible = state.contacts.filter(function (c) {
      return dname(c).toLowerCase().includes(query) || c.email.toLowerCase().includes(query);
    });
    visible.forEach(function (contact) {
      var email = contact.email.toLowerCase(), added = state.members.has(email);
      var row = el("button", "group-contact"), profile = el("span", "group-contact-text");
      row.type = "button";
      row.disabled = added || state.pending.has(email);
      row.appendChild(avEl(contact));
      profile.appendChild(el("b", "", dname(contact)));
      if (dname(contact) !== contact.email) profile.appendChild(el("small", "", contact.email));
      row.appendChild(profile);
      var icon = el("span", "group-contact-action");
      icon.title = T(added ? "groupAlreadyMember" : "addGroupMember");
      icon.appendChild(actionIcon(added ? "check" : "addPerson"));
      if (added) {
        row.classList.add("is-member");
        row.setAttribute("aria-label", dname(contact) + ", " + T("groupAlreadyMember"));
      }
      row.appendChild(icon);
      row.addEventListener("click", function () { addPickedMember(email, dname(contact)); });
      box.appendChild(row);
    });
    var emailMatch = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(query) && !visible.some(function (c) { return c.email.toLowerCase() === query; });
    if (emailMatch) {
      var byEmail = el("button", "group-contact group-contact-email");
      byEmail.type = "button";
      var added = state.members.has(query);
      byEmail.disabled = added || state.pending.has(query);
      byEmail.appendChild(actionIcon(added ? "check" : "addPerson"));
      byEmail.appendChild(el("span", "", T(added ? "groupAlreadyMember" : "groupAddByEmail").replace("{email}", query)));
      byEmail.addEventListener("click", function () { addPickedMember(query, query); });
      box.appendChild(byEmail);
    } else if (!visible.length) {
      box.appendChild(el("p", "group-picker-empty", T(query ? "groupNoMatches" : "groupNoContacts")));
    }
  }
  function addPickedMember(email, name) {
    var state = memberPicker;
    if (!state || S.id !== state.account || state.members.has(email) || state.pending.has(email)) return;
    state.pending.add(email);
    $("group-picker-status").textContent = T("groupAddingMember").replace("{name}", name);
    renderMemberPicker();
    groupCommand("member", state.id, {email:email}).then(function () {
      state.members.add(email);
      if (memberPicker === state && $("group-picker").open) {
        $("group-picker-status").textContent = T("groupMemberAdded").replace("{name}", name);
      }
    }).catch(function (err) {
      if (memberPicker === state && $("group-picker").open) {
        $("group-picker-status").textContent = err.message === "not_found" ? T("groupEmailNotFound") : groupErrorText(err.message);
      }
    }).then(function () {
      state.pending.delete(email);
      if (memberPicker === state && $("group-picker").open) renderMemberPicker();
    });
  }
  $("group-picker-search").addEventListener("input", renderMemberPicker);
  $("group-picker-close").addEventListener("click", function () { $("group-picker").close(); });
  $("group-picker").addEventListener("close", function () { memberPicker = null; });
  function showGroupMembers(group, members) {
    sheet(T("groupMembers"), members.map(function (member) {
      var label = member.email + (member.admin ? " · " + T("groupAdmin") : "");
      return [label, function () {
        if (!group.admin) { showGroupMembers(group, members); return; }
        var actions = [[T(member.admin ? "removeAdmin" : "makeAdmin"), function () {
          groupCommand("role", group.id, {user:member.id,admin:!member.admin})
            .then(function () { showGroupProfile(group.id); }).catch(function (err) { alert(groupErrorText(err.message)); });
        }]];
        if (groupMediaAvailable && member.id !== S.id) actions.push([T("removeGroupMember"), function () {
          if (!confirm(T("confirmRemoveGroupMember").replace("{name}", member.email))) return;
          groupCommand("remove",group.id,{user:member.id}).then(function () { showGroupProfile(group.id); })
            .catch(function (err) { alert(groupErrorText(err.message)); });
        }, true, "trash"]);
        sheet(label, actions, true);
      }, false, "person"];
    }), true);
  }
  function noop() {}
  function requestAlerts() {
    if (!Nat || !S.id) return;
    if (U.notif === 0) { Nat.stop().catch(noop); return; }
    var since = Object.values(S.msgs).reduce(function (latest, message) {
      return message.out ? latest : Math.max(latest, message.ts);
    }, 0);
    Nat.requestAlerts().catch(noop);
    Nat.start({ api: API, token: S.token, since: since, interval: 20, lang: getLang(), names: S.names }).catch(noop);
  }
  $("notif-battery").addEventListener("click", function () { if (Nat) Nat.openBatterySettings().catch(noop); });
  $("sel-notif").addEventListener("change", function () {
    U.notif = $("sel-notif").checked ? 1 : 0;
    saveUI();
    requestAlerts();
  });
  function boot(again) {
    if (!again) go("home");
    render(); drawNet();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    api("GET", "/api/me").then(function (r) {
      if (!r.ok) { if (r.error === "network") setTimeout(function () { boot(true); }, 4000); return; }
      S.id = r.user.id; S.avatar = r.user.avatar || ""; S.hasBackup = !!r.user.hasBackup;
      return getKeys(S.hasBackup).then(function (kp) {
        S.kp = kp; return api("PUT", "/api/key", { publicKey: kp.pub });
      }).then(loadContacts).then(loadGroups).then(function () { go("home"); readyForNotification = true; drawBackupBar(); render(); requestAlerts(); openNotification(); sync(); syncGroups(); loop(); });
    });
  }
  window.sisiStart = function (email) {
    S.email = email; S.token = localStorage.getItem("sisi_token") || "";
    groups = {}; groupMediaAvailable = groupFilesAvailable = filesAvailable = groupModeration = false;
    groupCursor = ls("gs:" + email) || 0; groupDeletedCursor = ls("gd:" + email) || 0;
    confirmedGroupDeletes.clear(); groupListAt = 0;
    S.msgs = ls("m:" + email) || {}; S.since = ls("s:" + email) || 0; S.names = ls("n:" + email) || {}; S.contacts = ls("c:" + email) || {};
    API = window.SISI_API; refreshText();
    if (lock()) lockUI("unlock", boot); else boot();
  };
  applyUI();
})();

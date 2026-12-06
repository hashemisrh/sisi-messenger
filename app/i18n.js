(function () {
  "use strict";
  // هر کلید: [فارسی, English]
  var K = {
    tagline: ["فقط یک ایمیل،\nبدون شماره تلفن", "Just an email,\nno phone number"],
    leadEmail: ["ایمیلت را بنویس تا یک کد ورود برایت بفرستیم.", "Enter your email and we'll send you a login code."],
    email: ["ایمیل", "Email"], getCode: ["دریافت کد", "Get code"], sending: ["در حال ارسال…", "Sending…"],
    enterCode: ["کد را وارد کن", "Enter the code"],
    sentTo1: ["کد ۶ رقمی را به", "We sent a 6-digit code to"],
    sentTo2: ["فرستادیم. اگر پیدا نکردی، پوشه‌ی هرزنامه را هم ببین.", ". Check your spam folder if you can't find it."],
    login: ["ورود", "Sign in"], checking: ["در حال بررسی…", "Checking…"], changeEmail: ["تغییر ایمیل", "Change email"], resend: ["ارسال دوباره", "Resend"],
    e_invalid_email: ["ایمیل معتبر نیست. دوباره بررسی کن.", "That email doesn't look valid."],
    e_invalid_input: ["کد باید ۶ رقم باشد.", "The code must be 6 digits."],
    e_too_soon: ["یک دقیقه صبر کن و دوباره امتحان کن.", "Wait a minute and try again."],
    e_mail_failed: ["ایمیل فرستاده نشد. کمی بعد دوباره امتحان کن.", "Couldn't send the email. Try again soon."],
    e_expired: ["کد منقضی شده است. کد جدید بگیر.", "The code expired. Request a new one."],
    e_wrong_code: ["کد درست نیست. دوباره بنویس.", "Wrong code. Try again."],
    e_too_many_attempts: ["تلاش‌ها زیاد بود. کد جدید بگیر.", "Too many attempts. Request a new code."],
    e_network: ["اتصال برقرار نشد. اینترنتت را بررسی کن.", "Can't connect. Check your internet."],
    e_not_found: ["این ایمیل هنوز در sisi ثبت‌نام نکرده است.", "This email hasn't joined sisi yet."],
    e_self: ["این ایمیل خودت است.", "That's your own email."],
    addContact: ["+ مخاطب", "+ Contact"], settings: ["تنظیمات", "Settings"],
    nameOpt: ["نام (اختیاری)", "Name (optional)"], friendEmail: ["ایمیل دوستت", "Friend's email"],
    addStart: ["افزودن و شروع گفتگو", "Add and start chat"],
    noChats: ["هنوز گفتگویی نداری", "No chats yet"],
    noChatsHint: ["با «+ مخاطب» ایمیل دوستت را اضافه کن. او باید قبلاً وارد sisi شده باشد.", "Add a friend's email with “+ Contact”. They need to have signed in to sisi first."],
    invite: ["دعوت دوستان", "Invite friends"],
    inviteText: ["با sisi پیام بده: پیام‌رسان رایگان بدون شماره تلفن", "Message me on sisi: a free messenger with no phone number"],
    copied: ["لینک دعوت کپی شد", "Invite link copied"],
    startChat: ["گفتگو را شروع کن", "Start chatting"],
    back: ["‹ بازگشت", "‹ Back"],
    ttl0: ["⏱ خاموش", "⏱ Off"], ttl1: ["⏱ ۱ ساعت", "⏱ 1 hour"], ttl2: ["⏱ ۲۴ ساعت", "⏱ 24 hours"],
    msgPh: ["پیام…", "Message…"], send: ["ارسال", "Send"],
    noKey: ["این مخاطب هنوز اپ را باز نکرده؛ تا آن موقع نمی‌توانی پیام رمزشده بفرستی.", "This contact hasn't opened the app yet, so you can't send encrypted messages."],
    sendFail: ["ارسال نشد. دوباره امتحان کن.", "Couldn't send. Try again."],
    unreadable: ["🔒 این پیام قابل خواندن نیست", "🔒 Can't read this message"],
    secCode: ["کد امنیتی این گفتگو:", "Security code for this chat:"],
    secHint: ["اگر همین کد روی گوشی مخاطب هم دیده شود، گفتگوی شما امن است.", "If your contact sees the same code, your chat is secure."],
    rename: ["نام این مخاطب:", "Name for this contact:"],
    profile: ["عکس پروفایل", "Profile photo"], changePhoto: ["تغییر عکس", "Change photo"], removePhoto: ["حذف عکس", "Remove photo"],
    language: ["زبان", "Language"], theme: ["ظاهر", "Appearance"],
    themeSys: ["مطابق سیستم", "System"], themeLight: ["روشن", "Light"], themeDark: ["تیره", "Dark"],
    accent: ["رنگ اصلی", "Accent color"], chatBg: ["پس‌زمینه‌ی گفتگو", "Chat background"], bgPhoto: ["عکس…", "Photo…"],
    lock: ["قفل برنامه", "App lock"], setLock: ["تنظیم رمز قفل برنامه", "Set app passcode"], removeLock: ["حذف رمز قفل", "Remove passcode"],
    bio: ["ورود با اثر انگشت", "Unlock with fingerprint"], myKey: ["اثر انگشت کلید شما: ", "Your key fingerprint: "],
    logout: ["خروج از حساب", "Sign out"], about: ["درباره‌ی sisi", "About sisi"],
    version: ["نسخه", "Version"],
    aboutText: [
      "sisi یک پیام‌رسان رایگان است که با ایمیل کار می‌کند؛ بدون شماره تلفن.\n\n• رمزنگاری سرتاسری: پیام‌ها روی گوشی شما رمز می‌شوند و سرور فقط متن رمزشده را می‌بیند.\n• پیام‌های خودتخریب‌شونده\n• علامت ارسال، رسیدن و خوانده‌شدن\n• دفترچه‌ی مخاطبین با نام دلخواه، عکس پروفایل\n• قفل برنامه با رمز یا اثر انگشت\n• تم روشن و تیره، رنگ و پس‌زمینه‌ی دلخواه\n• فارسی و انگلیسی\n\nهر حساب فقط روی یک دستگاه می‌تواند پیام‌ها را بخواند.",
      "sisi is a free messenger that works with your email — no phone number needed.\n\n• End-to-end encryption: messages are encrypted on your phone; the server only sees ciphertext.\n• Self-destructing messages\n• Sent, delivered and read receipts\n• Address book with custom names, profile photos\n• App lock with passcode or fingerprint\n• Light/dark themes, accent colors and chat backgrounds\n• Persian and English\n\nEach account can read messages on one device at a time."],
    devBy: ["توسعه‌یافته توسط", "Developed by"],
    unlock: ["رمز را وارد کن", "Enter passcode"], set1: ["رمز جدید (۴ تا ۶ رقم)", "New passcode (4–6 digits)"], set2: ["رمز را دوباره بنویس", "Repeat the passcode"],
    pinShort: ["رمز باید ۴ تا ۶ رقم باشد.", "The passcode must be 4–6 digits."], pinWrong: ["رمز درست نیست.", "Wrong passcode."],
    pinMismatch: ["رمزها یکی نبود. دوباره شروع کن.", "Passcodes didn't match. Start again."],
    ok: ["تأیید", "OK"], cancel: ["انصراف", "Cancel"], fingerprint: ["اثر انگشت", "Fingerprint"],
    bioReason: ["ورود به sisi", "Unlock sisi"],
    netOff: ["اینترنت قطع است. پیام‌ها بعد از اتصال دوباره می‌رسند.", "No internet. Messages will arrive once you're back online."],
    netServer: ["اتصال به سرور برقرار نیست. ممکن است شبکه‌ی فعلی سرویس را مسدود کرده باشد؛ شبکه را عوض کن.", "Can't reach the server. This network may be blocking the service; try another network."],
    copy: ["کپی", "Copy"], delMe: ["حذف برای من", "Delete for me"], delAll: ["حذف برای هر دو طرف", "Delete for everyone"],
    delChatMe: ["حذف گفتگو (فقط برای من)", "Delete chat (for me only)"], delChatAll: ["حذف گفتگو برای هر دو طرف", "Delete chat for everyone"],
    delContact: ["حذف مخاطب", "Delete contact"], renameContact: ["تغییر نام مخاطب", "Rename contact"], secBtn: ["کد امنیتی گفتگو", "Chat security code"],
    sure: ["مطمئنی؟ این کار برگشت‌پذیر نیست.", "Are you sure? This can't be undone."],
    forgot: ["رمز را فراموش کردم", "Forgot passcode"], recover: ["کد ۶ رقمی ایمیلت را وارد کن", "Enter the 6-digit code from your email"],
    lockRemoved: ["رمز قفل حذف شد. در تنظیمات می‌توانی رمز جدید بگذاری.", "Passcode removed. You can set a new one in Settings."],
    bioReady: ["اثر انگشت آماده است.", "Fingerprint is ready."], bioNo: ["اثر انگشت در دسترس نیست", "Fingerprint isn't available"],
    needPin: ["اول رمز قفل برنامه را تنظیم کن.", "Set an app passcode first."],
    bioMissing: ["بخش اندرویدی (native) در این بیلد اجرا نشده؛ فایل workflow یا پوشه‌ی native را بررسی کن.", "The native Android part is missing from this build; check the workflow file and the native folder."],
    backupTitle: ["پشتیبان پیام‌ها", "Message backup"], backupBtn: ["ساخت پشتیبان از کلید پیام‌ها", "Back up message key"],
    backupDone: ["پشتیبان ساخته شد. بعد از نصب دوباره، با رمز بازیابی پیام‌های قدیمی را می‌خوانی.", "Backup created. After reinstalling, your recovery password restores old messages."],
    backupBar: ["⚠ از کلید پیام‌ها پشتیبان نگرفته‌ای؛ با حذف اپ پیام‌های قدیمی از دست می‌روند. اینجا را لمس کن.", "⚠ Your message key isn't backed up; reinstalling would lose old messages. Tap here."],
    recCreateTitle: ["رمز بازیابی بساز", "Create a recovery password"],
    recCreateLead: ["این رمز را فراموش نکن؛ جایی ذخیره نمی‌شود و بازیابی‌شدنی نیست. با آن بعد از نصب دوباره، پیام‌های قدیمی را می‌خوانی.", "Don't forget it — it isn't stored anywhere and can't be recovered. It lets you read old messages after reinstalling."],
    recRestoreTitle: ["بازیابی پیام‌های قدیمی", "Restore old messages"],
    recRestoreLead: ["برای این حساب پشتیبان وجود دارد. رمز بازیابی را وارد کن.", "A backup exists for this account. Enter your recovery password."],
    recPh: ["رمز بازیابی (حداقل ۶ نویسه)", "Recovery password (6+ characters)"], recShort: ["رمز باید حداقل ۶ نویسه باشد.", "The password needs at least 6 characters."],
    recWrong: ["رمز اشتباه است.", "Wrong password."], recSkip: ["رد کردن (بدون بازیابی)", "Skip (don't restore)"],
    recFail: ["انجام نشد. دوباره امتحان کن.", "Failed. Please try again."],
    notifTitle: ["اعلان پیام جدید", "New-message alerts"],
    notifOff: ["خاموش", "Off"], notif30: ["بررسی هر ۳۰ ثانیه (سریع‌تر، باتری بیشتر)", "Check every 30 s (faster, more battery)"],
    notif60: ["بررسی هر ۱ دقیقه (پیشنهادی)", "Check every 1 min (recommended)"], notif300: ["بررسی هر ۵ دقیقه (کم‌مصرف)", "Check every 5 min (low power)"],
    battBtn: ["اجازه‌ی کار در پس‌زمینه (بدون محدودیت باتری)", "Allow background activity (no battery limit)"],
    notifHelp: ["اعلان‌ها بدون نیاز به گوگل و با بررسی دوره‌ای سرور کار می‌کنند. در گوشی‌های شیائومی، سامسونگ و هوآوی «شروع خودکار» و «بدون محدودیت باتری» را برای sisi روشن کن.", "Alerts work without Google by checking the server periodically. On Xiaomi, Samsung and Huawei phones, turn on “autostart” and “no battery limit” for sisi."]
  };
  var lang = "fa";
  try { lang = (JSON.parse(localStorage.getItem("sisi_ui")) || {}).lang || "fa"; } catch (e) {}

  window.T = function (k) { var v = K[k]; return v ? v[lang === "en" ? 1 : 0] : k; };
  window.getLang = function () { return lang; };
  window.applyLang = function (l) {
    if (l) lang = l;
    var h = document.documentElement;
    h.lang = lang; h.dir = lang === "en" ? "ltr" : "rtl";
    Array.prototype.forEach.call(document.querySelectorAll("[data-i]"), function (e) { e.textContent = T(e.getAttribute("data-i")); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-p]"), function (e) { e.placeholder = T(e.getAttribute("data-p")); });
  };
})();

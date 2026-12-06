# Adds the native Android pieces (background message listener, fingerprint) to the generated Capacitor project.
import json, os, re, shutil, sys

if not os.path.isdir("native"):
    sys.exit("ERROR: the 'native' folder is missing from the repository. Upload it to GitHub and run again.")
app_id = json.load(open("capacitor.config.json"))["appId"]
dest = os.path.join("android/app/src/main/java", *app_id.split("."))
os.makedirs(dest, exist_ok=True)
for old in ("MainActivity.kt",):
    if os.path.exists(os.path.join(dest, old)):
        os.remove(os.path.join(dest, old)); print("removed template", old)
for f in os.listdir("native"):
    if f.endswith(".java"):
        src = open(os.path.join("native", f), encoding="utf-8").read()
        src = re.sub(r"^package\s+[\w.]+;", "package " + app_id + ";", src, count=1, flags=re.M)
        open(os.path.join(dest, f), "w", encoding="utf-8").write(src)
        print("wrote", f)

# --- manifest: permissions, service, boot receiver
MAN = "android/app/src/main/AndroidManifest.xml"
m = open(MAN, encoding="utf-8").read()
perms = ["FOREGROUND_SERVICE", "FOREGROUND_SERVICE_REMOTE_MESSAGING", "POST_NOTIFICATIONS", "RECEIVE_BOOT_COMPLETED",
         "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", "USE_BIOMETRIC"]
add = "".join('    <uses-permission android:name="android.permission.%s" />\n' % p for p in perms if "android.permission." + p not in m)
if add:
    if "<application" not in m:
        sys.exit("no <application> in manifest")
    m = m.replace("<application", add.lstrip() + "    <application", 1)
if "SisiNotifierService" not in m:
    comp = ('    <service android:name=".SisiNotifierService" android:exported="false" android:foregroundServiceType="remoteMessaging" />\n'
            '    <receiver android:name=".SisiBootReceiver" android:exported="true">\n'
            '        <intent-filter><action android:name="android.intent.action.BOOT_COMPLETED" /></intent-filter>\n'
            '    </receiver>\n')
    m = m.replace("</application>", comp + "    </application>", 1)
open(MAN, "w", encoding="utf-8").write(m)

# --- gradle: fingerprint library
G = "android/app/build.gradle"
g = open(G, encoding="utf-8").read()
if "androidx.biometric" not in g:
    g, n = re.subn(r"^dependencies \{\s*\n", 'dependencies {\n    implementation "androidx.biometric:biometric:1.1.0"\n', g, count=1, flags=re.M)
    if n != 1:
        sys.exit("could not find dependencies { in build.gradle")
open(G, "w", encoding="utf-8").write(g)
print("native pieces added")

main = open(os.path.join(dest, "MainActivity.java"), encoding="utf-8").read()
if "registerPlugin(SisiNativePlugin.class)" not in main:
    sys.exit("ERROR: MainActivity was not replaced")
print("verified: native plugin is registered in MainActivity")

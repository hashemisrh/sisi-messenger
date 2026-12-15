# Adds the native Android pieces (local notifications, fingerprint) to the generated Capacitor project.
import json, os, re, sys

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

# --- manifest: permissions
MAN = "android/app/src/main/AndroidManifest.xml"
m = open(MAN, encoding="utf-8").read()
perms = ["ACCESS_NETWORK_STATE", "RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "POST_NOTIFICATIONS", "USE_BIOMETRIC", "USE_FINGERPRINT", "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_REMOTE_MESSAGING"]
add = "".join('    <uses-permission android:name="android.permission.%s" />\n' % p for p in perms if "android.permission." + p not in m)
if add:
    if "<application" not in m:
        sys.exit("no <application> in manifest")
    m = m.replace("<application", add.lstrip() + "    <application", 1)
if "SisiNotifierService" not in m:
    service = '<service android:name=".SisiNotifierService" android:exported="false" android:foregroundServiceType="remoteMessaging" />'
    m = m.replace("</application>", "    " + service + "\n    </application>", 1)
if 'android:scheme="sisi"' not in m:
    invite_filter = """    <intent-filter>
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="sisi" android:host="group" />
    </intent-filter>
    """
    if "</activity>" not in m:
        sys.exit("no activity in manifest")
    m = m.replace("</activity>", invite_filter + "</activity>", 1)
open(MAN, "w", encoding="utf-8").write(m)

# Allow the Capacitor FileProvider to serve temporary message shares.
paths = "android/app/src/main/res/xml/file_paths.xml"
if os.path.exists(paths):
    import xml.etree.ElementTree as ET
    tree = ET.parse(paths)
    if not any(node.get("name") == "sisi_message_shares" for node in tree.getroot()):
        ET.SubElement(tree.getroot(), "cache-path", name="sisi_message_shares", path="shared-messages/")
        tree.write(paths, encoding="utf-8", xml_declaration=True)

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

# Makes every build installable as an UPDATE: rising versionCode + one permanent signing key (from GitHub secrets).
import base64, os, re, sys

GRADLE = "android/app/build.gradle"
g = open(GRADLE, encoding="utf-8").read()
run = os.environ.get("RUN_NUMBER", "1")
g = re.sub(r"versionCode\s+\d+", "versionCode " + run, g, count=1)
g = re.sub(r'versionName\s+"[^"]*"', 'versionName "0.5.18.' + run + '"', g, count=1)

b64 = os.environ.get("SISI_KEYSTORE_B64", "").strip()
if b64:
    with open("android/app/sisi.keystore", "wb") as fh:
        fh.write(base64.b64decode(b64))
    snippet = '''android {
    signingConfigs {
        sisi {
            storeFile file("sisi.keystore")
            storePassword System.getenv("SISI_STORE_PASS")
            keyAlias System.getenv("SISI_KEY_ALIAS")
            keyPassword System.getenv("SISI_STORE_PASS")
            storeType "pkcs12"
        }
    }
    buildTypes {
        debug { signingConfig signingConfigs.sisi }
        release { signingConfig signingConfigs.sisi }
    }
'''
    if "signingConfigs.sisi" not in g:
        g, n = re.subn(r"^android \{\s*\n", snippet, g, count=1, flags=re.M)
        if n != 1:
            sys.exit("could not find the android { block in build.gradle")
    print("signing with the permanent key")
else:
    print("WARNING: no signing secrets found - using a temporary debug key (updates will not install over older versions)")
open(GRADLE, "w", encoding="utf-8").write(g)
print("versionCode =", run)

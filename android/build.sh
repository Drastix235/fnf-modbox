#!/usr/bin/env bash
# Compile l'APK sans Gradle : aapt2 -> javac -> d8 -> zipalign -> apksigner
# Usage : bash build.sh [--install]
# DEBUG=1 APK=/chemin/test.apk : version de test (inspection de la page, mesures) sans toucher à l'APK publié.
# SDK : build-tools 37 + android.jar (API 37 = Android 17), dans C:/claude/android-sdk.
set -euo pipefail
cd "$(dirname "$0")"
SDK=${SDK:-/c/claude/android-sdk}
BT=$SDK/build-tools-37
JAR=$SDK/platform-37/android.jar
VERSION_CODE=${VERSION_CODE:-7}
VERSION_NAME=${VERSION_NAME:-2.1}
OUT=build

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "== ressources"
"$BT/aapt2.exe" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2.exe" link -I "$JAR" --manifest AndroidManifest.xml -A assets -o "$OUT/base.apk" \
  --java "$OUT/gen" --min-sdk-version 26 --target-sdk-version 37 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" ${DEBUG:+--debug-mode} "$OUT/res.zip"

echo "== java"
CP="$(cygpath -w "$JAR");$(for j in libs/*.jar; do printf "%s;" "$(cygpath -w "$PWD/$j")"; done)"
javac -parameters -nowarn -Xlint:-options --release 8 -encoding UTF-8 -classpath "$CP" -d "$OUT/classes" \
  $(find src "$OUT/gen" -name '*.java')

echo "== dex"
"$BT/d8.bat" --release --lib "$JAR" --min-api 26 --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class') libs/*.jar

echo "== apk"
python - "$OUT/base.apk" "$OUT/dex" "$OUT/unsigned.apk" <<'PY'
import os, shutil, sys, zipfile
shutil.copy(sys.argv[1], sys.argv[3])
with zipfile.ZipFile(sys.argv[3], "a", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(os.listdir(sys.argv[2])):
        if f.endswith(".dex"):
            z.write(os.path.join(sys.argv[2], f), f)
    # bibliothèques natives (7-Zip-JBinding) -> lib/<abi>/
    for abi in sorted(os.listdir("lib")):
        for f in sorted(os.listdir(os.path.join("lib", abi))):
            z.write(os.path.join("lib", abi, f), "lib/%s/%s" % (abi, f))
PY
"$BT/zipalign.exe" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

KEYTOOL=$(command -v keytool || ls "/c/Program Files/Java/"*/bin/keytool.exe | head -1)
if [ ! -f modbox.keystore ]; then
  "$KEYTOOL" -genkeypair -keystore modbox.keystore -storepass fnfmodbox -keypass fnfmodbox -alias modbox \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=FNF ModBox"
fi
"$BT/apksigner.bat" sign --ks modbox.keystore --ks-pass pass:fnfmodbox --key-pass pass:fnfmodbox \
  --out "${APK:-../FNF-ModBox.apk}" "$OUT/aligned.apk"
echo "== OK : $(cd .. && pwd)/FNF-ModBox.apk"

if [ "${1:-}" = "--install" ]; then
  ADB=${ADB:-/c/claude/tablette/platform-tools/adb.exe}
  "$ADB" install -r ../FNF-ModBox.apk
fi

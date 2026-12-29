#!/usr/bin/env bash
# Lager DEKKORD.apk. Krever: apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java, og Java 17 eller nyere.
# Bruk: android/bygg.sh <nøkkelfil.jks> <ut.apk>   Passordet leses fra DEKKORD_PASS.
# Nøkkelen skal aldri ligge i kodelageret. En oppdatering må signeres med samme nøkkel som forrige versjon.
set -euo pipefail
cd "$(dirname "$0")"; key=$(realpath -m "$1"); out=$(realpath -m "$2"); : "${DEKKORD_PASS:?Sett DEKKORD_PASS}"; export DEKKORD_PASS
jar=/usr/lib/android-sdk/platforms/android-23/android.jar; t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir -p "$t/klasser" "$t/assets"
python3 -I - ../dist/dekkord.html bro.js "$t/assets/index.html" <<'P'
import sys
s, bro = open(sys.argv[1], encoding='utf8').read(), open(sys.argv[2], encoding='utf8').read()
i = s.index('<script type="module">'); open(sys.argv[3], 'w', encoding='utf8').write(s[:i] + '<script>\n' + bro + '</script>\n' + s[i:])
P
javac -nowarn -Xlint:-options --release 8 -classpath "$jar" -d "$t/klasser" $(find src -name '*.java')
(cd "$t/klasser" && dalvik-exchange --dex --min-sdk-version=24 --output="$t/classes.dex" .)
aapt package -f -M AndroidManifest.xml -S res -A "$t/assets" -I "$jar" -0 arsc -F "$t/a.apk"
(cd "$t" && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 "$t/a.apk" "$t/b.apk"
[ -f "$key" ] || keytool -genkeypair -keystore "$key" -storepass:env DEKKORD_PASS -alias dekkord -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=DEKKORD"
apksigner sign --ks "$key" --ks-pass env:DEKKORD_PASS --ks-key-alias dekkord --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "$out" "$t/b.apk"
apksigner verify --verbose --min-sdk-version 24 "$out" | head -5; ls -l "$out"

#!/bin/bash
# Fabrique l'APK sans Gradle. Outils Ubuntu : apt install aapt apksigner zipalign dalvik-exchange google-android-platform-23-installer (ou libandroid-23-java) default-jdk-headless
# Clé de signature : CLE=/chemin/cle.jks MOTDEPASSE=... (créée au premier passage si elle n'existe pas ; ne jamais la mettre dans le dépôt)
set -e
cd "$(dirname "$0")"; ICI=$PWD; T=${TMPDIR:-/tmp}/baievive-apk; JAR=${JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
CLE=${CLE:?indiquer CLE=/chemin/cle.jks}; : "${MOTDEPASSE:?indiquer MOTDEPASSE}"; SORTIE=${SORTIE:-$T/BaieVive.apk}
mkdir -p "$T"; rm -rf "$T/gen" "$T/cls" "$T/assets"; mkdir -p "$T/gen" "$T/cls" "$T/assets/jeu"
cp -r ../app/. "$T/assets/jeu/"
aapt package -f -m -J "$T/gen" -M AndroidManifest.xml -S res -I "$JAR"
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d "$T/cls" $(find src "$T/gen" -name '*.java')
(cd "$T" && dalvik-exchange --dex --min-sdk-version=24 --output=classes.dex cls)
aapt package -f -M AndroidManifest.xml -S res -A "$T/assets" -I "$JAR" -0 bin -0 webp -0 woff2 -F "$T/brut.apk"
(cd "$T" && aapt add brut.apk classes.dex >/dev/null && zipalign -f 4 brut.apk aligne.apk)
[ -f "$CLE" ] || keytool -genkeypair -keystore "$CLE" -storepass "$MOTDEPASSE" -keypass "$MOTDEPASSE" -alias jeu -keyalg RSA -keysize 2048 -validity 10950 -dname "CN=Baie Vive"
apksigner sign --ks "$CLE" --ks-pass env:MOTDEPASSE --ks-key-alias jeu --out "$SORTIE" "$T/aligne.apk"
apksigner verify --verbose "$SORTIE" | head -5; ls -la "$SORTIE"

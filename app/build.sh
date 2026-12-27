#!/usr/bin/env bash
# Builds build/morning-ledger.apk on Ubuntu 24.04. First install the tools:
#   sudo apt-get install -y android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange openjdk-17-jdk-headless
# Set KEYSTORE to your signing key file and KEYPASS to its password. Use the same key each time,
# or the phone will refuse the update.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${KEYSTORE:?set KEYSTORE to your signing key file}" "${KEYPASS:?set KEYPASS to its password}"
VERSION=$(cat app/VERSION)
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
JAVAC=/usr/lib/jvm/java-17-openjdk-amd64/bin/javac
rm -rf build && mkdir -p build/classes
python3 app/make_page.py
$JAVAC -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d build/classes $(find app/android/src -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=build/classes.dex build/classes
aapt package -f -M app/android/AndroidManifest.xml -S app/android/res -A build/assets -I "$JAR" -0 arsc \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$VERSION" --version-name "1.$VERSION" -F build/raw.apk
(cd build && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 build/raw.apk build/aligned.apk
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --min-sdk-version 24 --out build/morning-ledger.apk build/aligned.apk
apksigner verify --min-sdk-version 24 build/morning-ledger.apk
echo "Built build/morning-ledger.apk"

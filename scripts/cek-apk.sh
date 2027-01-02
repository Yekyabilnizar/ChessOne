#!/usr/bin/env bash
# Menolak APK baru yang tidak bisa dipasang di atas APK yang sudah terbit karena kuncinya berbeda.
# Pemakaian: bash scripts/cek-apk.sh lama.apk baru.apk
set -euo pipefail
apksigner="$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)"
lama="$("$apksigner" verify --print-certs "$1")"
baru="$("$apksigner" verify --print-certs "$2")"
sidik() { grep -o 'certificate SHA-256 digest: [0-9a-f]*' <<<"$1" | sort -u; }
if [ "$(sidik "$lama")" = "$(sidik "$baru")" ]; then echo "Kuncinya sama: APK ini bisa dipasang di atas versi lama."
elif grep -q 'CN=Android Debug' <<<"$lama"; then echo "::notice::APK yang sudah terbit memakai kunci uji coba, jadi pemainnya perlu menghapus versi lama sekali."
else echo "::error::Kunci APK ini berbeda dari yang sudah terbit, jadi pemain tidak bisa memperbarui aplikasinya. Periksa secret ANDROID_SIGNING_KEY: isinya harus sama dengan berkas cadangan."; exit 1
fi

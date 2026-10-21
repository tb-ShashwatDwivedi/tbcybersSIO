#!/usr/bin/env bash
set -euo pipefail

certificate() {
  CURRENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

  read -r -p "IP for self-signed certificate: " PRIVATE_IP

  if [[ ! "$PRIVATE_IP" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
    echo "Invalid IP address"
    exit 1
  fi

  TS="$(date +%Y%m%d%H%M%S)"
  OUTDIR="/tmp/selfsigned-$TS"
  mkdir -p "$OUTDIR"

  cat > "$OUTDIR/openssl.cnf" <<EOF
[ req ]
default_bits       = 2048
prompt             = no
default_md         = sha256
distinguished_name = dn
x509_extensions    = v3_req

[ dn ]
C  = IN
ST = NA
L  = NA
O  = Local
OU = Dev
CN = $PRIVATE_IP

[ v3_req ]
keyUsage = keyEncipherment, dataEncipherment, digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = @alt_names

[ alt_names ]
IP.1 = $PRIVATE_IP
DNS.1 = localhost
EOF

  openssl req -x509 -nodes -newkey rsa:2048 \
    -keyout "$OUTDIR/key.pem" \
    -out "$OUTDIR/certificate.pem" \
    -days 825 \
    -config "$OUTDIR/openssl.cnf"

  FILES=(
    "$CURRENT_DIR/certs"
  )

  for dir in "${FILES[@]}"; do
    mkdir -p "$dir"

    for file in key.pem certificate.pem; do
      target="$dir/$file"

      if [[ -f "$target" ]]; then
        cp -a "$target" "$target.bak.$TS"
      fi
    done

    cp -f "$OUTDIR/key.pem" "$dir/key.pem"
    chmod 600 "$dir/key.pem"

    cp -f "$OUTDIR/certificate.pem" "$dir/certificate.pem"
    chmod 644 "$dir/certificate.pem"
  done

  echo
  echo "Certificates replaced. Verification:"
  for dir in "${FILES[@]}"; do
    echo "---- $dir ----"
    openssl x509 -in "$dir/certificate.pem" -noout -subject -dates
  done

  echo
  echo "DONE."
}

read -r -p "Generate & replace self-signed certificates? (yes/no): " ans
if [[ "$ans" =~ ^([Yy][Ee][Ss]|[Yy])$ ]]; then
  certificate
else
  echo "Skipped."
fi


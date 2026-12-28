#!/usr/bin/env bash
# First-time setup on an Ubuntu or Debian VM. Safe to run again.
#   ./deploy/setup-vm.sh                 uses <your-ip>.sslip.io
#   ./deploy/setup-vm.sh yourdomain.in   uses your own domain
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null; then
  echo "Installing Docker"
  curl -fsSL https://get.docker.com | sudo sh
fi

domain="${1:-}"
if [ -z "$domain" ] && [ -f .env ]; then domain="$(sed -n 's/^DOMAIN=//p' .env)"; fi
if [ -z "$domain" ]; then
  ip="$(curl -fsS -m 5 -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip)" ||
    { echo "Could not read this VM's external IP. Run again with your domain: $0 yourdomain.in"; exit 1; }
  domain="${ip//./-}.sslip.io"
fi
echo "DOMAIN=$domain" > .env

echo "Building and starting the site"
sudo docker compose up -d --build --wait

if [ ! -f .password-set ]; then
  while :; do
    read -rsp "Choose an admin password (12 or more characters): " password; echo
    printf '%s\n' "$password" | sudo docker compose exec -T app node scripts/set-password.js && break
  done
  unset password
  touch .password-set
fi

echo
echo "Site:  https://$domain"
echo "Admin: https://$domain/admin"
echo "The HTTPS certificate can take a minute the first time."

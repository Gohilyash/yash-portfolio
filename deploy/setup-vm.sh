#!/usr/bin/env bash
# Sets up everything on an Ubuntu or Debian VM. Safe to run again.
#   bash deploy/setup-vm.sh                 uses <your-ip>.sslip.io
#   bash deploy/setup-vm.sh yourdomain.in   uses your own domain
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n== %s\n' "$*"; }
dc() { sudo docker compose "$@"; }

for s in nginx apache2 caddy; do
  if systemctl is-active --quiet "$s" 2>/dev/null; then
    echo "$s is running directly on this VM and holds port 80. This project runs Nginx in Docker instead."
    echo "Turn it off, then run this script again:  sudo systemctl disable --now $s"
    exit 1
  fi
done

if ! command -v docker >/dev/null || ! sudo docker compose version >/dev/null 2>&1; then
  step "Installing Docker"
  curl -fsSL https://get.docker.com | sudo sh
fi

if [ "$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)" -lt 3500 ] && [ -z "$(swapon --show --noheadings 2>/dev/null)" ] && [ ! -e /swapfile ]; then
  step "Adding 2 GB of swap, because this VM has little memory"
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

step "Settings"
touch .env && chmod 600 .env
saved() { sed -n "s/^$1=//p" .env | tail -n 1; }
domain="${1:-$(saved DOMAIN)}"
if [ -z "$domain" ]; then
  ip="$(curl -fsS -m 5 -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip)" ||
    { echo "Could not read this VM's external IP. Run again with your domain: bash $0 yourdomain.in"; exit 1; }
  domain="${ip//./-}.sslip.io"
fi
grafana="$(saved GRAFANA_PASSWORD)"
[ -n "$grafana" ] || grafana="$(openssl rand -hex 12)"
printf 'DOMAIN=%s\nGRAFANA_PASSWORD=%s\n' "$domain" "$grafana" > .env
echo "Address: $domain"

# Nginx needs some certificate to start. Let's Encrypt replaces this one below.
mkdir -p nginx/certs
if ! sudo test -s nginx/certs/privkey.pem || ! sudo test -s nginx/certs/fullchain.pem; then
  sudo openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$domain" -keyout nginx/certs/privkey.pem -out nginx/certs/fullchain.pem 2>/dev/null
fi

step "Building the app"
dc build app

# First run only: bring over content that was uploaded with the project
if ! sudo docker volume inspect portfolio_data >/dev/null 2>&1; then
  for from in data yash-portfolio/data; do
    if [ -f "$from/portfolio.db" ]; then
      step "Copying your local content and admin password from $from"
      dc run --rm --no-deps -T --user root --cap-add CHOWN --cap-add DAC_OVERRIDE -v "$PWD/$from:/from:ro" app \
        sh -c 'cp /from/portfolio.db* /data/; [ ! -f /from/resume.pdf ] || cp /from/resume.pdf /data/; chown -R node:node /data'
      break
    fi
  done
fi

step "Starting everything (the first time takes a few minutes)"
dc down --remove-orphans >/dev/null 2>&1 || true   # keeps all saved data
dc up -d --wait app nginx || { dc ps -a; dc logs --tail 30 app nginx; exit 1; }

if ! dc exec -T app node scripts/set-password.js --check 2>/dev/null; then
  step "Admin password"
  while :; do
    read -rsp "Choose an admin password (12 or more characters): " password; echo
    printf '%s\n' "$password" | dc exec -T app node scripts/set-password.js 2>&1 | grep -v -i warning | tee /tmp/portfolio-password || true
    if grep -q 'Password saved' /tmp/portfolio-password; then break; fi
  done
  unset password; rm -f /tmp/portfolio-password
fi

step "HTTPS certificate from Let's Encrypt"
https=ok
if dc run --rm --no-deps -T --entrypoint certbot certbot certonly --webroot -w /var/www/certbot --cert-name site -d "$domain" \
     --non-interactive --agree-tos --register-unsafely-without-email --keep-until-expiring --renew-with-new-domains; then
  dc run --rm --no-deps -T --entrypoint sh certbot -c 'cp -L /etc/letsencrypt/live/site/fullchain.pem /etc/letsencrypt/live/site/privkey.pem /certs/'
  dc exec -T nginx nginx -s reload
else
  https=failed
fi

step "Starting monitoring"
dc up -d
dc ps --format 'table {{.Service}}\t{{.Status}}'

cat <<END

Site:     https://$domain
Admin:    https://$domain/admin
Grafana:  https://$domain/grafana/   user: admin   password: $grafana
END
if [ "$https" = failed ]; then
  cat <<END

The certificate was not issued, so browsers will show a warning. Do not log in yet.
  1. In GCP, check that this VM allows HTTP and HTTPS traffic.
  2. With your own domain, check that its A record points to this VM.
  3. Run this script again.
END
fi

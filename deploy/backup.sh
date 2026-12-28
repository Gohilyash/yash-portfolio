#!/usr/bin/env bash
# Copies the database, and the resume if there is one, into ./backups on the VM. Keeps 14 databases.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
file="$(sudo docker compose exec -T app node --disable-warning=ExperimentalWarning scripts/backup.js | tail -n 1)"
sudo docker compose cp "app:$file" backups/
sudo docker compose cp app:/data/resume.pdf backups/ 2>/dev/null || true
ls -1t backups/*.db | tail -n +15 | xargs -r sudo rm --
echo "Saved backups/$(basename "$file")"

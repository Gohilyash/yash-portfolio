#!/usr/bin/env bash
# Makes an SSH key that lets GitHub Actions deploy to this VM, and prints what to save in GitHub.
set -euo pipefail
key="$HOME/.ssh/github-deploy"
mkdir -p "$HOME/.ssh" && chmod 700 "$HOME/.ssh"
[ -f "$key" ] || ssh-keygen -q -t ed25519 -N '' -C github-deploy -f "$key"
touch "$HOME/.ssh/authorized_keys" && chmod 600 "$HOME/.ssh/authorized_keys"
grep -qxF "$(cat "$key.pub")" "$HOME/.ssh/authorized_keys" || cat "$key.pub" >> "$HOME/.ssh/authorized_keys"
ip="$(curl -fsS -m 5 -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip)"

cat <<END
In your GitHub repository open Settings > Secrets and variables > Actions.

On the Secrets tab, add these four. The key is a password to this VM: paste it only into GitHub.

VM_HOST
$ip

VM_USER
$(whoami)

VM_HOST_KEY
$ip $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)

VM_SSH_KEY
$(cat "$key")

On the Variables tab, add:

DEPLOY_PATH
$(cd "$(dirname "$0")/.." && pwd)
END

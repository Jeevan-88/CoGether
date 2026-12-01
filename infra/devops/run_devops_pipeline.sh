#!/usr/bin/env bash
# CoGether Integrated DevOps Pipeline Orchestrator (Stages 1-8)
# Connects: Git Check -> Terraform -> Ansible -> Puppet -> Live HTTP Smoke -> Nagios Verification

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
echo "=== [1/6] Source & Version Control Gate ==="
git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD
git -C "$REPO_ROOT" rev-parse --short HEAD

echo "=== [2/6] Terraform Provisioning & Handoff (viva_local) ==="
if command -v terraform.exe >/dev/null 2>&1; then
  TF_BIN="terraform.exe"
elif command -v terraform >/dev/null 2>&1; then
  TF_BIN="terraform"
else
  echo "ERROR: terraform binary not found"
  exit 1
fi
"$TF_BIN" -chdir="$REPO_ROOT/infra/terraform/environments/viva_local" fmt -check
"$TF_BIN" -chdir="$REPO_ROOT/infra/terraform/environments/viva_local" validate

echo "=== [3/6] Ansible Syntax Check & Deployment ==="
ANSIBLE_BIN=""
if command -v ansible-playbook >/dev/null 2>&1; then
  ANSIBLE_BIN="$(command -v ansible-playbook)"
elif [ -x "$HOME/.venvs/cogether-devops/bin/ansible-playbook" ]; then
  ANSIBLE_BIN="$HOME/.venvs/cogether-devops/bin/ansible-playbook"
fi

if [ -n "$ANSIBLE_BIN" ]; then
  (
    cd "$REPO_ROOT/ansible"
    export ANSIBLE_CONFIG="$REPO_ROOT/ansible/ansible.cfg"
    "$ANSIBLE_BIN" --syntax-check playbooks/bootstrap.yml playbooks/deploy.yml playbooks/rollback.yml
    "$ANSIBLE_BIN" -i inventory/staging_terraform.ini playbooks/deploy.yml -e "cogether_verify_live_http=${VERIFY_LIVE_HTTP:-false}"
  )
else
  echo "WARN: ansible-playbook not installed in WSL PATH yet"
fi

echo "=== [4/6] Puppet Desired-State Policy Enforcement ==="
if command -v puppet >/dev/null 2>&1; then
  (
    cd "$REPO_ROOT/puppet"
    puppet parser validate environments/production/manifests/site.pp \
      environments/production/modules/cogether_baseline/manifests/init.pp \
      environments/production/modules/cogether_baseline/manifests/service_guard.pp
    puppet apply --modulepath=environments/production/modules environments/production/manifests/site.pp
  )
else
  echo "WARN: puppet not installed in WSL PATH yet"
fi

echo "=== [5/6] Nagios Syntax & Health Plugin Verification ==="
if command -v nagios4 >/dev/null 2>&1; then
  mkdir -p /tmp/cogether-nagios-viva/archives /tmp/cogether-nagios-viva/checkresults /tmp/cogether-nagios-viva/plugins
  cp "$REPO_ROOT/nagios/plugins/check_cogether_health.sh" /tmp/cogether-nagios-viva/plugins/
  chmod +x /tmp/cogether-nagios-viva/plugins/check_cogether_health.sh
  (cd "$REPO_ROOT/nagios" && nagios4 -v nagios.cfg)
else
  echo "WARN: nagios4 not installed in WSL PATH yet"
fi

echo "=== [6/6] CoGether Integrated DevOps Gate Complete ==="

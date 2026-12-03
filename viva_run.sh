#!/usr/bin/env bash
# One-command reboot-proof DevOps viva launcher for CoGether
# Works right after laptop restart: detects Windows host IP, runs Terraform -> Ansible -> Puppet -> Nagios checks.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WIN_GW="$(ip route show default | awk '/via/ {print $3}' | head -n1)"
PORT="${1:-3001}"

echo "================================================================"
echo " CoGether DevOps Viva Launcher (Target API: ${WIN_GW}:${PORT})"
echo "================================================================"

echo ""
echo "[1/5] Detecting CoGether backend on ${WIN_GW}:${PORT}..."
if curl -fsS --max-time 3 "http://${WIN_GW}:${PORT}/health/ready" >/dev/null 2>&1; then
  echo "OK: CoGether backend + PostgreSQL + Redis are LIVE."
  LIVE_HTTP=true
else
  echo "WARN: Backend not reachable yet at ${WIN_GW}:${PORT}."
  echo "      Start PowerShell Tab 1 first:  \$env:NODE_ENV=\"development\"; \$env:PORT=\"${PORT}\"; node server/server.js"
  LIVE_HTTP=false
fi

echo ""
echo "[2/5] Running TERRAFORM (validate + apply -> generates Ansible & Nagios files)..."
(
  cd "$REPO_ROOT/infra/terraform/environments/viva_local"
  if [ ! -d ".terraform" ]; then
    terraform.exe init -input=false
  fi
  terraform.exe fmt -check
  terraform.exe validate
  terraform.exe apply -auto-approve -var="app_host=${WIN_GW}" -var="api_port=${PORT}"
  terraform.exe output
)

echo ""
echo "[3/5] Running ANSIBLE PLAYBOOK (deploy + idempotency verification)..."
export ANSIBLE_CONFIG="$REPO_ROOT/ansible/ansible.cfg"
ansible-playbook --syntax-check "$REPO_ROOT/ansible/playbooks/bootstrap.yml" "$REPO_ROOT/ansible/playbooks/deploy.yml" "$REPO_ROOT/ansible/playbooks/rollback.yml"
ansible-playbook -i "$REPO_ROOT/ansible/inventory/staging_terraform.ini" "$REPO_ROOT/ansible/playbooks/deploy.yml" \
  -e "cogether_health_live_url=http://${WIN_GW}:${PORT}/health/live" \
  -e "cogether_health_ready_url=http://${WIN_GW}:${PORT}/health/ready" \
  -e "cogether_verify_live_http=${LIVE_HTTP}"

echo "--> Running Ansible 2nd time to prove IDEMPOTENCY (changed=0):"
ansible-playbook -i "$REPO_ROOT/ansible/inventory/staging_terraform.ini" "$REPO_ROOT/ansible/playbooks/deploy.yml" \
  -e "cogether_health_live_url=http://${WIN_GW}:${PORT}/health/live" \
  -e "cogether_health_ready_url=http://${WIN_GW}:${PORT}/health/ready" \
  -e "cogether_verify_live_http=${LIVE_HTTP}"

echo ""
echo "[4/5] Running PUPPET (validate + apply + chmod 0777 drift -> auto-heal to 0640)..."
cd "$REPO_ROOT/puppet"
puppet parser validate \
  environments/production/manifests/site.pp \
  environments/production/modules/cogether_baseline/manifests/init.pp \
  environments/production/modules/cogether_baseline/manifests/service_guard.pp
puppet apply --modulepath=environments/production/modules --detailed-exitcodes environments/production/manifests/site.pp || true
chmod 0777 /tmp/cogether-viva/policy/cogether-policy.conf
puppet apply --modulepath=environments/production/modules --detailed-exitcodes environments/production/manifests/site.pp || true

echo ""
echo "[5/5] Running NAGIOS validation & live monitoring checks..."
mkdir -p /tmp/cogether-nagios-viva/archives /tmp/cogether-nagios-viva/checkresults /tmp/cogether-nagios-viva/plugins
sed 's/\r$//' "$REPO_ROOT/nagios/plugins/check_cogether_health.sh" > /tmp/cogether-nagios-viva/plugins/check_cogether_health.sh
chmod +x /tmp/cogether-nagios-viva/plugins/check_cogether_health.sh
cd "$REPO_ROOT/nagios"
nagios4 -v nagios.cfg

if [ "$LIVE_HTTP" = true ]; then
  bash /tmp/cogether-nagios-viva/plugins/check_cogether_health.sh -H "${WIN_GW}" -p "${PORT}" -m ready
  /usr/lib/nagios/plugins/check_disk -w 20% -c 10% -p /
  /usr/lib/nagios/plugins/check_load -w 4.0,3.0,2.0 -c 8.0,6.0,4.0
fi

echo ""
echo "================================================================"
echo " ALL 4 TOOLS READY! To start Nagios browser UI (http://localhost/nagios4):"
echo "   sudo bash \"$REPO_ROOT/nagios/setup_nagios_webui.sh\" ${WIN_GW} ${PORT}"
echo "================================================================"

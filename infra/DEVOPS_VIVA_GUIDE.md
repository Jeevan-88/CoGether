# CoGether DevOps Viva & Presentation Guide

**Branch:** `devops-viva` (base `main` at `8d60d84` untouched — run `git checkout main` anytime to revert cleanly).

## Quick Order-by-Order Viva Command Sequence

### 0. One-Time WSL Tool Install (for Puppet & Nagios CLI)
```bash
wsl -e bash -c "sudo apt-get update && sudo apt-get install -y ansible puppet-agent nagios4 monitoring-plugins"
```

### 1. Start CoGether Backend in PowerShell (Tab 1)
```powershell
$env:NODE_ENV="development"; $env:PORT="3001"; node server/server.js
```

### 2. Run Terraform -> Ansible -> Puppet -> Nagios Live (Tab 2: WSL Ubuntu)
```bash
# Step A: Terraform validate + apply (generates Ansible inventory + Nagios host target)
terraform.exe -chdir=infra/terraform/environments/viva_local validate
terraform.exe -chdir=infra/terraform/environments/viva_local plan
terraform.exe -chdir=infra/terraform/environments/viva_local apply -auto-approve

# Step B: Ansible syntax check, dry-run diff, deploy, idempotent run & failure rollback
export ANSIBLE_CONFIG="$PWD/ansible/ansible.cfg"
WIN_GW=$(ip route show default | awk '/via/ {print $3}')
~/.venvs/cogether-devops/bin/ansible-playbook --syntax-check ansible/playbooks/bootstrap.yml ansible/playbooks/deploy.yml ansible/playbooks/rollback.yml
~/.venvs/cogether-devops/bin/ansible-playbook -i ansible/inventory/staging_terraform.ini ansible/playbooks/deploy.yml \
  -e "cogether_health_live_url=http://${WIN_GW}:3001/health/live" \
  -e "cogether_health_ready_url=http://${WIN_GW}:3001/health/ready"

# Step C: Puppet validate, apply, idempotent repeat, and 0777->0640 drift heal
puppet parser validate puppet/environments/production/manifests/site.pp
puppet apply --modulepath=puppet/environments/production/modules puppet/environments/production/manifests/site.pp
chmod 0777 /tmp/cogether-viva/policy/cogether-policy.conf
puppet apply --modulepath=puppet/environments/production/modules puppet/environments/production/manifests/site.pp

# Step D: Nagios config validation + OK -> CRITICAL -> OK check
mkdir -p /tmp/cogether-nagios-viva/{archives,checkresults,plugins}
cp nagios/plugins/check_cogether_health.sh /tmp/cogether-nagios-viva/plugins/
chmod +x /tmp/cogether-nagios-viva/plugins/check_cogether_health.sh
(cd nagios && nagios4 -v nagios.cfg)
bash nagios/plugins/check_cogether_health.sh -H "$WIN_GW" -p 3001 -m ready
bash nagios/plugins/check_cogether_health.sh -H "$WIN_GW" -p 3999 -m ready || true
```

See also the artifact `DEVOPS_VIVA_MASTER_GUIDE.md` for full architecture notes, file explanations, and viva Q&A answers.

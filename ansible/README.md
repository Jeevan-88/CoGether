# CoGether Ansible Automation & Playbooks

Structured Ansible automation matching Section 5 of the CoGether DevOps Project Report.

## Architecture & Ownership
- **Bootstrap (`playbooks/bootstrap.yml`)**: Validates OS CLI tools (`curl`, `python3`) and initializes directory hierarchy under `/tmp/cogether-viva`.
- **Deploy (`playbooks/deploy.yml`)**: Runs `serial: 1`, renders sanitized config via Jinja2 template (`cogether-runtime.env.j2`) with `mode: "0600"` and `no_log: true`, swaps `current` symlink atomically, triggers handler only on real change, and verifies `/health/live` + `/health/ready` via `block / rescue` failure gate.
- **Terraform Integration**: Can run directly against the Terraform-generated inventory (`inventory/staging_terraform.ini`) produced by `infra/terraform/environments/viva_local`.

## Commands
```bash
cd ansible
ansible-playbook --syntax-check playbooks/bootstrap.yml playbooks/deploy.yml playbooks/rollback.yml
ansible-playbook --check --diff -i inventory/staging_terraform.ini playbooks/deploy.yml
ansible-playbook -i inventory/staging_terraform.ini playbooks/deploy.yml
# Re-run to verify idempotency (changed=0):
ansible-playbook -i inventory/staging_terraform.ini playbooks/deploy.yml
# Controlled failure + automatic rollback gate:
ansible-playbook -i inventory/staging_terraform.ini playbooks/deploy.yml -e "cogether_release_id=bad-release cogether_simulate_bad_release=true"
```

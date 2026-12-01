# CoGether Puppet Baseline Configuration Enforcement

Structured masterless Puppet configuration matching Section 6 of the CoGether DevOps Project Report.

## Architecture & Ownership Separation
- **Mode**: Local masterless execution (`puppet apply`) enforcing desired state without claiming an unused central Puppet Server.
- **No Conflict Guarantee**:
  - **Ansible** deploys releases (`releases/`, `current` symlink, `shared/runtime.env`) and performs rolling restarts + HTTP rollout gates.
  - **Puppet** continuously enforces `/tmp/cogether-viva/policy/` configuration files, strict `0640`/`0750` file permissions, and runtime syntax guardrails via parameterized types, EPP templates, and `subscribe`/`refreshonly` idempotency.

## Commands (Syntax, Apply, Idempotency, Drift Recovery)
```bash
cd puppet
puppet parser validate environments/production/manifests/site.pp \
  environments/production/modules/cogether_baseline/manifests/init.pp \
  environments/production/modules/cogether_baseline/manifests/service_guard.pp

# 1. First enforcement run (creates policy directory, EPP config & guard script)
puppet apply --modulepath=environments/production/modules --detailed-exitcodes environments/production/manifests/site.pp

# 2. Second run (idempotency verification -> exit code 0, zero resource changes)
puppet apply --modulepath=environments/production/modules --detailed-exitcodes environments/production/manifests/site.pp

# 3. Controlled drift simulation + automated remediation
chmod 0777 /tmp/cogether-viva/policy/cogether-policy.conf
puppet apply --modulepath=environments/production/modules environments/production/manifests/site.pp
# Notice shows: mode changed '0777' to '0640'
```

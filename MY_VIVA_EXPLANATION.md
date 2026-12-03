# CoGether (video-call-app) — My Project Story & DevOps Setup (Step by Step)

> **Version Control Note (Safe & Reversible):**  
> Everything added for Terraform local demo, Ansible, Puppet, and Nagios is on Git branch **`devops-viva`**.  
> My original working production code is untouched on **`main`** (`8d60d84`). Whenever I want to go back to my original configuration after the viva, I just run:
> ```bash
> git checkout main
> ```

---

## 1. How I Start: Explaining My Project & Architecture to Sir

*"Sir, this is my real project called **CoGether** (`www.cogether.tech`). Suppose friends or family members are in different cities and want to spend time together — watching a movie together, playing multiplayer games together, shopping together, or studying together on a live video/audio call — they can come to my website and do all four inside one platform."*

### Each Part of My Website (Point to `client/src/modules/` & `server/`)

1. **CoWatch (`client/src/modules/cowatch/`)**: Users create a watch room, turn on cameras/audio via WebRTC, browse live movies, series, anime, and YouTube streams (`server/services/cowatch/discoveryService.js`), and watch together with synced playback state over Socket.IO.
2. **CoPlay (`client/src/modules/coplay/`)**: Users join social game rooms, invite friends, compete on leaderboards, and play games together inside the browser.
3. **CoShop (`client/src/modules/coshop/`)**: Users walk through 3D rooms (`CoShopCircularShowroom.jsx` using Three.js), inspect 3D products like electronics, fashion, fitness, and kitchen items together while chatting live on call, and open product links.
4. **CoStudy (`client/src/modules/costudy/`)**: Users study together in focused study districts, track XP/streaks/missions in the database (`services/costudy/`), and collaborate on video.
5. **Unified Identity & Profiles (`services/identity/`, `packages/auth/`)**: One user profile, custom avatar, email verification, and login works across all four modules (`CoPlay`, `CoWatch`, `CoShop`, `CoStudy`).

### Why I Chose Each Technology & Architecture Decision

- **Why Modular Monolith (`packages/`, `services/`, `client/src/modules/`) instead of Microservices?**  
  *"Sir, I used a **modular monolith** architecture. Instead of splitting CoPlay, CoWatch, CoShop, CoStudy, and Auth into 6–8 separate servers that need extra network calls and complex deployment, I kept clean separate folders for each module inside one Express + Socket.IO backend (`server/server.js`) and one React frontend (`client/`). That way WebRTC signaling, user login, database queries, and room events happen fast with zero inter-service latency, and if one module ever gets huge traffic later, its folder in `services/` is already isolated enough to pull out cleanly."*
- **Why React + Vite + Vercel (`client/`)?**  
  *"React + Vite bundles fast (`npm run build`), runs WebRTC peer connections + Three.js 3D showroom + MediaPipe camera filters smoothly in the browser, and Vercel deploys my frontend globally on `https://www.cogether.tech` automatically whenever I push to `main`."*
- **Why Node.js + Express + Socket.IO (`server/server.js`)?**  
  *"Node.js handles thousands of open WebSocket (`Socket.IO`) connections on an event loop without blocking threads, which is important when multiple friends in a room are syncing movie timestamps, game moves, and WebRTC signaling on port `3001`."*
- **Why PostgreSQL 16 RDS (`packages/database/migrations/001` to `019`)?**  
  *"I used **PostgreSQL** (AWS RDS in cloud, PostgreSQL 16 locally) because my app has structured permanent data that must stay consistent — user accounts, Argon2id hashed passwords, MFA secrets, profiles, avatar settings, game catalogs, friends, encrypted messages (`identity.direct_messages`), and CoStudy progress. I manage all tables safely with 19 versioned SQL migrations (`packages/database/migrator.js`) so schema changes never get lost."*
- **Why Redis 7 (`packages/redis/`)?**  
  *"I used **Redis** for fast temporary in-memory data — specifically **5-minute guest sessions**, live room presence (who is currently inside a room), distributed locks, and rate limiting. Suppose a new user visits my website and wants to play a game or check CoWatch right away without creating an account first: I give them a **5-minute guest session** stored with auto-expiry (`TTL = 300s`). Putting temporary 5-minute guest clicks and room pings in Redis keeps PostgreSQL clean and super fast; after 5 minutes, the app asks them to sign up for a permanent PostgreSQL account."*
- **Why AWS Secrets Manager & Cloudflare R2 (`server/secrets-loader.js`, `server/services/r2Service.js`)?**  
  *"I never hardcode passwords, JWT keys, or database URLs in Git. In staging/cloud, `secrets-loader.js` pulls credentials securely from AWS Secrets Manager at boot, and Cloudflare R2 stores large media objects outside the app server."*
- **Why CI/CD with GitHub Actions (`.github/workflows/ci.yml` & `deploy-staging.yml`)?**  
  *"Whenever I push code to GitHub `main`, GitHub Actions automatically spins up Postgres + Redis containers, builds the React frontend, runs my database migrations, runs all **15 automated backend/API/E2E test suites**, and only triggers backend rollout if tests pass."*

---

## 2. How Terraform Comes In (`infra/terraform/`)

*"Sir, before running any code on a server, someone has to create the cloud network, firewall rules, EC2 server, and PostgreSQL RDS database. If I click those manually in the AWS console, it takes time, causes mistakes, and I cannot repeat staging and production identically. So I used **Terraform** (Infrastructure as Code). Another big reason is **future multi-cloud**: today I use AWS, tomorrow if I want to add Google Cloud or Azure for storage or backup, Terraform lets me manage all cloud providers from one declarative language and track what exists in `terraform.tfstate`."*

### Exact Terraform Files in My Repo (Open & Explain in Order)

1. **`infra/terraform/bootstrap/main.tf` — Remote State & Locking**
   ```hcl
   resource "aws_s3_bucket" "terraform_state" {
     bucket        = var.state_bucket_name
     force_destroy = false
     lifecycle { prevent_destroy = true }
   }
   ```
   - **What to say:** *"Sir, Terraform stores what infrastructure exists inside a state file (`terraform.tfstate`). This bootstrap file creates an encrypted, versioned S3 bucket and a DynamoDB lock table so two people cannot run `terraform apply` at the same time and corrupt the state."*

2. **`infra/terraform/environments/staging/main.tf` — Staging Cloud Architecture ("Lean-EC2")**
   ```hcl
   module "vpc" {
     source                = "../../modules/vpc"
     environment           = "staging"
     vpc_cidr              = "10.10.0.0/16"
     enable_nat_gateway    = false # Zero NAT Gateway charges ($0.00 vs $32.85/mo)
   }
   module "ec2_backend" {
     source           = "../../modules/ec2_backend"
     public_subnet_id = module.vpc.public_subnet_ids[0]
     instance_type    = "t4g.small"
   }
   module "rds" {
     source                = "../../modules/rds"
     ecs_security_group_id = module.ec2_backend.security_group_id
     instance_class        = "db.t4g.micro"
   }
   ```
   - **What to say:** *"Here in staging, I made two practical architectural decisions: first, I set `enable_nat_gateway = false` so I save ~\$32/month in staging costs; second, `module.rds` receives `module.ec2_backend.security_group_id`, meaning my PostgreSQL database is in a private subnet and accepts connections ONLY from my EC2 backend server — never from the public internet."*

3. **`infra/terraform/modules/ec2_backend/main.tf` & `modules/rds/main.tf` — Security & Dependencies**
   ```hcl
   metadata_options {
     http_endpoint = "enabled"
     http_tokens   = "required" # Enforce IMDSv2 to prevent SSRF credential theft
   }
   ```
   ```hcl
   resource "aws_db_instance" "postgresql" {
     publicly_accessible         = false
     storage_encrypted           = true
     manage_master_user_password = true
   }
   ```
   - **What to say:** *"On EC2 (`ec2_backend/main.tf`), I do not even open port 22 SSH to the world (`0.0.0.0/0`); the security group opens only ports `80` and `443`, and admin access uses AWS SSM Session Manager (`AmazonSSMManagedInstanceCore`) plus IMDSv2 so SSRF attacks cannot steal IAM tokens. On RDS, encryption and SSL (`rds.force_ssl = 1`) are forced."*

4. **`infra/terraform/environments/production/main.tf` — Production Scale**
   - **What to say:** *"When I scale from staging to production, Terraform swaps the single EC2 host for a 3-AZ VPC (`10.20.0.0/16`), an Application Load Balancer with TLS 1.3 (`modules/alb`), ECS Fargate containers (`modules/ecs`), Multi-AZ RDS, and an encrypted 3-node Redis 7 cluster (`modules/elasticache`)."*

5. **`infra/terraform/environments/viva_local/main.tf` — Live Local Demo & Terraform -> Ansible/Nagios Handoff**
   ```hcl
   resource "local_file" "ansible_generated_inventory" {
     depends_on = [null_resource.environment_gate]
     filename   = "${local.ansible_dir}/inventory/staging_terraform.ini"
     content    = <<-EOT
       [app]
       cogether-viva-node ansible_host=${var.app_host} ... cogether_api_port=${var.api_port}
     EOT
   }
   ```
   - **What to say:** *"Sir, so I do not touch paid production AWS during today's demo, I created `viva_local/` using HashiCorp's `local` and `null` providers. When I run `terraform apply`, it actually tracks state in `terraform.tfstate` AND automatically generates `ansible/inventory/staging_terraform.ini` and `nagios/objects/generated_target.cfg` — that is how Terraform hands off provisioned hosts directly to Ansible and Nagios without hardcoding IPs."*

---

## 3. How Ansible & Playbooks Connect Next (`ansible/`)

*"Sir, Terraform builds the server, but Terraform stops once the VM exists. Next comes **Ansible**. Ansible is agentless (uses SSH or local connection, no agent needed on the server) and runs **Playbooks** — step-by-step YAML recipes that prepare folders, check tools, fill configuration templates safely, deploy a new release, check if `/health/live` and `/health/ready` work, and roll back automatically if anything fails."*

### Exact Ansible Files in My Repo

1. **`ansible/ansible.cfg` & `ansible/inventory/staging_terraform.ini` (Terraform Output)**
   - `staging_terraform.ini` holds target groups `[app]`, `[cogether_db]`, `[cogether_monitoring]` written directly by Terraform — zero passwords or keys stored inside.
2. **`ansible/group_vars/app.yml` — Shared Non-Secret Settings**
   ```yaml
   cogether_env: "staging-viva"
   cogether_api_port: 3001
   cogether_runtime_root: "/tmp/cogether-viva"
   cogether_health_live_url: "http://127.0.0.1:{{ cogether_api_port }}/health/live"
   cogether_health_ready_url: "http://127.0.0.1:{{ cogether_api_port }}/health/ready"
   ```
   - **What to say:** *"All environment settings live in `group_vars/app.yml` so my playbooks stay reusable across environments."*
3. **`ansible/playbooks/deploy.yml` & `rollback.yml` — The Orchestrator**
   ```yaml
   - name: Deploy CoGether Application Release Safely
     hosts: app
     serial: 1
     vars_files:
       - ../group_vars/app.yml
     roles:
       - common
       - cogether_app
   ```
   - **What to say:** *"In `deploy.yml`, `serial: 1` deploys one host at a time. First it runs the `common` role to verify `curl`/`python3` and build directories (`releases/`, `shared/`, `logs/`). Then it runs `cogether_app` to deploy the release."*
4. **`ansible/roles/cogether_app/templates/cogether-runtime.env.j2` & `handlers/main.yml`**
   - **What to say:** *"Using a Jinja2 template, Ansible writes `shared/runtime.env` with strict `0600` permissions and `no_log: true` so no secret value ever prints in terminal logs. My handler (`Reload CoGether runtime marker`) runs ONLY when the template or release symlink actually changes — so running the playbook a second time reports `changed=0` (idempotent)."*
5. **`ansible/roles/cogether_app/tasks/main.yml` — Live Health Gate + Automatic Rollback**
   ```yaml
   - name: Deploy new CoGether release and validate live health gates
     block:
       - name: Activate release symlink atomically ...
       - name: Verify CoGether HTTP readiness endpoint (/health/ready -> PostgreSQL & Redis)
         ansible.builtin.uri:
           url: "{{ cogether_health_ready_url }}"
           status_code: 200
           retries: 3
     rescue:
       - name: Restore previous known-good release symlink when available
         ansible.builtin.file:
           src: "{{ cogether_previous_target }}"
           dest: "{{ cogether_current_link }}"
           state: link
           force: true
       - name: Fail playbook cleanly rather than reporting false deployment success
         ansible.builtin.fail: ...
   ```
   - **What to say:** *"Sir, after swapping the `current` symlink, Ansible calls CoGether's `/health/live` and `/health/ready` endpoints (which test live PostgreSQL and Redis). If a broken release fails that check, the `rescue:` block automatically flips `current` back to the previous working release and fails the run cleanly."*

---

## 4. How Puppet Enforces Configuration & Fixes Drift (`puppet/`)

*"Sir, Ansible pushes deployments when I run a release, whereas **Puppet** focuses on continuous desired-state configuration compliance. To make sure Ansible and Puppet NEVER fight over the same files, I gave them clear boundaries: Ansible owns `releases/` and `current`; Puppet owns the `policy/` compliance directory (`cogether-policy.conf` and `verify-runtime.sh`). If someone manually breaks file permissions (`chmod 0777`), Puppet catches that configuration drift on the next run and fixes it back to `0640` automatically."*

*(Note for Sir: This uses masterless `puppet apply` mode on the node rather than claiming a separate central Puppet Server.)*

### Exact Puppet Files in My Repo

1. **`puppet/environments/production/manifests/site.pp` & `modules/cogether_baseline/manifests/init.pp`**
   ```puppet
   file { $policy_file:
     ensure  => file,
     mode    => $policy_mode, # '0640'
     content => epp('cogether_baseline/cogether-policy.conf.epp', {
       'env_name'     => $env_name,
       'api_port'     => $api_port,
       'runtime_root' => $runtime_root,
     }),
     require => File[$policy_dir],
   }
   ```
   - **What to say:** *"In `init.pp`, I used typed class parameters (`Integer[1024, 65535] $api_port`, `String[4, 4] $policy_mode`) and an `.epp` template (`cogether-policy.conf.epp`) to lock permissions at `0640`."*
2. **`puppet/environments/production/modules/cogether_baseline/manifests/service_guard.pp`**
   ```puppet
   exec { 'verify-cogether-policy-compliance':
     command     => "/usr/bin/env bash -n '${guard_script}'",
     refreshonly => true,
     subscribe   => [ File[$policy_file], File[$guard_script] ],
   }
   ```
   - **What to say:** *"Using `refreshonly => true` and `subscribe`, this validation runs ONLY when Puppet actually changed a file — so repeating `puppet apply` causes zero unnecessary changes (idempotency)."*

---

## 5. How Nagios Monitors My App + Shows the Web Dashboard (`nagios/`)

*"Sir, checking if Node.js process is running is not enough — Node can be alive while PostgreSQL or Redis is crashed! Look at `server/server.js`: I built `/health/live` (Express alive) AND `/health/ready` (verifies real PostgreSQL + Redis connections). So **Nagios** monitors both HTTP endpoints, CoWatch API, Disk space, CPU Load, and my public HTTPS TLS certificate expiry on `www.cogether.tech`."*

### Exact Nagios Files in My Repo

1. **`nagios/objects/commands.cfg` & `nagios/objects/services.cfg`**
   - **`check-cogether-http-live`**: Hits `/health/live` expecting `200 OK`.
   - **`check-cogether-http-ready`**: Hits `/health/ready` expecting `"status":"ready"` (fails `CRITICAL` if Postgres or Redis disconnects!).
   - **`check-cogether-cowatch-api`**: Hits `/api/v1/cowatch/discovery` expecting `"success":true`.
   - **`check-cogether-disk`**: Warns at `20%` free disk, Critical at `10%` free.
   - **`check-cogether-load`**: Warns at load `4,3,2`, Critical at `8,6,4`.
   - **`check-cogether-tls-cert`**: Checks `www.cogether.tech` and `api.cogether.tech` SSL certs (`Warning` 30 days before expiry, `Critical` 14 days).
2. **`nagios/plugins/check_cogether_health.sh` — Custom Nagios Plugin**
   - Follows standard Nagios plugin exit codes: `0 = OK`, `1 = WARNING`, `2 = CRITICAL`, `3 = UNKNOWN`, and prints latency performance data (`| latency_ms=24ms;800;2500 available=1`).
3. **`nagios/objects/contacts.cfg` — Safe Redacted Alerts**
   - Uses `devops-alerts@cogether.invalid` and logs alerts locally to `/tmp/cogether-nagios-viva/alerts.log` instead of exposing private emails/phones.

---

## 6. How to Set Up & Show Everything Live in 1–2 Minutes (Terminal + Nagios Browser UI)

### Step 0 — Go Inside Your Project Folder in WSL First!

```bash
cd "/mnt/c/Users/Jeevan Yadav/.gemini/antigravity/scratch/video-call-app"
```

*(Note: All tools — `ansible`, `puppet-agent`, `nagios4`, `monitoring-plugins`, `apache2-utils`, and `terraform.exe` — are already installed on your machine.)*

### Start CoGether Server First (PowerShell Tab 1)
```powershell
$env:NODE_ENV="development"; $env:PORT="3001"; node server/server.js
```

### Enable Nagios 4 Web UI Once (WSL Tab 2, inside `video-call-app`)
```bash
cd "/mnt/c/Users/Jeevan Yadav/.gemini/antigravity/scratch/video-call-app"
sudo bash nagios/setup_nagios_webui.sh
```
Open **`http://localhost/nagios4`** in Chrome on Windows (User: `nagiosadmin`, Password: `cogether123`) and click **Services** in the left menu!

---

### Live Demo Steps During Viva (Tab 2: WSL Bash inside `video-call-app`)
```bash
cd "/mnt/c/Users/Jeevan Yadav/.gemini/antigravity/scratch/video-call-app"
WIN_GW=$(ip route show default | awk '/via/ {print $3}')
export ANSIBLE_CONFIG="$PWD/ansible/ansible.cfg"

# 1. TERRAFORM: validate, plan & apply (creates Ansible inventory + Nagios host target)
terraform.exe -chdir=infra/terraform/environments/viva_local validate
terraform.exe -chdir=infra/terraform/environments/viva_local apply -auto-approve
terraform.exe -chdir=infra/terraform/environments/viva_local output

# 2. ANSIBLE: syntax check -> dry-run diff -> deploy -> 2nd idempotent run (changed=0) -> rollback test
ansible-playbook --syntax-check ansible/playbooks/bootstrap.yml ansible/playbooks/deploy.yml ansible/playbooks/rollback.yml
ansible-playbook -i ansible/inventory/staging_terraform.ini ansible/playbooks/deploy.yml \
  -e "cogether_health_live_url=http://${WIN_GW}:3001/health/live" \
  -e "cogether_health_ready_url=http://${WIN_GW}:3001/health/ready"
# Run same command again -> show Sir: changed=0!
# Show rollback on bad release:
ansible-playbook -i ansible/inventory/staging_terraform.ini ansible/playbooks/deploy.yml \
  -e "cogether_release_id=bad-release cogether_simulate_bad_release=true" || true
readlink -f /tmp/cogether-viva/current

# 3. PUPPET: enforce baseline -> break permission -> watch Puppet auto-fix it back to 0640
puppet parser validate puppet/environments/production/manifests/site.pp
puppet apply --modulepath=puppet/environments/production/modules --detailed-exitcodes puppet/environments/production/manifests/site.pp || true
chmod 0777 /tmp/cogether-viva/policy/cogether-policy.conf
puppet apply --modulepath=puppet/environments/production/modules --detailed-exitcodes puppet/environments/production/manifests/site.pp || true

# 4. NAGIOS: show Web UI at http://localhost/nagios4 (Services), plus live CLI OK -> CRITICAL -> OK
(cd nagios && nagios4 -v nagios.cfg)
/usr/lib/nagios/plugins/check_http -H "$WIN_GW" -p 3001 -u /health/ready -s '"status":"ready"'
/usr/lib/nagios/plugins/check_disk -w 20% -c 10% -p /
/usr/lib/nagios/plugins/check_http -H www.cogether.tech -S --sni -C 30,14
bash nagios/plugins/check_cogether_health.sh -H "$WIN_GW" -p 3001 -m ready
# Stop Terminal 1 server (Ctrl+C), run again -> CRITICAL (exit 2) -> Refresh Nagios UI -> Red CRITICAL!
# Restart Terminal 1 server -> run again -> OK (exit 0) -> Refresh Nagios UI -> Green OK!
```

### After the Viva Is Finished (Go Back Cleanly to Original Repo State)
```bash
git checkout -f main
```

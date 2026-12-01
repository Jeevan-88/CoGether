# CoGether Viva Local Terraform Environment (Terraform -> Ansible -> Nagios Handoff)

This workspace provisions local non-cloud artifacts safely using official HashiCorp `local` and `null` providers so live Terraform execution (`init`, `validate`, `plan`, `apply`, `output`, `destroy`) can be demonstrated end-to-end without modifying production AWS accounts or incurring cloud costs.

It complements the AWS Cloud Terraform architecture in `../staging/` (Lean-EC2 + RDS + Secrets Manager) and `../production/` (Multi-AZ ECS + ALB + RDS + ElastiCache).

## Live Commands
```powershell
cd infra/terraform/environments/viva_local
terraform fmt -check
terraform init
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
terraform output
```

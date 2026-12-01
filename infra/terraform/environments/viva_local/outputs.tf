output "environment" {
  description = "Active isolated Terraform environment"
  value       = var.environment
}

output "ansible_inventory_path" {
  description = "Terraform-generated Ansible inventory file enabling Terraform -> Ansible handoff"
  value       = local_file.ansible_generated_inventory.filename
}

output "nagios_host_config_path" {
  description = "Terraform-generated Nagios host definition file"
  value       = local_file.nagios_target_vars.filename
}

output "health_endpoints" {
  description = "Provisioned CoGether application verification endpoints"
  value = {
    live    = local.health_live_url
    ready   = local.health_ready_url
    cowatch = local.cowatch_probe_url
  }
}

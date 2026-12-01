variable "environment" {
  type        = string
  description = "Target non-production environment name"
  default     = "staging-viva"

  validation {
    condition     = contains(["dev", "staging-viva", "test"], var.environment)
    error_message = "Only isolated non-production environments (dev, staging-viva, test) are permitted."
  }
}

variable "app_host" {
  type        = string
  description = "Managed target host address for Ansible and Nagios handoff"
  default     = "127.0.0.1"
}

variable "api_port" {
  type        = number
  description = "CoGether backend HTTP/WebSocket listening port"
  default     = 3001

  validation {
    condition     = var.api_port >= 1024 && var.api_port <= 65535
    error_message = "api_port must be an unprivileged TCP port between 1024 and 65535."
  }
}

variable "service_user" {
  type        = string
  description = "POSIX user owning the managed runtime workspace"
  default     = "jeevan_yadav"
}

variable "workspace_root" {
  type        = string
  description = "Linux/WSL runtime workspace root directory"
  default     = "/tmp/cogether-viva"
}

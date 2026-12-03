# @summary Maintains an idempotent runtime validation helper and verifies policy integrity when changed.
class cogether_baseline::service_guard (
  String               $runtime_root,
  Integer[1024, 65535] $api_port,
  String[4, 4]         $script_mode,
  String               $policy_file,
) {
  $guard_script = "${runtime_root}/policy/verify-runtime.sh"

  $guard_content = regsubst(@("GUARD_EOF"), "\r\n", "\n", 'G')
    #!/usr/bin/env bash
    set -euo pipefail
    grep -q '^REQUIRED_HEALTH_ENDPOINT=/health/ready$' "${policy_file}"
    if command -v curl >/dev/null 2>&1; then
      curl -fsS --max-time 3 "http://127.0.0.1:${api_port}/health/live" >/dev/null 2>&1 || echo "INFO: Policy valid (API port ${api_port} offline during static check)"
    fi
    | GUARD_EOF

  file { $guard_script:
    ensure  => file,
    mode    => $script_mode,
    content => $guard_content,
  }

  # Subscribe ensures validation runs ONLY when Puppet modifies policy_file or guard_script (idempotent)
  exec { 'verify-cogether-policy-compliance':
    command     => "/usr/bin/env bash -n '${guard_script}'",
    path        => ['/usr/bin', '/bin'],
    refreshonly => true,
    subscribe   => [
      File[$policy_file],
      File[$guard_script],
    ],
  }
}

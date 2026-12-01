# @summary Enforces baseline configuration and permission invariants for CoGether without conflicting with Ansible deployments.
class cogether_baseline (
  String                $runtime_root = '/tmp/cogether-viva',
  Integer[1024, 65535]  $api_port     = 3001,
  String                $env_name     = 'staging-viva',
  String[4, 4]          $policy_mode  = '0640',
  String[4, 4]          $script_mode  = '0750',
) {
  $policy_dir  = "${runtime_root}/policy"
  $policy_file = "${policy_dir}/cogether-policy.conf"

  # 1. Ensure runtime root and Puppet-owned policy directory exist with strict permissions
  file { $runtime_root:
    ensure => directory,
    mode   => '0750',
  }

  file { $policy_dir:
    ensure  => directory,
    mode    => '0750',
    require => File[$runtime_root],
  }

  # 2. Enforce baseline policy file from EPP template and lock down mode against drift
  file { $policy_file:
    ensure  => file,
    mode    => $policy_mode,
    content => epp('cogether_baseline/cogether-policy.conf.epp', {
      'env_name'     => $env_name,
      'api_port'     => $api_port,
      'runtime_root' => $runtime_root,
    }),
    require => File[$policy_dir],
  }

  # 3. Chain runtime guard class after policy file convergence
  class { 'cogether_baseline::service_guard':
    runtime_root => $runtime_root,
    api_port     => $api_port,
    script_mode  => $script_mode,
    policy_file  => $policy_file,
    require      => File[$policy_file],
  }
}

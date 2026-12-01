# Entrypoint manifest for CoGether staging host desired-state enforcement
# Ownership boundary:
# - Ansible owns: releases/, current symlink, shared/runtime.env, and rolling deploy sequence
# - Puppet owns: baseline compliance policy directory, strict 0640/0750 modes, and runtime guardrails

node default {
  class { 'cogether_baseline':
    runtime_root => '/tmp/cogether-viva',
    api_port     => 3001,
    env_name     => 'staging-viva',
    policy_mode  => '0640',
    script_mode  => '0750',
  }
}

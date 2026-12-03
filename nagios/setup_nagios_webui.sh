#!/usr/bin/env bash
# Setup CoGether monitoring inside Ubuntu's Nagios 4 Web UI (http://localhost/nagios4)
# Run once with sudo after installing: nagios4 monitoring-plugins apache2-utils

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WIN_GW="$(ip route show default | awk '/via/ {print $3}' | head -n1)"
TARGET_IP="${1:-$WIN_GW}"
API_PORT="${2:-3001}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run with sudo: sudo bash nagios/setup_nagios_webui.sh [TARGET_IP] [API_PORT]"
  exit 1
fi

echo "Configuring CoGether Nagios Web UI checks targeting ${TARGET_IP}:${API_PORT}..."

install -d -m 0755 /usr/local/lib/cogether
sed 's/\r$//' "${REPO_ROOT}/nagios/plugins/check_cogether_health.sh" > /usr/local/lib/cogether/check_cogether_health.sh
chmod 0755 /usr/local/lib/cogether/check_cogether_health.sh

install -d -m 0755 -o nagios -g nagios /tmp/cogether-nagios-viva

cat > /etc/nagios4/conf.d/cogether_viva.cfg <<EOF
# CoGether Viva Service & Host Definitions for Nagios 4 Web UI

define command {
    command_name    cogether_notify_log
    command_line    /usr/bin/printf "%b" "SERVICE ALERT: \$SHORTDATETIME\$ | \$HOSTNAME\$ | \$SERVICEDESC\$ | \$SERVICESTATE\$ | \$SERVICEOUTPUT\$\n" >> /tmp/cogether-nagios-viva/alerts.log
}

define command {
    command_name    cogether_check_tcp
    command_line    /usr/lib/nagios/plugins/check_tcp -H \$HOSTADDRESS\$ -p \$ARG1\$
}

define command {
    command_name    cogether_check_http_live
    command_line    /usr/lib/nagios/plugins/check_http -H \$HOSTADDRESS\$ -p \$ARG1\$ -u /health/live -e "200 OK" -w 1.5 -c 4.0
}

define command {
    command_name    cogether_check_http_ready
    command_line    /usr/lib/nagios/plugins/check_http -H \$HOSTADDRESS\$ -p \$ARG1\$ -u /health/ready -s '"status":"ready"' -w 2.0 -c 5.0
}

define command {
    command_name    cogether_check_custom_plugin
    command_line    /usr/local/lib/cogether/check_cogether_health.sh -H \$HOSTADDRESS\$ -p \$ARG1\$ -m \$ARG2\$
}

define command {
    command_name    cogether_check_cowatch_api
    command_line    /usr/lib/nagios/plugins/check_http -H \$HOSTADDRESS\$ -p \$ARG1\$ -u /api/v1/cowatch/discovery -s '"success":true' -w 3.0 -c 7.0
}

define command {
    command_name    cogether_check_tls
    command_line    /usr/lib/nagios/plugins/check_http -H \$HOSTADDRESS\$ -S --sni -C \$ARG1\$,\$ARG2\$
}

define command {
    command_name    cogether_check_disk
    command_line    /usr/lib/nagios/plugins/check_disk -w \$ARG1\$ -c \$ARG2\$ -p \$ARG3\$
}

define command {
    command_name    cogether_check_load
    command_line    /usr/lib/nagios/plugins/check_load -w \$ARG1\$ -c \$ARG2\$
}

define contact {
    contact_name                    cogether-oncall-viva
    alias                           CoGether DevOps Operator (Sanitized)
    service_notification_period     24x7
    host_notification_period        24x7
    service_notification_options    w,u,c,r
    host_notification_options       d,u,r
    service_notification_commands   cogether_notify_log
    host_notification_commands      cogether_notify_log
    email                           devops-alerts@cogether.invalid
}

define contactgroup {
    contactgroup_name               cogether-devops-admins
    alias                           CoGether DevOps Admins
    members                         cogether-oncall-viva
}

define host {
    use                     generic-host
    host_name               cogether-viva-app
    alias                   CoGether Backend & DB/Redis Node
    address                 ${TARGET_IP}
    check_command           cogether_check_tcp!${API_PORT}
    check_interval          1
    retry_interval          1
    max_check_attempts      2
    contact_groups          cogether-devops-admins
}

define host {
    use                     generic-host
    host_name               cogether-prod-edge
    alias                   CoGether Production Edge (www.cogether.tech)
    address                 www.cogether.tech
    check_command           cogether_check_tcp!443
    check_interval          2
    retry_interval          1
    max_check_attempts      2
    contact_groups          cogether-devops-admins
}

define service {
    use                     generic-service
    host_name               cogether-viva-app
    service_description     CoGether API HTTP Liveness
    check_command           cogether_check_http_live!${API_PORT}
    check_interval          1
    retry_interval          1
    max_check_attempts      2
    contact_groups          cogether-devops-admins
}

define service {
    use                     generic-service
    host_name               cogether-viva-app
    service_description     CoGether PostgreSQL & Redis Readiness
    check_command           cogether_check_http_ready!${API_PORT}
    check_interval          1
    retry_interval          1
    max_check_attempts      2
    contact_groups          cogether-devops-admins
}

define service {
    use                     generic-service
    host_name               cogether-viva-app
    service_description     CoGether Custom Plugin Health Gate
    check_command           cogether_check_custom_plugin!${API_PORT}!ready
    check_interval          1
    retry_interval          1
    max_check_attempts      2
    contact_groups          cogether-devops-admins
}

define service {
    use                     generic-service
    host_name               cogether-viva-app
    service_description     CoGether CoWatch Discovery API
    check_command           cogether_check_cowatch_api!${API_PORT}
    check_interval          1
    retry_interval          1
    max_check_attempts      2
    contact_groups          cogether-devops-admins
}

define service {
    use                     generic-service
    host_name               cogether-viva-app
    service_description     CoGether Host Root Disk Usage
    check_command           cogether_check_disk!20%!10%!/
    check_interval          1
    contact_groups          cogether-devops-admins
}

define service {
    use                     generic-service
    host_name               cogether-viva-app
    service_description     CoGether Host CPU Load Average
    check_command           cogether_check_load!4.0,3.0,2.0!8.0,6.0,4.0
    check_interval          1
    contact_groups          cogether-devops-admins
}

define service {
    use                     generic-service
    host_name               cogether-prod-edge
    service_description     CoGether Public TLS Certificate Expiry
    check_command           cogether_check_tls!30!14
    check_interval          5
    contact_groups          cogether-devops-admins
}
EOF

# Enable Apache CGI + Nagios Web UI config and set web UI credentials cleanly (nagiosadmin / cogether123)
a2enmod cgi rewrite >/dev/null 2>&1 || true
if [ -f /etc/apache2/conf-available/nagios4-cgi.conf ]; then
  a2enconf nagios4-cgi >/dev/null 2>&1 || true
fi
htdigest -b -c /etc/nagios4/htdigest.users "Nagios4" nagiosadmin cogether123 >/dev/null 2>&1 || true
sed -i 's/use_authentication=0/use_authentication=1/' /etc/nagios4/cgi.cfg 2>/dev/null || true

nagios4 -v /etc/nagios4/nagios.cfg
service apache2 restart || systemctl restart apache2 || true
service nagios4 restart || systemctl restart nagios4 || true

echo ""
echo "Nagios 4 Web UI ready!"
echo "Open in browser: http://localhost/nagios4"
echo "Login username: nagiosadmin | password: cogether123"
echo "Click 'Services' in the left sidebar to show live green/red CoGether checks."

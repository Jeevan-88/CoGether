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

install -d -m 1777 /tmp/cogether-nagios-viva
touch /tmp/cogether-nagios-viva/alerts.log
chmod 0666 /tmp/cogether-nagios-viva/alerts.log
install -d -m 0750 -o nagios -g nagios /run/nagios4 /var/lib/nagios4/spool/checkresults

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
    alias                   CoGether Backend and DB-Redis Node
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
    service_description     CoGether PostgreSQL and Redis Readiness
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

# 1. Enable required Apache modules and Digest auth across the whole Nagios4 Web UI (nagiosadmin / cogether123)
a2enmod cgi rewrite auth_digest authn_core authn_file authz_core authz_user >/dev/null

DIGEST_HASH="$(printf '%s:%s:%s' 'nagiosadmin' 'Nagios4' 'cogether123' | md5sum | awk '{print $1}')"
printf 'nagiosadmin:Nagios4:%s\n' "${DIGEST_HASH}" > /etc/nagios4/htdigest.users
chown root:www-data /etc/nagios4/htdigest.users
chmod 0640 /etc/nagios4/htdigest.users

if [ -f /etc/apache2/conf-available/nagios4-cgi.conf ] && [ ! -f /etc/apache2/conf-available/nagios4-cgi.conf.orig ]; then
  cp /etc/apache2/conf-available/nagios4-cgi.conf /etc/apache2/conf-available/nagios4-cgi.conf.orig
fi

cat > /etc/apache2/conf-available/nagios4-cgi.conf <<'APACHE_EOF'
ScriptAlias /cgi-bin/nagios4 /usr/lib/cgi-bin/nagios4
ScriptAlias /nagios4/cgi-bin /usr/lib/cgi-bin/nagios4

Alias /nagios4/stylesheets /etc/nagios4/stylesheets
Alias /nagios4 /usr/share/nagios4/htdocs

<DirectoryMatch (/usr/share/nagios4/htdocs|/usr/lib/cgi-bin/nagios4|/etc/nagios4/stylesheets)>
    Options FollowSymLinks
    DirectoryIndex index.php index.html
    AllowOverride AuthConfig
    AuthDigestDomain /nagios4/ /cgi-bin/nagios4/
    AuthDigestProvider file
    AuthUserFile "/etc/nagios4/htdigest.users"
    AuthName "Nagios4"
    AuthType Digest
    Require valid-user
</DirectoryMatch>

<Directory /usr/share/nagios4/htdocs>
    Options +ExecCGI
</Directory>
APACHE_EOF

a2enconf nagios4-cgi >/dev/null
sed -i 's/^use_authentication=.*/use_authentication=1/' /etc/nagios4/cgi.cfg

# 2. Fix Ubuntu 24.04 WSL systemd missing /run/nagios4 + disabled unit so Nagios4 starts cleanly & survives reboots
cat > /etc/tmpfiles.d/nagios4.conf <<'TMP_EOF'
d /run/nagios4 0750 nagios nagios -
TMP_EOF

mkdir -p /etc/systemd/system/nagios4.service.d
cat > /etc/systemd/system/nagios4.service.d/override.conf <<'SYS_EOF'
[Service]
RuntimeDirectory=nagios4
RuntimeDirectoryMode=0750
PIDFile=
SYS_EOF

# 3. Validate configs strictly before restarting services
apache2ctl -t
nagios4 -v /etc/nagios4/nagios.cfg

if command -v systemctl >/dev/null 2>&1 && systemctl list-units >/dev/null 2>&1; then
  systemctl daemon-reload
  systemctl enable nagios4 apache2 >/dev/null 2>&1 || true
  systemctl restart apache2
  systemctl restart nagios4
else
  service apache2 restart
  service nagios4 restart
fi

# 4. Wait until Nagios4 daemon writes fresh status.dat and verify Web UI CGI renders live hosts
for _ in $(seq 1 15); do
  if pgrep -u nagios -x nagios4 >/dev/null 2>&1 && [ -s /var/lib/nagios4/status.dat ]; then
    break
  fi
  sleep 1
done

if ! pgrep -u nagios -x nagios4 >/dev/null 2>&1 || [ ! -s /var/lib/nagios4/status.dat ]; then
  echo "ERROR: Nagios4 daemon or /var/lib/nagios4/status.dat failed to initialize." >&2
  tail -n 30 /var/log/nagios4/nagios.log >&2 || true
  exit 1
fi

STATUS_HTML="$(curl -fsS --max-time 5 --digest -u nagiosadmin:cogether123 'http://127.0.0.1/nagios4/cgi-bin/status.cgi?host=all' || true)"
if [[ "$STATUS_HTML" == *"cogether-viva-app"* ]]; then
  echo "OK: Verified http://localhost/nagios4 live Web UI shows cogether-viva-app."
else
  echo "WARN: Nagios4 running, but CGI status check did not return cogether-viva-app yet."
fi

echo ""
echo "Nagios 4 Web UI ready!"
echo "Open in browser: http://localhost/nagios4"
echo "Login username: nagiosadmin | password: cogether123"
echo "Click 'Services' in the left sidebar to show live green/red CoGether checks."

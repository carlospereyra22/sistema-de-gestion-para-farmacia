#!/usr/bin/env bash
# Puesta a punto del servidor (SISTEMA-164). Repetirla no cambia nada.
#   sudo bash afinar.sh                    sólo revisa y dice qué falta
#   sudo bash afinar.sh --aplicar          corrige lo que no corta el servicio
#   sudo bash afinar.sh --aplicar --base   además ajusta PostgreSQL y lo REINICIA
#                                          (corta unos segundos: fuera de hora)
# No reinicia el servidor, no toca datos, versiones ni el firewall.
set -euo pipefail
test "$EUID" -eq 0 || { echo "Correr con sudo."; exit 1; }
aplicar=no
base=no
for opcion in "$@"; do
  case "$opcion" in
    --aplicar) aplicar=si ;;
    --base) base=si ;;
    *) echo "Opción desconocida: $opcion" >&2; exit 2 ;;
  esac
done
pendientes=0
bien() { echo "  bien      $1"; }
falta() { echo "  PENDIENTE $1"; pendientes=$((pendientes + 1)); }
hecho() { echo "  corregido $1"; }

# Escribe un archivo de configuración sólo si cambió. Deja la copia anterior
# fuera de la carpeta, para que ningún servicio la lea.
anterior=""
escribir() {
  anterior=$(mktemp)
  if [ -f "$1" ]; then cp -p "$1" "$anterior"; else rm -f "$anterior"; fi
  install -D -m 644 /dev/stdin "$1"
}
volver() {
  if [ -f "$anterior" ]; then mv "$anterior" "$1"; else rm -f "$1"; fi
}

echo "1. Memoria de intercambio (un pico no termina en un corte)"
if [ -n "$(swapon --show --noheadings)" ]; then
  bien "swap activo"
elif [ "$aplicar" = si ]; then
  test ! -e /swapfile || { echo "Existe /swapfile sin usar: revisar a mano." >&2; exit 1; }
  fallocate -l 4G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  # Sólo cuando falta de verdad: PostgreSQL y la API tienen que vivir en memoria.
  echo 'vm.swappiness=10' > /etc/sysctl.d/60-gestion.conf
  sysctl -q -p /etc/sysctl.d/60-gestion.conf
  hecho "swap de 4 GB"
else
  falta "no hay swap"
fi

echo "2. Acceso por SSH"
ssh_actual=$(sshd -T)
if grep -qx 'passwordauthentication no' <<<"$ssh_actual" && grep -qx 'permitrootlogin no' <<<"$ssh_actual" &&
  grep -qx 'x11forwarding no' <<<"$ssh_actual" && grep -qx 'maxauthtries 4' <<<"$ssh_actual"; then
  bien "sólo con clave, sin root"
elif [ "$aplicar" = si ]; then
  # Se entra con ubuntu: no cerrar a root si ubuntu no tiene su clave.
  test -s /home/ubuntu/.ssh/authorized_keys
  # 00-: en sshd gana la primera definición.
  escribir /etc/ssh/sshd_config.d/00-gestion.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
X11Forwarding no
MaxAuthTries 4
EOF
  if sshd -t; then
    systemctl reload ssh
    hecho "sólo con clave, sin root, sin X11"
  else
    volver /etc/ssh/sshd_config.d/00-gestion.conf
    echo "La configuración de SSH no era válida; quedó la anterior." >&2
    exit 1
  fi
else
  falta "root o X11 habilitados"
fi

echo "3. Logs del sistema con tope"
if [ -f /etc/systemd/journald.conf.d/60-gestion.conf ]; then
  bien "tope puesto"
elif [ "$aplicar" = si ]; then
  escribir /etc/systemd/journald.conf.d/60-gestion.conf <<'EOF'
[Journal]
SystemMaxUse=500M
MaxRetentionSec=90day
EOF
  systemctl restart systemd-journald
  hecho "500 MB y 90 días"
else
  falta "sin tope propio"
fi

echo "4. nginx: sin TLS viejo ni versión a la vista"
if ! grep -Eq '^\s*ssl_protocols.*TLSv1(\.1)?[ ;]' /etc/nginx/nginx.conf && grep -Eq '^\s*server_tokens off;' /etc/nginx/nginx.conf; then
  bien "TLS 1.2 y 1.3"
elif [ "$aplicar" = si ]; then
  anterior=$(mktemp)
  cp -p /etc/nginx/nginx.conf "$anterior"
  sed -i -E 's/^(\s*)ssl_protocols .*/\1ssl_protocols TLSv1.2 TLSv1.3;/; s/^(\s*)# ?server_tokens off;/\1server_tokens off;/' /etc/nginx/nginx.conf
  if nginx -t 2>/dev/null; then
    systemctl reload nginx
    hecho "TLS 1.2 y 1.3"
  else
    volver /etc/nginx/nginx.conf
    echo "La configuración de nginx no era válida; quedó la anterior." >&2
    exit 1
  fi
else
  falta "acepta TLS 1.0 y 1.1 o muestra la versión"
fi

echo "5. Servicios que no se usan"
if ! systemctl is-active --quiet rpcbind.socket && ! systemctl is-active --quiet rpcbind.service; then
  bien "rpcbind apagado"
elif [ -n "$(findmnt -n -t nfs,nfs4 || true)" ]; then
  bien "rpcbind en uso (hay carpetas de red)"
elif [ "$aplicar" = si ]; then
  systemctl disable --now rpcbind.socket rpcbind.service >/dev/null 2>&1
  hecho "rpcbind apagado"
else
  falta "rpcbind escucha sin necesidad (el firewall ya lo tapa)"
fi

echo "6. PostgreSQL"
pg() { runuser -u postgres -- psql -XAtq -v ON_ERROR_STOP=1 -d postgres "$@"; }
cd /
# 11 GB de memoria y 2 procesadores compartidos con la API: un cuarto para la base.
ajustes=(
  "shared_buffers=2GB"
  "effective_cache_size=7GB"
  "work_mem=16MB"
  "maintenance_work_mem=256MB"
  "random_page_cost=1.1"
  "wal_compression=pglz"
  "log_lock_waits=on"
  "log_min_duration_statement=1s"
  # Las consultas lentas se registran sin sus datos: ahí viajan los de clientes.
  "log_parameter_max_length=0"
  "log_parameter_max_length_on_error=0"
  "idle_in_transaction_session_timeout=5min"
  "shared_preload_libraries=pg_stat_statements"
)
distintos=()
for ajuste in "${ajustes[@]}"; do
  [ "$(pg -c "SHOW ${ajuste%%=*}")" = "${ajuste#*=}" ] || distintos+=("$ajuste")
done
if [ ${#distintos[@]} -eq 0 ]; then
  bien "ajustado a este servidor"
elif [ "$aplicar" = si ] && [ "$base" = si ]; then
  datos=$(pg -c 'SHOW data_directory')
  copia=$(mktemp)
  cp -p "$datos/postgresql.auto.conf" "$copia"
  for ajuste in "${distintos[@]}"; do
    pg -c "ALTER SYSTEM SET ${ajuste%%=*} = '${ajuste#*=}'"
  done
  if systemctl restart postgresql@18-main && pg -c 'SELECT 1' >/dev/null; then
    pg -c 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements'
    rm -f "$copia"
    hecho "${#distintos[@]} ajustes; base reiniciada"
  else
    cp -p "$copia" "$datos/postgresql.auto.conf"
    systemctl restart postgresql@18-main
    echo "PostgreSQL no arrancó con los ajustes; quedó como estaba." >&2
    exit 1
  fi
else
  falta "${#distintos[@]} ajustes (usar --aplicar --base, fuera de hora): ${distintos[*]%%=*}"
fi

echo "7. Para decidir a mano"
if [ -f /var/run/reboot-required ]; then
  falta "hay actualizaciones de seguridad que esperan reiniciar el servidor ($(uptime -p))"
else
  bien "sin reinicio pendiente"
fi
rotos=$(systemctl --failed --no-legend --plain | awk '{print $1}' | tr '\n' ' ')
if [ -n "$rotos" ]; then falta "servicios con error: $rotos"; else bien "ningún servicio con error"; fi
ultimo=$(find /var/backups/gestion/daily -name 'gestion-*.dump' -mtime -2 2>/dev/null | wc -l)
if [ "$ultimo" -gt 0 ]; then bien "respaldo diario al día"; else falta "no hay respaldo de las últimas 48 horas"; fi

echo
if [ "$pendientes" -eq 0 ]; then echo "Servidor al día."; else echo "Quedan $pendientes puntos pendientes."; fi

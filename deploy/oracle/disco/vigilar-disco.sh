#!/usr/bin/env bash
# Revisión diaria del disco del servidor (SISTEMA-150). La instala y la
# actualiza sola cada publicación (deploy/oracle/disco/instalar.sh); no se corre
# a mano.
#
# Si el disco pasa el 80 %, primero borra sola lo que se puede regenerar (logs
# viejos del sistema, paquetes de apt descargados, caché de Docker y de pnpm).
# Nunca toca la base ni las versiones (de eso se ocupa cada publicación). Si igual
# sigue alto, falla: queda en `systemctl --failed` y el panel de plataforma
# muestra el aviso.
#
# Siempre (aunque haya lugar), borra los respaldos del catálogo externo de más de
# 100 días que no hace la actualización mensual: los manuales de una publicación
# o instalación a mano (SISTEMA-163). Los de la mensual los borra ella misma.
set -uo pipefail
umbral=80
dias_respaldos_catalogo=100
uso() { df --output=pcent / | tail -1 | tr -dc '0-9'; }

for carpeta in /var/backups/gestion-external /home/ubuntu; do
  if [ -d "$carpeta" ]; then
    find "$carpeta" -maxdepth 1 -type f \( -name 'catalog*.dump' -o -name 'external-catalog*.dump' \) \
      -mtime +"$dias_respaldos_catalogo" -print -delete 2>/dev/null |
      sed 's/^/Respaldo viejo del catálogo borrado: /' || true
  fi
done

antes=$(uso)
if [ "$antes" -ge "$umbral" ]; then
  echo "Disco al ${antes} %: limpiando lo que se puede regenerar..."
  journalctl --vacuum-size=300M >/dev/null 2>&1 || true
  apt-get clean >/dev/null 2>&1 || true
  if command -v docker >/dev/null 2>&1; then
    docker builder prune -f --max-used-space 2gb >/dev/null 2>&1 || docker builder prune -af >/dev/null 2>&1 || true
    docker image prune -f >/dev/null 2>&1 || true
  fi
  if [ -x /usr/local/bin/pnpm ] && id ubuntu >/dev/null 2>&1; then
    runuser -u ubuntu -- /usr/local/bin/pnpm store prune >/dev/null 2>&1 || true
  fi
fi

despues=$(uso)
if [ "$despues" -ge "$umbral" ]; then
  echo "ALERTA: el disco sigue al ${despues} % después de limpiar. Revisar con: sudo du -xh / --max-depth=2 | sort -h | tail -20" >&2
  exit 1
fi
echo "Disco bien: ${despues} % usado (antes ${antes} %)."

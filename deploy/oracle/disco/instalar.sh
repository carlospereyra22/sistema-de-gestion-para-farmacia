#!/usr/bin/env bash
# Instala o actualiza la revisión diaria del disco (SISTEMA-150). La llaman
# solos los scripts de publicación; repetirla no cambia nada.
#   bash instalar.sh <carpeta de la versión>
set -euo pipefail
test "$EUID" -eq 0
origen="${1:?carpeta de la versión requerida}/deploy/oracle/disco"
# El repo puede traer finales CRLF desde Windows: bash y systemd necesitan LF.
sed 's/\r$//' "$origen/vigilar-disco.sh" > /usr/local/sbin/gestion-disco.nuevo
chmod 750 /usr/local/sbin/gestion-disco.nuevo
mv -T /usr/local/sbin/gestion-disco.nuevo /usr/local/sbin/gestion-disco
# El mismo limpiador de versiones que usan las publicaciones, para la revisión diaria.
install -d -m 755 /usr/local/lib/gestion
sed 's/\r$//' "$origen/../limpiar-versiones.cjs" > /usr/local/lib/gestion/limpiar-versiones.nuevo
mv -T /usr/local/lib/gestion/limpiar-versiones.nuevo /usr/local/lib/gestion/limpiar-versiones.cjs
# Y el que borra bases de prueba sueltas de Docker (SISTEMA-210).
sed 's/\r$//' "$origen/../../docker/limpiar-pruebas.sh" > /usr/local/lib/gestion/limpiar-pruebas.nuevo
mv -T /usr/local/lib/gestion/limpiar-pruebas.nuevo /usr/local/lib/gestion/limpiar-pruebas.sh
for unidad in gestion-disco.service gestion-disco.timer; do
  sed 's/\r$//' "$origen/$unidad" > "/etc/systemd/system/$unidad"
  chmod 644 "/etc/systemd/system/$unidad"
done
systemctl daemon-reload
systemctl enable --now gestion-disco.timer >/dev/null 2>&1
echo "Revisión diaria del disco activa. $(df -h --output=pcent,avail / | tail -1 | awk '{print "Disco: " $1 " usado, " $2 " libres."}')"
uso=$(df --output=pcent / | tail -1 | tr -dc '0-9')
if [ "$uso" -ge 80 ]; then echo "AVISO: el disco del servidor está al ${uso} %. Revisar con df -h."; fi

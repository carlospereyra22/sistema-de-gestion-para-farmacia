#!/usr/bin/env bash
# Prioridades y topes de cada servicio en el servidor (SISTEMA-151). La llaman
# solos los scripts de publicación; repetirla no cambia nada. Toma efecto al
# reiniciar cada servicio (producción y test se reinician al publicar; el
# respaldo, en su próxima corrida).
#   bash instalar.sh <carpeta de la versión> [servicio...]
# Con Docker (SISTEMA-188) se pasan los slices: system-gestion<ambiente>.slice.
# Sin servicios, los de producción (API y respaldo); la publicación de test
# pasa sólo el suyo, así una prueba nunca cambia lo de producción.
set -euo pipefail
test "$EUID" -eq 0
origen="${1:?carpeta de la versión requerida}/deploy/oracle/recursos"
shift
unidades=("$@")
[ ${#unidades[@]} -gt 0 ] || unidades=(gestion-api gestion-backup)
instaladas=""
for unidad in "${unidades[@]}"; do
  case "$unidad" in
    system-gestionproduccion.slice | system-gestionpreprod.slice | system-gestioncompilacion.slice)
      sed 's/\r$//' "$origen/$unidad" > "/etc/systemd/system/$unidad.nuevo"
      chmod 644 "/etc/systemd/system/$unidad.nuevo"
      mv -T "/etc/systemd/system/$unidad.nuevo" "/etc/systemd/system/$unidad"
      instaladas="$instaladas $unidad"
      continue
      ;;
    gestion-api | gestion-preprod-api | gestion-backup) ;;
    *) echo "Servicio desconocido: $unidad" >&2; exit 1 ;;
  esac
  # Sólo en los servicios que existen en este servidor.
  test -f "/etc/systemd/system/$unidad.service" || continue
  carpeta="/etc/systemd/system/$unidad.service.d"
  install -d -m 755 "$carpeta"
  # El repo puede traer finales CRLF desde Windows: systemd necesita LF.
  sed 's/\r$//' "$origen/$unidad.conf" > "$carpeta/40-recursos.conf.nuevo"
  chmod 644 "$carpeta/40-recursos.conf.nuevo"
  mv -T "$carpeta/40-recursos.conf.nuevo" "$carpeta/40-recursos.conf"
  instaladas="$instaladas $unidad"
done
systemctl daemon-reload
echo "Prioridades de recursos al día:${instaladas:- (ningún servicio)}."

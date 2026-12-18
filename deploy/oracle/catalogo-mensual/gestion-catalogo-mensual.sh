#!/usr/bin/env bash
# Busca las novedades del catalogo externo, todos los dias (SISTEMA-164).
# Los scripts son la copia instalada en /usr/local/lib/gestion-catalogo: se
# actualizan solo al reinstalar, nunca desde Git en la corrida.
set -euo pipefail
export UV_CACHE_DIR=/var/lib/gestion-catalogo/uv-cache
export UV_PYTHON_INSTALL_DIR=/var/lib/gestion-catalogo/python

# Nada crece sin limite (SISTEMA-163): se limpia al terminar, salga bien o mal.
limpiar() {
  # Respaldos previos a cada instalacion (una por semana, cerca de 1 GB cada
  # uno): quedan los ultimos dos.
  find /var/backups/gestion-catalogo -maxdepth 1 -type f -name 'catalogo-*.dump' | sort -r | tail -n +3 |
    xargs -r rm -f -- || true
  # Paquetes de uv que ya no usa ninguna corrida.
  /usr/local/bin/uv cache prune --quiet || true
}
trap limpiar EXIT

# Sin archivos .pyc ni navegador: nada de eso hace falta guardar.
export PYTHONDONTWRITEBYTECODE=1
/usr/local/bin/uv run --python 3.12 \
  --with httpx --with pillow --with openpyxl --with "psycopg[binary]" \
  python /usr/local/lib/gestion-catalogo/actualizar_mensual.py --datos /var/lib/gestion-catalogo/datos

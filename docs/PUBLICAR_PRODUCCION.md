# Publicar desde Windows

## Pase de v1.0.0 a la versión nueva (SISTEMA-186, preparado el 22/12/2026)

**Hecho el 22/12/2026:** producción quedó en v2.0.0 (commit `37f83d6`, release
`20261222-231951-285b77db`, 187 migraciones). Se conserva como registro. El primer
intento cortó antes de migrar, sin tocar nada: `prepare-fiscal-vault.sh` viajó con finales
de línea de Windows. Desde SISTEMA-187 los `.sh` de `deploy/oracle` van siempre en LF
(`.gitattributes`). Los precios automáticos quedaron pausados con
`PRICE_REFRESH_SCHEDULER=off` en el entorno de producción. **Prendidos el 23/12/2026** con
autorización (v2.2.1): los corre un solo proceso, el worker, para todas las empresas.

Estado relevado el 22/12/2026, antes de publicar (sólo lectura):

|                                                                       | Test (hoy llamado preprod)                        | Producción                                        |
| --------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- |
| Versión activa                                                        | `c386759a` (19/12)                                | release `20261101-225918-75bfdaa1` (1/11, v1.0.0) |
| Migraciones aplicadas                                                 | 175 de 187                                        | 63 de 187: faltan **124**                         |
| Migraciones aplicadas que difieren de la PC                           | ninguna                                           | ninguna                                           |
| IA (38 variables `CHAT_IA_*`, `VISION_IA_*`)                          | iguales a la PC                                   | **no tiene ninguna**                              |
| Catálogo online                                                       | `preprod-catalogo-sistema-de-gestion.netlify.app` | **sin sitio**                                     |
| Correo (`SMTP_*`), Google (`GOOGLE_CLIENT_ID`), Mercado Pago (`MP_*`) | no                                                | no (tampoco en la PC)                             |

Datos de producción: una farmacia, 153 productos, 18 MB. Las 124 migraciones
tardan segundos, pero conviene ensayarlas antes sobre una copia (paso 3).

Orden, siempre fuera del horario de cobros:

1. **Test con `main` actual.** `git checkout main; git pull` y `Publicar Preproduccion.cmd`.
   Subir `SUBIR-A-NETLIFY-PREPROD` y `SUBIR-A-NETLIFY-CATALOGO-PREPROD` a sus sitios.
   Probar: login, ventas, caja, cierre, productos, catálogo (pedido, ofertas, cobro en
   efectivo por entrega), chat del catálogo y asistente de la gestión con IA real, foto de
   factura en Compras, finanzas y reportes.
2. **Tag** sobre ese mismo commit (sugerido `v2.0.0`: requiere pasos manuales y un sitio
   nuevo). Ver la skill `publicar-ambientes`.
3. **Ensayo de migraciones** sobre una copia del último respaldo de producción, en una base
   y un rol temporales del VPS que se borran siempre al terminar (requiere autorización:
   usa datos reales). Usa la release que acaba de quedar en test, que ya trae las 187:
   ```powershell
   ssh -i $env:USERPROFILE\.ssh\oracle-gestion.key ubuntu@163.176.241.51 "sed 's/\r$//' /home/ubuntu/gestion-preprod-releases/current/deploy/oracle/ensayar-migraciones.sh | sudo -n bash -s -- /home/ubuntu/gestion-preprod-releases/current"
   ```
   Tiene que terminar en `ENSAYO OK`. Migra como dueño de la base sin superusuario, igual
   que el publicador: así también prueba `20261220100000_busqueda_productos`, que crea las
   extensiones `pg_trgm`, `unaccent` y `btree_gin` (son "trusted" y están instaladas; el
   usuario `gestion_app` es dueño de `gestion_prod`, verificado el 22/12/2026).
4. **IA en producción**, antes de publicar (la publicación reinicia la API y la toma).
   Producción tiene **claves propias** desde el 23/12/2026, en
   `.cache\produccion\ia-produccion.env` (fuera de git), que es lo que copia el script:
   ```powershell
   .\scripts\sincronizar-entorno.ps1 -Ambiente produccion
   .\scripts\sincronizar-entorno.ps1 -Ambiente produccion -SoloComparar   # 73 de 73
   ```
5. **Sitio del catálogo**: `e-commerce.cosmostec.com.ar` (está en `SITIOS_DEL_CATALOGO`;
   si cambia hay que cambiarlo ahí y en este documento).
   Cargar `CATALOGO_ORIGIN=https://e-commerce.cosmostec.com.ar`
   en un archivo local y copiarlo con
   `.\scripts\sincronizar-entorno.ps1 -Ambiente produccion -Archivos .cache\produccion\catalogo.env`.
6. **Publicar producción desde el tag** (`git checkout vX.Y.Z` y `Publicar Produccion.cmd`).
   Subir `SUBIR-A-NETLIFY` a `sistema-de-gestion22` y `SUBIR-A-NETLIFY-CATALOGO` al
   de `e-commerce.cosmostec.com.ar`. Nunca cruzarlas.
   Después de la primera publicación, cargar la base de medicamentos (`Medicine*`), que no
   viaja con las migraciones: se copió de la de test dentro del VPS (tablas sin datos de
   farmacias, con el destino vacío). Los aportes al catálogo necesitan
   `CATALOG_APORTES_AMBIENTE=produccion` y `CATALOG_APORTES_DATABASE_URL` en el entorno.
7. **Agente de impresión**: cambió desde v1.0.0 (`escpos-v2.js`, validación del ticket).
   Actualizar las PC que imprimen con el instalador nuevo: desde SISTEMA-187 suma
   `farmatec.cosmostec.com.ar` a los orígenes permitidos (sin eso el agente rechaza la
   gestión abierta por ese dominio).
8. **Verificar**: sesión, ventas e historial, impresión, catálogo publicado desde
   Configuración, chat del catálogo y asistente respondiendo con IA (no "palabras clave").
   No hacer ventas ficticias.

Queda aparte, cuando haya credenciales (ninguna existe todavía, ni en la PC): correo para
registrarse y "Olvidé mi contraseña" en el catálogo (`SMTP_*`), entrar con Google
(`GOOGLE_CLIENT_ID`, con el origen del sitio nuevo) y Mercado Pago real (`MP_*`, app de
producción con su `MP_REDIRECT_URI`). Sin ellas el catálogo funciona, pero sin registro por
correo, sin Google y sin cobro con Mercado Pago. Se cargan con el mismo
`sincronizar-entorno.ps1` (ver `docs/CATALOGO_ONLINE.md` y `docs/MERCADO_PAGO.md`).

## Controles del publicador (SISTEMA-186)

- Sólo publica desde un tag `vX.Y.Z`, con el árbol limpio, y si ese commit es el que está
  activo en test (`SOURCE_REVISION` de la release de test). `-SinVerificarTest` saltea sólo
  la última condición y requiere autorización. `-PrepareOnly` no exige nada de esto.
- Deja `SOURCE_REVISION` y `VERSION` en la carpeta de la release del VPS: para saber qué hay
  en producción, `cat /home/ubuntu/gestion-releases/<release>/VERSION`.
- Compila y prueba el catálogo online en la misma copia aislada y deja
  `SUBIR-A-NETLIFY-CATALOGO`, que sólo reenvía `/api/v1/catalogo/*` a la API.
  `Publicar Preproduccion` reutiliza ese mismo compilado y le cambia el proxy.
- Limpia solo las preparaciones de la PC: en `.cache\production` quedan las 5 más nuevas
  (cada una es una copia entera con `node_modules`); antes se acumulaban sin límite (26 al
  22/12/2026). También corre al preparar test, que usa este mismo script.

## Entorno del servidor: `scripts/sincronizar-entorno.ps1` (SISTEMA-186)

Copia variables de archivos locales (por defecto los de la IA: `.cache\docker-local\asistente-ia.env` en test y
`.cache\produccion\ia-produccion.env` en producción) a
`/etc/gestion-preprod/environment` (`-Ambiente test`) o `/etc/gestion-api/environment`
(`-Ambiente produccion`) y compara por huella. Los valores viajan por la entrada de SSH y
nunca se imprimen. Las familias `CHAT_IA_*`, `VISION_IA_*`, `GESTION_IA_*`, `SMTP_*` y `MP_*`
se reemplazan enteras; el resto, por nombre. Se niega a copiar las variables propias de cada
ambiente (base, JWT, bóveda fiscal, emisión fiscal). Guarda un respaldo del archivo
(`environment.antes-<fecha>`, quedan los 5 últimos). En producción pide confirmación. No
reinicia la API salvo con `-Reiniciar`; si no, la toma la próxima publicación.

Imágenes del catálogo en nginx (SISTEMA-189): `deploy/oracle/gestion-cache-imagenes.nginx` va en
`/etc/nginx/conf.d/gestion-cache-imagenes.conf` y tiene que estar **antes** que los otros dos,
que usan su variable `$gestion_cache`. Está instalado en el VPS desde el 23/12/2026.

Compresión en nginx (SISTEMA-74): `deploy/oracle/gestion-api.nginx` y `gestion-preprod-api.nginx` activan `gzip` para JSON (menos en `/auth/`). El publicador sólo ajusta el tamaño de los archivos (SISTEMA-216); el resto de la configuración de nginx hay que copiarla al VPS, revisar con `sudo nginx -t` y recargar con `sudo systemctl reload nginx`, con autorización y fuera del horario de cobros.

Los informes fechados de publicaciones anteriores se archivaron en
`%LOCALAPPDATA%/FarmaciaJuncos/RespaldosLocales/catalogo-retirado/docs`.
Este documento conserva el procedimiento vigente. Último registro archivado,
23/10/2026: backend `20261023-150547-a1533402`, respaldo remoto verificado
`/var/backups/gestion/releases/20261023-150547-a1533402.dump`. En esa comprobación
la web de Netlify todavía requería subir la carpeta preparada; ese registro no
confirma el estado actual ni autoriza otra publicación. Nunca subir los datos de
`data/external-catalog`, respaldos o credenciales como archivos del sitio.

El despliegue ahora conserva una clave fiscal externa existente o prepara una
clave maestra AES en /etc/gestion-fiscal/vault.key, separada de PostgreSQL.
No imprime la clave ni la incluye en archivos públicos. El respaldo local en
/var/backups/gestion-secrets/fiscal-vault.key requiere además copia externa
protegida y prueba de recuperación antes de habilitar emisión real.

Para ejecución operada por un administrador con publicación ya autorizada,
-NonInteractive omite únicamente los diálogos y la apertura del Explorador;
conserva respaldos, validaciones, migraciones y verificaciones. No usarlo para
evitar la coordinación de la pausa con quienes están cobrando.

Abrir **Publicar Produccion.cmd** en la raíz del proyecto y confirmar. Se abre
una ventana temporal de progreso; al terminar no queda un servicio local nuevo.
Hacerlo fuera del horario de cobros: las migraciones requieren una pausa de API.

El lanzador:

1. Toma una copia separada del código actual, incluso cambios sin commit.
2. Instala con lockfile, genera Prisma y ejecuta lint, typecheck, tests y build.
3. Reconstruye el instalador del agente y el frontend con `VITE_API_URL=/api/v1`.
4. Sube un archivo con checksum al VPS, sin `.env`, claves, base local o seed.
5. Compila el backend en Linux en `/home/ubuntu/gestion-releases/<id>`.
   Detecta la entrada real (`dist/main.js` o `dist/src/main.js`) y usa esa misma
   ruta al activar systemd. Si falta o es ambigua, se detiene antes del respaldo
   y las migraciones.
6. Comprueba que las migraciones ya aplicadas no hayan cambiado.
7. Ejecuta el respaldo existente, incluida restauración en base temporal, y
   conserva una copia exclusiva en `/var/backups/gestion/releases/<id>.dump`.
8. Detiene la API, ejecuta únicamente `prisma migrate deploy`, cambia un drop-in
   de systemd y arranca la nueva versión. Conserva el entorno secreto existente.
9. Verifica API y base localmente y por HTTPS. Solo entonces reemplaza
   `SUBIR-A-NETLIFY`, conservando la carpeta anterior en la entrega local.
10. **Limpia solo** (SISTEMA-149): deja las 5 carpetas de versión y los 5
    respaldos `releases/<id>.dump` más nuevos, más la versión activa y la anterior,
    y borra del almacén de pnpm los paquetes que ya no se usan
    (`deploy/oracle/limpiar-versiones.cjs`). Preproducción hace lo mismo. Si la
    limpieza falla, avisa con `AVISO:` pero la publicación queda hecha. Los
    respaldos diarios y semanales tienen su propia retención.
11. Instala o actualiza la revisión diaria del disco (SISTEMA-150,
    `deploy/oracle/disco/instalar.sh`) y muestra cuánto disco queda. Si pasa
    el 80 %, imprime `AVISO:`.

Después, arrastrar **SUBIR-A-NETLIFY** al despliegue manual del **sitio existente
sistema-de-gestion22** en Netlify. No crear otro sitio y no subir el repositorio.
Netlify sigue siendo manual: el botón publica el backend, no el frontend.
Verificar sesión, ventas/historial, Organización e impresión desde el sitio real.
No hacer ventas ficticias para verificar producción.

## Requisitos

Windows con Node firmado, pnpm, OpenSSH y tar; clave existente
`%USERPROFILE%\.ssh\oracle-gestion.key` y huella SSH conocida. El VPS debe conservar
los servicios `gestion-api` y `gestion-backup`, sudo no interactivo, Node/pnpm,
PostgreSQL y HTTPS. No se cambian credenciales, firewall ni Nginx.

La impresión publicada es el agente local, no activa Cloud V24. Incluir un
instalador nuevo no actualiza automáticamente los agentes ya instalados en otras
PC: esos equipos requieren actualización compatible antes de usar funciones nuevas.

## Errores y recuperación

- Hay bloqueo local y remoto contra despliegues simultáneos.
- Registro local: `.cache/production/<id>/publication.log`.
- Registro remoto: `sudo journalctl -u gestion-deploy-<id>`.
- La tarea remota continúa si se corta SSH. Revisar su estado y `DEPLOYED_OK`
  antes de intentar otro despliegue; no asumir que falló o que terminó.
- Antes de las migraciones, un error deja la API anterior activa.
- La migración ya aplicada `20261031000000_report_permissions` tiene bytes CRLF en producción, aunque el archivo del commit actual usa LF. En la release `20261101-225918-75bfdaa1` se copió únicamente ese archivo desde la release productiva anterior y se verificaron los checksums de las 63 migraciones aplicadas antes de reintentar. No editar la migración en Git ni omitir el control: futuros empaquetados desde Windows deben conservar los bytes que espera cada ambiente.
- Desde que comienza la migración, un error puede dejar la API detenida o sin
  salud. Se requiere revisión técnica; el botón no inventa una reversión segura.
- No hay rollback automático de base: restaurar un dump puede perder operaciones
  posteriores. Volver al código anterior tampoco garantiza compatibilidad con
  migraciones nuevas. Se conserva su ruta en `previous-working-directory.txt`.
- Entregas y respaldos por despliegue no se eliminan automáticamente. Revisar
  espacio periódicamente; son distintos de la retención de backups diarios.
- No subir una carpeta anterior si el lanzador informa error.

## Prueba sin publicar

`powershell -NoProfile -ExecutionPolicy Bypass -File scripts/publicar-produccion.ps1 -PrepareOnly`

Ejecuta la preparación completa en una copia aislada, sin conectar al VPS ni
reemplazar SUBIR-A-NETLIFY. No sustituye una prueba real de despliegue.
Las pruebas de esta copia son las de src y de impresión; no se copian ni ejecutan
los escenarios de apps/api/test que requieren una base de integración.

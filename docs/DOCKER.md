# API en Docker (SISTEMA-106)

Una sola imagen de la API que corre en varios roles. El porqué está en
`ESCALABILIDAD.md`; la instalación de Docker en cada equipo, en `INSTALACION.md`.

**Estado (23/12/2026)**: las PCs, test (preprod) y **producción usan Docker**. El
pase se hizo el 23/12/2026 con autorización del usuario: dos copias de la API y el
worker en cada ambiente, nginx repartiendo entre las dos. PostgreSQL y nginx siguen
nativos. El servicio de systemd quedó apagado y deshabilitado, sólo como vuelta atrás.

## Archivos

| Archivo                                        | Para qué                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `apps/api/Dockerfile`                          | Imagen única (Node 24, Prisma, código compilado). Se construye desde la raíz |
| `.dockerignore`                                | Deja fuera secretos, datos, la web y `node_modules`                          |
| `deploy/docker/compose.prod.yaml`              | Servidor: `api-1`, `api-2`, `worker`, `migrate`, `consola`                   |
| `deploy/docker/compose.custodio-fiscal.yaml`   | Monta la clave maestra de las credenciales; cada ambiente, la suya           |
| `deploy/docker/compose.fiscal-produccion.yaml` | Sólo producción con emisión real: sus dos variables                          |
| `deploy/docker/entorno.<ambiente>.env`         | Variables `GESTION_*` de cada ambiente (puertos, memoria, conexiones, slice) |
| `deploy/docker/gestion-api-upstream.nginx`     | nginx repartiendo entre las dos copias                                       |
| `deploy/docker/actualizar.sh`                  | Publicar una versión en el servidor; con `--pase`, la primera vez            |
| `deploy/docker/gestion-docker.sh`              | Manejar los contenedores: `sudo gestion-docker <ambiente> ...`               |
| `deploy/oracle/publicar-version.sh`            | La llaman los publicadores: elige Docker o systemd según el ambiente         |
| `deploy/oracle/recursos/*.slice`               | Prioridades de producción, de test y de la compilación                       |
| `deploy/docker/compose.local.yaml`             | Probar la imagen en una PC, con base propia y vacía                          |
| `apps/api/src/worker.ts`                       | Proceso de tareas programadas, sin puerto                                    |

## Roles

| Rol              | Comando                       | Tareas programadas | Notas                                                                           |
| ---------------- | ----------------------------- | ------------------ | ------------------------------------------------------------------------------- |
| `api-1`, `api-2` | `node /app/entrada/main.js`   | Apagadas           | Puertos loopback 3000 y 3002 (test: 3001 y 3003)                                |
| `worker`         | `node /app/entrada/worker.js` | Encendidas         | **Una sola copia**. Precios 09 y 17 h, cola fiscal, cargos, aportes al catálogo |
| `migrate`        | `prisma migrate deploy`       | —                  | Sólo al publicar                                                                |
| `consola`        | el que se indique             | Apagadas           | Comandos de servidor                                                            |

Las tareas se apagan con las variables que ya existían:
`PRICE_REFRESH_SCHEDULER=off`, `FISCAL_QUEUE_WORKER=off`,
`SUBSCRIPTION_SCHEDULER=off`, y la de los aportes de las farmacias al catálogo
externo (SISTEMA-112), `CATALOG_APORTES_SCHEDULER=off`, y la de fotos de
medicamentos (SISTEMA-122), `MEDICINE_PHOTOS_SCHEDULER=off`, y el vencimiento de puntos
de clientes (SISTEMA-129), `POINTS_EXPIRY_SCHEDULER=off`, y el asistente del chat del
catálogo (SISTEMA-135), `CATALOG_CHAT_BOT_WORKER=off`, y los cobros, devoluciones y
permisos de Mercado Pago (SISTEMA-136), `MERCADO_PAGO_WORKER=off`, y los avisos automáticos
por WhatsApp de los seguimientos de clientes (SISTEMA-163), `SEGUIMIENTOS_WORKER=off`: los corre sólo el worker. Las acciones a pedido (actualizar precios de una
farmacia, enviar una factura desde la web) siguen funcionando en la API.

**IA del chat del catálogo y del asistente de la gestión (SISTEMA-135).** Las claves de
los servicios (`CHAT_IA_*`, `CHAT_IA_2_*`…`CHAT_IA_10_*` y, si se quiere una cuenta aparte
para la gestión, `GESTION_IA_*`) van en `.cache/docker-local/asistente-ia.env`, fuera de
git; el compose local lo lee si existe. Sin él, no hay IA (ver `ASISTENTE_GESTION.md`).
La lectura de fotos de facturas de compra (SISTEMA-137) usa `VISION_IA_URL`,
`VISION_IA_MODELO` y `VISION_IA_CLAVE` (respaldos `VISION_IA_2_*` a `VISION_IA_10_*`)
en la API, con un modelo que lea imágenes; van en el mismo archivo y, en un
servidor, en el entorno de la API. Sin ellas, la compra no acepta fotos. En la PC,
el archivo tiene Groq primero (SISTEMA-164; ver `ASISTENTE_GESTION.md`).

**Mercado Pago (SISTEMA-136).** `MP_APP_ID`, `MP_CLIENT_SECRET`, `MP_REDIRECT_URI` y
`MP_WEBHOOK_SECRET` van en el entorno de cada ambiente; en la PC, las de prueba, en
`.cache/docker-local/mercado-pago.env`. Sin ellas no se puede conectar una cuenta (ver
`MERCADO_PAGO.md`). Los tokens necesitan la clave de las credenciales fiscales.

**MODO y Payway (SISTEMA-225).** Las claves las carga cada empresa en Organización, no
van en el entorno. `COBROS_ONLINE_REALES=on` hace que el servidor acepte cuentas reales:
va sólo en producción, en la API y en el worker. Sin ella acepta sólo cuentas de prueba,
que es lo que corresponde en la PC y en test (ver `PAGOS_ONLINE.md`).

`/app/entrada` es un enlace que el Dockerfile crea hacia `dist/src` o `dist`,
según dónde Nest deje `main.js`.

## Variables nuevas de la API

| Variable                    | Efecto                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `DATABASE_CONNECTION_LIMIT` | Tope de conexiones a PostgreSQL de ese proceso. Sin ella, Prisma usa núcleos × 2 + 1 |
| `DATABASE_POOL_TIMEOUT`     | Segundos que un pedido espera una conexión libre                                     |
| `NOMINATIM_URL`             | Opcional (SISTEMA-173): buscador de direcciones; por defecto, el de OpenStreetMap    |
| `GEOREF_URL`                | Opcional (SISTEMA-173): respaldo de direcciones; por defecto, Georef del Gobierno    |

La suma de todos los procesos (2 × API + worker + consola, más test) tiene que
quedar por debajo de `max_connections` de PostgreSQL (100 por defecto). Con los
valores de ejemplo: 10 + 10 + 5 + 3 = 28 por ambiente.

## Uso diario en la PC

Requiere Docker dentro de WSL, instalado una vez (`INSTALACION.md`, sección 2).

**Desde el 22/11/2026 (SISTEMA-111) es la forma de trabajar de todos los días.**
`Iniciar Gestion - Pruebas.cmd` (API nativa con `gestion_dev`) quedó sin uso
diario: las dos usan el puerto 3000, así que nunca se usan a la vez.

La API en Docker usa **su propia base** (dentro de Docker), separada de
`gestion_dev`: son los datos de trabajo de la PC. El worker actualiza precios a
las 9 y a las 17 sobre esa base. Lo que se cargue en una base no aparece en la
otra. Al pasar a Docker se empezó con lo que ya tenía su base; no se copiaron los
datos de `gestion_dev`.

La API en Docker **no recarga sola** con cada cambio de código: corre la imagen
tal como se construyó. Si la imagen quedó vieja, la API rechaza los campos nuevos
que manda la web (error 400) y parece que "no guarda" (pasó con el logo a color
de SISTEMA-110). Por eso, después de tocar `apps/api` o de un `git pull` con
cambios de la API, siempre reconstruir.

| Cuándo                                             | Qué hacer                                                                                                                                                 |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prender la PC para trabajar                        | Doble clic en **Iniciar Gestion - Docker.cmd**                                                                                                            |
| Terminar                                           | Doble clic en **Detener Gestion - Docker.cmd**                                                                                                            |
| Se cambió código de la API o se bajaron cambios    | `scripts/docker-local.ps1 iniciar -Reconstruir` (reconstruye la imagen, unos minutos)                                                                     |
| Traer los datos de `gestion_dev` (sólo si se pide) | `scripts/docker-local.ps1 copiar-datos`. **Reemplaza** todos los datos de la base de Docker; `gestion_dev` sólo se lee                                    |
| Cargar o refrescar el catálogo externo             | `scripts/docker-local.ps1 catalogo-externo` (SISTEMA-112): copia las fichas de las tiendas del catálogo de Windows; conserva los aportes de las farmacias |
| Ver si está todo arriba                            | `scripts/docker-local.ps1 estado`                                                                                                                         |
| Apagar la PC                                       | Se puede apagar directo. Al prenderla, todo arranca apagado: volver a **Iniciar Gestion - Docker.cmd**                                                    |

**Que no se trabe la PC (SISTEMA-151).** Sin topes, WSL toma hasta la mitad de
la RAM y todos los procesadores y no devuelve la memoria: al compilar la imagen
Windows se quedaba sin RAM y no se podía ni ver un video. Dos medidas:

- `iniciar` crea `%USERPROFILE%\.wslconfig` si no existe, con el 40 % de la RAM,
  la mitad de los procesadores, 4 GB de swap y devolución de memoria a Windows
  (`autoMemoryReclaim`). Un `.wslconfig` existente no se toca; si no tiene
  `memory=`, avisa. Vale desde que se reinicia WSL (`wsl --shutdown`).
- Los contenedores ya no arrancan solos al prenderse WSL (`restart: "no"`):
  antes, abrir la droguería levantaba también la farmacia entera, y al revés.
  Sólo arrancan con **Iniciar Gestion - Docker.cmd**. El repo de la droguería
  necesita el mismo cambio en su `compose.local.yaml`.

**Espacio en disco (SISTEMA-148).** Cada `-Reconstruir` con código nuevo deja
capas en el caché de compilación de Docker que Docker no borra solo (llegó a
125 GB dentro de WSL, sumando farmacia y droguería). El script limpia en
cada inicio: deja como máximo 10 GB de caché y borra las bases de los tests que
quedaron sueltas (`deploy/docker/limpiar-pruebas.sh`, SISTEMA-210: eran 44 GB; sólo
las nuestras, nunca un volumen con nombre, en uso o de otro proyecto). Para revisar a mano:
`wsl docker system df`; para vaciarlo: `wsl docker builder prune -af` (sólo
caché: no toca bases, volúmenes ni imágenes en uso). Windows no recupera el
espacio del disco de WSL si no está en modo disperso: una vez por PC,
`wsl --shutdown` y `wsl --manage Ubuntu --set-sparse true`.

Los comandos `scripts/docker-local.ps1 ...` se corren en PowerShell desde la
carpeta del proyecto, con `powershell -ExecutionPolicy Bypass -File` adelante.

**Iniciar** comprueba que la API nativa no esté usando el puerto 3000, mantiene
WSL encendido con un proceso oculto, levanta base, migraciones, `api-1`,
`api-2` y `worker`, espera a que respondan, abre la web (`pnpm dev:web`) en otra
ventana de PowerShell y el navegador. **Detener** cierra esa ventana, baja los
contenedores (la base queda guardada) y deja que WSL se apague. No hace falta
cerrar nada a mano.

Se entra con los usuarios de `gestion_dev` si se hizo `copiar-datos`. Con la
base vacía de la primera vez, crear un usuario de ejemplo
(`owner@demo.local` / `clave-de-prueba-local-1234`) desde Ubuntu:

```bash
cd /mnt/c/sistema-de-gestion-para-farmacia
docker compose -f deploy/docker/compose.local.yaml run --rm sembrar
```

Logs, desde Ubuntu o con la extensión de contenedores de VS Code
(`INSTALACION.md`):

```bash
docker compose -f deploy/docker/compose.local.yaml ps -a
docker compose -f deploy/docker/compose.local.yaml logs --since 10m worker
```

**Facturación (ARCA homologación) en la prueba con Docker.** En Windows las
credenciales fiscales de `gestion_dev` se guardan cifradas con DPAPI, atado al
usuario de Windows, y la API en Docker (Linux) no puede abrirlas. Por eso
`copiar-datos` las convierte con `scripts/docker-local-recifrar.cjs`: lee
`gestion_dev` sin modificarla, abre cada valor con DPAPI y lo vuelve a cifrar
con una clave propia de esta PC (`.cache/docker-local/clave-fiscal.env`, se crea
sola y no se versiona), sólo en la copia de Docker. Se convierten, **para cada
farmacia**, la clave privada del certificado y los tickets de acceso vigentes
(si Docker pidiera un ticket nuevo mientras el de la app nativa sigue vigente,
ARCA lo rechazaría); además el certificado del padrón de la plataforma, el del
proveedor que firma por las empresas (SISTEMA-207) y el segundo factor del
superadmin. Las credenciales de **producción** no se copian:
en la PC no se usan.

Si al facturar en Docker aparece "No se pudo abrir la clave técnica protegida",
volver a correr `copiar-datos`. Si se borra `clave-fiscal.env`, también.

Desde SISTEMA-124, `docker-local.ps1 iniciar` crea `clave-fiscal.env` si no existe: sin
esa clave la API en Docker (Linux, sin DPAPI) no puede guardar cifrado el código
del superadmin y el panel de plataforma fallaba al configurarlo. Si igual falta,
la API responde con un mensaje que dice qué falta (`FISCAL_VAULT_KEY`) y todo error
inesperado (500) queda registrado en el log con la ruta y el `requestId`.

En la PC no hay nginx: la web habla sólo con `api-1` (puerto 3000). Detener
`api-1` hace que la web pase a sin conexión, lo que sirve para probar ese modo.

Qué comprobar:

1. `http://localhost:3000/api/v1/health` y `http://localhost:3002/api/v1/health`
   responden `{"status":"ok","database":"ok"}`.
2. "Próxima actualización de referencias" aparece en los logs de `worker` y
   **no** en los de `api-1` ni `api-2`.
3. Entrar desde la web y hacer una venta.
4. `docker compose -f deploy/docker/compose.local.yaml stop api-1`: el puerto
   3002 sigue respondiendo.
5. Nueve inicios de sesión con una clave equivocada de 12 caracteres o más: el
   noveno responde 429.

Para borrar la base de la prueba y empezar de cero:
`docker compose -f deploy/docker/compose.local.yaml down -v` desde Ubuntu.

## Pase del servidor a Docker

Primero en test (hoy llamado preprod); producción sólo después de usar test unos
días, con autorización explícita y fuera del horario de cobros. Nada de esto lo
hace un agente por su cuenta.

1. **Instalar Docker** en el servidor, con el tope del caché (`INSTALACION.md`).
2. **Publicar la versión con systemd**, como siempre, con un publicador que ya
   tenga SISTEMA-188 (desde ahí sube también lo que necesita Docker). El pase usa
   esa misma versión, sin migraciones pendientes: así volver atrás no toca la base.
3. **Sólo producción, si emite facturas reales** (hoy sí: tiene el drop-in
   `60-fiscal-production.conf`): `sudo touch /etc/gestion-api/usar-fiscal-produccion`.
   Si falta, el pase frena y lo avisa; nunca queda sin emitir en silencio.
4. **Hacer el pase**, con el id de la versión activa:
   ```bash
   sudo bash /home/ubuntu/gestion-preprod-releases/<id>/deploy/docker/actualizar.sh preprod <id> --pase
   # producción: /home/ubuntu/gestion-releases/<id>/... produccion <id> --pase
   ```
   Compila y comprueba con systemd todavía atendiendo; el corte es sólo el cambio
   (menos de un minuto). Si los contenedores no quedan sanos, **vuelve solo a
   systemd**. Al terminar deja `/etc/<ambiente>/modo-docker` con la versión activa:
   ese archivo es lo que hace que los publicadores usen Docker desde entonces.
5. **nginx**: instalar `gestion-api-upstream.nginx` y cambiar los `proxy_pass` como
   indica ese archivo; `sudo nginx -t` y `sudo systemctl reload nginx`. Sin este
   paso todo anda, pero sólo contra la primera copia: publicar sigue con corte.
6. **Comprobar**: `sudo gestion-docker <ambiente> ps`, iniciar sesión desde la web,
   logs del `worker` y, en producción, el estado fiscal.

`docker.env` se crea solo en `/etc/<ambiente>/` la primera vez. El usuario de los
contenedores sale del servidor (`id ubuntu`, 1001 en Oracle): con otro número la
API no podría leer la clave de las credenciales.

## Publicar una versión (ya en Docker)

Igual que antes: `Publicar Preproduccion.cmd` y `Publicar Produccion.cmd`. En el
servidor, `publicar-version.sh` ve que el ambiente está en Docker y llama a
`actualizar.sh`, que construye la imagen `gestion-api:<id>`, comprueba que las
migraciones aplicadas no cambiaron, respalda (producción: con restauración de
prueba) y:

- **sin migraciones pendientes**: reinicia `api-1`, espera salud, reinicia
  `api-2`, espera salud, reinicia `worker`. Sin corte.
- **con migraciones pendientes**: detiene todo, migra y arranca. Corte breve.
- **si no puede leer el estado de las migraciones**: frena sin tocar nada.

Al final **limpia solo** (SISTEMA-149): borra las imágenes viejas (conserva la
activa de cada ambiente, la anterior y las 3 más nuevas), deja el caché de
compilación en 5 GB y conserva 5 carpetas de versión y 5 respaldos previos a
publicar, además de la carpeta del servicio systemd (vuelta atrás). Si la limpieza
falla, avisa con `AVISO:` sin deshacer la publicación.

**Revisión diaria** (`gestion-disco.timer`, 04:30; SISTEMA-189): aunque sobre lugar,
deja 5 versiones y 5 respaldos previos a publicar de **cada** proyecto del servidor
(`/home/ubuntu/<proyecto>-releases`, también la demo de droguería, cuyo publicador no
limpia), logs hasta 300 MB, caché de Docker hasta 5 GB y borra descargas de apt y
paquetes de pnpm sin uso. Falla y dice qué ocupa más si el disco pasa el 80 % o crece
más de 15 GB en una semana. También borra bases de prueba sueltas de Docker y mira la
memoria (SISTEMA-210, `ESCALABILIDAD.md`). No toca bases ni respaldos diarios. `sudo gestion-disco
--ver` muestra qué borraría; un proyecto escrito en `/etc/gestion-disco.sin-limpiar`
no se toca.

**Prioridades**: como en systemd (SISTEMA-151), con slices: producción pesa 1000 y
no tiene tope de memoria; test pesa 50 y sus tres procesos suman 2 GB como mucho;
compilar pesa 15.

**Valores del entorno**: Docker interpreta `$` y corta en ` #`; systemd no. Si algún
valor de `/etc/<ambiente>/environment` los tiene, `actualizar.sh` frena y avisa.

## Volver atrás

- **A la versión anterior** (sin migraciones de por medio): su id está en
  `<carpeta de la versión>/previous-working-directory.txt`.
  ```bash
  echo <id anterior> | sudo tee /etc/gestion-preprod/modo-docker
  sudo gestion-docker preprod reiniciar
  ```
- **A systemd**: vuelve a la versión con la que se hizo el pase; sólo si después no
  se aplicaron migraciones.
  ```bash
  sudo gestion-docker preprod down
  sudo rm /etc/gestion-preprod/modo-docker
  sudo systemctl enable --now gestion-preprod-api   # producción: gestion-api
  ```
- **La base no se revierte sola**: si una migración ya se aplicó, restaurar el
  respaldo `releases/<id>.dump` es una decisión del responsable.

## Operación diaria

Siempre con `gestion-docker` (se instala solo), no con `docker compose` a mano: suma
los archivos de cada ambiente. Sin ellos la API arranca pero no abre los
certificados de ARCA. Ejemplos con `produccion`; para test, `preprod`.

| Necesidad                       | Comando                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Estado                          | `sudo gestion-docker produccion ps`                                                               |
| Logs de un rol                  | `sudo gestion-docker produccion logs --since 1h worker`                                           |
| Reiniciar sin corte             | `sudo gestion-docker produccion reiniciar`                                                        |
| Tomar cambios del `environment` | El mismo `reiniciar` (`restart` no lo relee); `sincronizar-entorno.ps1 -Reiniciar` lo hace solo   |
| Estado de precios               | `sudo gestion-docker produccion run --rm consola node /app/entrada/price-refresh.cli.js estado`   |
| Cuentas de plataforma           | `sudo bash <versión>/deploy/oracle/platform-admin.sh prod listar` (anda en los dos modos)         |
| Estado fiscal                   | `sudo gestion-docker produccion run --rm --no-deps -T consola node - < fiscal-runtime-status.cjs` |

Los logs rotan solos (5 archivos de 10 MB por contenedor).

## Reglas al cambiar esto

Ver la skill `.agents/skills/docker-api/SKILL.md`. En corto: una sola imagen;
toda tarea programada nueva lleva su variable de apagado y se enciende sólo en
el `worker`; ningún secreto en la imagen ni en el repo; nada que escriba en el
disco del contenedor (es de sólo lectura).

## Probado (14/11/2026, PC con Docker 29 en WSL, x86_64)

Con `compose.local.yaml`, base vacía dentro de Docker:

- La imagen se construye (`pnpm install --filter` sin el resto del workspace
  funciona); pesa 1,06 GB.
- `migrate` aplica todas las migraciones sobre una base vacía y termina.
- `api-1` y `api-2` responden salud en 3000 y 3002, también desde Windows.
- Las tareas programadas aparecen sólo en los logs del `worker`.
- Inicio de sesión correcto por las dos copias con el usuario de `sembrar`.
- Límite de login: 8 respuestas 401 y la novena 429.
- El contenedor corre como usuario `node`, con disco de sólo lectura y `/tmp`
  escribible, sin errores.
- Comando de consola (`price-refresh.cli.js estado`) dentro de la imagen.
- Con `api-1` detenida, `api-2` sigue respondiendo.
- Memoria en reposo: unos 120 MB por copia de la API y 80 MB el worker.

Con una copia de `gestion_dev` (`copiar-datos`: 5 farmacias, 291 productos):

- Los datos se copian y siguen ahí después de `detener` e `iniciar`.
- Ventas desde la web en `localhost:5173` contra la API en contenedores.
- ARCA homologación: las credenciales convertidas por `docker-local-recifrar.cjs`
  abren en Docker y la cola fiscal del `worker` obtuvo CAE para los comprobantes
  de Farmacia Juncos - Preproduccion.

## Probado (23/12/2026, SISTEMA-188)

En WSL (x86_64, Docker 29, systemd, cgroup v2) armado como el servidor: usuario
`ubuntu` con id 1001, un servicio `gestion-preprod-api` de mentira en el puerto
3001 y una base temporal. Con `actualizar.sh preprod` completo:

- Base sin historial: frena antes de cortar y systemd sigue atendiendo.
- Pase con un contenedor que no levanta (puerto ocupado): vuelve solo a systemd.
- Pase correcto: las dos copias y el worker sanos, la clave legible con el usuario
  1001, tareas programadas sólo en el `worker`, prioridades aplicadas.
- Publicar sin migraciones y `reiniciar`: 68 consultas seguidas, ninguna caída
  (consultando a las dos copias, como hace nginx).
- Publicar con una migración pendiente: respalda, migra y arranca.
- `import-medicine-catalog.sh` dentro de la imagen, y la publicación con systemd
  frenada en un ambiente que ya está en Docker.

## Sin verificar

- Todo lo anterior en el servidor real y en ARM (Oracle es Ampere).
- `actualizar.sh produccion`: comparte el código con test, pero no se probaron su
  respaldo con restauración ni `compose.fiscal-produccion.yaml`.
- nginx con dos copias; `ensayar-migraciones.sh` y `fiscal-runtime-status.cjs` en
  modo Docker.
- `scripts/probar-sin-conexion.mjs` contra la API en contenedores.

## Tamaño de los archivos (SISTEMA-216)

La API acepta archivos de hasta 10 MB y nginx tiene que dejar pasar un poco más. `actualizar.sh` corre
`deploy/docker/tope-de-archivos.sh <ambiente>` en cada publicación: pone `client_max_body_size 11m;` sólo en la dirección
de ese ambiente, valida con `nginx -t` y, si no cierra, deja la configuración como estaba. Si falla, la publicación avisa
y sigue. Se comprueba con `node deploy/ambientes/comprobar.cjs test|produccion`, renglón «Mandar fotos y archivos de
varios MB». Al subir un tope en `main.ts`, subir también éste: lo exige `docker.test.cjs`.

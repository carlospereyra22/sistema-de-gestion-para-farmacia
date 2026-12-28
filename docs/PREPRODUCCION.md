# Preproducción

Preproducción es un ambiente separado para validar una versión antes de publicar
producción. No es una réplica de datos comerciales ni un sitio para operar: sus
ventas, caja, stock, sesiones, usuarios y documentos son exclusivos de
`gestion_preprod` y pueden descartarse sin afectar `gestion_prod`.

## Aislamiento

- API propia: servicio `gestion-preprod-api`, sólo en `127.0.0.1:3001`.
- Base propia: PostgreSQL `gestion_preprod`, con rol `gestion_preprod_app`; no hay
  permisos hacia `gestion_prod`.
- Ruta HTTPS propia: `https://163.176.241.51/preprod/api/v1/`; Nginx sólo reenvía
  esa ruta al puerto 3001. Producción continúa bajo `/api/v1/`.
- Catálogo externo: rol de sólo lectura `gestion_preprod_catalog` limitado a
  `reference_catalog.product` y `beauty_odbl.product`. No puede escribir el
  catálogo ni consultar la base comercial.
- Fiscal: `FISCAL_LOCAL_TESTING=true` y emisión productiva explícitamente
  deshabilitada. No cargar certificados, claves ni puntos de venta reales.
- Web: va a **otro sitio de Netlify** (`preprod-sistema-de-gestion`) con la carpeta
  `SUBIR-A-NETLIFY-PREPROD`; la sube el publicador. Nunca subir esa carpeta sobre
  `sistema-de-gestion22`, que corresponde a producción.
- Bóveda (SISTEMA-120, 22/11/2026): clave maestra **propia de test** en
  `/etc/gestion-preprod-vault/vault.key` (copia en
  `/var/backups/gestion-secrets/preprod-vault.key`), cargada con el agregado
  `gestion-preprod-api.service.d/40-preprod-vault.conf`. Cifra el secreto del
  código de los superadmin y las credenciales fiscales de prueba. Sin ella, dar de
  alta el código del superadmin respondía "El servidor no pudo completar la
  operación". La prepara `deploy/oracle/prepare-preprod-vault.sh` (idempotente,
  nunca usa la clave de producción y reinicia sólo la API de test); la instalación
  la llama sola y las publicaciones no la tocan. En un ambiente ya creado:
  `sudo bash deploy/oracle/prepare-preprod-vault.sh` desde el release activo.

La primera instalación crea una organización y un propietario nuevos. No usa seed
demo, no copia datos productivos ni reutiliza la clave JWT de producción. La clave
del propietario se pide de forma oculta y no queda en el repositorio, el historial
de PowerShell ni los logs de despliegue.

## Primera instalación

Elegir un correo y una clave nueva de al menos 16 caracteres para pruebas. Desde la
raíz, en una consola interactiva:

```powershell
.\Preproduccion.cmd -Provision -Email "tu-correo-de-pruebas@ejemplo.com"
```

Desde Git Bash (la terminal de la captura), usar el lanzador equivalente:

```bash
./Preproduccion.sh -Provision -Email "tu-correo-de-pruebas@ejemplo.com"
```

El proceso ejecuta los checks aislados, transfiere una release a
`/home/ubuntu/gestion-preprod-releases/`, crea credenciales exclusivas del servidor,
aplica migraciones en la base vacía y verifica salud local y HTTPS. Antes de tocar
la configuración de Nginx guarda una copia con sufijo `.preprod-before-...bak`.
No detiene `gestion-api` ni modifica `gestion_prod`.

Al terminar, arrastrar `SUBIR-A-NETLIFY-PREPROD` a un sitio Netlify separado, por
ejemplo `sistema-de-gestion-preprod`. Probar allí login, permisos, altas, ventas de
prueba, cierres y carga de productos. La carpeta usa el proxy de preproducción;
debe conservar `/api/v1` como ruta del navegador.

## Publicaciones posteriores

Con el ambiente ya creado:

```powershell
& '.\Publicar Preproduccion.cmd'
```

Desde Git Bash:

```bash
./Publicar\ Preproduccion.sh
```

El publicador se ejecuta solamente desde un `main` limpio. Antes de preparar una
release compara el commit actual con el que está activo en test: si es el mismo,
termina sin reconstruir, transferir ni reiniciar servicios. Para repetir la misma
versión de manera excepcional se puede usar `-Force`.

Cuando hay un commit nuevo, el publicador vuelve a ejecutar los checks y sube un
artefacto completo pero acotado (código, migraciones y scripts; nunca
`node_modules`, catálogos, imágenes ni datos). Esto es intencional: cada release
es autocontenida, verificable y recuperable. En el VPS pnpm reutiliza su caché,
por lo que no se vuelve a transferir el proyecto de trabajo entero.

El paquete de Windows puede convertir a CRLF migraciones del catálogo de
medicamentos, compras y precios que ya se aplicaron con LF. El publicador restaura sólo
los finales LF de esas copias en la release antes de verificar sus checksums;
no modifica las migraciones del repositorio ni las filas de la base.

El sitio del catálogo de test sale del mismo compilado que el de producción
(`netlify-catalogo-ready` de la copia aislada, SISTEMA-186); el publicador sólo cambia su
`_redirects` para que apunte a `/preprod/api/v1/catalogo/`. La IA de test se compara o copia
desde la PC con `scripts/sincronizar-entorno.ps1 -Ambiente test` (ver
`docs/PUBLICAR_PRODUCCION.md`).

Luego respalda
`gestion_preprod` a `/var/backups/gestion-preprod/releases/<release>.dump` y prueba
que puede leerse con `pg_restore --list`. Sólo entonces detiene y actualiza
`gestion-preprod-api`; el backend productivo no se pausa. Después deja listas
`SUBIR-A-NETLIFY-PREPROD` y `SUBIR-A-NETLIFY-CATALOGO-PREPROD` y las sube a sus sitios.

### Subida de las webs a Netlify (SISTEMA-215)

`deploy/netlify/subir-a-test.cjs` sube las dos carpetas a `preprod-sistema-de-gestion` y
`preprod-catalogo-sistema-de-gestion`, y comprueba que cada sitio muestre lo nuevo y llegue a
la API de test. Producción sigue siendo manual.

- **Clave**: un token personal de Netlify en `%USERPROFILE%\.ssh\netlify-token.txt` (u otra
  ruta en `GESTION_NETLIFY_TOKEN_FILE`), nunca en el repositorio. Ese token abre toda la
  cuenta: por eso el script sólo conoce esos dos sitios y rechaza una carpeta cuyo
  `_redirects` no apunte a `/preprod/`.
- **Sin clave**, o con `-SinNetlify`, el publicador termina bien y dice qué carpeta subir a mano.
- **Si falla la subida**, el sitio sigue con la versión anterior y la API ya quedó publicada.
  Se reintenta sólo esa parte con `node deploy/netlify/subir-a-test.cjs`.
- Con `--borrador` sube a una dirección aparte, sin cambiar el sitio.

```powershell
& '.\Publicar Preproduccion.cmd' -PrepareOnly
```

prepara y verifica el paquete sin conectarse al VPS ni reemplazar la carpeta de
Netlify.

## Que ande todo, no sólo que responda (SISTEMA-215)

```powershell
node deploy/ambientes/comprobar.cjs test
node deploy/ambientes/comprobar.cjs produccion
```

Prueba cada función en el servidor: que la base entre, que ARCA y Mercado Pago respondan, que
las claves de IA sirvan, que los precios estén al día, que las webs lleguen al sistema y que
producción facture de verdad y test no. Sólo lee y nunca muestra un valor.

- **OK**: anda. **FALTA**: es una cuenta de afuera que nunca se cargó, y dice cómo.
  **FALLA**: tenía que andar y no anda.
- Los dos publicadores lo corren al terminar. El de producción lo corre además **antes** de
  tocar nada, contra test: con una **FALLA** ahí, no publica.
- La lista está en `deploy/ambientes/sonda.cjs`. Una variable nueva de la API que no se sume
  ahí hace fallar las pruebas.

## Equipo

El publicador no incluye claves. Cada desarrollador usa su propia identidad SSH
autorizada en el VPS. Por compatibilidad toma
`%USERPROFILE%\.ssh\oracle-gestion.key`; si la identidad está en otra ubicación,
antes de publicar se configura una vez:

```powershell
$env:GESTION_PREPROD_SSH_KEY = "C:\ruta\segura\mi-clave-preprod.key"
```

Opcionalmente `GESTION_PREPROD_HOST` y `GESTION_PREPROD_SSH_USER` permiten cambiar
el destino sin editar scripts. La clave privada no se copia al repositorio, ni se
sube a GitHub. El administrador del VPS debe agregar primero la **clave pública**
del otro desarrollador al usuario autorizado. Después de traer la rama validada,
ambos pueden ejecutar el mismo `Publicar Preproduccion`.

No se hace rollback automático: volver código o restaurar una copia puede perder
pruebas posteriores. Ante un fallo, revisar el journal
`gestion-preprod-deploy-<release>` y el respaldo de esa release antes de recuperar.

## Paso a producción

Preproducción es evidencia de prueba, no autorización automática. Cuando una versión
esté validada, la publicación productiva sigue siendo el procedimiento independiente
de `Publicar Produccion.cmd`, con su propio respaldo y autorización explícita.

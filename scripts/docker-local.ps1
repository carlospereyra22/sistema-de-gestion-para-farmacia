# Prueba local de la API en Docker (SISTEMA-106). Uso desde la raíz del repo:
#
#   powershell -ExecutionPolicy Bypass -File scripts/docker-local.ps1 iniciar
#   powershell -ExecutionPolicy Bypass -File scripts/docker-local.ps1 iniciar -Reconstruir
#   powershell -ExecutionPolicy Bypass -File scripts/docker-local.ps1 detener
#   powershell -ExecutionPolicy Bypass -File scripts/docker-local.ps1 estado
#   powershell -ExecutionPolicy Bypass -File scripts/docker-local.ps1 copiar-datos
#   powershell -ExecutionPolicy Bypass -File scripts/docker-local.ps1 catalogo-externo
#
# O con doble clic: "Iniciar Gestion - Docker.cmd" y "Detener Gestion - Docker.cmd".
#
# Docker corre dentro de WSL (Ubuntu); Node, pnpm y la web, en Windows. WSL se
# apaga solo cuando no le queda ningún proceso de Windows conectado: este script
# deja uno oculto mientras la prueba está encendida y lo cierra al detener.
#
# No toca la base gestion_dev salvo para LEERLA en copiar-datos, ni el catálogo
# externo de Windows salvo para LEERLO en catalogo-externo. No es para
# producción. Ver docs/DOCKER.md, "Uso diario en la PC".

param(
  [Parameter(Position = 0)]
  [ValidateSet("iniciar", "detener", "estado", "copiar-datos", "catalogo-externo")]
  [string]$Accion = "estado",
  [string]$Distro = "Ubuntu",
  [switch]$Reconstruir,
  [switch]$SinNavegador
)

$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$compose = "deploy/docker/compose.local.yaml"
$carpeta = Join-Path $raiz ".cache\docker-local"
$archivoWsl = Join-Path $carpeta "wsl-encendido.pid"
$archivoWeb = Join-Path $carpeta "web.pid"
New-Item -ItemType Directory -Force $carpeta | Out-Null

function Escribir([string]$texto, [string]$color = "Gray") {
  Write-Host $texto -ForegroundColor $color
}

function Fallar([string]$texto) {
  Write-Host ""
  Write-Host $texto -ForegroundColor Red
  exit 1
}

# Corre un comando docker dentro de WSL, en la carpeta del repo.
function Docker([string[]]$argumentos) {
  # La salida va a la pantalla; la función devuelve sólo el código de salida.
  & wsl.exe -d $Distro --cd $raiz -- docker @argumentos | Out-Host
  return $LASTEXITCODE
}

function Compose([string[]]$argumentos) {
  return (Docker (@("compose", "-f", $compose) + $argumentos))
}

function ProcesoVivo([string]$archivo) {
  if (-not (Test-Path $archivo)) { return $null }
  $id = Get-Content $archivo -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $id) { return $null }
  return Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue
}

function ApiResponde([int]$puerto) {
  try {
    $respuesta = Invoke-WebRequest "http://localhost:$puerto/api/v1/health" -UseBasicParsing -TimeoutSec 3
    return $respuesta.Content -match '"database":"ok"'
  } catch { return $false }
}

function WebResponde {
  try {
    Invoke-WebRequest "http://localhost:5173" -UseBasicParsing -TimeoutSec 3 | Out-Null
    return $true
  } catch { return $false }
}

# Dueño del puerto 3000: si es node.exe, es la API nativa de Windows.
function DuenoDelPuerto3000 {
  $conexion = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $conexion) { return $null }
  return (Get-Process -Id $conexion.OwningProcess -ErrorAction SilentlyContinue).ProcessName
}

function ComprobarWsl {
  $lista = (& wsl.exe -l -q) -join "`n" -replace "`0", ""
  if ($lista -notmatch "(?m)^$([regex]::Escape($Distro))\s*$") {
    Fallar "No está instalado '$Distro' en WSL. Ver docs/INSTALACION.md, sección 2."
  }
  & wsl.exe -d $Distro -- docker version --format "{{.Server.Version}}" | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Fallar ("Docker no responde dentro de $Distro. Abrí Ubuntu y probá 'docker ps'. " +
      "Si dice 'permission denied': sudo usermod -aG docker `$USER y después wsl --shutdown.")
  }
}

function MantenerWslEncendido {
  if (ProcesoVivo $archivoWsl) { return }
  $proceso = Start-Process wsl.exe -ArgumentList @("-d", $Distro, "--", "sleep", "infinity") `
    -WindowStyle Hidden -PassThru
  Set-Content $archivoWsl $proceso.Id
}

# Clave de la bóveda de la API en Docker (DRO-23). En Linux no hay DPAPI: sin
# esta clave la API no puede guardar cifrado el código del superadmin ni las
# credenciales fiscales, y falla con un error. Es propia de esta PC, no se sube
# a git y es la misma que usa copiar-datos (docker-local-recifrar.cjs la
# reutiliza si ya existe).
function AsegurarClaveDeBoveda {
  $carpeta = Join-Path $raiz ".cache\docker-local"
  $archivo = Join-Path $carpeta "clave-fiscal.env"
  if (Test-Path $archivo) { return }
  New-Item -ItemType Directory -Force $carpeta | Out-Null
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $hex = -join ($bytes | ForEach-Object { $_.ToString("x2") })
  [System.IO.File]::WriteAllText($archivo, "FISCAL_VAULT_KEY=$hex`n")
  Escribir "Clave de la bóveda creada para esta PC (.cache/docker-local/clave-fiscal.env)." "Yellow"
}

# Cada reconstrucción con código nuevo deja ~1,5 GB de capas en el caché de
# compilación de Docker, y Docker no las borra solo: el disco de WSL llegó a
# 125 GB (SISTEMA-148). Se conservan los 10 GB usados más recientemente (las
# próximas compilaciones siguen rápidas) y se borran las imágenes viejas sin
# nombre. El caché es compartido con el otro sistema (farmacia/droguería).
function LimpiarCacheDeCompilacion {
  Escribir "Limpiando el caché de compilación viejo de Docker..."
  Docker @("builder", "prune", "-f", "--max-used-space", "10gb") | Out-Null
  Docker @("image", "prune", "-f") | Out-Null
}

# Bases de los tests que quedaron sueltas en Docker (SISTEMA-210): se juntaron
# 123, 44 GB. Sólo borra las que se identifican como nuestras; nunca un volumen
# con nombre, uno en uso ni una base de otro proyecto. Si falla, no frena nada.
function LimpiarBasesDePrueba {
  & wsl.exe -d $Distro -u root --cd $raiz -- bash -c "tr -d '\r' < deploy/docker/limpiar-pruebas.sh | bash" | Out-Host
  if ($LASTEXITCODE -ne 0) { Escribir "AVISO: no se pudieron revisar las bases de prueba sueltas." "Yellow" }
}

# Tope del caché de compilación de Docker (SISTEMA-150). Sin él, Docker deja
# crecer el caché hasta ~100 GB (pasó en SISTEMA-148). Si falta, se pone solo
# con deploy/docker/daemon.json; si ya hay otra configuración, no se pisa y se avisa.
function AsegurarTopeDeDocker {
  & wsl.exe -d $Distro -- sh -c "grep -q defaultMaxUsedSpace /etc/docker/daemon.json 2>/dev/null"
  if ($LASTEXITCODE -eq 0) { return }
  & wsl.exe -d $Distro -- test -e /etc/docker/daemon.json
  if ($LASTEXITCODE -eq 0) {
    Escribir ("AVISO: /etc/docker/daemon.json existe pero no tiene el tope del caché. " +
      "Sumale lo de deploy/docker/daemon.json (docs/INSTALACION.md).") "Yellow"
    return
  }
  Escribir "Poniéndole tope al caché de compilación de Docker (15 GB)..."
  & wsl.exe -d $Distro --cd $raiz -- sh -c "sudo -n install -m 644 deploy/docker/daemon.json /etc/docker/daemon.json && sudo -n systemctl restart docker"
  if ($LASTEXITCODE -ne 0) {
    Escribir ("AVISO: no se pudo poner el tope (pide contraseña de sudo). En Ubuntu: " +
      "sudo install -m 644 deploy/docker/daemon.json /etc/docker/daemon.json && sudo systemctl restart docker") "Yellow"
  }
}

# Topes de WSL (SISTEMA-151). Sin ~/.wslconfig, WSL toma hasta la mitad de la
# RAM y todos los procesadores y no devuelve la memoria a Windows: al compilar la
# imagen se traba toda la PC. Si falta, se crea con el 40 % de la RAM y la mitad
# de los procesadores; uno que ya existe no se toca. Vale al reiniciar WSL.
function AsegurarTopeDeWsl {
  $archivo = Join-Path $env:USERPROFILE ".wslconfig"
  if (Test-Path $archivo) {
    if (-not (Select-String -Path $archivo -Pattern "^\s*memory\s*=" -Quiet)) {
      Escribir ("AVISO: $archivo no tiene tope de memoria (memory=). " +
        "Ver docs/DOCKER.md, `"Uso diario en la PC`".") "Yellow"
    }
    return
  }
  $equipo = Get-CimInstance Win32_ComputerSystem
  $memoria = [math]::Max(3, [math]::Floor($equipo.TotalPhysicalMemory / 1GB * 0.4))
  $procesadores = [math]::Max(2, [math]::Floor($equipo.NumberOfLogicalProcessors / 2))
  $contenido = @(
    "# Topes de WSL para Docker (creado por scripts/docker-local.ps1, SISTEMA-151).",
    "[wsl2]",
    "memory=$($memoria)GB",
    "processors=$procesadores",
    "swap=4GB",
    "",
    "[experimental]",
    "# Devuelve a Windows la memoria que WSL ya no usa.",
    "autoMemoryReclaim=gradual",
    "sparseVhd=true"
  )
  Set-Content -Path $archivo -Value $contenido -Encoding ascii
  Escribir ("Le puse tope a WSL: $memoria GB de RAM y $procesadores procesadores ($archivo). " +
    "Vale desde la próxima vez que se reinicie WSL: detené este sistema y el de la droguería, o corré 'wsl --shutdown'.") "Yellow"
}

function Iniciar {
  Escribir "== Iniciar la prueba con Docker ==" "Cyan"
  $dueno = DuenoDelPuerto3000
  if ($dueno -eq "node") {
    Fallar ("El puerto 3000 lo usa la API nativa (Iniciar Gestion - Pruebas.cmd o pnpm dev). " +
      "Detenela primero: las dos usan el mismo puerto.")
  }
  AsegurarTopeDeWsl
  ComprobarWsl
  AsegurarTopeDeDocker
  MantenerWslEncendido

  AsegurarClaveDeBoveda

  Escribir "Levantando base, migraciones, dos copias de la API y worker..."
  $argumentos = @("up", "-d")
  if ($Reconstruir) {
    Escribir "Reconstruyendo la imagen con el código actual (puede tardar unos minutos)..." "Yellow"
    $argumentos += "--build"
  }
  if ((Compose $argumentos) -ne 0) { Fallar "docker compose up falló. Mirá el mensaje de arriba." }
  # En cada inicio, no sólo al reconstruir: así nada se junta (SISTEMA-210).
  LimpiarCacheDeCompilacion
  LimpiarBasesDePrueba

  Escribir "Esperando que la API responda..."
  $lista = $false
  for ($i = 0; $i -lt 60; $i++) {
    if ((ApiResponde 3000) -and (ApiResponde 3002)) { $lista = $true; break }
    Start-Sleep -Seconds 2
  }
  if (-not $lista) {
    Fallar "La API no respondió en 2 minutos. Ver: wsl docker compose -f $compose logs api-1"
  }
  Escribir "API lista en http://localhost:3000 y http://localhost:3002" "Green"

  if (WebResponde) {
    Escribir "La web ya estaba corriendo en http://localhost:5173" "Green"
  } else {
    Escribir "Abriendo la web (pnpm dev:web) en otra ventana. No la cierres mientras probás."
    $comando = "`$Host.UI.RawUI.WindowTitle = 'Web - Gestion (Docker)'; pnpm dev:web"
    $web = Start-Process powershell.exe -ArgumentList @("-NoExit", "-Command", $comando) `
      -WorkingDirectory $raiz -PassThru
    Set-Content $archivoWeb $web.Id
    for ($i = 0; $i -lt 60; $i++) {
      if (WebResponde) { break }
      Start-Sleep -Seconds 1
    }
  }
  if (-not $SinNavegador) { Start-Process "http://localhost:5173" }
  Escribir ""
  Escribir "Listo. Para apagar: Detener Gestion - Docker.cmd" "Green"
}

function Detener {
  Escribir "== Detener la prueba con Docker ==" "Cyan"
  $web = ProcesoVivo $archivoWeb
  if ($web) {
    Escribir "Cerrando la ventana de la web..."
    & taskkill.exe /T /F /PID $web.Id | Out-Null
  }
  Remove-Item $archivoWeb -ErrorAction SilentlyContinue
  Escribir "Deteniendo los contenedores (los datos de la base quedan guardados)..."
  Compose @("down") | Out-Null
  $wsl = ProcesoVivo $archivoWsl
  if ($wsl) { Stop-Process -Id $wsl.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item $archivoWsl -ErrorAction SilentlyContinue
  Escribir "Detenido. WSL se apaga solo en unos segundos." "Green"
}

function Estado {
  Escribir "== Estado de la prueba con Docker ==" "Cyan"
  Escribir ("API 3000:  " + $(if (ApiResponde 3000) { "responde" } else { "no responde" }))
  Escribir ("API 3002:  " + $(if (ApiResponde 3002) { "responde" } else { "no responde" }))
  Escribir ("Web 5173:  " + $(if (WebResponde) { "responde" } else { "no responde" }))
  Escribir ("WSL encendido por el script: " + $(if (ProcesoVivo $archivoWsl) { "sí" } else { "no" }))
  Compose @("ps", "-a") | Out-Null
}

# Copia gestion_dev a la base de Docker. gestion_dev sólo se lee.
function CopiarDatos {
  Escribir "== Copiar los datos de gestion_dev a la base de Docker ==" "Cyan"
  $pgDump = (Get-Command pg_dump.exe -ErrorAction SilentlyContinue).Source
  if (-not $pgDump) {
    $pgDump = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\pg_dump.exe" -ErrorAction SilentlyContinue |
      Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
  }
  if (-not $pgDump) { Fallar "No encontré pg_dump.exe (viene con PostgreSQL de Windows)." }

  $env_ = Join-Path $raiz "apps\api\.env"
  if (-not (Test-Path $env_)) { Fallar "Falta apps/api/.env." }
  $linea = Get-Content $env_ | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
  if (-not $linea) { Fallar "apps/api/.env no tiene DATABASE_URL." }
  $url = [Uri](($linea -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'"))
  $base = $url.AbsolutePath.TrimStart('/')
  if ($base -ne "gestion_dev" -or @("localhost", "127.0.0.1") -notcontains $url.Host) {
    Fallar "Por seguridad sólo se copia gestion_dev de esta PC (localhost). La URL apunta a otra base."
  }
  $credenciales = $url.UserInfo.Split(':', 2)
  $usuario = [Uri]::UnescapeDataString($credenciales[0])
  $puerto = if ($url.Port -gt 0) { $url.Port } else { 5432 }

  ComprobarWsl
  MantenerWslEncendido

  $copia = Join-Path $carpeta "gestion_dev.dump"
  Escribir "Leyendo gestion_dev (no se modifica)..."
  $anterior = $env:PGPASSWORD
  try {
    if ($credenciales.Count -gt 1) { $env:PGPASSWORD = [Uri]::UnescapeDataString($credenciales[1]) }
    & $pgDump --format=custom --schema=public --no-owner --no-acl `
      --host $url.Host --port $puerto --username $usuario --dbname $base --file $copia
    if ($LASTEXITCODE -ne 0) { Fallar "pg_dump falló." }
  } finally {
    $env:PGPASSWORD = $anterior
  }

  Escribir "Preparando la base de Docker..."
  if ((Compose @("up", "-d", "--wait", "db")) -ne 0) { Fallar "No arrancó la base de Docker." }
  Compose @("stop", "api-1", "api-2", "worker") | Out-Null

  Escribir "Cargando la copia en la base de Docker (reemplaza lo que tenía)..."
  $wslCopia = "/mnt/" + $copia.Substring(0, 1).ToLower() + ($copia.Substring(2) -replace '\\', '/')
  $restaurar = "docker compose -f $compose exec -T db pg_restore -U gestion_docker -d gestion_docker " +
    "--clean --if-exists --no-owner --no-acl --single-transaction < '$wslCopia'"
  & wsl.exe -d $Distro --cd $raiz -- bash -c $restaurar | Out-Host
  if ($LASTEXITCODE -ne 0) { Fallar "pg_restore falló. La base de Docker quedó como estaba." }
  Remove-Item $copia -ErrorAction SilentlyContinue

  # Las credenciales de ARCA de gestion_dev están cifradas con DPAPI (Windows):
  # se pasan a la clave propia de Docker en esta PC para que la facturación de
  # homologación funcione también en la prueba. Ver docs/DOCKER.md.
  Escribir "Convirtiendo las credenciales fiscales para Docker..."
  $sql = Join-Path $carpeta "credenciales.sql"
  & node (Join-Path $raiz "scripts\docker-local-recifrar.cjs") $sql
  if ($LASTEXITCODE -ne 0) {
    Escribir "No se pudieron convertir: ARCA no va a funcionar en la prueba con Docker." "Yellow"
  } else {
    $wslSql = "/mnt/" + $sql.Substring(0, 1).ToLower() + ($sql.Substring(2) -replace '\\', '/')
    $aplicar = "docker compose -f $compose exec -T db psql -q -U gestion_docker -d gestion_docker " +
      "-v ON_ERROR_STOP=1 --single-transaction < '$wslSql'"
    & wsl.exe -d $Distro --cd $raiz -- bash -c $aplicar | Out-Host
    if ($LASTEXITCODE -ne 0) {
      Escribir "No se pudieron cargar: ARCA no va a funcionar en la prueba con Docker." "Yellow"
    }
  }
  Remove-Item $sql -ErrorAction SilentlyContinue

  Escribir "Arrancando la API..."
  Compose @("up", "-d") | Out-Null
  Escribir "Listo: la base de Docker tiene una copia de gestion_dev. Se entra con los usuarios de siempre." "Green"
}

function RutaWsl([string]$ruta) {
  return "/mnt/" + $ruta.Substring(0, 1).ToLower() + ($ruta.Substring(2) -replace '\\', '/')
}

# Corre un comando de psql dentro del contenedor de la base; devuelve la salida.
function PsqlEnDocker([string]$base, [string]$argumentos) {
  $comando = "docker compose -f $compose exec -T db psql -q -U gestion_docker -d $base $argumentos"
  return (& wsl.exe -d $Distro --cd $raiz -- bash -c $comando)
}

# Corre un archivo SQL en una base de Docker; devuelve el código de salida.
function SqlEnDocker([string]$base, [string]$archivo, [string]$variables = "") {
  $comando = "docker compose -f $compose exec -T db psql -q -U gestion_docker -d $base " +
    "-v ON_ERROR_STOP=1 $variables --single-transaction < '$(RutaWsl $archivo)'"
  & wsl.exe -d $Distro --cd $raiz -- bash -c $comando | Out-Host
  return $LASTEXITCODE
}

# Catálogo externo en la base de Docker (SISTEMA-112): copia las fichas de las
# tiendas del catálogo de Windows (catalogo_juncos_external, sólo se lee) sin
# tocar los aportes de las farmacias, y configura la API y el worker para usarlo.
function CatalogoExterno {
  Escribir "== Catálogo externo en la base de Docker ==" "Cyan"
  $pgDump = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\pg_dump.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
  if (-not $pgDump) { Fallar "No encontré pg_dump.exe (viene con PostgreSQL de Windows)." }
  $env_ = Join-Path $raiz "apps\api\.env"
  if (-not (Test-Path $env_)) { Fallar "Falta apps/api/.env." }
  $linea = Get-Content $env_ | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
  if (-not $linea) { Fallar "apps/api/.env no tiene DATABASE_URL." }
  $url = [Uri](($linea -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'"))
  if ($url.AbsolutePath.TrimStart('/') -ne "gestion_dev" -or @("localhost", "127.0.0.1") -notcontains $url.Host) {
    Fallar "Por seguridad sólo se lee el catálogo de esta PC (localhost)."
  }
  $credenciales = $url.UserInfo.Split(':', 2)
  $puerto = if ($url.Port -gt 0) { $url.Port } else { 5432 }

  ComprobarWsl
  MantenerWslEncendido

  $copia = Join-Path $carpeta "catalogo-externo.dump"
  Escribir "Leyendo el catálogo externo de Windows (no se modifica)..."
  $anterior = $env:PGPASSWORD
  try {
    if ($credenciales.Count -gt 1) { $env:PGPASSWORD = [Uri]::UnescapeDataString($credenciales[1]) }
    & $pgDump --format=custom --schema=reference_catalog --schema=beauty_odbl --no-owner --no-acl `
      --host $url.Host --port $puerto --username ([Uri]::UnescapeDataString($credenciales[0])) `
      --dbname catalogo_juncos_external --file $copia
    if ($LASTEXITCODE -ne 0) { Fallar "pg_dump falló. ¿Existe catalogo_juncos_external en esta PC?" }
  } finally {
    $env:PGPASSWORD = $anterior
  }

  if ((Compose @("up", "-d", "--wait", "db")) -ne 0) { Fallar "No arrancó la base de Docker." }
  # La consulta va en un archivo: las comillas no sobreviven el paso a WSL.
  $consulta = Join-Path $carpeta "catalogo-existe.sql"
  "SELECT 1 FROM pg_database WHERE datname = 'catalogo_juncos_external';" | Set-Content -Encoding ascii $consulta
  $existe = (& wsl.exe -d $Distro --cd $raiz -- bash -c ("docker compose -f $compose exec -T db " +
    "psql -q -U gestion_docker -d gestion_docker -tA < '$(RutaWsl $consulta)'")) -join ""
  Remove-Item $consulta -ErrorAction SilentlyContinue
  if ($existe.Trim() -ne "1") {
    PsqlEnDocker "gestion_docker" "-c 'CREATE DATABASE catalogo_juncos_external'" | Out-Host
    if ($LASTEXITCODE -ne 0) { Fallar "No se pudo crear la base del catálogo en Docker." }
  }

  Escribir "Cargando las fichas de las tiendas (los aportes de las farmacias se conservan)..."
  $restaurar = "docker compose -f $compose exec -T db pg_restore -U gestion_docker -d catalogo_juncos_external " +
    "--clean --if-exists --no-owner --no-acl --single-transaction < '$(RutaWsl $copia)'"
  & wsl.exe -d $Distro --cd $raiz -- bash -c $restaurar | Out-Host
  if ($LASTEXITCODE -ne 0) { Fallar "pg_restore falló. El catálogo de Docker quedó como estaba." }
  Remove-Item $copia -ErrorAction SilentlyContinue

  # Claves propias de esta PC, fuera del repositorio; se reutilizan si ya existen.
  $archivoEnv = Join-Path $carpeta "catalogo-externo.env"
  $previo = if (Test-Path $archivoEnv) { (Get-Content $archivoEnv) -join "`n" } else { "" }
  $claveLector = if ($previo -match 'catalogo_lector:([0-9a-f]{32})@') { $Matches[1] } else { [guid]::NewGuid().ToString("N") }
  $claveAportes = if ($previo -match 'catalogo_aportes:([0-9a-f]{32})@') { $Matches[1] } else { [guid]::NewGuid().ToString("N") }

  $roles = Join-Path $carpeta "catalogo-roles.sql"
  @(
    "DO `$`$ BEGIN",
    "  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'catalogo_lector') THEN CREATE ROLE catalogo_lector LOGIN; END IF;",
    "  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'catalogo_aportes') THEN CREATE ROLE catalogo_aportes LOGIN; END IF;",
    "END `$`$;",
    "ALTER ROLE catalogo_lector PASSWORD '$claveLector';",
    "ALTER ROLE catalogo_aportes PASSWORD '$claveAportes';",
    "GRANT CONNECT ON DATABASE catalogo_juncos_external TO catalogo_lector, catalogo_aportes;"
  ) | Set-Content -Encoding ascii $roles
  $codigo = SqlEnDocker "gestion_docker" $roles
  Remove-Item $roles -ErrorAction SilentlyContinue
  if ($codigo -ne 0) { Fallar "No se pudieron crear los permisos del catálogo." }

  $permisos = Join-Path $carpeta "catalogo-permisos.sql"
  @(
    "GRANT USAGE ON SCHEMA reference_catalog, beauty_odbl TO catalogo_lector;",
    "GRANT SELECT ON reference_catalog.product, beauty_odbl.product, reference_catalog.medicine_fallback, reference_catalog.medicine_photo TO catalogo_lector;"
  ) | Set-Content -Encoding ascii $permisos
  $esquema = Join-Path $raiz "scripts\external-catalog\aportes-schema.sql"
  $codigo = SqlEnDocker "catalogo_juncos_external" $esquema "-v lector=catalogo_lector -v escritor=catalogo_aportes"
  if ($codigo -eq 0) { $codigo = SqlEnDocker "catalogo_juncos_external" $permisos }
  Remove-Item $permisos -ErrorAction SilentlyContinue
  if ($codigo -ne 0) { Fallar "No se pudo preparar el esquema de aportes." }

  # Todas las farmacias de la base de Docker pueden consultar el catálogo.
  $consulta = Join-Path $carpeta "catalogo-organizaciones.sql"
  'SELECT string_agg(id::text, '','') FROM "Organization";' | Set-Content -Encoding ascii $consulta
  $organizaciones = (& wsl.exe -d $Distro --cd $raiz -- bash -c ("docker compose -f $compose exec -T db " +
    "psql -q -U gestion_docker -d gestion_docker -tA < '$(RutaWsl $consulta)'")) -join ""
  Remove-Item $consulta -ErrorAction SilentlyContinue
  @(
    "EXTERNAL_CATALOG_PREVIEW=true",
    "EXTERNAL_CATALOG_ORGANIZATION_ID=$($organizaciones.Trim())",
    "EXTERNAL_CATALOG_DATABASE_URL=postgresql://catalogo_lector:$claveLector@db:5432/catalogo_juncos_external",
    "CATALOG_APORTES_AMBIENTE=local",
    "CATALOG_APORTES_DATABASE_URL=postgresql://catalogo_aportes:$claveAportes@db:5432/catalogo_juncos_external"
  ) | Set-Content -Encoding ascii $archivoEnv

  Escribir "Reiniciando la API y el worker con el catálogo..."
  Compose @("up", "-d") | Out-Null
  Escribir "Listo: la API de Docker consulta el catálogo externo y el worker junta los aportes." "Green"
}

switch ($Accion) {
  "iniciar" { Iniciar }
  "detener" { Detener }
  "estado" { Estado }
  "copiar-datos" { CopiarDatos }
  "catalogo-externo" { CatalogoExterno }
}

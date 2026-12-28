param(
    [switch]$Provision,
    [switch]$PrepareOnly,
    [switch]$NonInteractive,
    [switch]$Force,
    [switch]$SinNetlify,
    [string]$Organization = 'Farmacia Juncos - Preproduccion',
    [string]$Branch = 'Casa Central - Pruebas',
    [string]$Email
)

$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$productionScript = Join-Path $project 'scripts\publicar-produccion.ps1'
$defaultKey = Join-Path $env:USERPROFILE '.ssh\oracle-gestion.key'
$key = if ($env:GESTION_PREPROD_SSH_KEY) { [IO.Path]::GetFullPath($env:GESTION_PREPROD_SSH_KEY) } else { $defaultKey }
$remoteHost = if ($env:GESTION_PREPROD_HOST) { $env:GESTION_PREPROD_HOST } else { '163.176.241.51' }
$remoteUser = if ($env:GESTION_PREPROD_SSH_USER) { $env:GESTION_PREPROD_SSH_USER } else { 'ubuntu' }
$remote = $remoteUser + '@' + $remoteHost
$target = Join-Path $project 'SUBIR-A-NETLIFY-PREPROD'
# Sitio publico del catalogo online de test (SISTEMA-120): otro sitio de Netlify.
$catalogTarget = Join-Path $project 'SUBIR-A-NETLIFY-CATALOGO-PREPROD'
# Sube esas dos carpetas a sus sitios de test (SISTEMA-215); nunca a produccion.
$uploader = Join-Path $project 'deploy\netlify\subir-a-test.cjs'

function Run([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Fallo $Program (codigo $LASTEXITCODE)." }
}

function New-RemoteCommand([string]$Script) {
    # Windows here-strings carry CRLF; bash treats the CR as part of `then`/`fi`.
    $unixScript = $Script.Replace("`r`n", "`n").Replace("`r", "`n")
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($unixScript))
    return "printf '%s' '$encoded' | base64 -d | bash -n && printf '%s' '$encoded' | base64 -d | bash"
}

function Get-CommandOutput([string]$Program, [string[]]$Arguments) {
    $result = & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Fallo $Program (codigo $LASTEXITCODE)." }
    return ($result | Out-String).Trim()
}

function Get-SourceRevision {
    $branch = Get-CommandOutput 'git.exe' @('branch', '--show-current')
    if ($branch -ne 'main') {
        throw "Preproduccion de prueba solo publica main. Rama actual: $branch. Integra el cambio por PR y ejecuta: git checkout main; git pull."
    }
    $changes = Get-CommandOutput 'git.exe' @('status', '--porcelain')
    if ($changes) {
        throw 'El arbol de trabajo tiene cambios sin confirmar. Confirmalos o guardalos antes de publicar preproduccion.'
    }
    $revision = Get-CommandOutput 'git.exe' @('rev-parse', 'HEAD')
    if ($revision -notmatch '^[a-f0-9]{40}$') { throw 'No se pudo identificar el commit de main.' }
    return $revision
}

if ($Provision -and $PrepareOnly) {
    throw 'Elegí Provision o PrepareOnly, no ambos.'
}
$revision = Get-SourceRevision
if (-not $Provision -and -not $PrepareOnly -and -not $NonInteractive) {
    Add-Type -AssemblyName System.Windows.Forms
    $answer = [Windows.Forms.MessageBox]::Show(
        'Se verificará y actualizará únicamente preproducción. Producción no se detiene ni se modifica. Al terminar se suben las webs a los sitios de test. ¿Continuar?',
        'Publicar preproducción',
        'YesNo',
        'Question'
    )
    if ($answer -ne 'Yes') { exit 0 }
}
if (-not $PrepareOnly -and -not (Test-Path -LiteralPath $key -PathType Leaf)) {
    throw 'Falta una clave SSH de preproducción. Configurá GESTION_PREPROD_SSH_KEY o instalá la identidad autorizada en %USERPROFILE%\.ssh\oracle-gestion.key.'
}

if (-not $Provision -and -not $PrepareOnly -and -not $Force) {
    $revisionCommand = @'
if sudo -n test -f /etc/gestion-preprod/modo-docker; then
  release=/home/ubuntu/gestion-preprod-releases/$(sudo -n cat /etc/gestion-preprod/modo-docker)
else
  active=$(systemctl show gestion-preprod-api -p WorkingDirectory --value 2>/dev/null || true)
  release=${active%/apps/api}
fi
if test -n "$release" && test -f "$release/SOURCE_REVISION"; then
  cat "$release/SOURCE_REVISION"
fi
'@
    $deployedRevision = Get-CommandOutput 'ssh.exe' (@('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15','-i',$key,$remote,(New-RemoteCommand $revisionCommand)))
    if ($deployedRevision -eq $revision) {
        Write-Host "SIN CAMBIOS: main ($($revision.Substring(0, 8))) ya esta publicado en preproduccion."
        Write-Host 'No se reconstruyo, transfirio ni reinicio ningun servicio. Usa -Force solo si necesitas repetir la misma version.'
        Write-Host 'Para volver a subir solo las webs de test: node deploy/netlify/subir-a-test.cjs'
        exit 0
    }
}

$before = @(Get-ChildItem -LiteralPath (Join-Path $project '.cache\production') -Directory -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName)
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $productionScript -PrepareOnly
if ($LASTEXITCODE -ne 0) { throw 'La preparacion aislada fallo. No se contacto el VPS.' }

$stage = Get-ChildItem -LiteralPath (Join-Path $project '.cache\production') -Directory |
    Where-Object { $before -notcontains $_.FullName } |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
if (-not $stage) { throw 'No se encontro la preparacion nueva de preproduccion.' }
if ($stage.Name -notmatch '^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$') { throw 'Identificador de release inesperado.' }

$archive = Join-Path $stage.FullName 'backend.tar.gz'
$frontend = Join-Path $stage.FullName 'netlify-preprod-ready'
if (-not (Test-Path -LiteralPath $archive -PathType Leaf)) { throw 'Falta el paquete de API preparado.' }
Set-Content -LiteralPath (Join-Path $stage.FullName 'SOURCE_REVISION') -Value $revision -NoNewline -Encoding ascii
Copy-Item -LiteralPath (Join-Path $stage.FullName 'netlify-ready') -Destination $frontend -Recurse
$redirects = @"
/api/v1/* https://$remoteHost/preprod/api/v1/:splat 200!
/* /index.html 200
"@
[IO.File]::WriteAllText(
    (Join-Path $frontend '_redirects'),
    $redirects,
    [Text.UTF8Encoding]::new($false)
)

# Sitio del catalogo (SISTEMA-120). Desde SISTEMA-186 lo compila y prueba la
# misma copia aislada de produccion (netlify-catalogo-ready); aca solo se cambia
# el proxy para que reenvie /api/v1/catalogo/* a la API de test
# (ver docs/CATALOGO_ONLINE.md).
$catalogDist = Join-Path $stage.FullName 'netlify-catalogo-ready'
if (-not (Test-Path -LiteralPath (Join-Path $catalogDist 'index.html') -PathType Leaf)) { throw 'Falta el sitio del catalogo compilado.' }
$catalogFrontend = Join-Path $stage.FullName 'netlify-catalogo-preprod-ready'
Copy-Item -LiteralPath $catalogDist -Destination $catalogFrontend -Recurse
foreach ($file in Get-ChildItem -LiteralPath $catalogFrontend -Recurse -File) {
    if ($file.Name -like '.env*' -or $file.Extension -in @('.key','.pem','.dump')) { throw 'Archivo privado en el sitio del catalogo.' }
}
$catalogRedirects = @"
/api/v1/catalogo/* https://$remoteHost/preprod/api/v1/catalogo/:splat 200!
/* /index.html 200
"@
[IO.File]::WriteAllText(
    (Join-Path $catalogFrontend '_redirects'),
    $catalogRedirects,
    [Text.UTF8Encoding]::new($false)
)

if ($PrepareOnly) {
    Write-Host "PREPARACION PREPRODUCCION OK: $frontend"
    Write-Host 'No se contactó el VPS ni se reemplazó SUBIR-A-NETLIFY-PREPROD.'
    exit 0
}

$sshArgs = @('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15','-o','ServerAliveInterval=15','-i',$key)
$release = "/home/ubuntu/gestion-preprod-releases/$($stage.Name)"
if (-not $Provision) {
    Run 'ssh.exe' ($sshArgs + @($remote, 'sudo -n test -r /etc/gestion-preprod/environment && test -f /etc/systemd/system/gestion-preprod-api.service'))
}
Run 'ssh.exe' ($sshArgs + @($remote, (New-RemoteCommand "set -eu; mkdir -p '$release'")))
Run 'scp.exe' ($sshArgs + @($archive, ($remote + ':' + $release + '/backend.tar.gz')))
$hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
$extract = @"
set -eu
release='$release'
test -f "`$release/backend.tar.gz"
printf '%s  %s\n' '$hash' "`$release/backend.tar.gz" | sha256sum -c -
tar -xzf "`$release/backend.tar.gz" -C "`$release"
test -f "`$release/deploy/oracle/provision-preproduction.sh"
test -f "`$release/deploy/oracle/publicar-version.sh"
find "`$release/deploy" -name '*.sh' -exec sed -i 's/\r$//' {} +
# Estas migraciones se aplicaron con LF. Windows las empaqueta con CRLF
# (core.autocrlf), lo que cambia su checksum aunque el SQL sea identico.
for migration in 20261105011859_medicine_catalog 20261105033000_medicine_catalog_pack 20261105120000_purchase_pack_lots 20261105232500_price_refresh_partial_status; do
  sed -i 's/\r$//' "`$release/apps/api/prisma/migrations/`$migration/migration.sql"
done
printf '%s' '$revision' > "`$release/SOURCE_REVISION"
"@
Run 'ssh.exe' ($sshArgs + @($remote, (New-RemoteCommand $extract)))

if ($Provision) {
    if (-not $Email) { $Email = Read-Host 'Correo del propietario de preproduccion' }
    $secure = Read-Host 'Clave nueva de preproduccion (minimo 16 caracteres)' -AsSecureString
    $password = [System.Net.NetworkCredential]::new('', $secure).Password
    try {
        if ($password.Length -lt 16) { throw 'La clave debe tener al menos 16 caracteres.' }
        $answers = "$Organization`n$Branch`n$Email`n$password`n"
        $answers | & ssh.exe @sshArgs $remote "sudo -n bash '$release/deploy/oracle/provision-preproduction.sh' '$release'"
        if ($LASTEXITCODE -ne 0) { throw 'El aprovisionamiento de preproduccion fallo.' }
    } finally {
        $password = $null
        $secure.Dispose()
    }
} else {
    $deploy = @"
set -eu
sudo -n systemd-run --unit=gestion-preprod-deploy-$($stage.Name) --wait --collect --property=Type=oneshot /bin/bash '$release/deploy/oracle/publicar-version.sh' preprod '$($stage.Name)'
sudo -n journalctl -u gestion-preprod-deploy-$($stage.Name) --no-pager -n 100
test -f '$release/DEPLOYED_OK'
"@
    Run 'ssh.exe' ($sshArgs + @($remote, (New-RemoteCommand $deploy)))
}

$health = Invoke-RestMethod -Uri ("https://$remoteHost/preprod/api/v1/health") -TimeoutSec 20
if ($health.status -ne 'ok' -or $health.database -ne 'ok') { throw 'La API de preproduccion no paso la comprobacion HTTPS.' }

if (Test-Path -LiteralPath $target) {
    Move-Item -LiteralPath $target -Destination (Join-Path $stage.FullName 'netlify-preprod-anterior')
}
Move-Item -LiteralPath $frontend -Destination $target
if (Test-Path -LiteralPath $catalogTarget) {
    Move-Item -LiteralPath $catalogTarget -Destination (Join-Path $stage.FullName 'netlify-catalogo-preprod-anterior')
}
Move-Item -LiteralPath $catalogFrontend -Destination $catalogTarget
Write-Host "API DE PREPRODUCCION LISTA ($($stage.Name))."

# Sin clave de Netlify (codigo 3) o con -SinNetlify se suben a mano, como antes.
$uploadCode = 3
if (-not $SinNetlify) {
    & node.exe $uploader "--titulo=main $($revision.Substring(0, 8))"
    $uploadCode = $LASTEXITCODE
}
if ($uploadCode -eq 0) { Write-Host 'PREPRODUCCION LISTA: servidor y webs de test publicados.' }

# Que cada funcion ande de verdad, no solo que el servidor responda (SISTEMA-215).
# 1 es una falla; 2, que falta cargar una cuenta de afuera.
& node.exe (Join-Path $project 'deploy\ambientes\comprobar.cjs') test
$checkCode = $LASTEXITCODE
if ($checkCode -eq 1) { Write-Host 'ERROR: preproduccion quedo publicada, pero hay funciones con FALLA (ver arriba).' }
if ($uploadCode -eq 0) { exit $(if ($checkCode -eq 1) { 1 } else { 0 }) }
Write-Host "Subir a mano a preprod-sistema-de-gestion: $target"
Write-Host "Subir a mano a preprod-catalogo-sistema-de-gestion: $catalogTarget"
if ($uploadCode -ne 3) {
    Write-Host 'ERROR: la API quedo publicada, pero fallo la subida de las webs. Reintentar: node deploy/netlify/subir-a-test.cjs'
    exit 1
}
if ($checkCode -eq 1) { exit 1 }

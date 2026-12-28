param([switch]$PrepareOnly, [switch]$NonInteractive, [switch]$SinVerificarTest)
$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$releaseId = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$stage = Join-Path $project ('.cache\production\' + $releaseId)
$source = Join-Path $stage 'source'
$target = Join-Path $project 'SUBIR-A-NETLIFY'
# Catalogo online de produccion (SISTEMA-186): su propio sitio de Netlify.
$catalogTarget = Join-Path $project 'SUBIR-A-NETLIFY-CATALOGO'
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
$key = Join-Path $env:USERPROFILE '.ssh\oracle-gestion.key'
$remote = 'ubuntu@163.176.241.51'
$remoteRelease = '/home/ubuntu/gestion-releases/' + $releaseId
$lock = $null
$transcribing = $false
$previousApi = $env:VITE_API_URL
function Run([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Fallo $Program (codigo $LASTEXITCODE). No continuar manualmente sin revisar el registro." }
}
function Assert-PlainDirectory([string]$Path) {
    if (Test-Path -LiteralPath $Path) {
        if ((Get-Item -LiteralPath $Path).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "No se permiten enlaces: $Path" }
    }
}
function Copy-SourceTree([string]$Relative) {
    $origin = Join-Path $project $Relative
    Assert-PlainDirectory $origin
    foreach ($item in Get-ChildItem -LiteralPath $origin -Recurse -Force) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Enlace inesperado en fuentes: $($item.FullName)" }
        if ($item.PSIsContainer) { continue }
        if ($Relative -eq 'scripts\thermal-agent' -and $item.Name -eq 'config.json') { continue }
        if ($item.Name -like '.env*' -or $item.Extension -in @('.key','.pem','.dump','.log')) { throw 'Archivo privado inesperado dentro de las fuentes.' }
        $relativeFile = $item.FullName.Substring($project.Length + 1)
        $destination = Join-Path $source $relativeFile
        New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
        Copy-Item -LiteralPath $item.FullName -Destination $destination
    }
}
try {
    Add-Type -AssemblyName System.Windows.Forms
    if (-not $PrepareOnly -and -not $NonInteractive) {
        $answer = [Windows.Forms.MessageBox]::Show('Se verificara y publicara el backend en el VPS, con respaldo y una pausa breve del servicio. Al terminar se preparara SUBIR-A-NETLIFY. No usar mientras estan cobrando. Continuar?', 'Publicar produccion', 'YesNo', 'Warning')
        if ($answer -ne 'Yes') { exit 0 }
    }
    foreach ($command in @('pnpm.cmd','node.exe','ssh.exe','scp.exe')) { Get-Command $command -ErrorAction Stop | Out-Null }
    if (-not (Test-Path -LiteralPath $tar -PathType Leaf)) { throw 'Falta el empaquetador tar de Windows.' }
    if (-not $PrepareOnly -and -not (Test-Path -LiteralPath $key -PathType Leaf)) { throw 'Falta la clave SSH de Oracle. No se genero ninguna clave nueva.' }
    $sshArgs = @('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15','-o','ServerAliveInterval=15','-i',$key)
    $revision = (& git.exe -C $project rev-parse HEAD | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $revision -notmatch '^[a-f0-9]{40}$') { throw 'No se pudo identificar el commit actual.' }
    $version = 'sin version'
    if (-not $PrepareOnly) {
        # Produccion sale solo de un tag, con el arbol limpio y el mismo commit que
        # quedo probado en test (SISTEMA-186, skill publicar-ambientes). El paquete
        # se arma desde esta carpeta: un cambio sin commit viajaria a produccion.
        $changes = (& git.exe -C $project status --porcelain | Out-String).Trim()
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo leer el estado de git.' }
        if ($changes) { throw 'Hay cambios sin commit. Produccion se publica desde un tag limpio: git status debe decir "nothing to commit".' }
        $tags = @(& git.exe -C $project tag --points-at HEAD --list 'v*' | Where-Object { $_ -match '^v[0-9]+\.[0-9]+\.[0-9]+$' })
        if ($LASTEXITCODE -ne 0) { throw 'No se pudieron leer los tags.' }
        if ($tags.Count -ne 1) { throw 'Produccion se publica desde un tag vX.Y.Z: git fetch --tags; git checkout vX.Y.Z. El commit actual no tiene uno (o tiene varios).' }
        $version = $tags[0]
        if (-not $SinVerificarTest) {
            $testRevision = (& ssh.exe @sshArgs $remote 'if sudo -n test -f /etc/gestion-preprod/modo-docker; then release=/home/ubuntu/gestion-preprod-releases/$(sudo -n cat /etc/gestion-preprod/modo-docker); else release=$(systemctl show gestion-preprod-api -p WorkingDirectory --value); fi; cat ${release%/apps/api}/SOURCE_REVISION 2>/dev/null || true' | Out-String).Trim()
            if ($LASTEXITCODE -ne 0) { throw 'No se pudo consultar que commit esta en test.' }
            if ($testRevision -ne $revision) {
                $enTest = if ($testRevision) { $testRevision.Substring(0, [Math]::Min(8, $testRevision.Length)) } else { 'ninguno' }
                throw "$version ($($revision.Substring(0,8))) no es lo que esta en test ($enTest). Publica preproduccion con ese commit y probalo antes. Solo con autorizacion: -SinVerificarTest."
            }
            # El mismo commit no alcanza: cada funcion tiene que andar en test
            # (SISTEMA-215). 2 es una cuenta de afuera sin cargar: avisa, no frena.
            & node.exe (Join-Path $project 'deploy\ambientes\comprobar.cjs') test
            if ($LASTEXITCODE -notin @(0, 2)) { throw 'En test hay funciones con FALLA (ver arriba). Produccion no se toco: corregirlas y publicar preproduccion antes.' }
        }
        $control = if ($SinVerificarTest) { 'SIN comparar con test' } else { 'la misma que esta en test' }
        Write-Host "Version a publicar: $version ($($revision.Substring(0,8))), $control."
    }
    Assert-PlainDirectory (Join-Path $project '.cache')
    New-Item -ItemType Directory -Path (Join-Path $project '.cache\production') -Force | Out-Null
    Assert-PlainDirectory (Join-Path $project '.cache\production')
    $lock = [IO.File]::Open((Join-Path $project '.cache\production\publish.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    # Nada crece sin limite (SISTEMA-186): cada preparacion deja una copia entera
    # con node_modules. Quedan las 5 mas nuevas (registro y Netlify anterior para
    # recuperar); el resto se borra aca, con el bloqueo tomado. rmdir no sigue los
    # enlaces de node_modules, Remove-Item de PowerShell 5 si.
    $viejas = @(Get-ChildItem -LiteralPath (Join-Path $project '.cache\production') -Directory |
        Where-Object { $_.Name -match '^[0-9]{8}-[0-9]{6}-[a-f0-9]{8}$' -and -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } |
        Sort-Object Name -Descending | Select-Object -Skip 5)
    foreach ($vieja in $viejas) {
        & cmd.exe /d /c rmdir /s /q ('"' + $vieja.FullName + '"')
        if (Test-Path -LiteralPath $vieja.FullName) { Write-Host "AVISO: no se pudo borrar $($vieja.FullName)" }
    }
    if ($viejas.Count) { Write-Host "Preparaciones viejas borradas: $($viejas.Count)." }
    New-Item -ItemType Directory -Path $source -Force | Out-Null
    Start-Transcript -Path (Join-Path $stage 'publication.log') | Out-Null
    $transcribing = $true
    Write-Host "PREPARANDO $releaseId"
    # Lista cerrada: nunca copiar .env, node_modules, bases locales ni claves.
    foreach ($file in @('package.json','pnpm-lock.yaml','pnpm-workspace.yaml','.prettierignore','.gitignore','.editorconfig','.dockerignore')) {
        Copy-Item -LiteralPath (Join-Path $project $file) -Destination (Join-Path $source $file)
    }
    # Que commit y que version lleva el paquete (SISTEMA-186): queda en la carpeta
    # de la version en el VPS, para saber que hay en produccion.
    [IO.File]::WriteAllText((Join-Path $source 'SOURCE_REVISION'), $revision, [Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText((Join-Path $source 'VERSION'), $version, [Text.UTF8Encoding]::new($false))
    # La web importa @gestion/tema y @gestion/documentos (SISTEMA-124); sin ellos no compila.
    # El catalogo online (SISTEMA-186) se verifica y compila en esta misma copia aislada.
    foreach ($app in @('apps\api','apps\web','apps\catalogo','packages\contracts','packages\fiscal','packages\tema','packages\documentos')) {
        New-Item -ItemType Directory -Path (Join-Path $source $app) -Force | Out-Null
        foreach ($file in Get-ChildItem -LiteralPath (Join-Path $project $app) -File) {
            if ($file.Name -eq 'package.json' -or $file.Name -like 'tsconfig*.json' -or $file.Name -in @('eslint.config.mjs','eslint.config.js','jest.config.cjs','nest-cli.json','vite.config.ts','index.html','components.json','Dockerfile')) {
                Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $source $app)
            }
        }
        Copy-SourceTree ($app + '\src')
    }
    # Los tests de src/ usan archivos de test/fixtures y datos de test/support
    # (SISTEMA-135, SISTEMA-212): sin ellos la copia aislada no compila.
    foreach ($tree in @('docs','apps\api\prisma\migrations','apps\api\test\fixtures','apps\api\test\support','apps\web\public','apps\catalogo\public','scripts\thermal-agent','scripts\print-box','scripts\agent-installer','deploy\netlify','deploy\ambientes','deploy\oracle','deploy\docker')) { Copy-SourceTree $tree }
    # config.json del agente se excluye: es propio de la PC, no de produccion.
    # Configuracion de pruebas sin secretos; los tests sustituyen el envio RAW.
    Copy-Item -LiteralPath (Join-Path $source 'deploy\oracle\agent-test-config.json') -Destination (Join-Path $source 'scripts\thermal-agent\config.json')
    Copy-Item -LiteralPath (Join-Path $project 'apps\api\prisma\schema.prisma') -Destination (Join-Path $source 'apps\api\prisma\schema.prisma')
    Copy-Item -LiteralPath (Join-Path $project 'apps\api\prisma\bootstrap-production.ts') -Destination (Join-Path $source 'apps\api\prisma\bootstrap-production.ts')
    Push-Location $source
    try {
        Run 'pnpm.cmd' @('install','--frozen-lockfile')
        Run 'pnpm.cmd' @('--filter','@gestion/api','prisma:generate')
        Run 'pnpm.cmd' @('lint')
        Run 'pnpm.cmd' @('typecheck')
        Run 'pnpm.cmd' @('test')
        Run 'node.exe' @('--test','deploy/oracle/check-migrations.test.cjs','deploy/oracle/api-entry.test.cjs','deploy/oracle/limpiar-versiones.test.cjs')
        Run 'powershell.exe' @('-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $source 'scripts\agent-installer\build.ps1'))
        $env:VITE_API_URL = '/api/v1'
        Run 'pnpm.cmd' @('build')
        Run 'node.exe' @('deploy/oracle/api-entry.cjs')
        $frontend = Join-Path $source 'apps\web\dist'
        if (-not (Test-Path -LiteralPath (Join-Path $frontend 'index.html'))) { throw 'Falta index.html.' }
        $redirects = Get-Content -LiteralPath (Join-Path $frontend '_redirects') -Raw
        if (-not $redirects.Contains('/api/v1/* https://163.176.241.51/api/v1/:splat 200!')) { throw 'Proxy Netlify inesperado.' }
        foreach ($file in Get-ChildItem -LiteralPath $frontend -Recurse -File) {
            if ($file.Name -like '.env*' -or $file.Extension -in @('.key','.pem','.dump')) { throw 'Archivo privado en frontend.' }
        }
        $ready = Join-Path $stage 'netlify-ready'
        Copy-Item -LiteralPath $frontend -Destination $ready -Recurse
        # Sitio del catalogo: solo puede reenviar /api/v1/catalogo/* (docs/CATALOGO_ONLINE.md).
        $catalog = Join-Path $source 'apps\catalogo\dist'
        if (-not (Test-Path -LiteralPath (Join-Path $catalog 'index.html'))) { throw 'Falta index.html del catalogo.' }
        $catalogRedirects = Get-Content -LiteralPath (Join-Path $catalog '_redirects') -Raw
        if (-not $catalogRedirects.Contains('/api/v1/catalogo/* https://163.176.241.51/api/v1/catalogo/:splat 200!')) { throw 'Proxy Netlify del catalogo inesperado.' }
        if ($catalogRedirects -match '(?m)^/api/v1/\*') { throw 'El sitio del catalogo no puede reenviar toda la API.' }
        foreach ($file in Get-ChildItem -LiteralPath $catalog -Recurse -File) {
            if ($file.Name -like '.env*' -or $file.Extension -in @('.key','.pem','.dump')) { throw 'Archivo privado en el sitio del catalogo.' }
        }
        $catalogReady = Join-Path $stage 'netlify-catalogo-ready'
        Copy-Item -LiteralPath $catalog -Destination $catalogReady -Recurse
        $archive = Join-Path $stage 'backend.tar.gz'
        Run $tar @('-czf',$archive,'--exclude=node_modules','--exclude=dist','--exclude=*.tsbuildinfo','package.json','pnpm-lock.yaml','pnpm-workspace.yaml','SOURCE_REVISION','VERSION','.dockerignore','apps/api','packages/contracts','packages/fiscal','deploy/oracle','deploy/docker')
    } finally { Pop-Location }
    if ($PrepareOnly) {
        Write-Host "PREPARACION OK: $frontend"
        Write-Host "Catalogo online: $catalogReady"
        Write-Host 'No se contacto ni modifico produccion. SUBIR-A-NETLIFY y SUBIR-A-NETLIFY-CATALOGO no se reemplazaron.'
        exit 0
    }
    Run 'ssh.exe' ($sshArgs + @($remote,"umask 027; mkdir -p /home/ubuntu/gestion-releases; mkdir '$remoteRelease'"))
    Run 'scp.exe' ($sshArgs + @($archive,($remote + ':' + $remoteRelease + '/backend.tar.gz')))
    $hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host 'Actualizando VPS. Puede tardar varios minutos. El proceso remoto continua aunque se corte SSH.'
    Run 'ssh.exe' ($sshArgs + @($remote,"set -eu; cd '$remoteRelease'; echo '$hash  backend.tar.gz' | sha256sum -c -; tar -xzf backend.tar.gz; find deploy -name '*.sh' -exec sed -i 's/\r$//' {} +; sudo -n systemd-run --unit=gestion-deploy-$releaseId --wait --collect --property=Type=oneshot /bin/bash '$remoteRelease/deploy/oracle/publicar-version.sh' produccion '$releaseId' || { sudo -n journalctl -u gestion-deploy-$releaseId --no-pager -n 100; exit 1; }; sudo -n journalctl -u gestion-deploy-$releaseId --no-pager -n 100; test -f '$remoteRelease/DEPLOYED_OK'"))
    $health = Invoke-RestMethod -Uri 'https://163.176.241.51/api/v1/health' -TimeoutSec 20
    if ($health.status -ne 'ok' -or $health.database -ne 'ok') { throw 'El backend no paso la comprobacion HTTPS externa.' }
    # Solo despues de verificar el backend reemplazamos la carpeta publica.
    Assert-PlainDirectory $target
    if ((Split-Path $target -Parent) -ne $project -or (Split-Path $target -Leaf) -ne 'SUBIR-A-NETLIFY') { throw 'Destino inesperado.' }
    if (Test-Path -LiteralPath $target) {
        Move-Item -LiteralPath $target -Destination (Join-Path $stage 'netlify-anterior')
    }
    Move-Item -LiteralPath $ready -Destination $target
    Assert-PlainDirectory $catalogTarget
    if ((Split-Path $catalogTarget -Parent) -ne $project -or (Split-Path $catalogTarget -Leaf) -ne 'SUBIR-A-NETLIFY-CATALOGO') { throw 'Destino inesperado del catalogo.' }
    if (Test-Path -LiteralPath $catalogTarget) {
        Move-Item -LiteralPath $catalogTarget -Destination (Join-Path $stage 'netlify-catalogo-anterior')
    }
    Move-Item -LiteralPath $catalogReady -Destination $catalogTarget
    Write-Host "PUBLICACION BACKEND OK ($version, release $releaseId)."
    # Que funcion anda, cual falta cargar y cual falla (SISTEMA-215). Solo lee.
    & node.exe (Join-Path $project 'deploy\ambientes\comprobar.cjs') produccion
    Write-Host 'Despues de subir las webs, repetir: node deploy/ambientes/comprobar.cjs produccion'
    Write-Host "Gestion, al sitio sistema-de-gestion22: $target"
    Write-Host "Catalogo online, al sitio de e-commerce.cosmostec.com.ar: $catalogTarget"
    if (-not $NonInteractive) {
        [Windows.Forms.MessageBox]::Show("Backend actualizado ($version). Subir a mano en Netlify: SUBIR-A-NETLIFY al sitio sistema-de-gestion22 y SUBIR-A-NETLIFY-CATALOGO al sitio de e-commerce.cosmostec.com.ar. Nunca cruzarlas. Registro: $stage", 'Backend listo', 'OK', 'Information') | Out-Null
        Start-Process explorer.exe -ArgumentList ('"' + $project + '"')
    }
} catch {
    Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
    Write-Host "No subas una carpeta anterior a Netlify. Revisa: $stage"
    Write-Host 'Si fallo despues de las migraciones, puede requerir recuperar la API manualmente. No restaurar datos automaticamente.'
    exit 1
} finally {
    $env:VITE_API_URL = $previousApi
    if ($transcribing) { Stop-Transcript | Out-Null }
    if ($lock) { $lock.Dispose() }
}

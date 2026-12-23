param(
    [Parameter(Mandatory = $true)][ValidateSet('test', 'produccion')][string]$Ambiente,
    # Archivos .env locales (fuera de git) cuyas variables se copian al servidor.
    # Sin indicarlos, los de la IA: test usa los de la PC; produccion, los suyos.
    [string[]]$Archivos,
    [switch]$SoloComparar,
    [switch]$Reiniciar,
    [switch]$NonInteractive
)
# SISTEMA-186: copia variables de la PC al entorno del servidor de un ambiente
# (IA, y despues correo, Google o Mercado Pago) y compara por huella. Nunca
# imprime valores ni los pasa por la linea de comandos: viajan por la entrada de
# SSH. Ver docs/PUBLICAR_PRODUCCION.md.
#
# Familias: CHAT_IA_*, VISION_IA_*, GESTION_IA_*, SMTP_* y MP_* se reemplazan
# enteras (una clave de respaldo que ya no esta en la PC se borra del servidor).
# Cualquier otra variable se reemplaza por nombre.
$ErrorActionPreference = 'Stop'
# Lo que se manda por la entrada de ssh.exe, sin BOM.
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$key = if ($env:GESTION_PREPROD_SSH_KEY) { [IO.Path]::GetFullPath($env:GESTION_PREPROD_SSH_KEY) } else { Join-Path $env:USERPROFILE '.ssh\oracle-gestion.key' }
$remote = 'ubuntu@163.176.241.51'
$destino = @{
    test       = @{ archivo = '/etc/gestion-preprod/environment'; servicio = 'gestion-preprod-api'; puerto = 3001; docker = 'preprod' }
    produccion = @{ archivo = '/etc/gestion-api/environment'; servicio = 'gestion-api'; puerto = 3000; docker = 'produccion' }
}[$Ambiente]
# Produccion tiene claves de IA propias (23/12/2026): nunca las de la PC, que son
# las de test.
if (-not $Archivos) {
    $Archivos = @(if ($Ambiente -eq 'produccion') { '.cache\produccion\ia-produccion.env' } else { '.cache\docker-local\asistente-ia.env' })
}
$familias = @('CHAT_IA_', 'VISION_IA_', 'GESTION_IA_', 'SMTP_', 'MP_')

function Get-Huella([string]$Nombre, [string]$Valor) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes("$Nombre=$Valor"))
        return (-join ($bytes | ForEach-Object { $_.ToString('x2') })).Substring(0, 12)
    } finally { $sha.Dispose() }
}

function ConvertTo-Base64([string]$Texto) {
    return [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Texto.Replace("`r`n", "`n")))
}

# 1. Variables locales.
$variables = [ordered]@{}
foreach ($relativo in $Archivos) {
    $ruta = if ([IO.Path]::IsPathRooted($relativo)) { $relativo } else { Join-Path $project $relativo }
    if (-not (Test-Path -LiteralPath $ruta -PathType Leaf)) { throw "No existe $relativo." }
    foreach ($linea in [IO.File]::ReadAllLines($ruta)) {
        $linea = $linea.Trim()
        if (-not $linea -or $linea.StartsWith('#')) { continue }
        if ($linea -notmatch '^([A-Z][A-Z0-9_]*)=(.*)$') { throw "Linea invalida en $relativo (no se muestra su contenido)." }
        $variables[$Matches[1]] = $Matches[2]
    }
}
if (-not $variables.Count) { throw 'No hay variables para copiar.' }
foreach ($nombre in @('DATABASE_URL', 'JWT_ACCESS_SECRET', 'FISCAL_VAULT_KEY', 'FISCAL_VAULT_KEY_FILE', 'FISCAL_PRODUCTION_ISSUANCE', 'FISCAL_LOCAL_TESTING', 'NODE_ENV', 'PORT', 'HOST')) {
    if ($variables.Contains($nombre)) { throw "$nombre es propia de cada ambiente: no se copia desde la PC." }
}
$prefijos = @($familias | Where-Object { $p = $_; @($variables.Keys | Where-Object { $_.StartsWith($p) }).Count })
$sueltas = @($variables.Keys | Where-Object { $n = $_; -not @($prefijos | Where-Object { $n.StartsWith($_) }).Count })
$partes = @($prefijos | ForEach-Object { $_ + '[A-Z0-9_]*' }) + $sueltas
$patron = '^(' + ($partes -join '|') + ')='
$locales = @{}
foreach ($nombre in $variables.Keys) {
    $valor = $variables[$nombre]
    if ($valor.Length -ge 2 -and $valor.StartsWith('"') -and $valor.EndsWith('"')) { $valor = $valor.Substring(1, $valor.Length - 2) }
    $locales[$nombre] = Get-Huella $nombre $valor
}

# 2. En el servidor: reemplazar (o solo leer) y devolver nombre + huella.
$script = @'
set -euo pipefail
archivo=$1
patron=$(printf '%s' "$2" | base64 -d)
modo=$3
test -f "$archivo"
# PowerShell puede anteponer BOM y agrega CRLF a lo que manda por la entrada;
# ninguno de esos bytes es parte de base64.
nuevo=$(tr -d '\r\357\273\277' | base64 -d)
if test "$modo" = escribir; then
  if printf '%s\n' "$nuevo" | grep -qvE '^[A-Z][A-Z0-9_]*='; then echo 'Linea invalida recibida.' >&2; exit 1; fi
  tmp=$(mktemp "$archivo.nuevo.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  grep -vE "$patron" "$archivo" > "$tmp" || true
  printf '%s\n' "$nuevo" >> "$tmp"
  chown --reference="$archivo" "$tmp"
  chmod --reference="$archivo" "$tmp"
  respaldo="$archivo.antes-$(date +%Y%m%d-%H%M%S)"
  cp -p "$archivo" "$respaldo"
  chmod 600 "$respaldo"
  # Nada crece sin limite: quedan los 5 respaldos mas nuevos.
  ls -1t "$archivo".antes-* 2>/dev/null | tail -n +6 | xargs -r rm -f
  mv -T "$tmp" "$archivo"
  trap - EXIT
  echo "RESPALDO $respaldo"
fi
{ grep -E "$patron" "$archivo" || true; } | while IFS= read -r linea; do
  n=${linea%%=*}; v=${linea#*=}
  if test "${v#\"}" != "$v" && test "${v%\"}" != "$v"; then v=${v#\"}; v=${v%\"}; fi
  printf 'HUELLA %s %s\n' "$n" "$(printf '%s=%s' "$n" "$v" | sha256sum | cut -c1-12)"
done
'@
$modo = if ($SoloComparar) { 'leer' } else { 'escribir' }
if ($Ambiente -eq 'produccion' -and -not $SoloComparar -and -not $NonInteractive) {
    Add-Type -AssemblyName System.Windows.Forms
    $nombres = ($variables.Keys -join ', ')
    $answer = [Windows.Forms.MessageBox]::Show("Se van a reemplazar en PRODUCCION ($($destino.archivo)) estas variables: $nombres. Se guarda un respaldo del archivo. Continuar?", 'Entorno de produccion', 'YesNo', 'Warning')
    if ($answer -ne 'Yes') { exit 0 }
}
if (-not (Test-Path -LiteralPath $key -PathType Leaf)) { throw 'Falta la clave SSH del VPS.' }
$sshArgs = @('-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=15', '-i', $key)
$remoto = ('s=$(mktemp); printf %s {0} | base64 -d > $s; sudo -n bash $s {1} {2} {3}; r=$?; rm -f $s; exit $r' -f (ConvertTo-Base64 $script), $destino.archivo, (ConvertTo-Base64 $patron), $modo)
$lineas = ($variables.Keys | ForEach-Object { "$_=$($variables[$_])" }) -join "`n"
$salida = (ConvertTo-Base64 $lineas) | & ssh.exe @sshArgs $remote $remoto
if ($LASTEXITCODE -ne 0) { throw "Fallo en el servidor (codigo $LASTEXITCODE). No se mostro ningun valor." }

# 3. Comparar sin mostrar valores.
$servidor = @{}
foreach ($linea in $salida) {
    if ($linea -match '^RESPALDO (.+)$') { Write-Host "Respaldo en el servidor: $($Matches[1])" }
    elseif ($linea -match '^HUELLA ([A-Z0-9_]+) ([a-f0-9]{12})$') { $servidor[$Matches[1]] = $Matches[2] }
}
$iguales = 0; $problemas = @()
foreach ($nombre in $locales.Keys) {
    if (-not $servidor.ContainsKey($nombre)) { $problemas += "falta $nombre" }
    elseif ($servidor[$nombre] -ne $locales[$nombre]) { $problemas += "distinta $nombre" }
    else { $iguales++ }
}
foreach ($nombre in $servidor.Keys) { if (-not $locales.ContainsKey($nombre)) { $problemas += "sobra $nombre (esta en el servidor y no en la PC)" } }
Write-Host "$Ambiente ($($destino.archivo)): $iguales de $($locales.Count) variables iguales a la PC."
if ($problemas.Count) {
    $problemas | Sort-Object | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
    if (-not $SoloComparar) { throw 'Despues de escribir, el servidor no quedo igual a la PC.' }
    exit 2
}

# 4. Aplicar: el servicio lee el entorno al arrancar.
if ($SoloComparar) { exit 0 }
if (-not $Reiniciar) {
    Write-Host "Guardado. $($destino.servicio) lo toma en la proxima publicacion o reinicio (-Reiniciar)."
    exit 0
}
# En Docker (SISTEMA-188) se recrean los contenedores, de a una copia: un simple
# "restart" no vuelve a leer el entorno.
$reinicio = "if sudo -n test -f $(Split-Path $destino.archivo -Parent | ForEach-Object { $_.Replace('\', '/') })/modo-docker; then sudo -n /usr/local/sbin/gestion-docker $($destino.docker) reiniciar; exit; fi; sudo -n systemctl restart $($destino.servicio); for i in `$(seq 1 30); do curl -fsS --max-time 5 http://127.0.0.1:$($destino.puerto)/api/v1/health | grep -q database...ok && exit 0; sleep 2; done; exit 1"
& ssh.exe @sshArgs $remote $reinicio
if ($LASTEXITCODE -ne 0) { throw "$($destino.servicio) no paso la salud despues de reiniciar. Revisar: sudo journalctl -u $($destino.servicio) -n 100 (en Docker: sudo gestion-docker $($destino.docker) logs --tail 100)" }
Write-Host "$($destino.servicio) reiniciado y sano."

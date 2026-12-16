param(
  [Parameter(Mandatory=$true)][string]$PastaOrigem,
  [Parameter(Mandatory=$true)][string]$ExecutavelNode
)
$ErrorActionPreference = 'Stop'
$destinoV6 = 'C:\xampp8.3\zte-ipv6'
$registroV6 = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$nomeRegistroV6 = 'SimuladorConcursoIPv6'
if (!(Test-Path -LiteralPath 'C:\xampp8.3\xampp-control.exe')) { throw 'Computador XAMPP esperado não encontrado.' }
if (!(Test-Path -LiteralPath $ExecutavelNode)) { throw 'Runtime Node existente não encontrado.' }
if (Test-Path -LiteralPath $destinoV6) { throw 'A pasta do serviço já existe. Revise antes de substituir.' }
$anteriorV6 = (Get-ItemProperty -LiteralPath $registroV6 -Name $nomeRegistroV6 -ErrorAction SilentlyContinue).$nomeRegistroV6
if ($anteriorV6) { throw 'Já existe uma inicialização automática com este nome. Revise antes de substituir.' }
New-Item -ItemType Directory -Path $destinoV6 | Out-Null
foreach ($nomeV6 in @('plano.mjs','inspecao.mjs','adaptador.mjs','server.mjs','supervisor.mjs','package.json','web')) {
  Copy-Item -LiteralPath (Join-Path $PastaOrigem $nomeV6) -Destination $destinoV6 -Recurse
}
New-Item -ItemType Directory -Path (Join-Path $destinoV6 'node_modules') | Out-Null
foreach ($moduloV6 in @('playwright','playwright-core')) {
  Copy-Item -LiteralPath (Join-Path $PastaOrigem ('node_modules\' + $moduloV6)) -Destination (Join-Path $destinoV6 'node_modules') -Recurse
}
$runtimeV6 = Join-Path $destinoV6 'runtime'
New-Item -ItemType Directory -Path $runtimeV6 | Out-Null
Copy-Item -LiteralPath (Join-Path (Split-Path $ExecutavelNode) 'node.exe') -Destination $runtimeV6
Get-ChildItem -LiteralPath (Split-Path $ExecutavelNode) -Filter '*.dll' | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $runtimeV6 }
$powershellV6 = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$iniciarV6 = "Start-Process -FilePath 'C:\xampp8.3\zte-ipv6\runtime\node.exe' -ArgumentList 'C:\xampp8.3\zte-ipv6\supervisor.mjs' -WorkingDirectory 'C:\xampp8.3\zte-ipv6' -WindowStyle Hidden"
$comandoV6 = '"' + $powershellV6 + '" -NoLogo -NoProfile -WindowStyle Hidden -Command "' + $iniciarV6 + '"'
if (!(Test-Path -LiteralPath $registroV6)) { New-Item -Path $registroV6 -Force | Out-Null }
New-ItemProperty -LiteralPath $registroV6 -Name $nomeRegistroV6 -Value $comandoV6 -PropertyType String -Force | Out-Null
Start-Process -FilePath (Join-Path $runtimeV6 'node.exe') -ArgumentList 'supervisor.mjs' -WorkingDirectory $destinoV6 -WindowStyle Hidden
'Serviço instalado fora do htdocs: ' + $destinoV6
'Inicialização automática configurada para o usuário atual.'

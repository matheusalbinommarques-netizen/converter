# O certificado privado fica no ambiente de assinatura.
param([switch]$PublicBuild, [switch]$SignPath, [switch]$ApplicationOnly, [switch]$TestBuild)
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1')
$root = Split-Path -Parent $PSScriptRoot
$package = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json
$dist = Join-Path $root $package.build.directories.output
if ($PublicBuild) { $dist = Join-Path $root 'dist/public' }
if ($SignPath) { $dist = Join-Path $root 'dist/signpath' }
if ($TestBuild) { $dist = Join-Path $root 'dist/assinatura-teste' }
$appName = $package.build.productName + '.exe'
$installer = $package.build.win.artifactName.Replace('${version}', $package.version)
$application = Join-Path (Join-Path $dist 'win-unpacked') $appName
$publisher = $null
$files = @($application)
if (!$ApplicationOnly) { $files += (Join-Path $dist $installer) }
foreach ($file in $files) {
    $metadata = (Get-Item -LiteralPath $file).VersionInfo
    if ($metadata.FileVersion -ne $package.version -or $metadata.ProductName -ne $package.build.productName) {
        throw "Produto ou versao divergente em $file"
    }
    if ($SignPath -and $metadata.ProductVersion -ne $package.version) { throw "Versao do produto divergente em $file" }
    $result = Get-AuthenticodeSignature -LiteralPath $file
    if ($result.Status -ne 'Valid' -or !$result.SignerCertificate) {
        throw "Assinatura ausente ou invalida em $file ($($result.Status))"
    }
    if (!$result.TimeStamperCertificate) { throw "Sem carimbo de tempo em $file" }
    if ($publisher -and $publisher -ne $result.SignerCertificate.Thumbprint) {
        throw 'O aplicativo e o instalador usam certificados diferentes.'
    }
    $publisher = $result.SignerCertificate.Thumbprint
    if ($env:UC_PUBLISHER_THUMBPRINT -notmatch '^[A-Fa-f0-9]{40}$' -or $publisher -ne $env:UC_PUBLISHER_THUMBPRINT) {
        throw 'Defina UC_PUBLISHER_THUMBPRINT com a impressao digital confirmada do certificado do editor.'
    }
    Write-Output "$file - $($result.SignerCertificate.Subject)"
}

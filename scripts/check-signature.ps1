# O certificado privado fica no ambiente de assinatura.
param([switch]$PublicBuild)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$package = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json
$dist = Join-Path $root $package.build.directories.output
if ($PublicBuild) { $dist = Join-Path $root 'dist/public' }
$appName = $package.build.productName + '.exe'
$installer = $package.build.win.artifactName.Replace('${version}', $package.version)
$application = Join-Path (Join-Path $dist 'win-unpacked') $appName
$publisher = $null
foreach ($file in @($application, (Join-Path $dist $installer))) {
    $result = Get-AuthenticodeSignature -LiteralPath $file
    if ($result.Status -ne 'Valid' -or !$result.SignerCertificate) {
        throw "Assinatura ausente ou invalida em $file ($($result.Status))"
    }
    if (!$result.TimeStamperCertificate) { throw "Sem carimbo de tempo em $file" }
    if ($publisher -and $publisher -ne $result.SignerCertificate.Thumbprint) {
        throw 'O aplicativo e o instalador usam certificados diferentes.'
    }
    $publisher = $result.SignerCertificate.Thumbprint
    if ($env:UC_PUBLISHER_THUMBPRINT -and $publisher -ne $env:UC_PUBLISHER_THUMBPRINT) {
        throw 'O certificado usado nao corresponde ao editor esperado.'
    }
    Write-Output "$file - $($result.SignerCertificate.Subject)"
}
$version = (Get-Item -LiteralPath $application).VersionInfo.FileVersion
if ($version -ne $package.version) { throw "Versao do aplicativo divergente ($version)" }

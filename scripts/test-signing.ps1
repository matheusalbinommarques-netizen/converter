# Somente ensaio local. Nenhuma chave em arquivo ou certificado nas lojas do Windows.
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1')
$root=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$package=Get-Content -Raw -Encoding UTF8 package.json | ConvertFrom-Json
$folder=Join-Path $root 'dist/assinatura-teste'
$application=Join-Path $folder ('win-unpacked/'+$package.build.productName+'.exe')
$installer=Join-Path $folder ($package.build.win.artifactName.Replace('${version}', $package.version))
$tool=node -e "require('app-builder-lib/out/toolsets/windows').getSignToolPath(undefined,true).then(x=>console.log(x.path))" | Select-Object -Last 1
if($LASTEXITCODE -or !(Test-Path -LiteralPath $tool -PathType Leaf)){throw 'SignTool indisponivel.'}
function Invoke-SigningStep([string]$step){
    node -e "const signing=require('./scripts/signing.cjs'); signing[process.argv[1]](process.argv[2])" $step $folder
    if($LASTEXITCODE){throw "Falha ao executar $step"}
}
function Set-TestSignature([string]$file){
    $meta=(Get-Item -LiteralPath $file).VersionInfo
    if($meta.ProductName -ne $package.build.productName -or $meta.ProductVersion -ne $package.version -or $meta.FileVersion -ne $package.version){ throw "Metadados divergentes em $file" }
    $result=Set-AuthenticodeSignature -LiteralPath $file -Certificate $cert -HashAlgorithm SHA256 -IncludeChain Signer
    if($result.SignerCertificate.Thumbprint -ne $cert.Thumbprint){throw "Assinatura de teste ausente em $file"}
    & $tool timestamp /tr http://timestamp.digicert.com /td SHA256 $file
    if($LASTEXITCODE){throw 'Falha no carimbo RFC 3161.'}
    $signature=Get-AuthenticodeSignature -LiteralPath $file
    if(!$signature.TimeStamperCertificate -or $signature.SignerCertificate.Thumbprint -ne $cert.Thumbprint -or
       $signature.Status -notin @('UnknownError','NotTrusted')){throw "Resultado de teste inesperado em $file"}
    Write-Output "$file - $($signature.Status) - $($signature.TimeStamperCertificate.Subject)"
}
Invoke-SigningStep prepare
$rsa=[System.Security.Cryptography.RSA]::Create(2048)
$req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
  'CN=Universal Converter - TEST ONLY', $rsa,
  [System.Security.Cryptography.HashAlgorithmName]::SHA256,
  [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
$oids=[System.Security.Cryptography.OidCollection]::new()
[void]$oids.Add([System.Security.Cryptography.Oid]::new('1.3.6.1.5.5.7.3.3'))
$req.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509EnhancedKeyUsageExtension]::new($oids,$true))
$req.CertificateExtensions.Add([System.Security.Cryptography.X509Certificates.X509KeyUsageExtension]::new('DigitalSignature',$true))
$now=[DateTimeOffset]::UtcNow
$cert=$req.CreateSelfSigned($now.AddMinutes(-5),$now.AddHours(2))
try {
    Set-TestSignature $application
    Invoke-SigningStep pack
    Set-TestSignature $installer
    Invoke-SigningStep verifyPayload
    Invoke-SigningStep manifest
    $rejected = $false
    try { & (Join-Path $PSScriptRoot 'check-signature.ps1') -TestBuild }
    catch {
        if ($_.Exception.Message -notlike 'Assinatura ausente ou invalida*') { throw }
        $rejected = $true
    }
    if (!$rejected) { throw 'A verificacao de producao aceitou um certificado de teste.' }
    Write-Output 'OK - assinatura de teste sem confianca publica. Nao distribuir.'
} finally {
    $cert.Dispose()
    $rsa.Dispose()
}

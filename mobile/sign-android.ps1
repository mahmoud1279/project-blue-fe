param(
    [Parameter(Mandatory = $true)][string]$Apk,
    [Parameter(Mandatory = $true)][string]$OutputFile
)

$ErrorActionPreference = 'Stop'
$keytool = Join-Path $env:JAVA_HOME 'bin/keytool.exe'
$apksigner = Join-Path $env:ANDROID_HOME 'build-tools/36.0.0/apksigner.bat'
$signing = Join-Path $env:LOCALAPPDATA 'PriorityDesk/android-signing'
$keystore = Join-Path $signing 'priority-desk.p12'
$passwordFile = Join-Path $signing 'priority-desk-password.xml'
$alias = 'priority-desk'

if (!(Test-Path -LiteralPath $keytool) -or !(Test-Path -LiteralPath $apksigner)) {
    throw 'Set JAVA_HOME and ANDROID_HOME with Android SDK Build-Tools 36.0.0 installed.'
}
$Apk = (Resolve-Path -LiteralPath $Apk).Path
$OutputFile = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputFile)
if ($Apk -eq $OutputFile) { throw 'Choose a separate path for the signed APK.' }
if ((Test-Path -LiteralPath $keystore) -ne (Test-Path -LiteralPath $passwordFile)) {
    throw 'The existing Android signing files are incomplete. Restore both files before signing an update.'
}

try {
    if (!(Test-Path -LiteralPath $keystore)) {
        New-Item -ItemType Directory -Path $signing -Force | Out-Null
        $random = [Security.Cryptography.RandomNumberGenerator]::Create()
        try {
            $bytes = New-Object byte[] 32
            $random.GetBytes($bytes)
            $env:PRIORITY_DESK_SIGNING_PASSWORD = [Convert]::ToBase64String($bytes)
        } finally { $random.Dispose() }
        $generate = @(
            '-genkeypair', '-noprompt', '-storetype', 'PKCS12', '-keystore', $keystore, '-alias', $alias,
            '-storepass:env', 'PRIORITY_DESK_SIGNING_PASSWORD', '-keyalg', 'RSA', '-keysize', '3072',
            '-validity', '10000', '-dname', 'CN=Priority Desk,O=Priority Desk'
        )
        & $keytool @generate
        if ($LASTEXITCODE -ne 0) { throw 'Android signing key generation failed.' }
        $secret = ConvertTo-SecureString $env:PRIORITY_DESK_SIGNING_PASSWORD -AsPlainText -Force
        [pscredential]::new($alias, $secret) | Export-Clixml -LiteralPath $passwordFile
    } else {
        $credential = Import-Clixml -LiteralPath $passwordFile
        $env:PRIORITY_DESK_SIGNING_PASSWORD = $credential.GetNetworkCredential().Password
    }
    New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($OutputFile)) -Force | Out-Null
    & $apksigner sign --ks $keystore --ks-key-alias $alias --ks-pass env:PRIORITY_DESK_SIGNING_PASSWORD --v4-signing-enabled false --out $OutputFile $Apk
    if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
    & $apksigner verify --verbose $OutputFile
    if ($LASTEXITCODE -ne 0) { throw 'The signed APK did not pass verification.' }
} finally {
    Remove-Item Env:PRIORITY_DESK_SIGNING_PASSWORD -ErrorAction SilentlyContinue
}

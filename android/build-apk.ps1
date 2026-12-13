param(
    [string] $SdkPath = $env:ANDROID_SDK_ROOT,
    [string] $JdkPath = $env:JAVA_HOME,
    [string] $BuildToolsPath
)

$ErrorActionPreference = 'Stop'
if (-not $SdkPath) { $SdkPath = $env:ANDROID_HOME }
if (-not $SdkPath) { $SdkPath = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
if (-not $BuildToolsPath) { $BuildToolsPath = Join-Path $SdkPath 'build-tools/35.0.0' }
if (-not $JdkPath) {
    $javac = Get-Command javac.exe -ErrorAction SilentlyContinue
    if ($javac) { $JdkPath = Split-Path (Split-Path $javac.Source -Parent) -Parent }
}
if (-not $JdkPath) { throw 'Configura JAVA_HOME o passa -JdkPath con il percorso del JDK.' }

$appSource = Join-Path $PSScriptRoot 'app/src/main'
$webSource = Split-Path $PSScriptRoot -Parent
$androidJar = Join-Path $SdkPath 'platforms/android-35/android.jar'
$javac = Join-Path $JdkPath 'bin/javac.exe'
$keytool = Join-Path $JdkPath 'bin/keytool.exe'
$aapt2 = Join-Path $BuildToolsPath 'aapt2.exe'
$d8 = Join-Path $BuildToolsPath 'd8.bat'
$zipalign = Join-Path $BuildToolsPath 'zipalign.exe'
$apksigner = Join-Path $BuildToolsPath 'apksigner.bat'
foreach ($required in $androidJar, $javac, $keytool, $aapt2, $d8, $zipalign, $apksigner) {
    if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "File richiesto: $required" }
}

function Run-Tool {
    param([string] $Tool, [string[]] $ToolArguments)
    & $Tool @ToolArguments
    if ($LASTEXITCODE -ne 0) { throw "$(Split-Path $Tool -Leaf): errore $LASTEXITCODE" }
}

$buildFolder = Join-Path $PSScriptRoot '.build'
New-Item -ItemType Directory -Force -Path $buildFolder | Out-Null
$work = Join-Path $buildFolder ('apk-' + [Guid]::NewGuid().ToString('N'))
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
New-Item -ItemType Directory -Path $classes, $dex -Force | Out-Null
$oldJavaHome = $env:JAVA_HOME
$env:JAVA_HOME = $JdkPath

try {
    $resources = Join-Path $work 'resources.zip'
    $unsigned = Join-Path $work 'unsigned.apk'
    $aligned = Join-Path $work 'aligned.apk'
    $signed = Join-Path $work 'signed.apk'
    $manifest = Join-Path $appSource 'AndroidManifest.xml'
    $manifestXml = [xml](Get-Content -LiteralPath $manifest -Raw)
    $version = $manifestXml.DocumentElement.GetAttribute('versionName', 'http://schemas.android.com/apk/res/android')
    if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Imposta una versione Android nel formato x.y.z.' }
    $generatedSources = Join-Path $work 'generated'
    Run-Tool $aapt2 @('compile', '--dir', (Join-Path $appSource 'res'), '-o', $resources)
    Run-Tool $aapt2 @('link', '-o', $unsigned, '--manifest', $manifest, '-I', $androidJar, '--java', $generatedSources, $resources)

    $sources = @(Get-ChildItem -LiteralPath (Join-Path $appSource 'java'), $generatedSources -Recurse -Filter '*.java' -File | ForEach-Object FullName)
    Run-Tool $javac (@('-encoding', 'UTF-8', '-source', '8', '-target', '8', '-Xlint:-options', '-classpath', $androidJar, '-d', $classes) + $sources)
    $bytecode = @(Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class' -File | ForEach-Object FullName)
    Run-Tool $d8 (@('--lib', $androidJar, '--min-api', '26', '--output', $dex) + $bytecode)
    # Write explicit ZIP entry names. Windows AAPT2 can preserve backslashes in
    # nested -A paths, which Android's AssetManager cannot open.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::Open($unsigned, [IO.Compression.ZipArchiveMode]::Update)
    try {
        $webFiles = @(Get-ChildItem -LiteralPath $webSource -File | Where-Object Extension -In '.html', '.css', '.js')
        $webFiles += @(Get-ChildItem -LiteralPath (Join-Path $webSource 'assets') -Recurse -File)
        $compression = [IO.Compression.CompressionLevel]::Optimal
        foreach ($file in $webFiles) {
            $relative = $file.FullName.Substring($webSource.Length + 1).Replace('\', '/')
            $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $archive, $file.FullName, "assets/web/$relative", $compression)
        }
        $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $archive, (Join-Path $dex 'classes.dex'), 'classes.dex', $compression)
        if (-not $archive.GetEntry('assets/web/index.html') -or
                ($archive.Entries | Where-Object { $_.FullName.Contains('\') })) {
            throw 'I percorsi interni del pacchetto Android non sono validi.'
        }
    } finally {
        $archive.Dispose()
    }
    Run-Tool $zipalign @('-f', '4', $unsigned, $aligned)

    $testKey = Join-Path $buildFolder 'demo.keystore'
    if (-not (Test-Path -LiteralPath $testKey)) {
        Run-Tool $keytool @('-genkeypair', '-keystore', $testKey, '-storetype', 'PKCS12',
            '-storepass', 'android', '-keypass', 'android', '-alias', 'turbedemo',
            '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
            '-dname', 'CN=Turbe Card Demo, O=Demo, C=IT')
    }
    Run-Tool $apksigner @('sign', '--ks', $testKey, '--ks-key-alias', 'turbedemo',
        '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--out', $signed, $aligned)
    Run-Tool $apksigner @('verify', '--verbose', $signed)
    $apk = Join-Path $PSScriptRoot "TurbeCard-demo-$version.apk"
    Copy-Item -LiteralPath $signed -Destination $apk -Force
    Write-Output "APK: $apk"
} finally {
    $env:JAVA_HOME = $oldJavaHome
    $buildFull = (Resolve-Path -LiteralPath $buildFolder).ProviderPath
    $workFull = (Resolve-Path -LiteralPath $work).ProviderPath
    if ([IO.Path]::GetDirectoryName($workFull) -eq $buildFull -and
        [IO.Path]::GetFileName($workFull) -match '^apk-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $workFull -Recurse -Force
    }
}

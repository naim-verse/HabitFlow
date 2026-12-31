# Chhondo (ছন্দ) — Zero-Gradle Android APK Builder
# Uses JDK 24 + Android SDK Build-Tools 36.1.0 + Platform android-36
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppRoot   = Split-Path -Parent $ScriptDir
$OutApk    = Join-Path $AppRoot 'Chhondo.apk'

$JdkHome    = 'C:\Program Files\Java\jdk-24'
$SdkRoot    = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$BuildTools = Join-Path $SdkRoot 'build-tools\36.1.0'
$AndroidJar = Join-Path $SdkRoot 'platforms\android-36\android.jar'

$env:JAVA_HOME = $JdkHome
$env:PATH = "$JdkHome\bin;$env:PATH"

$Aapt2     = Join-Path $BuildTools 'aapt2.exe'
$D8        = Join-Path $BuildTools 'd8.bat'
$Zipalign  = Join-Path $BuildTools 'zipalign.exe'
$Apksigner = Join-Path $BuildTools 'apksigner.bat'
$Javac     = Join-Path $JdkHome 'bin\javac.exe'
$Keytool   = Join-Path $JdkHome 'bin\keytool.exe'

$BuildDir  = Join-Path $ScriptDir 'build'
$AssetsWww = Join-Path $ScriptDir 'assets\www'
$Keystore  = Join-Path $ScriptDir 'chhondo-debug.keystore'

Write-Host '==> 1. Preparing build directories & syncing web assets...'
if (Test-Path $BuildDir) { Remove-Item -Recurse -Force $BuildDir }
if (Test-Path $AssetsWww) { Remove-Item -Recurse -Force $AssetsWww }
New-Item -ItemType Directory -Force -Path "$BuildDir\gen", "$BuildDir\classes", "$BuildDir\dex", $AssetsWww | Out-Null

Copy-Item -Path (Join-Path $AppRoot 'index.html') -Destination $AssetsWww
Copy-Item -Path (Join-Path $AppRoot 'assets') -Destination $AssetsWww -Recurse
Copy-Item -Path (Join-Path $AppRoot 'css') -Destination $AssetsWww -Recurse
Copy-Item -Path (Join-Path $AppRoot 'js') -Destination $AssetsWww -Recurse

Write-Host '==> 2. Compiling Android resources with aapt2...'
& $Aapt2 compile --dir (Join-Path $ScriptDir 'res') -o "$BuildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw 'aapt2 compile failed' }

Write-Host '==> 3. Linking resources & generating R.java...'
& $Aapt2 link `
    -o "$BuildDir\unsigned-unaligned.apk" `
    -I $AndroidJar `
    --manifest (Join-Path $ScriptDir 'AndroidManifest.xml') `
    -A (Join-Path $ScriptDir 'assets') `
    --java "$BuildDir\gen" `
    --min-sdk-version 24 `
    --target-sdk-version 35 `
    "$BuildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link failed' }

Write-Host '==> 4. Compiling Java sources...'
$JavaFiles = Get-ChildItem -Path (Join-Path $ScriptDir 'src'), "$BuildDir\gen" -Filter '*.java' -Recurse | ForEach-Object { $_.FullName }
& $Javac -source 11 -target 11 -encoding UTF-8 -classpath $AndroidJar -d "$BuildDir\classes" @JavaFiles
if ($LASTEXITCODE -ne 0) { throw 'javac failed' }

Write-Host '==> 5. Converting bytecode to DEX with d8...'
$ClassFiles = Get-ChildItem -Path "$BuildDir\classes" -Filter '*.class' -Recurse | ForEach-Object { $_.FullName }
& $D8 --lib $AndroidJar --min-api 24 --output "$BuildDir\dex" @ClassFiles
if ($LASTEXITCODE -ne 0) { throw 'd8 failed' }

Write-Host '==> 6. Packaging classes.dex into APK...'
$ApkPath = "$BuildDir\unsigned-unaligned.apk"
$DexPath = "$BuildDir\dex\classes.dex"
python -c "import zipfile; z=zipfile.ZipFile(r'$ApkPath','a',compression=zipfile.ZIP_DEFLATED); z.write(r'$DexPath','classes.dex'); z.close()"
if ($LASTEXITCODE -ne 0) { throw 'Packaging classes.dex failed' }

Write-Host '==> 7. Running zipalign...'
& $Zipalign -f -p 4 "$BuildDir\unsigned-unaligned.apk" "$BuildDir\unsigned-aligned.apk"
if ($LASTEXITCODE -ne 0) { throw 'zipalign failed' }

if (-not (Test-Path $Keystore)) {
    Write-Host '==> 8. Generating debug keystore...'
    & $Keytool -genkeypair `
        -keystore $Keystore `
        -storepass 'chhondo2026' `
        -keypass 'chhondo2026' `
        -alias 'chhondo' `
        -keyalg RSA `
        -keysize 2048 `
        -validity 10000 `
        -dname 'CN=Chhondo, OU=Mobile, O=Chhondo, L=Dhaka, ST=Dhaka, C=BD'
    if ($LASTEXITCODE -ne 0) { throw 'keytool failed' }
}

Write-Host '==> 9. Signing APK with apksigner...'
& $Apksigner sign `
    --ks $Keystore `
    --ks-pass 'pass:chhondo2026' `
    --key-pass 'pass:chhondo2026' `
    --ks-key-alias 'chhondo' `
    --out $OutApk `
    "$BuildDir\unsigned-aligned.apk"
if ($LASTEXITCODE -ne 0) { throw 'apksigner sign failed' }

Write-Host "==> DONE! Built signed APK: $OutApk"
Get-Item $OutApk | Select-Object FullName, Length

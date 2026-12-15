<#
.SYNOPSIS
    Installeert Android Studio en de Android SDK volledig in gebruikersruimte (zonder adminrechten).

.DESCRIPTION
    - Downloadt de officiele ZIP-versie (no-installer) van Android Studio en pakt die uit.
    - Installeert de Android SDK (command-line tools, platform-tools, platform, build-tools).
    - Zet ANDROID_HOME en PATH alleen op gebruikersniveau (HKCU).
    - Maakt snelkoppelingen in het Startmenu en op het bureaublad van de gebruiker.
    - Controleert de installatie en toont een samenvatting.
    Het script is idempotent: opnieuw uitvoeren slaat bestaande onderdelen over of werkt ze bij.

    Let op: dit bestand bevat bewust alleen ASCII-tekens (dus "geinstalleerd" zonder trema),
    zodat Windows PowerShell 5.1 het ook zonder BOM correct leest.

.PARAMETER Force
    Installeer Android Studio opnieuw, ook als dezelfde versie al aanwezig is.

.PARAMETER Uninstall
    Verwijder Android Studio, de SDK, de snelkoppelingen en de omgevingsvariabelen weer.

.PARAMETER IncludeUserData
    Alleen samen met -Uninstall: verwijder ook instellingen/caches van Android Studio en %USERPROFILE%\.android.

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\Install-AndroidStudio.ps1

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\Install-AndroidStudio.ps1 -Uninstall -IncludeUserData
#>
[CmdletBinding()]
param(
    [switch]$Force,
    [switch]$Uninstall,
    [switch]$IncludeUserData
)

#region ===================== CONFIGURATIE (hier bijwerken) =====================

# Android Studio ZIP (no-installer). Nieuwe versie? Kopieer URL + SHA-256 van https://developer.android.com/studio
$StudioVersion     = '2026.2.3.6'                     # wordt gebruikt om een bestaande installatie te herkennen
$StudioDisplayName = 'Android Studio Rabbit 3 | 2026.2.3'
$StudioZipUrl      = 'https://redirector.gvt1.com/edgedl/android/studio/ide-zips/2026.2.3.6/android-studio-rabbit3-windows.zip'
$StudioZipSha256   = 'de4bfcd4966ea803d5b1d1b9872c3aba76fe36bdeb2534a30785ec587df25bc4'   # leeg laten = niet controleren

# Android SDK command-line tools (sdkmanager)
$CmdlineToolsUrl    = 'https://dl.google.com/android/repository/commandlinetools-win_latest.zip'
$CmdlineToolsSha256 = ''                              # Google publiceert geen hash voor de _latest-link

# SDK-pakketten. 'auto' = nieuwste stabiele versie opzoeken via sdkmanager.
# Of vul een vaste versie in, bijvoorbeeld '37.2' (platform) en '37.0.0' (build-tools).
$AndroidPlatform    = 'auto'
$BuildTools         = 'auto'
$FallbackPlatform   = '37.2'                          # gebruikt als 'auto' niet lukt
$FallbackBuildTools = '37.0.0'
$InstallEmulator    = $false                          # emulator heeft zonder adminrechten meestal geen hardwareversnelling

# Locaties (allemaal in het gebruikersprofiel)
$InstallDir   = Join-Path $env:LOCALAPPDATA 'Programs\AndroidStudio'
$SdkDir       = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$DownloadDir  = Join-Path $env:TEMP 'AndroidStudioInstall'
$ShortcutName = 'Android Studio'
$MinFreeGB    = 10                                    # benodigde vrije schijfruimte (download + uitpakken + SDK)

#endregion ======================================================================

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

$script:StepNo       = 0
$script:TotalSteps   = 8
$script:Results      = [ordered]@{}
$script:Notes        = New-Object System.Collections.Generic.List[string]
$script:SdkManager   = Join-Path $SdkDir 'cmdline-tools\latest\bin\sdkmanager.bat'
$script:SdkProxyArgs = @()
$StudioExe           = Join-Path $InstallDir 'bin\studio64.exe'
$MarkerFile          = Join-Path $InstallDir '.install-version'
$UserPathEntries     = @(
    (Join-Path $SdkDir 'platform-tools'),
    (Join-Path $SdkDir 'cmdline-tools\latest\bin')
)
if ($InstallEmulator) { $UserPathEntries += (Join-Path $SdkDir 'emulator') }

#region ---------- Uitvoer-hulpfuncties ----------

function Write-StepHeader([string]$Text) {
    $script:StepNo++
    Write-Host ''
    Write-Host ('[{0}/{1}] {2}' -f $script:StepNo, $script:TotalSteps, $Text) -ForegroundColor Cyan
}
function Write-Info([string]$Text) { Write-Host "      $Text" }
function Write-Ok([string]$Text)   { Write-Host "      [OK] $Text" -ForegroundColor Green }
function Write-Note([string]$Text) {
    Write-Host "      [LET OP] $Text" -ForegroundColor Yellow
    $script:Notes.Add($Text)
}

# Voert een stap uit met foutafhandeling. Geeft $true terug bij succes.
function Invoke-Step {
    param([string]$Name, [scriptblock]$Action)
    Write-StepHeader $Name
    try {
        $result = & $Action | Select-Object -Last 1
        if (-not $result) { $result = 'OK' }
        $script:Results[$Name] = [string]$result
        return $true
    }
    catch {
        $msg = $_.Exception.Message
        Write-Host "      [FOUT] $msg" -ForegroundColor Red
        $script:Results[$Name] = "MISLUKT: $msg"
        return $false
    }
}

function Skip-Step([string]$Name, [string]$Reason) {
    Write-StepHeader $Name
    Write-Note "Overgeslagen: $Reason"
    $script:Results[$Name] = "OVERGESLAGEN: $Reason"
}

#endregion

#region ---------- Algemene hulpfuncties ----------

# Start een extern programma. Stderr mag hier geen PowerShell-exceptie veroorzaken (bekend gedrag in PS 5.1).
function Invoke-Native {
    param(
        [string]$FilePath,
        [string[]]$ArgumentList = @(),
        [string[]]$InputLines,
        [switch]$Quiet
    )
    $ErrorActionPreference = 'Continue'   # geldt alleen binnen deze functie
    $collected = New-Object System.Collections.Generic.List[string]
    $handler = {
        $line = "$_"
        $collected.Add($line)
        if (-not $Quiet -and $line.Trim()) { Write-Host "      $line" }
    }
    if ($InputLines) { $InputLines | & $FilePath @ArgumentList 2>&1 | ForEach-Object $handler }
    else             { & $FilePath @ArgumentList 2>&1 | ForEach-Object $handler }
    [pscustomobject]@{ ExitCode = $LASTEXITCODE; Output = $collected.ToArray() }
}

function Initialize-Network {
    # TLS 1.2 is in Windows PowerShell 5.1 niet altijd standaard actief
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

    # Systeemproxy (Internetopties / PAC-script) gebruiken, met de Windows-aanmelding van de gebruiker
    $proxy = [System.Net.WebRequest]::GetSystemWebProxy()
    $proxy.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials
    [System.Net.WebRequest]::DefaultWebProxy = $proxy

    $probe = [Uri]'https://dl.google.com/'
    if (-not $proxy.IsBypassed($probe)) {
        $p = $proxy.GetProxy($probe)
        if ($p -and $p.Host -ne $probe.Host) { return $p }
    }
    return $null
}

function Invoke-Download {
    param([string]$Url, [string]$Destination, [string]$Sha256)

    $name = Split-Path $Url -Leaf
    if ((Test-Path $Destination) -and $Sha256) {
        if ((Get-FileHash $Destination -Algorithm SHA256).Hash -eq $Sha256) {
            Write-Ok "$name is eerder gedownload en geldig; wordt hergebruikt."
            return
        }
    }

    Write-Info "Downloaden: $Url"
    $tmp = "$Destination.part"
    try {
        $request = [System.Net.HttpWebRequest]::Create($Url)
        $request.Proxy            = [System.Net.WebRequest]::DefaultWebProxy
        $request.UserAgent        = 'Install-AndroidStudio.ps1'
        $request.Timeout          = 60000
        $request.ReadWriteTimeout = 300000
        $response = $request.GetResponse()
    }
    catch {
        throw "Download van $name is mislukt: $($_.Exception.Message). Controleer je internetverbinding/proxy, of dat de URL bovenin het script nog klopt."
    }

    try {
        $total  = $response.ContentLength
        $input_ = $response.GetResponseStream()
        $output = [System.IO.File]::Create($tmp)
        try {
            $buffer  = New-Object byte[] (1MB)
            $done    = 0L
            $lastPct = -1
            $sw      = [Diagnostics.Stopwatch]::StartNew()
            while (($read = $input_.Read($buffer, 0, $buffer.Length)) -gt 0) {
                $output.Write($buffer, 0, $read)
                $done += $read
                if ($total -gt 0) {
                    $pct = [int](($done * 100) / $total)
                    if ($pct -ne $lastPct) {
                        $speed = ($done / 1MB) / [Math]::Max($sw.Elapsed.TotalSeconds, 0.1)
                        Write-Progress -Activity "Downloaden: $name" -PercentComplete $pct `
                            -Status ('{0:N0} van {1:N0} MB ({2:N1} MB/s)' -f ($done / 1MB), ($total / 1MB), $speed)
                        $lastPct = $pct
                    }
                }
            }
        }
        finally { $output.Dispose(); $input_.Dispose() }
    }
    catch {
        Remove-Item $tmp -Force -ErrorAction SilentlyContinue
        throw "Download van $name is onderbroken: $($_.Exception.Message)"
    }
    finally {
        $response.Close()
        Write-Progress -Activity "Downloaden: $name" -Completed
    }

    if ($Sha256) {
        $hash = (Get-FileHash $tmp -Algorithm SHA256).Hash
        if ($hash -ne $Sha256) {
            Remove-Item $tmp -Force
            throw "De controlesom van $name klopt niet (verwacht $Sha256, gekregen $hash). Het bestand is verwijderd; probeer het opnieuw of werk de URL/hash bovenin het script bij."
        }
        Write-Ok 'SHA-256-controlesom klopt.'
    }
    else {
        Write-Note "Geen SHA-256 opgegeven voor $name; controlesom niet gecontroleerd."
    }
    Move-Item $tmp $Destination -Force
}

function Expand-ZipFast([string]$ZipPath, [string]$Destination) {
    # Veel sneller dan Expand-Archive in PS 5.1
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    if (Test-Path $Destination) { Remove-Item $Destination -Recurse -Force }
    try { [System.IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $Destination) }
    catch {
        Remove-Item $Destination -Recurse -Force -ErrorAction SilentlyContinue
        throw "Uitpakken van $(Split-Path $ZipPath -Leaf) is mislukt: $($_.Exception.Message). Mogelijk is de download beschadigd: verwijder $ZipPath en probeer opnieuw."
    }
}

function Get-ProcessesInFolder([string[]]$Folders) {
    Get-Process -ErrorAction SilentlyContinue | Where-Object {
        $path = $null
        try { $path = $_.Path } catch { }
        if (-not $path) { return $false }
        foreach ($f in $Folders) {
            if ($path.StartsWith($f.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { return $true }
        }
        return $false
    }
}

function Stop-AdbServer {
    $adb = Join-Path $SdkDir 'platform-tools\adb.exe'
    if (Test-Path $adb) { Invoke-Native -FilePath $adb -ArgumentList @('kill-server') -Quiet | Out-Null }
}

# PATH van de gebruiker direct in HKCU\Environment lezen/schrijven, zodat %VARIABELEN% (REG_EXPAND_SZ)
# in je bestaande PATH behouden blijven. Dit is gebruikersniveau en vraagt geen adminrechten.
function Get-UserPathParts {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment')
    try {
        if (-not $key) { return @() }
        $raw = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        return @($raw -split ';' | Where-Object { $_.Trim() -ne '' })
    }
    finally { if ($key) { $key.Close() } }
}

function Set-UserPathParts([string[]]$Parts) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
    try { $key.SetValue('Path', ($Parts -join ';'), [Microsoft.Win32.RegistryValueKind]::ExpandString) }
    finally { $key.Close() }
}

function Test-SamePath([string]$A, [string]$B) {
    [Environment]::ExpandEnvironmentVariables($A).Trim().TrimEnd('\') -ieq [Environment]::ExpandEnvironmentVariables($B).Trim().TrimEnd('\')
}

function Get-HighestVersion([string[]]$Values) {
    $Values | Select-Object -Unique | Sort-Object -Descending {
        $v = $_; if ($v -notmatch '\.') { $v += '.0' }; [version]$v
    } | Select-Object -First 1
}

#endregion

#region ---------- Installatiestappen ----------

function Test-Prerequisites {
    if (-not [Environment]::Is64BitOperatingSystem) { throw 'Android Studio vereist een 64-bit versie van Windows.' }
    Write-Ok ("Windows {0}, PowerShell {1}" -f [Environment]::OSVersion.Version, $PSVersionTable.PSVersion)

    $root  = [System.IO.Path]::GetPathRoot($env:LOCALAPPDATA)
    $drive = New-Object System.IO.DriveInfo($root)
    $freeGB = [Math]::Round($drive.AvailableFreeSpace / 1GB, 1)
    if ($freeGB -lt $MinFreeGB) {
        throw "Te weinig schijfruimte op $root : $freeGB GB vrij, minimaal $MinFreeGB GB nodig."
    }
    Write-Ok "Vrije schijfruimte op ${root}: $freeGB GB"

    foreach ($d in @($DownloadDir, (Split-Path $InstallDir -Parent), $SdkDir)) {
        New-Item -ItemType Directory -Path $d -Force | Out-Null
    }
    # Schrijftest in de gebruikersmappen
    $probe = Join-Path (Split-Path $InstallDir -Parent) ('.write-test-' + [guid]::NewGuid().ToString('N'))
    try { Set-Content -Path $probe -Value 'test'; Remove-Item $probe -Force }
    catch { throw "Geen schrijfrechten in $(Split-Path $InstallDir -Parent). Kies een andere installatiemap bovenin het script." }
    Write-Ok 'Schrijfrechten in de installatiemappen zijn in orde.'

    $other = [Environment]::GetEnvironmentVariable('ANDROID_SDK_ROOT', 'User')
    if ($other -and -not (Test-SamePath $other $SdkDir)) {
        Write-Note "ANDROID_SDK_ROOT staat op '$other'. Dat verschilt van ANDROID_HOME ($SdkDir) en kan verwarring geven."
    }
    return 'OK'
}

function Initialize-NetworkStep {
    $proxy = Initialize-Network
    if ($proxy) {
        Write-Ok "Systeemproxy gevonden: $($proxy.Host):$($proxy.Port) (wordt gebruikt voor downloads en sdkmanager)"
        $script:SdkProxyArgs = @('--proxy=http', "--proxy_host=$($proxy.Host)", "--proxy_port=$($proxy.Port)")
        return "proxy $($proxy.Host):$($proxy.Port)"
    }
    Write-Ok 'Geen proxy ingesteld; directe verbinding.'
    return 'directe verbinding'
}

function Install-Studio {
    $current = $null
    if (Test-Path $MarkerFile) { $current = (Get-Content $MarkerFile -Raw).Trim() }

    if ((Test-Path $StudioExe) -and $current -eq $StudioVersion -and -not $Force) {
        Write-Ok "$StudioDisplayName ($StudioVersion) is al geinstalleerd; overslaan."
        return "al actueel ($StudioVersion)"
    }

    $action = 'geinstalleerd'
    if (Test-Path $InstallDir) {
        $busy = @(Get-ProcessesInFolder @($InstallDir))
        if ($busy.Count -gt 0) {
            $names = ($busy | Select-Object -ExpandProperty Name -Unique) -join ', '
            throw "Er draaien nog programma's uit $InstallDir ($names). Sluit Android Studio (en Gradle-daemons) af en start het script opnieuw."
        }
        $from = if ($current) { $current } else { 'onbekend' }
        Write-Info "Bestaande installatie (versie $from) wordt vervangen door $StudioVersion."
        $action = "bijgewerkt van $from"
    }

    $zip = Join-Path $DownloadDir (Split-Path $StudioZipUrl -Leaf)
    Invoke-Download -Url $StudioZipUrl -Destination $zip -Sha256 $StudioZipSha256

    $parent  = Split-Path $InstallDir -Parent
    $staging = Join-Path $parent '_as_new'
    $backup  = Join-Path $parent '_as_old'

    Write-Info 'Uitpakken (dit kan enkele minuten duren)...'
    Expand-ZipFast $zip $staging

    $rootPath = $null
    if (Test-Path (Join-Path $staging 'bin\studio64.exe')) { $rootPath = $staging }
    else {
        $sub = Get-ChildItem $staging -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'bin\studio64.exe') } | Select-Object -First 1
        if ($sub) { $rootPath = $sub.FullName }
    }
    if (-not $rootPath) {
        Remove-Item $staging -Recurse -Force -ErrorAction SilentlyContinue
        throw 'studio64.exe niet gevonden in de ZIP. Klopt de download-URL bovenin het script?'
    }

    # Oude versie opzij zetten, nieuwe op zijn plek, oude pas weggooien als alles gelukt is
    if (Test-Path $backup) { Remove-Item $backup -Recurse -Force }
    try {
        if (Test-Path $InstallDir) { Rename-Item $InstallDir (Split-Path $backup -Leaf) }
        Move-Item $rootPath $InstallDir
    }
    catch {
        if (-not (Test-Path $InstallDir) -and (Test-Path $backup)) { Rename-Item $backup (Split-Path $InstallDir -Leaf) }
        throw "Kon de nieuwe versie niet op zijn plek zetten: $($_.Exception.Message). De oude installatie is teruggezet."
    }
    Set-Content -Path $MarkerFile -Value $StudioVersion -Encoding ASCII
    Remove-Item $staging, $backup -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $zip -Force -ErrorAction SilentlyContinue

    Write-Ok "$StudioDisplayName staat in $InstallDir"
    return "$action ($StudioVersion)"
}

function Install-CmdlineTools {
    if (Test-Path $script:SdkManager) {
        Write-Ok 'SDK command-line tools zijn al aanwezig; overslaan.'
        return 'al aanwezig'
    }
    $zip = Join-Path $DownloadDir (Split-Path $CmdlineToolsUrl -Leaf)
    Invoke-Download -Url $CmdlineToolsUrl -Destination $zip -Sha256 $CmdlineToolsSha256

    $toolsRoot = Join-Path $SdkDir 'cmdline-tools'
    $staging   = Join-Path $toolsRoot '_staging'
    New-Item -ItemType Directory -Path $toolsRoot -Force | Out-Null
    Expand-ZipFast $zip $staging

    $src = Join-Path $staging 'cmdline-tools'
    if (-not (Test-Path (Join-Path $src 'bin\sdkmanager.bat'))) {
        Remove-Item $staging -Recurse -Force -ErrorAction SilentlyContinue
        throw 'sdkmanager.bat niet gevonden in de command-line-tools-ZIP. Klopt de URL bovenin het script?'
    }
    # sdkmanager verwacht de structuur <sdk>\cmdline-tools\latest\bin
    $target = Join-Path $toolsRoot 'latest'
    if (Test-Path $target) { Remove-Item $target -Recurse -Force }
    Move-Item $src $target
    Remove-Item $staging -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $zip -Force -ErrorAction SilentlyContinue

    Write-Ok "Command-line tools staan in $target"
    return 'geinstalleerd'
}

function Set-JavaForSdkManager {
    # sdkmanager heeft Java 17+ nodig; de meegeleverde JetBrains Runtime van Android Studio volstaat.
    $jbr = Join-Path $InstallDir 'jbr'
    if (Test-Path (Join-Path $jbr 'bin\java.exe')) {
        $env:JAVA_HOME = $jbr      # alleen voor deze sessie; wordt niet permanent ingesteld
        return
    }
    if ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
        Write-Note "Meegeleverde Java van Android Studio niet gevonden; JAVA_HOME ($env:JAVA_HOME) wordt gebruikt."
        return
    }
    throw 'Geen Java gevonden voor sdkmanager (de map jbr in de Android Studio-installatie ontbreekt).'
}

function Invoke-SdkManager {
    param([string[]]$Arguments, [switch]$Quiet)
    $allArgs = @("--sdk_root=$SdkDir") + $script:SdkProxyArgs + $Arguments
    $yes = @('y') * 100     # beantwoordt licentievragen automatisch
    $r = Invoke-Native -FilePath $script:SdkManager -ArgumentList $allArgs -InputLines $yes -Quiet:$Quiet
    if ($r.ExitCode -ne 0) {
        $tail = (($r.Output -split "`r") | Where-Object { $_.Trim() } | Select-Object -Last 4) -join ' | '
        throw "sdkmanager is mislukt (exitcode $($r.ExitCode)). Laatste meldingen: $tail"
    }
    return $r
}

function Get-LatestStablePackages {
    # Zonder --channel toont sdkmanager alleen het stabiele kanaal
    $r = Invoke-SdkManager -Arguments @('--list') -Quiet
    $lines = $r.Output -split "`r"
    $platforms = foreach ($l in $lines) { if ($l -match '^\s*platforms;android-(\d+(?:\.\d+)?)\s+\|') { $Matches[1] } }
    $tools     = foreach ($l in $lines) { if ($l -match '^\s*build-tools;(\d+\.\d+\.\d+)\s+\|') { $Matches[1] } }
    [pscustomobject]@{
        Platform   = if ($platforms) { Get-HighestVersion $platforms } else { $null }
        BuildTools = if ($tools)     { Get-HighestVersion $tools }     else { $null }
    }
}

function Install-SdkPackages {
    Set-JavaForSdkManager
    Stop-AdbServer    # draaiende adb blokkeert het bijwerken van platform-tools

    $platform = $AndroidPlatform
    $bt       = $BuildTools
    if ($platform -eq 'auto' -or $bt -eq 'auto') {
        Write-Info 'Nieuwste stabiele versies opzoeken...'
        $latest = $null
        try { $latest = Get-LatestStablePackages }
        catch { Write-Note "Automatisch bepalen van versies mislukt ($($_.Exception.Message)); vaste versies uit het script worden gebruikt." }
        if ($platform -eq 'auto') { $platform = if ($latest -and $latest.Platform)   { $latest.Platform }   else { $FallbackPlatform } }
        if ($bt -eq 'auto')       { $bt       = if ($latest -and $latest.BuildTools) { $latest.BuildTools } else { $FallbackBuildTools } }
    }

    $packages = @('platform-tools', "platforms;android-$platform", "build-tools;$bt")
    if ($InstallEmulator) { $packages += 'emulator' }
    Write-Info ('Pakketten: ' + ($packages -join ', '))

    Write-Info 'Licenties accepteren...'
    Invoke-SdkManager -Arguments @('--licenses') -Quiet | Out-Null
    Write-Ok 'Licenties geaccepteerd.'

    # Pakketlijst via een bestand: voorkomt problemen met ';' in argumenten van .bat-bestanden.
    # Al geinstalleerde pakketten worden overgeslagen; nieuwere revisies worden bijgewerkt.
    $pkgFile = Join-Path $DownloadDir 'sdk-packages.txt'
    Set-Content -Path $pkgFile -Value $packages -Encoding ASCII
    Write-Info 'Pakketten installeren/bijwerken (kan enkele minuten duren)...'
    Invoke-SdkManager -Arguments @("--package_file=$pkgFile") | Out-Null
    Remove-Item $pkgFile -Force -ErrorAction SilentlyContinue

    Write-Ok 'SDK-pakketten zijn geinstalleerd.'
    return ($packages -join ', ')
}

function Set-UserEnvironment {
    # PATH (gebruikersniveau)
    $parts = @(Get-UserPathParts)
    $added = @()
    foreach ($entry in $UserPathEntries) {
        if (-not ($parts | Where-Object { Test-SamePath $_ $entry })) { $parts += $entry; $added += $entry }
    }
    if ($added.Count -gt 0) {
        Set-UserPathParts $parts
        $added | ForEach-Object { Write-Ok "Toegevoegd aan gebruikers-PATH: $_" }
    }
    else { Write-Ok 'Gebruikers-PATH bevat de SDK-mappen al.' }

    # ANDROID_HOME (gebruikersniveau). SetEnvironmentVariable meldt de wijziging ook aan Windows,
    # zodat nieuw geopende programma's/vensters de nieuwe PATH en ANDROID_HOME zien.
    [Environment]::SetEnvironmentVariable('ANDROID_HOME', $SdkDir, 'User')
    Write-Ok "ANDROID_HOME = $SdkDir (gebruikersniveau)"

    # Ook in de huidige sessie, voor de controle verderop
    $env:ANDROID_HOME = $SdkDir
    foreach ($entry in $UserPathEntries) {
        if (-not (($env:Path -split ';') | Where-Object { Test-SamePath $_ $entry })) { $env:Path = "$entry;$env:Path" }
    }
    return "ANDROID_HOME gezet, PATH: $($added.Count) map(pen) toegevoegd"
}

function New-StudioShortcuts {
    if (-not (Test-Path $StudioExe)) { throw "studio64.exe niet gevonden in $InstallDir." }
    $shell = New-Object -ComObject WScript.Shell
    $made = 0
    $locations = @(
        @{ Name = 'Startmenu';  Dir = [Environment]::GetFolderPath('Programs') },
        @{ Name = 'Bureaublad'; Dir = [Environment]::GetFolderPath('Desktop') }
    )
    foreach ($loc in $locations) {
        try {
            $lnkPath = Join-Path $loc.Dir "$ShortcutName.lnk"
            $lnk = $shell.CreateShortcut($lnkPath)
            $lnk.TargetPath       = $StudioExe
            $lnk.WorkingDirectory = Split-Path $StudioExe -Parent
            $lnk.IconLocation     = "$StudioExe,0"
            $lnk.Description      = $StudioDisplayName
            $lnk.Save()
            Write-Ok "$($loc.Name): $lnkPath"
            $made++
        }
        catch { Write-Note "Snelkoppeling in $($loc.Name) kon niet worden gemaakt: $($_.Exception.Message)" }
    }
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($shell)
    if ($made -eq 0) { throw 'Er kon geen enkele snelkoppeling worden gemaakt.' }
    return "$made snelkoppeling(en)"
}

function Test-Installation {
    $ok = $true
    if (Test-Path $StudioExe) { Write-Ok "studio64.exe gevonden: $StudioExe" }
    else { Write-Host "      [FOUT] studio64.exe niet gevonden." -ForegroundColor Red; $ok = $false }

    $adbCmd = Get-Command adb.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $adbCmd) {
        Write-Host '      [FOUT] adb.exe niet gevonden via PATH.' -ForegroundColor Red
        $ok = $false
    }
    else {
        $r = $null
        try { $r = Invoke-Native -FilePath $adbCmd.Path -ArgumentList @('--version') -Quiet } catch { }
        if ($r -and $r.ExitCode -eq 0) {
            Write-Ok ("adb werkt: {0}" -f ($r.Output | Select-Object -First 1))
        }
        else {
            Write-Host '      [FOUT] adb --version gaf een fout. Mogelijk blokkeert bedrijfsbeleid (AppLocker/WDAC) programma''s in je profiel.' -ForegroundColor Red
            $ok = $false
        }
    }
    if (-not $ok) { throw 'De controle vond problemen (zie hierboven).' }
    return 'studio64.exe en adb OK'
}

function Show-Summary {
    Write-Host ''
    Write-Host '==================== SAMENVATTING ====================' -ForegroundColor Cyan
    foreach ($k in $script:Results.Keys) {
        $v = $script:Results[$k]
        $color = if ($v -like 'MISLUKT*') { 'Red' } elseif ($v -like 'OVERGESLAGEN*') { 'Yellow' } else { 'Green' }
        Write-Host ('  {0,-38} {1}' -f $k, $v) -ForegroundColor $color
    }
    Write-Host ''
    Write-Host "  Android Studio : $InstallDir"
    Write-Host "  Android SDK    : $SdkDir"
    if ($script:Notes.Count -gt 0) {
        Write-Host ''
        Write-Host '  Aandachtspunten:' -ForegroundColor Yellow
        $script:Notes | Select-Object -Unique | ForEach-Object { Write-Host "   - $_" -ForegroundColor Yellow }
    }
    Write-Host ''
    $failed = @($script:Results.Values | Where-Object { $_ -like 'MISLUKT*' }).Count
    if ($failed -eq 0) {
        Write-Host '  Klaar. Open een NIEUW terminalvenster zodat PATH/ANDROID_HOME actief zijn,' -ForegroundColor Green
        Write-Host '  en start Android Studio via het Startmenu of het bureaublad.' -ForegroundColor Green
        Write-Host '  Kies in de setupwizard bij "SDK" de bestaande map hierboven.' -ForegroundColor Green
    }
    else {
        Write-Host "  $failed stap(pen) mislukt. Los de melding op en draai het script opnieuw;" -ForegroundColor Red
        Write-Host '  wat al gelukt is, wordt dan overgeslagen.' -ForegroundColor Red
    }
    Write-Host '======================================================' -ForegroundColor Cyan
}

#endregion

#region ---------- Verwijderen ----------

function Invoke-Uninstall {
    Write-Host 'Android Studio en SDK verwijderen (gebruikersinstallatie)...' -ForegroundColor Cyan

    $busy = @(Get-ProcessesInFolder @($InstallDir, $SdkDir))
    if ($busy.Count -gt 0) {
        Write-Info ("Programma's uit de installatie worden afgesloten: " + (($busy | Select-Object -ExpandProperty Name -Unique) -join ', '))
        $busy | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }

    $folders = @($InstallDir, $SdkDir, $DownloadDir,
                 (Join-Path (Split-Path $InstallDir -Parent) '_as_new'),
                 (Join-Path (Split-Path $InstallDir -Parent) '_as_old'))
    if ($IncludeUserData) {
        $folders += @(Get-ChildItem (Join-Path $env:APPDATA 'Google') -Directory -Filter 'AndroidStudio*' -ErrorAction SilentlyContinue | ForEach-Object FullName)
        $folders += @(Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Google') -Directory -Filter 'AndroidStudio*' -ErrorAction SilentlyContinue | ForEach-Object FullName)
        $folders += (Join-Path $env:USERPROFILE '.android')
    }
    foreach ($f in $folders) {
        if (Test-Path $f) {
            try { Remove-Item $f -Recurse -Force; Write-Ok "Verwijderd: $f" }
            catch { Write-Note "Kon $f niet (volledig) verwijderen: $($_.Exception.Message)" }
        }
    }

    foreach ($dir in @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop'))) {
        $lnk = Join-Path $dir "$ShortcutName.lnk"
        if (Test-Path $lnk) { Remove-Item $lnk -Force; Write-Ok "Snelkoppeling verwijderd: $lnk" }
    }

    $allEntries = $UserPathEntries + @((Join-Path $SdkDir 'emulator'))
    $parts = @(Get-UserPathParts)
    $keep  = @($parts | Where-Object { $p = $_; -not ($allEntries | Where-Object { Test-SamePath $p $_ }) })
    if ($keep.Count -ne $parts.Count) { Set-UserPathParts $keep; Write-Ok 'SDK-mappen uit gebruikers-PATH verwijderd.' }

    $home_ = [Environment]::GetEnvironmentVariable('ANDROID_HOME', 'User')
    if ($home_ -and (Test-SamePath $home_ $SdkDir)) {
        [Environment]::SetEnvironmentVariable('ANDROID_HOME', $null, 'User')   # meldt ook de PATH-wijziging aan Windows
        Write-Ok 'ANDROID_HOME verwijderd.'
    }

    Write-Host ''
    Write-Host 'Verwijderen voltooid.' -ForegroundColor Green
    if (-not $IncludeUserData) {
        Write-Info 'Instellingen en caches zijn bewaard. Gebruik -IncludeUserData om die ook te verwijderen.'
    }
    Write-Info 'Gradle-cache (%USERPROFILE%\.gradle) en je projecten zijn niet aangeraakt.'
}

#endregion

#region ---------- Hoofdprogramma ----------

if ($Uninstall) {
    try { Invoke-Uninstall } catch { Write-Host "[FOUT] Verwijderen mislukt: $($_.Exception.Message)" -ForegroundColor Red; exit 1 }
    exit 0
}

Write-Host "Installatie van $StudioDisplayName (gebruikersinstallatie, geen adminrechten)" -ForegroundColor Cyan

$preOk = Invoke-Step 'Voorcontroles' { Test-Prerequisites }
if (-not $preOk) { Show-Summary; exit 1 }

$netOk    = Invoke-Step 'Netwerk/proxy instellen' { Initialize-NetworkStep }
$studioOk = Invoke-Step 'Android Studio installeren' { Install-Studio }
$toolsOk  = Invoke-Step 'SDK command-line tools installeren' { Install-CmdlineTools }

if ($toolsOk -and (Test-Path $script:SdkManager)) {
    $sdkOk = Invoke-Step 'SDK-pakketten installeren' { Install-SdkPackages }
}
else { Skip-Step 'SDK-pakketten installeren' 'sdkmanager is niet beschikbaar (zie vorige stap).' }

$envOk = Invoke-Step 'Omgevingsvariabelen (gebruiker)' { Set-UserEnvironment }

if (Test-Path $StudioExe) { $lnkOk = Invoke-Step 'Snelkoppelingen maken' { New-StudioShortcuts } }
else { Skip-Step 'Snelkoppelingen maken' 'Android Studio is niet geinstalleerd.' }

$testOk = Invoke-Step 'Installatie controleren' { Test-Installation }

Show-Summary
if (@($script:Results.Values | Where-Object { $_ -like 'MISLUKT*' }).Count -gt 0) { exit 1 }
exit 0

#endregion

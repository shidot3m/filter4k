$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$extension = Join-Path $root 'extension'
$output = Join-Path $root '.scratch\browser-filters'
$version = (Get-Content "$extension/manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
if (!(Select-String -Quiet -SimpleMatch "Version = `"$version`"" "$PSScriptRoot\Package.cs")) {
    throw 'Installer version does not match manifest'
}
New-Item -ItemType Directory -Force $output | Out-Null
$zip = Join-Path $output "Filter4K-$version.zip"
$exe = Join-Path $output 'Filter4K-Setup.exe'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$temp = Join-Path $output ([guid]::NewGuid().ToString() + '.zip')
[IO.Compression.ZipFile]::CreateFromDirectory($extension, $temp)
Move-Item -LiteralPath $temp -Destination $zip -Force
$compiler = "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe"
& $compiler /nologo /target:winexe /codepage:65001 /optimize+ /warnaserror+ /reference:System.IO.Compression.dll "/resource:$zip,Filter4K.zip" "/out:$exe" "$PSScriptRoot\Package.cs" "$PSScriptRoot\Setup.cs"
if ($LASTEXITCODE) { throw 'Build failed' }
$check = Start-Process -FilePath $exe -ArgumentList '--check' -WindowStyle Hidden -Wait -PassThru
if ($check.ExitCode) { throw 'Unsigned package was accepted' }
Write-Output $exe

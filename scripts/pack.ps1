param(
  [ValidateSet("update", "full")]
  [string]$Mode = "update"
)

$ErrorActionPreference = "Stop"

# Sync local src/site-data.json <-> public/data/site-data.json (newest wins)
$srcFile = Get-Item "src\site-data.json"
$pubFile = Get-Item "public\data\site-data.json"
if ($pubFile.LastWriteTimeUtc -gt $srcFile.LastWriteTimeUtc) {
  Copy-Item -Force $pubFile.FullName $srcFile.FullName
} elseif ($srcFile.LastWriteTimeUtc -gt $pubFile.LastWriteTimeUtc) {
  Copy-Item -Force $srcFile.FullName $pubFile.FullName
}

Write-Host "Running Vite production build..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$distDir = (Resolve-Path "dist").Path
$zipName = if ($Mode -eq "update") { "printnpaint-update.zip" } else { "printnpaint-full.zip" }
$zipPath = Join-Path (Get-Location).Path $zipName
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }

$allFiles = Get-ChildItem -Path $distDir -Recurse -Force -File

if ($Mode -eq "update") {
  # SAFE CODE-ONLY UPDATE:
  # Excludes live hosting data/, sitemap.xml, llms.txt, and user-uploaded images in assets/ & root
  $files = $allFiles | Where-Object {
    $rel = $_.FullName.Substring($distDir.Length + 1).Replace('\', '/')
    if ($rel -like "data/*") { return $false }
    if ($rel -eq "sitemap.xml" -or $rel -eq "llms.txt") { return $false }
    if ($rel -match '^assets/.*\.(jpg|jpeg|png|webp|avif|gif|svg|ico)$') { return $false }
    if ($rel -match '^(logo\.svg|favicon\.svg|og-image\.jpg)$') { return $false }
    return $true
  }
} else {
  $files = $allFiles
}

$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($distDir.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip,
      $f.FullName,
      $rel,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
} finally {
  $zip.Dispose()
}

$sizeKB = [Math]::Round((Get-Item $zipPath).Length / 1KB, 1)
$sizeDisplay = if ($sizeKB -ge 1024) { "$([Math]::Round($sizeKB / 1024, 2)) MB" } else { "$sizeKB KB" }

Write-Host ""
Write-Host "PACK_OK [$Mode]: $zipName ($sizeDisplay, $($files.Count) files)" -ForegroundColor Green
if ($Mode -eq "update") {
  Write-Host "Safe update: live data/site-data.json, sitemap.xml, llms.txt, and uploaded images are PRESERVED on hosting." -ForegroundColor Yellow
}
foreach ($f in $files) {
  Write-Host "  + $($f.FullName.Substring($distDir.Length + 1).Replace('\', '/'))"
}

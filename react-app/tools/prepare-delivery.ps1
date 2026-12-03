[CmdletBinding()]
param(
  [string]$Zip = 'entregas/ALBEDO-frontend-EP3.zip'
)

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$deliveryRoot = [System.IO.Path]::GetFullPath((Join-Path $root 'entregas')).TrimEnd('\') + '\'
$zipPath = if ([System.IO.Path]::IsPathRooted($Zip)) {
  [System.IO.Path]::GetFullPath($Zip)
} else {
  [System.IO.Path]::GetFullPath((Join-Path (Get-Location).Path $Zip))
}
$zipParent = [System.IO.Path]::GetDirectoryName($zipPath)

if (-not $zipPath.StartsWith($deliveryRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw 'El ZIP debe guardarse dentro de la carpeta entregas del proyecto.'
}
if (Test-Path -LiteralPath $zipPath) {
  throw "El destino ya existe; no se sobrescribió: $zipPath"
}

$excludedDirectories = @('.git', 'node_modules', 'dist', 'dist-ssr', '.karma-tmp', 'test-results', '__pycache__', '.agents', '.codex', '.aws', '.ssh', '.vscode', 'entregas')
$excludedFiles = @('react-app/src/data/demoAdministrator.ts')
$allowedExtensions = @('.md', '.json', '.html', '.css', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.py', '.ps1', '.svg', '.png', '.mp4', '.pdf', '.docx', '.xlsx', '.example')
$textExtensions = @('.md', '.json', '.html', '.css', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.py', '.ps1')
$privateNameParts = @('continuidad', 'credential', 'secret', 'token', 'auth.json', '.env', '.bak')
$secretPattern = '(?i)[A-Z]:[\\/]Users[\\/]|/(?:Users|home)/[A-Za-z0-9_.-]+/|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16}'

$candidateFiles = [System.Collections.Generic.List[System.IO.FileInfo]]::new()
$rootFiles = @((Join-Path $root 'README.md'), (Join-Path $root '.gitignore'))
foreach ($path in $rootFiles) {
  if (Test-Path -LiteralPath $path -PathType Leaf) { $candidateFiles.Add((Get-Item -LiteralPath $path)) }
}
foreach ($folderName in @('react-app', 'Sitio Old', 'docs')) {
  $folder = Join-Path $root $folderName
  if (-not (Test-Path -LiteralPath $folder -PathType Container)) { throw "Falta la carpeta necesaria: $folderName" }
  foreach ($directory in Get-ChildItem -LiteralPath $folder -Directory -Recurse -Force) {
    if (([System.IO.File]::GetAttributes($directory.FullName) -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
      throw "No se distribuyen enlaces o junctions: $($directory.FullName)"
    }
  }
  foreach ($file in Get-ChildItem -LiteralPath $folder -File -Recurse -Force) {
    $relative = $file.FullName.Substring($root.Length).TrimStart('\').Replace('\', '/')
    $segments = $relative.Split('/')
    if (@($segments | Where-Object { $excludedDirectories -contains $_ }).Count -gt 0) { continue }
    if ($excludedFiles -contains $relative) { continue }
    $candidateFiles.Add($file)
  }
}

$files = [System.Collections.Generic.List[object]]::new()
$seen = @{}
foreach ($file in $candidateFiles) {
  $relative = $file.FullName.Substring($root.Length).TrimStart('\').Replace('\', '/')
  if ($seen.ContainsKey($relative)) { continue }
  $seen[$relative] = $true
  $name = $file.Name.ToLowerInvariant()
  $extension = [System.IO.Path]::GetExtension($name)
  if ($name -ne '.gitignore' -and $name -ne '.env.example' -and $allowedExtensions -notcontains $extension) {
    throw "Extensión no autorizada: $relative"
  }
  if ($name -ne '.env.example' -and @($privateNameParts | Where-Object { $name.Contains($_) }).Count -gt 0) {
    throw "Nombre privado o inesperado: $relative"
  }
  if ($file.Length -eq 0) { throw "Archivo vacío: $relative" }
  if (([System.IO.File]::GetAttributes($file.FullName) -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
    throw "No se distribuyen enlaces simbólicos: $relative"
  }
  if ($name -eq '.env.example' -or $textExtensions -contains $extension) {
    $content = [System.IO.File]::ReadAllText($file.FullName, [System.Text.Encoding]::UTF8)
    if ([System.Text.RegularExpressions.Regex]::IsMatch($content, $secretPattern)) {
      throw "Revisión de privacidad requerida: $relative"
    }
  }
  $files.Add([pscustomobject]@{ Path = $file.FullName; Relative = $relative })
}
if ($files.Count -eq 0) { throw 'No hay archivos autorizados para el ZIP.' }

$manifest = [ordered]@{}
foreach ($file in $files) {
  $manifest[$file.Relative] = (Get-FileHash -LiteralPath $file.Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
$manifestBytes = [System.Text.UTF8Encoding]::new($false).GetBytes((ConvertTo-Json -InputObject $manifest -Depth 5) + "`n")
New-Item -ItemType Directory -Path $zipParent -Force | Out-Null
$createdZip = $false
$zipStream = $null
$archive = $null

try {
  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zipStream = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
  $createdZip = $true
  $archive = [System.IO.Compression.ZipArchive]::new($zipStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
  try {
    foreach ($file in $files) {
      $entry = $archive.CreateEntry($file.Relative, [System.IO.Compression.CompressionLevel]::Optimal)
      $input = [System.IO.File]::OpenRead($file.Path)
      $output = $entry.Open()
      try { $input.CopyTo($output) }
      finally { $output.Dispose(); $input.Dispose() }
    }
    $manifestEntry = $archive.CreateEntry('INVENTARIO-SHA256.json', [System.IO.Compression.CompressionLevel]::Optimal)
    $manifestStream = $manifestEntry.Open()
    try { $manifestStream.Write($manifestBytes, 0, $manifestBytes.Length) }
    finally { $manifestStream.Dispose() }
  } finally { $archive.Dispose() }

  $archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
  try {
    if ($archive.Entries.Count -ne ($files.Count + 1)) { throw 'El número de entradas del ZIP no coincide con el inventario.' }
    foreach ($file in $files) {
      $entry = $archive.GetEntry($file.Relative)
      if ($null -eq $entry) { throw "Falta una entrada del ZIP: $($file.Relative)" }
      $stream = $entry.Open()
      $sha = [System.Security.Cryptography.SHA256]::Create()
      try { $actual = [System.BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
      finally { $sha.Dispose(); $stream.Dispose() }
      if ($actual -ne $manifest[$file.Relative]) { throw "Hash distinto al origen: $($file.Relative)" }
    }
    if ($null -eq $archive.GetEntry('INVENTARIO-SHA256.json')) { throw 'Falta el inventario SHA256.' }
  } finally { $archive.Dispose() }
  $zipHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
  [pscustomobject]@{ zip = $zipPath; files = $files.Count; sha256 = $zipHash; integrity = 'OK' } | ConvertTo-Json -Compress
} catch {
  $failure = $_
  if ($null -ne $archive) { try { $archive.Dispose() } catch { } }
  elseif ($null -ne $zipStream) { try { $zipStream.Dispose() } catch { } }
  if ($createdZip -and (Test-Path -LiteralPath $zipPath)) {
    try { Remove-Item -LiteralPath $zipPath -Force } catch { }
  }
  throw $failure
}

# Installs Dot Moon for the T3 Code desktop app on Windows.
#   irm https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.ps1 | iex
# It writes to two places: ~\dot-moon (the interface) and ~\.t3\userdata\themes (the theme).
& {
  $ErrorActionPreference = "Stop"
  $ProgressPreference = "SilentlyContinue" # Windows PowerShell downloads far slower with the bar
  $from = if ($env:DOT_MOON_FROM) { $env:DOT_MOON_FROM } else { "https://github.com/404-nan/t3-dot-moon/releases/latest/download" }
  $dir = Join-Path $HOME "dot-moon"
  $themes = Join-Path $HOME ".t3\userdata\themes"
  if ((Test-Path $dir) -and -not (Test-Path "$dir\t3-version.txt")) {
    throw "$dir is already there and isn't Dot Moon. Move it and run this again."
  }

  $tmp = Join-Path ([IO.Path]::GetTempPath()) "dot-moon-$([guid]::NewGuid())"
  New-Item -ItemType Directory "$tmp\new" | Out-Null
  try {
    Write-Host "`nGetting Dot Moon"
    foreach ($file in "SHA256SUMS", "dot-moon.tgz", "dot-moon.json", "dot-moon.webp") {
      Invoke-WebRequest "$from/$file" -OutFile "$tmp\$file" -UseBasicParsing
    }
    $sums = Get-Content "$tmp\SHA256SUMS"
    foreach ($file in "dot-moon.tgz", "dot-moon.json", "dot-moon.webp") {
      $hash = (Get-FileHash "$tmp\$file" -Algorithm SHA256).Hash.ToLower()
      if ($sums -notcontains "$hash  $file") { throw "$file didn't download correctly. Run this again." }
    }
    # The one that comes with Windows. Git's tar reads C: as the name of another computer.
    & "$env:SystemRoot\System32\tar.exe" -xzf "$tmp\dot-moon.tgz" -C "$tmp\new"
    if ($LASTEXITCODE -ne 0) { throw "Couldn't unpack dot-moon.tgz." }

    # T3 Code reloads when index.html changes, so that goes last. Old files go after it.
    New-Item -ItemType Directory -Force $dir, $themes | Out-Null
    Get-ChildItem "$tmp\new" | Where-Object Name -ne "index.html" | Copy-Item -Destination $dir -Recurse -Force
    Copy-Item "$tmp\new\index.html" $dir -Force
    Get-ChildItem $dir -Recurse -File |
      Where-Object { -not (Test-Path -LiteralPath ("$tmp\new" + $_.FullName.Substring($dir.Length))) } |
      Remove-Item -Force
    Copy-Item "$tmp\dot-moon.json", "$tmp\dot-moon.webp" $themes -Force
  } finally {
    Remove-Item $tmp -Recurse -Force
  }

  # Set-Clipboard can fail over a remote connection. The files are in place by now, so carry on.
  $copied = try { Set-Clipboard $dir -ErrorAction Stop; " (it's on your clipboard)" } catch { "" }
  # In English on purpose: Windows PowerShell can garble Japanese in a script it downloads.
  Write-Host @"

Done. Now, in T3 Code:

  1. Tap Alt, then open View > Use Custom Frontend...
  2. Paste this path$copied
     $dir
  3. Choose Trust and Use (T3 Code asks this for every custom front end)
  4. Open Cockpit, right under the search

To change the language, go to Settings > General > Language.
To update, run the same line again.
To go back, pick T3 Code in Settings > Appearance. Then, with Settings
still open, choose View > Restore Bundled Frontend.
"@
}

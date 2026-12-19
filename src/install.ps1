# Windows PowerShell 5.1 or PowerShell 7. The temporary picker installs only confirmed tools.
& {
    $ErrorActionPreference = 'Stop'
    $base = 'https://github.com/BatchRouter/StartWiz/releases/download/v0.2.13'
    $arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    switch ($arch) {
        'AMD64' { $file = 'startwiz-windows-x64.exe'; $expected = '@windows-x64@' }
        'ARM64' { $file = 'startwiz-windows-arm64.exe'; $expected = '@windows-arm64@' }
        default { throw 'StartWiz supports x64 and ARM64 Windows. See https://batchrouter.github.io/StartWiz/#downloads' }
    }
    if ($expected -notmatch '^[a-f0-9]{64}$') { throw 'Use the published script at https://batchrouter.github.io/StartWiz/install.ps1' }
    $dir = Join-Path ([IO.Path]::GetTempPath()) ('StartWiz-' + [guid]::NewGuid().ToString('N'))
    $exe = Join-Path $dir 'startwiz.exe'
    $null = New-Item -ItemType Directory -Path $dir
    try {
        $ProgressPreference = 'SilentlyContinue'
        Write-Host 'Downloading StartWiz 0.2.13...'
        & curl.exe -q -fsSL --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 120 --retry 2 -o $exe "$base/$file"
        if ($LASTEXITCODE -ne 0) { throw 'Could not download StartWiz. Check your connection and try again.' }
        if ((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ne $expected) {
            throw 'StartWiz checksum mismatch. Nothing was run.'
        }
        & $exe @args
        if ($LASTEXITCODE -ne 0) { throw "StartWiz exited with code $LASTEXITCODE." }
    } finally {
        if (Test-Path -LiteralPath $exe) { Remove-Item -LiteralPath $exe -Force }
        Remove-Item -LiteralPath $dir
    }
} @args

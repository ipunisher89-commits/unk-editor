param()

$ErrorActionPreference = "Stop"

$launcherDir = $PSScriptRoot
$appDir = (Resolve-Path (Join-Path $launcherDir "..\..")).Path
$rootDir = (Resolve-Path (Join-Path $appDir "..")).Path
$source = Join-Path $launcherDir "UNK-Editor-Launcher.cs"
$icon = Join-Path $appDir "site\assets\favicon.ico"
$target = Join-Path $rootDir "START-EDITOR.exe"

if (-not (Test-Path -LiteralPath $icon)) {
  throw "Не найден $icon"
}

$compilerCandidates = @(
  "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
  "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
)
$compiler = $compilerCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $compiler) {
  throw "Не найден компилятор C# (.NET Framework 4.x)."
}

& $compiler /nologo /target:winexe /optimize+ /platform:anycpu /codepage:65001 /r:System.Windows.Forms.dll "/win32icon:$icon" "/out:$target" $source
if ($LASTEXITCODE -ne 0) {
  throw "Компиляция лаунчера завершилась с кодом $LASTEXITCODE"
}

Get-Item -LiteralPath $target | Select-Object FullName, Length, LastWriteTime

# Деплой бэкенда SmartMeet на Hugging Face Spaces (Docker).
# Запуск из любой папки:
#   powershell -ExecutionPolicy Bypass -File C:\Users\Damir\Desktop\SmartMeet\backend\deploy\deploy-hf.ps1
#
# Что делает:
#   1) вход в Hugging Face (если ещё не вошли) — нужен токен с правом Write;
#   2) при первом запуске спрашивает строку подключения Neon и создаёт backend\.env.hf
#      с новым PLATFORM_KEY (файл в .gitignore, ключ на экран не выводится);
#   3) создаёт Space <ник>/smartmeet-api (если его нет), загружает секреты и код.
# Повторный запуск — просто обновляет код и секреты.

param([string]$SpaceName = "smartmeet-api")
# Не "Stop": в PowerShell 5 любой вывод программы в stderr (прогресс hf, предупреждения python)
# тогда становится фатальной ошибкой. Ошибки проверяем по $LASTEXITCODE.
$ErrorActionPreference = "Continue"

$backend = Split-Path -Parent $PSScriptRoot
Set-Location $backend
$hf = Join-Path $backend ".venv\Scripts\hf.exe"
$py = Join-Path $backend ".venv\Scripts\python.exe"
if (-not (Test-Path $hf)) { throw "Не найден $hf — сначала создайте .venv по backend\README.md" }

function Get-HfUser {
    $name = & $py -c "
try:
    from huggingface_hub import whoami
    print(whoami()['name'])
except Exception:
    pass
" 2>$null
    if ($name) { return ([string]$name).Trim() }
    return $null
}

# 1. Вход
$user = Get-HfUser
if (-not $user) {
    Write-Host "Вход в Hugging Face. Вставьте токен (Settings -> Access Tokens, право Write):" -ForegroundColor Cyan
    & $hf auth login --no-add-to-git-credential
    $user = Get-HfUser
    if (-not $user) { throw "Не удалось войти в Hugging Face" }
}
$space = "$user/$SpaceName"
Write-Host "Аккаунт: $user, Space: $space" -ForegroundColor Green

# 2. Секреты
$envFile = Join-Path $backend ".env.hf"
if (-not (Test-Path $envFile)) {
    $db = Read-Host "Вставьте строку подключения Neon (postgresql://...)"
    $db = $db.Trim().Trim('"').Trim("'")
    if ($db -notmatch '^postgres(ql)?(\+psycopg)?://') { throw "Это не похоже на строку Postgres: должна начинаться с postgresql://" }
    $key = & $py -c "import secrets; print(secrets.token_urlsafe(24))"
    $lines = @(
        "DATABASE_URL=$db",
        "PLATFORM_KEY=$($key.Trim())",
        "CORS_ORIGINS=https://dam1r-dev.github.io,http://localhost:3000",
        "WEB_URL=http://localhost:3000"
    )
    [IO.File]::WriteAllLines($envFile, $lines, (New-Object Text.UTF8Encoding($false)))
    Write-Host "Создан $envFile (новый PLATFORM_KEY лежит там)" -ForegroundColor Green
} else {
    Write-Host "Использую существующий $envFile" -ForegroundColor Green
}

# 3. Space, секреты, код
& $hf repos create $space --repo-type space --space-sdk docker --exist-ok
if ($LASTEXITCODE -ne 0) { throw "Не удалось создать Space" }

& $hf spaces secrets add $space --secrets-file $envFile
if ($LASTEXITCODE -ne 0) { throw "Не удалось загрузить секреты" }

& $hf upload $space (Join-Path $PSScriptRoot "hf-space-README.md") README.md --repo-type space --commit-message "Space card"
if ($LASTEXITCODE -ne 0) { throw "Не удалось загрузить README" }

& $hf upload $space . . --repo-type space --commit-message "Deploy SmartMeet API" `
    --exclude ".venv/*" --exclude "tests/*" --exclude ".env*" --exclude "README.md" `
    --exclude "deploy/*" --exclude "**/__pycache__/*" --exclude ".pytest_cache/*" --exclude "pytest.ini"
if ($LASTEXITCODE -ne 0) { throw "Не удалось загрузить код" }

$url = "https://" + ($user.ToLower() -replace '[^a-z0-9]', '-') + "-" + $SpaceName + ".hf.space"
Write-Host ""
Write-Host "Готово. Сборка на Hugging Face займёт 5-10 минут." -ForegroundColor Green
Write-Host "Страница Space:  https://huggingface.co/spaces/$space"
Write-Host "API (после сборки): $url/docs"
Write-Host "Логи:  & '$hf' spaces logs $space"

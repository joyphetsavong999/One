# สำรองฐานข้อมูลร้าน (Supabase Postgres) ลงเครื่อง — รันโดย Task Scheduler ทุกคืน
# เก็บไฟล์ล่าสุด 30 ชุดใน D:\one\backups (รูปแบบ custom ของ pg_dump กู้คืนด้วย pg_restore)
$ErrorActionPreference = "Stop"

$projectDir = "D:\one"
$backupDir = Join-Path $projectDir "backups"
$pgDump = "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe"
$keep = 30

if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir | Out-Null }

# อ่าน DIRECT_URL จาก .env (connection ตรง ใช้กับ pg_dump ได้ ต่างจาก pooler 6543)
$envLine = Get-Content (Join-Path $projectDir ".env") | Where-Object { $_ -match '^DIRECT_URL\s*=' } | Select-Object -First 1
if (-not $envLine) { throw "DIRECT_URL not found in .env" }
$url = ($envLine -replace '^DIRECT_URL\s*=\s*', '').Trim().Trim('"')

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $backupDir "steelshop-$stamp.dump"

& $pgDump --dbname="$url" --format=custom --no-owner --no-privileges --file="$outFile"
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }

# ลบชุดเก่าเกิน $keep
Get-ChildItem $backupDir -Filter "steelshop-*.dump" |
  Sort-Object Name -Descending |
  Select-Object -Skip $keep |
  Remove-Item -Force

$size = [math]::Round((Get-Item $outFile).Length / 1KB, 1)
Write-Output "OK $outFile ($size KB)"

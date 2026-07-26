# สำรองฐานข้อมูลร้าน (Supabase Postgres) ลงเครื่อง — รันโดย Task Scheduler ทุกคืน
# เก็บไฟล์ล่าสุด 30 ชุดใน D:\one\backups (รูปแบบ custom ของ pg_dump กู้คืนด้วย pg_restore)
# ผลทุกครั้ง (สำเร็จ/ล้มเหลว) บันทึกใน backups\backup.log
$ErrorActionPreference = "Stop"

$projectDir = "D:\one"
$backupDir = Join-Path $projectDir "backups"
$logFile = Join-Path $backupDir "backup.log"
$pgDump = "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe"
$keep = 30
$minBytes = 50KB # เล็กกว่านี้ถือว่า dump ล้มเหลว

if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir | Out-Null }

function Write-Log($msg) {
  "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg" | Out-File -FilePath $logFile -Append -Encoding utf8
  Write-Output $msg
}

try {
  # อ่าน DIRECT_URL จาก .env (connection ตรง ใช้กับ pg_dump ได้ ต่างจาก pooler 6543)
  $envLine = Get-Content (Join-Path $projectDir ".env") | Where-Object { $_ -match '^DIRECT_URL\s*=' } | Select-Object -First 1
  if (-not $envLine) { throw "DIRECT_URL not found in .env" }
  $url = ($envLine -replace '^DIRECT_URL\s*=\s*', '').Trim().Trim('"')

  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $outFile = Join-Path $backupDir "steelshop-$stamp.dump"
  $tmpFile = "$outFile.tmp"

  # เขียนลงไฟล์ .tmp ก่อน — ถ้าล้มกลางทางจะไม่มีไฟล์ .dump เปล่าปนใน retention
  & $pgDump --dbname="$url" --format=custom --no-owner --no-privileges --file="$tmpFile"
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }

  $size = (Get-Item $tmpFile).Length
  if ($size -lt $minBytes) { throw "dump too small ($size bytes) - treated as failure" }

  Move-Item $tmpFile $outFile
  Write-Log "OK $outFile ($([math]::Round($size / 1KB, 1)) KB)"

  # ลบชุดเก่าเกิน $keep
  Get-ChildItem $backupDir -Filter "steelshop-*.dump" |
    Sort-Object Name -Descending |
    Select-Object -Skip $keep |
    Remove-Item -Force

  # ── สำเนาออกนอกเครื่อง (USB) อัตโนมัติ ──
  # C: กับ D: อยู่ SSD ลูกเดียวกัน → ต้องก๊อปใส่ USB จึงกันข้อมูลหายถาวรได้จริง
  # เสียบ USB ตัวไหนก็ได้ สคริปต์จะหาเอง; ไม่มี USB ก็ข้าม (ไม่ทำให้ backup หลักล้ม)
  try {
    $usbList = Get-Volume | Where-Object { $_.DriveType -eq 'Removable' -and $_.DriveLetter }
    if (-not $usbList) {
      Write-Log "WARN no USB drive found - offsite copy skipped"
    }
    else {
      foreach ($v in $usbList) {
        $offDir = "$($v.DriveLetter):\SteelShopBackups"
        if (-not (Test-Path $offDir)) { New-Item -ItemType Directory -Path $offDir | Out-Null }
        Copy-Item $outFile -Destination $offDir -Force
        Get-ChildItem $offDir -Filter "steelshop-*.dump" |
          Sort-Object Name -Descending |
          Select-Object -Skip $keep |
          Remove-Item -Force -ErrorAction SilentlyContinue
        Write-Log "OFFSITE copied to $offDir"
      }
    }
  }
  catch {
    Write-Log "WARN offsite copy failed: $($_.Exception.Message)"
  }
}
catch {
  # เก็บกวาดไฟล์ค้าง + บันทึกเหตุล้มเหลวไว้ตรวจย้อนหลัง
  Get-ChildItem $backupDir -Filter "*.tmp" -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
  Write-Log "FAIL $($_.Exception.Message)"
  exit 1
}

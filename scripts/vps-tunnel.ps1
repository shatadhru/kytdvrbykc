# Opens an encrypted SSH tunnel to VPS MongoDB (27018 -> 27017) and Redis (6379 -> 6379)
# Binds strictly to 127.0.0.1 so no ports are exposed publicly.
$sshKey = "C:\Users\Lenovo\.ssh\hostinger_vps"
$vpsHost = "root@31.97.190.84"

Write-Host "Starting encrypted SSH tunnel to VPS (MongoDB -> 127.0.0.1:27018, Redis -> 127.0.0.1:6379)..."
Write-Host "WARNING: Connected to LIVE production database. Avoid destructive writes. Press Ctrl+C to close."

& ssh.exe -i $sshKey `
  -o StrictHostKeyChecking=no `
  -o ServerAliveInterval=30 `
  -o ServerAliveCountMax=3 `
  -o ExitOnForwardFailure=yes `
  -N `
  -L 127.0.0.1:27018:172.16.2.3:27017 `
  -L 127.0.0.1:6379:172.16.2.4:6379 `
  $vpsHost

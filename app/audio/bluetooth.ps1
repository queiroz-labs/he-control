# Teclado via Bluetooth: está conectado? Qual a bateria? (só leitura no Windows; nada é enviado ao teclado)
# Uso: bluetooth.ps1 <VID hex 4> <PID hex 4>   →  JSON {"presente":bool,"nome":str,"bateria":int|null}
param([Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f]{4}$')][string]$Vid,
      [Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f]{4}$')][string]$Prod)
$ErrorActionPreference = 'SilentlyContinue'
# As coleções HID do serviço 1812 (HID over GATT) só existem enquanto o teclado está ligado ao PC.
$hid = Get-PnpDevice -PresentOnly -InstanceId "HID\{00001812-0000-1000-8000-00805F9B34FB}_DEV_VID&02$($Vid)_PID&$($Prod)*" | Select-Object -First 1
if (-not $hid) { '{"presente":false}'; exit }
$mac = [regex]::Match($hid.InstanceId, "PID&$($Prod)_REV&[0-9A-Fa-f]{4}_([0-9A-Fa-f]{12})").Groups[1].Value
$pai = if ($mac) { Get-PnpDevice -PresentOnly -InstanceId "BTHLE\DEV_$mac*" | Select-Object -First 1 }
$bat = if ($pai) { (Get-PnpDeviceProperty -InstanceId $pai.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2').Data }
[ordered]@{ presente = $true; nome = "$($pai.FriendlyName)"; bateria = $(if ($null -ne $bat) { [int]$bat } else { $null }) } | ConvertTo-Json -Compress

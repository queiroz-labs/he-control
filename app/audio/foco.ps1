# Informa o programa em primeiro plano (para a troca automática de modo). Só leitura no Windows.
# Fica rodando e escreve uma linha (nome do .exe) cada vez que o programa em foco muda.
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -Namespace HE -Name Foco -MemberDefinition @'
[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint pid);
'@
$anterior = ''
while ($true) {
  $pid2 = 0
  [void][HE.Foco]::GetWindowThreadProcessId([HE.Foco]::GetForegroundWindow(), [ref]$pid2)
  $nome = if ($pid2) { (Get-Process -Id $pid2).ProcessName } else { '' }
  if ($nome -and $nome -ne $anterior) { [Console]::Out.WriteLine("$nome.exe"); [Console]::Out.Flush(); $anterior = $nome }
  Start-Sleep -Milliseconds 1000
}

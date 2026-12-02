# Controle de volume/mudo dos dispositivos de áudio do Windows (Core Audio, sem instalar nada).
# Uso:
#   audio.ps1 listar
#   audio.ps1 definir <id> <volume 0-100|nada> <mudo 0|1|nada>
param([string]$acao = 'listar', [string]$id = '', [string]$volume = 'nada', [string]$mudo = 'nada')
$ErrorActionPreference = 'Stop'

Add-Type -Language CSharp -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;

namespace HeControlAudio {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom {}

  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
  }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceCollection { int GetCount(out int count); int Item(int index, out IMMDevice device); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    int OpenPropertyStore(int access, out IPropertyStore store);
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    int GetState(out int state);
  }
  [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropertyStore {
    int GetCount(out int count); int GetAt(int prop, out PropertyKey key);
    int GetValue(ref PropertyKey key, out PropVariant value);
  }
  [StructLayout(LayoutKind.Sequential)] struct PropertyKey { public Guid fmtid; public int pid; }
  [StructLayout(LayoutKind.Explicit)] struct PropVariant { [FieldOffset(0)] public short vt; [FieldOffset(8)] public IntPtr p; }
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr p); int UnregisterControlChangeNotify(IntPtr p);
    int GetChannelCount(out int n);
    int SetMasterVolumeLevel(float db, ref Guid ctx); int SetMasterVolumeLevelScalar(float v, ref Guid ctx);
    int GetMasterVolumeLevel(out float db); int GetMasterVolumeLevelScalar(out float v);
    int SetChannelVolumeLevel(int c, float db, ref Guid ctx); int SetChannelVolumeLevelScalar(int c, float v, ref Guid ctx);
    int GetChannelVolumeLevel(int c, out float db); int GetChannelVolumeLevelScalar(int c, out float v);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx); int GetMute(out bool mute);
  }

  public class Dispositivo { public string Id; public string Nome; public string Tipo; public int Volume; public bool Mudo; public bool Padrao; }

  public static class Audio {
    static IMMDeviceEnumerator En() { return (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom()); }
    static IAudioEndpointVolume Vol(IMMDevice d) {
      Guid iid = typeof(IAudioEndpointVolume).GUID; object o; Marshal.ThrowExceptionForHR(d.Activate(ref iid, 23, IntPtr.Zero, out o));
      return (IAudioEndpointVolume)o;
    }
    static string Nome(IMMDevice d) {
      IPropertyStore ps; d.OpenPropertyStore(0, out ps);
      PropertyKey k = new PropertyKey { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
      PropVariant v; ps.GetValue(ref k, out v);
      return v.vt == 31 ? Marshal.PtrToStringUni(v.p) : "?";
    }
    public static List<Dispositivo> Listar() {
      var r = new List<Dispositivo>(); var en = En();
      for (int fluxo = 0; fluxo <= 1; fluxo++) {
        IMMDevice padrao = null; string idPadrao = null;
        if (en.GetDefaultAudioEndpoint(fluxo, 1, out padrao) == 0) padrao.GetId(out idPadrao);
        IMMDeviceCollection col; Marshal.ThrowExceptionForHR(en.EnumAudioEndpoints(fluxo, 1, out col));
        int n; col.GetCount(out n);
        for (int i = 0; i < n; i++) {
          IMMDevice d; col.Item(i, out d); string id; d.GetId(out id);
          var v = Vol(d); float s; v.GetMasterVolumeLevelScalar(out s); bool m; v.GetMute(out m);
          r.Add(new Dispositivo { Id = id, Nome = Nome(d), Tipo = fluxo == 0 ? "saida" : "entrada", Volume = (int)Math.Round(s * 100), Mudo = m, Padrao = id == idPadrao });
        }
      }
      return r;
    }
    public static void Definir(string id, int volume, int mudo) {
      IMMDevice d; Marshal.ThrowExceptionForHR(En().GetDevice(id, out d));
      var v = Vol(d); Guid g = Guid.Empty;
      if (volume >= 0) v.SetMasterVolumeLevelScalar(Math.Min(100, volume) / 100f, ref g);
      if (mudo >= 0) v.SetMute(mudo == 1, ref g);
    }
    /// Inverte o mudo lendo o estado do próprio Windows (não o que o app achava) e devolve o novo estado.
    public static bool Alternar(string id) {
      IMMDevice d; Marshal.ThrowExceptionForHR(En().GetDevice(id, out d));
      var v = Vol(d); Guid g = Guid.Empty; bool m; v.GetMute(out m);
      v.SetMute(!m, ref g); return !m;
    }
  }
}
'@

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
switch ($acao) {
  'listar'  { [HeControlAudio.Audio]::Listar() | ConvertTo-Json -Compress }
  'definir' {
    $v = if ($volume -eq 'nada') { -1 } else { [int]$volume }
    $m = if ($mudo -eq 'nada') { -1 } else { [int]$mudo }
    [HeControlAudio.Audio]::Definir($id, $v, $m); 'ok'
  }
  'alternar' { if ([HeControlAudio.Audio]::Alternar($id)) { 'mudo' } else { 'ativo' } }
  default { throw "ação desconhecida: $acao" }
}

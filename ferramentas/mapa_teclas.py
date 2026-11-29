"""Gera mapa-teclas.json (índice físico da tecla -> código padrão) a partir da leitura inicial."""
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from decodificar import mensagens

HID = {**{0x04 + i: chr(ord('A') + i) for i in range(26)},
       **{0x1e + i: str((i + 1) % 10) for i in range(10)},
       0x28: 'Enter', 0x29: 'Esc', 0x2a: 'Backspace', 0x2b: 'Tab', 0x2c: 'Space', 0x2d: '-', 0x2e: '=',
       0x2f: '[', 0x30: ']', 0x31: '\\', 0x32: 'ISO #', 0x33: ';', 0x34: "'", 0x35: '`', 0x36: ',', 0x37: '.',
       0x38: '/', 0x39: 'Caps', **{0x3a + i: f'F{i + 1}' for i in range(12)}, 0x4a: 'Home', 0x4b: 'PgUp',
       0x4c: 'Delete', 0x4e: 'PgDn', 0x4f: 'Right', 0x50: 'Left', 0x51: 'Down', 0x52: 'Up',
       0x64: 'ISO \\', 0x87: 'Intl1 (/? ABNT)'}
MOD = {0x01: 'L-Ctrl', 0x02: 'L-Shift', 0x04: 'L-Alt', 0x08: 'L-Win', 0x10: 'R-Ctrl', 0x20: 'R-Shift',
       0x40: 'R-Alt', 0x80: 'R-Win'}


def nome(c):
    tipo, mod, _, uso = c
    if tipo == 0x0d:
        return 'Fn'
    if tipo == 0 and mod and not uso:
        return MOD.get(mod, f'mod {mod:02x}')
    if tipo == 0:
        return HID.get(uso, f'uso 0x{uso:02x}')
    return f'tipo {tipo:02x}'


if __name__ == '__main__':
    raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    log = json.load(open(os.path.join(raiz, 'capturas', 'captura-01-leitura-inicial.json'), encoding='utf-8'))
    mapa = {}
    for lado, m, ok, ms in mensagens(log):
        if lado == 'TEC' and m[1] == 0x83 and m[2] == 0 and ok:
            d = m[7:7 + m[6]]
            for i in range(0, len(d), 6):
                idx = int.from_bytes(d[i:i + 2], 'big')
                mapa[idx] = {'codigo': d[i + 2:i + 6].hex(' '), 'nome': nome(d[i + 2:i + 6])}
    saida = os.path.join(raiz, 'capturas', 'mapa-teclas.json')
    json.dump({f'0x{k:02x}': v for k, v in sorted(mapa.items())}, open(saida, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    for k, v in sorted(mapa.items()):
        print(f'| 0x{k:02x} | {v["nome"]} | `{v["codigo"]}` |')

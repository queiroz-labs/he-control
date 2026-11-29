"""Decodifica as capturas WebHID do K767 em mensagens lógicas.

Camada de transporte (report 0x09, 19 bytes):
  [0]  0x66                       mágico
  [1]  s2<<7 | total_quadros       (total = 5)
  [2]  s1<<7 | indice_quadro       (1..5)
  [3]  s0<<7 | tamanho             (0 = ACK)
  [4..4+tam-1] dados
  [4+tam] soma de [0..4+tam-1] & 0xFF
  s2 s1 s0 = contador de sequência de 3 bits.

Mensagem lógica (64 bytes do PC; o teclado omite o primeiro 0x09):
  [0] 0x09, [1] comando, ..., [63] 0xFF - (soma[0..62] & 0xFF)
"""
import json, sys, glob, os


def quadros(log):
    for e in log:
        t = e['tipo']
        if not (t.startswith('ENVIO') or t.startswith('RECEBIDO')) or e['reportId'] != '0x09':
            continue
        b = bytes.fromhex(e['bytes'].replace(' ', ''))
        if len(b) < 5 or b[0] != 0x66:
            continue
        lado = 'PC' if t.startswith('ENVIO') else 'TEC'
        tam = b[3] & 0x7F
        seq = (b[1] >> 7) << 2 | (b[2] >> 7) << 1 | (b[3] >> 7)
        if tam == 0:
            ok = b[4] == (sum(b[:4]) & 0xFF)
            yield lado, 'ACK', seq, b[2] & 0x7F, b[1] & 0x7F, b'', ok, e['ms']
        else:
            ok = b[4 + tam] == (sum(b[:4 + tam]) & 0xFF)
            yield lado, 'DADOS', seq, b[2] & 0x7F, b[1] & 0x7F, b[4:4 + tam], ok, e['ms']


def mensagens(log):
    buf = {'PC': b'', 'TEC': b''}
    erros = 0
    for lado, tipo, seq, idx, total, dados, ok, ms in quadros(log):
        if not ok:
            erros += 1
        if tipo == 'ACK':
            continue
        if idx == 1:
            buf[lado] = b''
        buf[lado] += dados
        if idx == total:
            m = buf[lado]
            if lado == 'TEC':
                m = b'\x09' + m
            chk_ok = len(m) == 64 and m[63] == (0xFF - (sum(m[:63]) & 0xFF))
            yield lado, m, chk_ok, ms
            buf[lado] = b''
    if erros:
        print(f'  !! {erros} quadros com soma errada', file=sys.stderr)


def fmt(m):
    corpo = m[:63].rstrip(b'\x00')
    return corpo.hex(' ')


if __name__ == '__main__':
    pasta = sys.argv[1] if len(sys.argv) > 1 else '.'
    filtro = sys.argv[2] if len(sys.argv) > 2 else '*'
    for f in sorted(glob.glob(os.path.join(pasta, f'captura-{filtro}.json'))):
        log = json.load(open(f, encoding='utf-8'))
        print(f'== {os.path.basename(f)}')
        for lado, m, ok, ms in mensagens(log):
            print(f'  {ms:>7} {lado:3} {"" if ok else "CHK!"} {fmt(m)}')

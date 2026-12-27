"""Baixa do zip 'isa' do BodyParts3D apenas as peças que faltam (via HTTP Range)."""
import csv, io, os, struct, sys, zlib, subprocess, collections
from concurrent.futures import ThreadPoolExecutor
base = sys.argv[1]
URL = 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip'
SIZE = 142717267
def rng(a, b):
    r = subprocess.run(['curl','-sfL','--retry','4','--max-time','150','-r',f'{a}-{b}',URL],capture_output=True)
    if len(r.stdout) != b-a+1: raise IOError(f'trecho {a}-{b}: {len(r.stdout)} bytes')
    return r.stdout
tail = rng(SIZE-400000, SIZE-1); off0 = SIZE-400000
e = tail.rfind(b'PK\x05\x06'); n, csz, coff = struct.unpack('<HII', tail[e+10:e+20])
cd = tail[coff-off0:coff-off0+csz]; p = 0; ents = []
while p < len(cd):
    m, comp, usz, nl, xl, cl, lo = cd[p:p+4], *struct.unpack('<II', cd[p+20:p+28]), *struct.unpack('<HHH', cd[p+28:p+34]), struct.unpack('<I', cd[p+42:p+46])[0]
    ents.append((os.path.basename(cd[p+46:p+46+nl].decode()), lo, comp, usz, struct.unpack('<H', cd[p+10:p+12])[0], struct.unpack('<I',cd[p+16:p+20])[0])); p += 46+nl+xl+cl
els = collections.defaultdict(set)
for r in csv.reader(open(f'{base}/tabelas/isa_element_parts.txt'), delimiter='\t'):
    if r and r[0].startswith('FMA'): els[r[1].lower()].add(r[2])
have = {f[:-4] for d in ('partof','isa') for _,_,fs in os.walk(f'{base}/{d}') for f in fs}
need = set().union(*els.values()) - have
todo = sorted((x for x in ents if x[0][:-4] in need), key=lambda x: x[1])
print('entradas', len(ents), 'faltam', len(todo), 'MB', sum(x[2] for x in todo)/1e6, flush=True)
# agrupa entradas vizinhas em blocos de ~2 MB
blocos=[]
for x in todo:
    a,b = x[1], x[1]+30+len(x[0])+80+x[2]+64
    if blocos and a-blocos[-1][1] < 60000 and b-blocos[-1][0] < 2_000_000: blocos[-1][1]=max(b,blocos[-1][1]); blocos[-1][2].append(x)
    else: blocos.append([a,b,[x]])
def baixa(bl):
    d = rng(bl[0], min(bl[1],SIZE-1))
    for nome,lo,comp,usz,met,crc in bl[2]:
        o = lo-bl[0]; assert d[o:o+4]==b'PK\x03\x04'
        nl,xl = struct.unpack('<HH', d[o+26:o+30]); raw = d[o+30+nl+xl:o+30+nl+xl+comp]
        out = zlib.decompress(raw,-15) if met==8 else raw
        assert zlib.crc32(out)==crc, nome
        open(f'{base}/isa/{nome}','wb').write(out)
ok=0
with ThreadPoolExecutor(8) as ex:
    fs=[ex.submit(baixa,b) for b in blocos]
    for f in fs:
        try: f.result(); ok+=1
        except Exception as err: print('ERRO',err)
print('blocos',ok,'/',len(blocos))

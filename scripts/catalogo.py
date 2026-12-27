"""Gera catalogo.tsv: id, conceito mais específico, triângulos e caixa de cada peça."""
import os,re,sys
from concurrent.futures import ProcessPoolExecutor
base=sys.argv[1]
def um(p):
    n='';b='';f=0;v=0
    for l in open(p,errors='replace'):
        if l[0]=='f': f+=len(l.split())-3
        elif l.startswith('v '): v+=1
        elif l.startswith('# English'): n=l.split(':',1)[1].strip()
        elif l.startswith('# Bounds'): b=l.split(':',1)[1].strip()
    q=[round(float(x)) for x in re.findall(r'-?[\d.]+',b)]
    return os.path.basename(p)[:-4],n,f,v,q
if __name__=='__main__':
    ps={}
    for d in('isa','partof'):
        for r,_,fs in os.walk(f'{base}/{d}'):
            for x in fs:
                if x.endswith('.obj'): ps[x]=os.path.join(r,x)
    with ProcessPoolExecutor(8) as ex, open(f'{base}/catalogo.tsv','w') as o:
        t=0
        for i,n,f,v,q in ex.map(um,sorted(ps.values()),chunksize=20):
            t+=f; o.write(f'{i}\t{n}\t{f}\t{v}\t{q}\n')
    print(len(ps),'peças',t,'triângulos')

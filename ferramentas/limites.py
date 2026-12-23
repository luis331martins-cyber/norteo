#!/usr/bin/env python3
"""Limites de velocidade de Portugal e Espanha para o Norteo: docs/limites/{x}/{y}.json (quadrados de zoom 12).
Dados: OpenStreetMap, via Overture Maps (ODbL). Só as estradas onde o limite está indicado.
Uso: pip install pyarrow shapely numpy; python3 ferramentas/limites.py 2026-12-16.0 docs/limites [copia.parquet]
Cada estrada: [limite, limite no outro sentido (0 = igual), sentido único (1, -1 ou 0), tipo (0 a 5), x, y, dx, dy, ...] em 1e-5 graus a partir do canto do quadrado."""
import collections,concurrent.futures as cf,io,json,math,os,re,shutil,sys,time,urllib.request
import numpy as np,pyarrow as pa,pyarrow.compute as pc,pyarrow.parquet as pq,shapely
VERSAO,SAIDA=sys.argv[1:3];COPIA=sys.argv[3] if len(sys.argv)>3 else 'vias.parquet';Z=12
B='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
CAIXAS=[(-9.6,35.9,3.4,43.9),(-31.4,36.8,-24.9,39.8),(-17.4,32.3,-15.8,33.2)]
TIPO={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'unclassified':5,'residential':5,'living_street':5}

def abre(u,**k):
    for t in range(6):
        try:return urllib.request.urlopen(urllib.request.Request(u,**k),timeout=60).read()
        except OSError:
            if t==5:raise
            time.sleep(2**t)
class Remoto(io.RawIOBase):
    def __init__(s,k,n):s.k,s.n,s.p=k,n,0
    def seekable(s):return True
    def readable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0):s.p=o if w==0 else s.p+o if w==1 else s.n+o;return s.p
    def read(s,n=-1):
        if n<0:n=s.n-s.p
        if n==0 or s.p>=s.n:return b''
        d=abre(B+s.k,headers={'Range':f'bytes={s.p}-{min(s.p+n,s.n)-1}'});s.p+=len(d);return d
def grupos(f):
    m=pq.ParquetFile(Remoto(*f)).metadata;c={m.schema.column(i).path:i for i in range(len(m.schema))};o=[]
    for g in range(m.num_row_groups):
        s=lambda n:m.row_group(g).column(c['bbox.'+n]).statistics
        if any(s('xmax').max>=b[0] and s('xmin').min<=b[2] and s('ymax').max>=b[1] and s('ymin').min<=b[3] for b in CAIXAS):o.append((f,m,g))
    return o
def ler(a):
    f,m,g=a;t=pq.ParquetFile(Remoto(*f),metadata=m).read_row_group(g,columns=['class','speed_limits','access_restrictions','geometry','bbox'])
    x=t['bbox'].combine_chunks();k=None
    for b in CAIXAS:
        q=pc.and_(pc.and_(pc.greater(x.field('xmin'),b[0]),pc.less(x.field('xmax'),b[2])),pc.and_(pc.greater(x.field('ymin'),b[1]),pc.less(x.field('ymax'),b[3])));k=q if k is None else pc.or_(k,q)
    return t.filter(pc.and_(pc.and_(k,pc.is_valid(t['speed_limits'])),pc.is_in(t['class'],pa.array(list(TIPO))))).drop(['bbox'])
def descarregar():
    x=abre(B+f'?list-type=2&prefix=release/{VERSAO}/theme=transportation/type=segment/').decode()
    F=[(k,int(z)) for k,z in re.findall(r'<Key>([^<]+\.parquet)</Key>.*?<Size>(\d+)</Size>',x)]
    with cf.ThreadPoolExecutor(8) as e:pq.write_table(pa.concat_tables(e.map(ler,sum(e.map(grupos,F),[]))),COPIA)

def sempre(w,sentido=False):
    """regra sem condições (hora, tipo de veículo...); o sentido pode vir indicado"""
    return not w or not any(v for k,v in w.items() if v and k!='heading')
def trocos(regras):
    """[(de, até, limite a favor, limite ao contrário)]"""
    R=[]
    for r in regras:
        m=r['max_speed']
        if not m or not sempre(r['when']):continue
        v=m['value'];v=round(v*1.609/5)*5 if m['unit']=='mph' else v
        if not 5<=v<=140:continue
        a,b=r['between'] or (0,1);R.append((a,b,v,(r['when'] or {}).get('heading')))
    c=sorted({0.,1.,*(x for r in R for x in r[:2])});o=[]
    for a,b in zip(c,c[1:]):
        if b-a<1e-6:continue
        q=(a+b)/2;L=[r for r in R if r[0]<=q<=r[1]]
        f=next((r[2] for r in L if r[3]!='backward'),0);t=next((r[2] for r in L if r[3]!='forward'),0)
        if f or t:
            if o and o[-1][1]==a and o[-1][2:]==(f,t):o[-1]=(o[-1][0],b,f,t)
            else:o.append((a,b,f,t))
    return o
def unico(regras):
    for r in regras or []:
        h=(r['when'] or {}).get('heading')
        if r['access_type']=='denied' and h and not r['between'] and sempre(r['when']):return 1 if h=='backward' else -1
    return 0
def quadrado(x,y):n=2**Z;return (x+180)/360*n,(1-math.asinh(math.tan(math.radians(y)))/math.pi)/2*n
def canto(x,y):n=2**Z;return x/n*360-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+1)/n))))

def main():
    if not os.path.exists(COPIA):descarregar()
    T=pq.read_table(COPIA,columns=['class','speed_limits','access_restrictions','geometry']);T=T.filter(pc.is_valid(T['speed_limits']))
    Q=collections.defaultdict(list);n=0
    for lote in T.to_batches(max_chunksize=50000):
        G=shapely.from_wkb(np.array(lote['geometry'].to_pylist(),dtype=object))
        for g,c,s,a in zip(G,lote['class'].to_pylist(),lote['speed_limits'].to_pylist(),lote['access_restrictions'].to_pylist()):
            u=unico(a);p=shapely.get_coordinates(g);k=math.cos(math.radians(p[0][1]))
            for de,ate,f,t in trocos(s):
                h=g if de<=0 and ate>=1 else shapely.ops.substring(g,de,ate,normalized=True)
                h=shapely.get_coordinates(shapely.simplify(h,3e-5))
                if len(h)<2:continue
                v=(f or t) if u else f; w=0 if u or t==f else t
                if u==-1:v=t or f
                if not v and not w:continue
                x0,y0=quadrado(h[:,0].min(),h[:,1].max());x1,y1=quadrado(h[:,0].max(),h[:,1].min())
                for x in range(int(x0),int(x1)+1):
                    for y in range(int(y0),int(y1)+1):
                        cx,cy=canto(x,y);z=np.rint((h-(cx,cy))*1e5).astype(int);d=np.vstack([z[:1],np.diff(z,axis=0)])
                        Q[x,y].append([v,w if w else (0 if u or f==t else -1),u,TIPO[c],*d.ravel().tolist()])
                n+=1
    shutil.rmtree(SAIDA,ignore_errors=True)
    for (x,y),l in Q.items():
        os.makedirs(f'{SAIDA}/{x}',exist_ok=True);open(f'{SAIDA}/{x}/{y}.json','w').write(json.dumps(l,separators=(',',':')))
    print(n,'troços em',len(Q),'quadrados')
import shapely.ops
if __name__=='__main__':main()

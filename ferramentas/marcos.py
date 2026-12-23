#!/usr/bin/env python3
"""Estádios, pontes e monumentos com forma própria no mapa do Norteo -> docs/marcos.json
Uso: marcos.py SAIDA [CACHE]     (precisa de numpy, shapely e pyarrow)
Plantas e alturas: OpenStreetMap (ODbL), através da Overture Maps. As bancadas são calculadas a partir da planta e do
relvado; as alturas sem dados e as cores são aproximadas."""
import sys,os,io,re,json,math,pickle,urllib.request,collections,concurrent.futures as cf
import numpy as np, shapely, pyarrow as pa, pyarrow.compute as pc, pyarrow.parquet as pq
from shapely import affinity
from shapely.geometry import Polygon,box
B='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';V='release/2026-12-16.0'
# nome: lat, lon, altura, cor das cadeiras, cobertura
CINZA='#c9ccd2'
EST={'luz':(38.7527,-9.1847,38,['#d3202b'],'#ece9e8'),'alvalade':(38.7612,-9.1608,38,['#17824a'],'#eceeed'),'dragao':(41.1617,-8.5837,40,['#1f55b5'],'#e6eaf0'),
 'braga':(41.5627,-8.4300,40,[CINZA],'#e3e4e6'),'guimaraes':(41.4459,-8.3010,30,[CINZA],'#e6e7ea'),'leiria':(39.7489,-8.8130,30,[CINZA],'#e6e7ea'),
 'aveiro':(40.6477,-8.5936,32,['#e2b21b','#2f6fc4','#d8452f','#2f9a55'],'#e9eaec'),'coimbra':(40.2038,-8.4078,30,[CINZA],'#e6e7ea'),'bessa':(41.1621,-8.6430,28,['#3b3b40','#e9e9ec'],'#dddfe3'),
 'setubal':(38.5310,-8.8908,14,[CINZA],None),'barcelos':(41.5512,-8.6230,22,[CINZA],'#e6e7ea'),'varzim':(41.3878,-8.7723,12,[CINZA],None),'algarve':(37.0877,-7.9747,30,[CINZA],'#eceef1'),
 'restelo':(38.7021,-9.2077,12,[CINZA],None),'jamor':(38.7087,-9.2610,14,['#dcd8cf'],None),'portimao':(37.1354,-8.5398,11,[CINZA],None)}
class H(io.RawIOBase):
    def __init__(s,k,n):s.k,s.n,s.p=k,n,0
    seekable=readable=lambda s:True
    def tell(s):return s.p
    def seek(s,o,w=0):s.p=[o,s.p+o,s.n+o][w];return s.p
    def read(s,n=-1):
        n=s.n-s.p if n<0 else n
        if n==0 or s.p>=s.n:return b''
        d=urllib.request.urlopen(urllib.request.Request(B+s.k,headers={'Range':f'bytes={s.p}-{min(s.p+n,s.n)-1}'}),timeout=60).read();s.p+=len(d);return d
def fich(th,ty):
    x=urllib.request.urlopen(B+f'?list-type=2&prefix={V}/theme={th}/type={ty}/',timeout=30).read().decode()
    return [(k,int(z)) for k,z in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',x)]
def le(th,ty,cols,caixas):
    """linhas que tocam numa das caixas (x0,y0,x1,y1)"""
    toca=lambda v:any(v[2]>=c[0] and v[0]<=c[2] and v[3]>=c[1] and v[1]<=c[3] for c in caixas)
    def um(f):
        p=pq.ParquetFile(H(*f));m=p.metadata;c={m.schema.column(i).path:i for i in range(len(m.schema))};r=[]
        for g in range(m.num_row_groups):
            q=m.row_group(g);s=lambda n:q.column(c['bbox.'+n]).statistics
            if not toca((s('xmin').min,s('ymin').min,s('xmax').max,s('ymax').max)):continue
            t=p.read_row_group(g,columns=cols+['bbox','geometry']);x=t['bbox'].combine_chunks();a=[pc.struct_field(x,n) for n in('xmin','ymin','xmax','ymax')];M=None
            for k in caixas:
                z=pc.and_(pc.and_(pc.greater_equal(a[2],k[0]),pc.less_equal(a[0],k[2])),pc.and_(pc.greater_equal(a[3],k[1]),pc.less_equal(a[1],k[3])));M=z if M is None else pc.or_(M,z)
            r+=t.filter(M).to_pylist()
        return r
    with cf.ThreadPoolExecutor(20) as ex:return [r for l in ex.map(um,fich(th,ty)) for r in l]
def dados(cache):
    if cache and os.path.exists(cache):return pickle.load(open(cache,'rb'))
    D=.0022;C=[(o-D,a-D,o+D,a+D) for a,o,*_ in EST.values()]+[(-9.0965,38.7665,-9.0915,38.7705),(-9.172,38.678,-9.170,38.679)]
    d=dict(ed=le('buildings','building',['id','class','height','sources'],C),uso=[r for r in le('base','land_use',['id','class'],C) if r['class']=='pitch'],
      partes=[r for r in le('buildings','building_part',['id','sources','roof_shape','roof_height','height','min_height','facade_color','roof_color'],[(-9.6,36.9,-6.18,42.16),(-31.4,36.8,-24.9,39.8),(-17.4,32.3,-16.2,33.2)]) if r['roof_shape'] in('dome','onion','pyramidal') and r['height']])
    if cache:pickle.dump(d,open(cache,'wb'))
    return d
def ido(r):
    """número do objeto nos mapas da OpenFreeMap: id do OSM seguido de um algarismo com o tipo; a app tira o algarismo"""
    for s in r['sources'] or []:
        m=re.match(r'([wr])(\d+)',s['record_id'] or '') if s['dataset']=='OpenStreetMap' else None
        if m:return int(m[2])
F=[];fora=set()
class Local:
    """metros à volta de um ponto"""
    def __init__(s,lat,lon):s.o=(lon,lat);s.k=(111320*math.cos(math.radians(lat)),111132)
    def de(s,g):return shapely.transform(g,lambda p:(p-np.array(s.o))*np.array(s.k))
    def pinta(s,g,b,h,c=None):
        for p in getattr(g,'geoms',[g]):
            if p.geom_type!='Polygon' or p.area<.4:continue
            p=shapely.transform(p.simplify(.25),lambda q:q/np.array(s.k)+np.array(s.o));q=shapely.geometry.polygon.orient(p)
            F.append({'type':'Feature','properties':{'b':round(b,1),'h':round(h,1),**({'c':c} if c else {})},'geometry':{'type':'Polygon','coordinates':[[[round(x,6),round(y,6)] for x,y in a.coords] for a in [q.exterior,*q.interiors]]}})
def cupula(L,g,b,h,forma,c,n=6):
    for i in range(n):
        t=(i+.5)/n;k={'dome':math.sqrt(1-t*t),'pyramidal':1-t,'onion':[1.05,1.12,.95,.62,.28,.1][min(5,int(t*6))]}[forma]
        L.pinta(affinity.scale(g,k,k,origin=g.centroid),b+(h-b)*i/n,b+(h-b)*(i+1)/n,c)
def estadio(nome,d):
    lat,lon,H_,cad,cob=EST[nome];L=Local(lat,lon);D=230
    perto=lambda g:g.distance(shapely.Point(0,0))<120
    rel=[g for g in(L.de(shapely.from_wkb(r['geometry'])) for r in d['uso']) if perto(g) and g.area>5000]
    if not rel:return print('sem relvado',nome)
    rel=min(rel,key=lambda g:g.centroid.distance(shapely.Point(0,0)))
    ed=[(L.de(shapely.from_wkb(r['geometry'])),r) for r in d['ed'] if r['class'] in('stadium','grandstand','roof')]
    ed=[(g,r) for g,r in ed if g.distance(rel)<45 and g.distance(shapely.Point(0,0))<D and g.area>800]
    for g,r in ed:
        if ido(r) and r['height']:fora.add(ido(r)) # sem altura, no mapa é só uma laje baixa, às vezes junta com as casas do lado
    pl=shapely.unary_union([g.buffer(0) for g,r in ed if r['class']!='roof'] or [g for g,_ in ed]).difference(rel)
    m=rel.minimum_rotated_rectangle;c=list(m.exterior.coords);lados=sorted(((math.dist(c[i],c[i+1]),i) for i in(0,1)),reverse=True)
    i=lados[0][1];ang=math.atan2(c[i+1][1]-c[i][1],c[i+1][0]-c[i][0]);C=m.centroid.coords[0];comp,larg=min(lados[0][0],108),min(lados[1][0],72)
    vira=lambda g:affinity.translate(affinity.rotate(g,ang,origin=(0,0),use_radians=True),*C)
    # relvado às riscas
    for k in range(10):L.pinta(vira(box(-comp/2+comp*k/10,-larg/2,-comp/2+comp*(k+1)/10,larg/2)),0,.6,['#3f9b46','#4fae54'][k%2])
    d0=pl.distance(rel);prof=max(max(rel.distance(shapely.Point(p)) for p in a.exterior.coords) for a in getattr(pl,'geoms',[pl]))
    passo=(prof-d0)/8
    for k in range(8):
        anel=pl.intersection(rel.buffer(d0+passo*(k+1)+(9 if k==7 else 0))).difference(rel.buffer(d0+passo*k))
        L.pinta(anel,0,2+(H_*(.8 if cob else 1)-2)*((k+1)/8)**1.15,cad[k%len(cad)] if k<7 else '#d5d7db')
    if cob:
        L.pinta(pl.difference(rel.buffer(d0+passo*5.6)),H_*.9,H_*.96,cob)
    if nome=='luz': # os quatro arcos vermelhos
        for ao,(vao,af) in((0,(230,larg/2+26)),(0,(230,-larg/2-26)),(1,(196,comp/2+22)),(1,(196,-comp/2-22))):
            n=26
            for k in range(n):
                a,b=(-vao/2+vao*j/n for j in(k,k+1));t=(a+b)/vao;z=26+24*(1-t*t);e=abs(24*4*t/n)/2+1.3;g=box(a-.3,af-1.6,b+.3,af+1.6)
                L.pinta(vira(affinity.rotate(g,90,origin=(0,0)) if ao else g),z-e,z+e,'#d8141f')
    print(nome,len(ed),'edifícios',round(pl.area),'m2')
class Eixo:
    """frente (u) e lado (v), em metros, entre dois pontos"""
    def __init__(s,a,b):
        s.L=Local((a[0]+b[0])/2,(a[1]+b[1])/2);p,q=(s.L.de(shapely.Point(x[1],x[0])).coords[0] for x in(a,b));s.a=math.atan2(q[1]-p[1],q[0]-p[0]);s.d=math.dist(p,q)
    def caixa(s,u,v,U,V_,b,h,c):s.L.pinta(affinity.rotate(box(u-U/2,v-V_/2,u+U/2,v+V_/2),s.a,origin=(0,0),use_radians=True),b,h,c)
def pontes():
    # os carros andam ao nível do mapa: as torres e os cabos são medidos a partir do tabuleiro
    E=Eixo((38.68501,-9.17608),(38.694,-9.17807));c='#c8432e';T=120;fora.update((551530666,696047687,297727868)) # os pilares, que no mapa são blocos maciços
    for u in(-E.d/2,E.d/2):
        for v in(-13,13):E.caixa(u,v,7,5,0,T,c)
        for z in(30,58,86,113):E.caixa(u,0,4.5,22,z,z+6,c)
    alt=lambda u:5+(T-5)*(2*u/E.d)**2 if abs(u)<=E.d/2 else max(0,T*(1-(abs(u)-E.d/2)/483))
    n=int((E.d+966)/12)
    for i in range(n):
        u=-E.d/2-483+(i+.5)*(E.d+966)/n;z=alt(u);e=abs(alt(u+10)-alt(u-10))/2+1
        for v in(-13,13):
            E.caixa(u,v,(E.d+966)/n+.4,1.5,max(0,z-e),z+e,c)
            if i%4==1 and z>9:E.caixa(u,v,.7,.7,0,z-e,c)
    E=Eixo((38.78557,-9.08568),(38.78611,-9.09046));c='#e8e9ec';T=100
    for u in(-E.d/2,E.d/2):
        for v in(-18,18):
            E.caixa(u,v,8,5,0,T,c)
            for s in(-1,1):
                for k in range(1,7):
                    R,Z=32*k,T-3-(6-k)*7;m=2*k+2
                    for j in range(m):
                        x=(j+.5)/m;E.caixa(u+s*R*x,v,R/m+.3,.7,Z*(1-x)-Z/m/2-.4,Z*(1-x)+Z/m/2+.4,'#d9dbe0')
        E.caixa(u,0,5,32,48,54,c)
def cristo():
    L=Local(38.67857,-9.17137);c='#e9e6de'
    for x in(-9,9):
        for y in(-6,6):L.pinta(box(x-3,y-2.6,x+3,y+2.6),0,74,c)
    L.pinta(box(-13,-9.5,13,9.5),74,82,c)
    for r,b,h in((3.8,82,87),(3.4,87,95),(3.7,95,103),(1.6,103,104.5),(2.1,104.5,110)):L.pinta(shapely.Point(0,0).buffer(r,3),b,h,'#f3f1ea')
    L.pinta(box(-14,-1.5,14,1.5),98,101.5,'#f3f1ea')
def arena(d):
    L=Local(38.7685,-9.0940);g=next((r for r in d['ed'] if ido(r)==821784762),None);t=next((r for r in d['ed']+d['partes'] if ido(r)==821784760),None)
    if not g:return print('sem MEO Arena')
    fora.update((821784762,821784760));a=L.de(shapely.from_wkb(g['geometry']));c=L.de(shapely.from_wkb(t['geometry'])) if t else affinity.scale(a,.74,.82)
    L.pinta(a,0,7,'#8f949c');L.pinta(affinity.scale(a,.93,.93),7,11,'#a9aeb6')
    cupula(L,affinity.scale(c,1.08,1.08),11,40,'dome','#dfe2e6',10)
def telhados(d):
    n=0
    for r in d['partes']:
        g=shapely.from_wkb(r['geometry']);i=ido(r);h=r['height'];b=r['min_height'] or 0
        if g.geom_type!='Polygon' or not i or i in fora or h<=b:continue
        L=Local(g.centroid.y,g.centroid.x);p=L.de(g);w=2*math.sqrt(p.area/math.pi);t=min(r['roof_height'] or (w*.6 if r['roof_shape']!='dome' else w/2),h-b)
        if w>70:continue
        fora.add(i);cor=lambda x:x.lower() if x and re.fullmatch(r'#[0-9a-fA-F]{6}',x) else None
        if h-t>b+.1:L.pinta(p,b,h-t,cor(r['facade_color']))
        cupula(L,p,h-t,h,r['roof_shape'],cor(r['roof_color']) or cor(r['facade_color']),6 if w>5 else 4);n+=1
    print('cúpulas e torres com telhado em bico:',n)
if __name__=='__main__':
    d=dados(sys.argv[2] if len(sys.argv)>2 else None)
    for n in EST:estadio(n,d)
    pontes();cristo();arena(d)
    for r in d['ed']:
        q=r['bbox']
        if r['height'] and r['height']>100 and abs(q['xmin']+9.1715)<.0002:fora.add(ido(r))
    telhados(d);fora.discard(None)
    json.dump({'type':'FeatureCollection','fora':sorted(fora),'features':F},open(sys.argv[1],'w'),separators=(',',':'));print(len(F),'peças',len(fora),'fora',os.path.getsize(sys.argv[1])//1024,'KB')

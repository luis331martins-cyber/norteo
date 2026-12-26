#!/usr/bin/env python3
"""Praças de portagem de Portugal para o Norteo: docs/portagens.json
Dados: OpenStreetMap (ODbL), pedidos ao Overpass. Só as que têm cabines; os pórticos não obrigam a escolher faixa.
Uso: portagens.py docs/portagens.json [resposta_guardada.json]
[{"n": nome, "m": 1 se é na própria autoestrada (0 se é num ramal), "r": rumo de quem lá passa, "l": [[lon, lat] de cada cabine]}]"""
import json,math,os,sys,urllib.parse,urllib.request
Q='[out:json][timeout:90];node["barrier"="toll_booth"](36.9,-9.6,42.2,-6.1)->.a;.a out;way(bn.a)["highway"];out tags geom;'
def buscar(f):
    if f and os.path.exists(f):return json.load(open(f))
    for h in('overpass.private.coffee','overpass-api.de'):
        try:return json.load(urllib.request.urlopen(f'https://{h}/api/interpreter',urllib.parse.urlencode({'data':Q}).encode(),timeout=110))
        except OSError as e:print(h,e)
    raise SystemExit('sem resposta')
KX,KY=111320,110574
def xy(p,q):return ((q[0]-p[0])*KX*math.cos(math.radians(p[1])),(q[1]-p[1])*KY)
dist=lambda p,q:math.hypot(*xy(p,q))
rumo=lambda p,q:math.degrees(math.atan2(*xy(p,q)))%360
dif=lambda a,b:abs((a-b+540)%360-180)
# a fronteira do Minho e Trás-os-Montes: a norte disto é Espanha
def espanha(p):
    F=[(-8.9,41.86),(-8.65,42.05),(-8.2,42.15),(-8.1,41.85),(-7.2,41.88),(-6.55,41.95),(-6.1,41.6)]
    for a,b in zip(F,F[1:]):
        if a[0]<=p[0]<=b[0]:return p[1]>a[1]+(b[1]-a[1])*(p[0]-a[0])/(b[0]-a[0])
    return p[0]<-8.9 and p[1]>41.86
def main():
    E=buscar(sys.argv[2] if len(sys.argv)>2 else None)['elements'];W=[e for e in E if e['type']=='way'];C=[];fora={'espanha':0,'sem estrada':0,'já não se paga':0}
    for e in E:
        if e['type']!='node':continue
        p=(e['lon'],e['lat'])
        if espanha(p):fora['espanha']+=1;continue
        V=[]
        for w in W:
            t=w['tags']
            if t['highway'] not in('motorway','motorway_link','trunk','trunk_link','primary','secondary','unclassified','service'):continue
            g=[(q['lon'],q['lat']) for q in w['geometry']]
            for i,q in enumerate(g):
                if dist(p,q)<.5:V.append((t,g,i));break
        if not V:fora['sem estrada']+=1;continue
        T=[t.get('toll') for t,_,_ in V]
        if 'yes' not in T and 'no' in T:fora['já não se paga']+=1;print('  sem portagem:',p,e['tags'].get('name'),[t.get('ref') or t.get('name') for t,_,_ in V]);continue
        r=[];duplo=False
        for t,g,i in V:
            a,b=g[max(0,i-1)],g[min(len(g)-1,i+1)]
            if t.get('oneway')=='-1':a,b=b,a
            elif t.get('oneway')!='yes' and not t['highway'].startswith('motorway'):duplo=True
            r.append(rumo(a,b))
        x=sum(math.sin(math.radians(a)) for a in r);y=sum(math.cos(math.radians(a)) for a in r)
        C.append(dict(p=p,r=None if duplo else math.degrees(math.atan2(x,y))%360,m=any(t['highway'] in('motorway','trunk') for t,_,_ in V),n=e['tags'].get('name')))
    G=[]
    for c in C:
        J=[g for g in G if any(dist(c['p'],d['p'])<70 and (c['r'] is None)==(d['r'] is None) and (c['r'] is None or dif(c['r'],d['r'])<50) for d in g)]
        n=[c]+[d for g in J for d in g];G=[g for g in G if g not in J]+[n]
    o=[]
    for g in G:
        r=None
        if g[0]['r'] is not None:r=round(math.degrees(math.atan2(sum(math.sin(math.radians(c['r'])) for c in g),sum(math.cos(math.radians(c['r'])) for c in g)))%360)
        o.append(dict(n=next((c['n'] for c in g if c['n']),''),m=int(any(c['m'] for c in g)),r=r,l=sorted([round(c['p'][0],5),round(c['p'][1],5)] for c in g)))
    o.sort(key=lambda x:x['l']);json.dump(o,open(sys.argv[1],'w'),ensure_ascii=False,separators=(',',':'))
    print(len(C),'cabines em',len(o),'praças,',sum(x['m'] for x in o),'na própria autoestrada; de fora:',fora,os.path.getsize(sys.argv[1]),'bytes')
if __name__=='__main__':main()

#!/usr/bin/env python3
"""Descarrega do Overture Maps o que espanha.py precisa: lugares, moradas, terras, uso, infra e edificios.parquet (cerca de 5 minutos).
Uso: pip install pyarrow numpy; python3 ferramentas/espanha_dados.py 2026-12-16.0 PASTA"""
import concurrent.futures as cf,multiprocessing as mp,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import atualizar as A,pyarrow as pa,pyarrow.compute as pc,pyarrow.parquet as pq
# Canárias; península, Baleares, Ceuta e Melilha
A.CAIXAS=[(-18.3,27.5,-13.3,29.5),(-9.4,35.1,4.4,43.9)]
f=pc.struct_field
def terras(a):
    o=[]
    for r in A.dentro(A.ler(a,['names','subtype','class','population','country','bbox'])).to_pylist():
        if r['country']!='ES' or r['subtype'] not in('locality','neighborhood','macrohood','microhood'):continue
        n=r['names'] or {};c=dict(n.get('common') or [])
        o.append(dict(n=n.get('primary'),pt=c.get('pt'),es=c.get('es'),k=r['subtype'],c=r['class'],h=r['population'],x=(r['bbox']['xmin']+r['bbox']['xmax'])/2,y=(r['bbox']['ymin']+r['bbox']['ymax'])/2))
    return o
canto=lambda t:(f(t['bbox'].combine_chunks(),n).cast(pa.float64()) for n in('xmin','ymin'))
def lugares(a):
    t=A.ler(a,['names','basic_category','confidence','addresses','bbox','operating_status']);l=t['addresses'].combine_chunks()
    p=pc.list_element(pc.if_else(pc.greater(pc.fill_null(pc.list_value_length(l),0),0),l,None),0);x,y=canto(t)
    r=pa.table({'n':f(t['names'].combine_chunks(),'primary'),'c':t['basic_category'],'q':t['confidence'],'l':f(p,'locality'),'pais':f(p,'country'),'x':x,'y':y,'s':t['operating_status']})
    return r.filter(pc.equal(pc.fill_null(r['pais'],''),'ES'))
def moradas(a):
    t=A.ler(a,['country','street','number','postcode','address_levels','bbox']);t=t.filter(pc.equal(t['country'],'ES'))
    if not len(t):return None
    x,y=canto(t);return pa.table({'r':t['street'],'n':t['number'],'cp':t['postcode'],'lv':t['address_levels'],'x':x,'y':y})
def tabela(versao,tema,le,saida):
    with cf.ThreadPoolExecutor(16) as e:G=[y for x in e.map(A.grupos,A.ficheiros(versao,tema)) for y in x]
    w=None;n=0
    with cf.ThreadPoolExecutor(10) as e:
        for i in range(0,len(G),20):
            for t in e.map(le,G[i:i+20]):
                if t is not None and len(t):w=w or pq.ParquetWriter(saida,t.schema,compression='zstd');w.write_table(t);n+=len(t)
    w.close();print(tema,n,flush=True)
if __name__=='__main__':
    V,P=sys.argv[1:3];os.makedirs(P,exist_ok=True)
    T=[mp.Process(target=g,args=(V,t,l,f'{P}/{s}.parquet')) for g,t,l,s in((tabela,'places',lugares,'lugares'),(tabela,'addresses',moradas,'moradas'),(A.descarregar,'divisions/type=division',terras,'terras'),(A.descarregar,'base/type=land_use',A.osm,'uso'),(A.descarregar,'base/type=infrastructure',A.osm,'infra'),(A.descarregar,'buildings/type=building',A.osm,'edificios'))]
    [p.start() for p in T];[p.join() for p in T]
    if any(p.exitcode for p in T):raise SystemExit('Falhou uma das descargas.')

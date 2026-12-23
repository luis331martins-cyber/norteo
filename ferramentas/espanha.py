#!/usr/bin/env python3
"""Pesquisa, locais e números das portas de Espanha para o Norteo -> docs/es/{nomes,locais,portas}, comprimidos (.gz).
O conteúdo é o mesmo dos ficheiros de Portugal (ver locais.py e portas.py); a compressão é para caber no site.
Dados: Overture Maps. Locais: Meta, Foursquare, Microsoft e outros (CDLA Permissive 2.0 e Apache 2.0). Moradas: CNIG e Catastro (CC BY 4.0).
Terras, parques, zonas industriais e edifícios com nome: OpenStreetMap (ODbL).
Corre-se à mão, poucas vezes por ano: são muitos ficheiros e cada versão fica guardada no repositório.
Uso: espanha.py PASTA docs/es     (PASTA com o que espanha_dados.py descarrega)"""
import ast,collections,gzip,json,math,multiprocessing as mp,os,re,sys,unicodedata
import numpy as np,pyarrow as pa,pyarrow.compute as pc,pyarrow.parquet as pq
AQUI=os.path.dirname(os.path.abspath(__file__))
f=open(AQUI+'/locais.py',encoding='utf-8').read();exec(f[f.index('TIPO={}'):f.index('VAZIAS=')])
f=open(AQUI+'/portas.py',encoding='utf-8').read();exec(re.search(r'^def numero.*?(?=^def main)',f,re.S|re.M)[0])
simples=lambda t:unicodedata.normalize('NFD',t or '').encode('ascii','ignore').decode().lower()
# as mesmas listas em docs/locais.js: VAZIAS não contam; GERAIS só contam se não houver mais nada
VAZIAS=set('de da do das dos e a o as os em no na the of and lda ld sa unipessoal limitada sociedade portugal r del la el los las y i en sl slu sociedad'.split())
GERAIS=set('restaurante cafe bar hotel pastelaria farmacia loja escola clinica centro casa associacao grupo rua avenida travessa praceta estrada largo urbanizacao bairro caminho sitio praca beco quinta calcada monte alameda casal vereda canada azinhaga impasse vila calle plaza paseo carretera camino avinguda carrer placa travesia urbanizacion barrio ronda pasaje kalea rambla poligono lugar diseminados diseminado puerto partida aldea caserio barriada tienda escuela colegio cafeteria peluqueria asociacion'.split())
MIN=set('de del la las los el y i en da do das dos o a os as al'.split())
ACENTO=dict(URBANIZACION='Urbanización',TRAVESIA='Travesía',CALLEJON='Callejón',POLIGONO='Polígono',PROLONGACION='Prolongación',CASERIO='Caserío',JARDIN='Jardín',ESTACION='Estación')
def bonito(t):
    o=[]
    for i,p in enumerate((t or '').replace(',',' ').split()):
        q=p.lower()
        if p in ACENTO:o.append(ACENTO[p])
        elif i and q in MIN:o.append(q)
        elif re.fullmatch(r'[IVX]{2,}|[A-Z]{1,3}-?\d+\w*',p):o.append(p)
        elif m:=re.fullmatch(r"(d|l|n|s)['’](.+)",q):o.append((m[1] if i else m[1].upper())+"'"+m[2][:1].upper()+m[2][1:])
        else:o.append('-'.join(x[:1].upper()+x[1:] for x in q.split('-')))
    return ' '.join(o)
def terra(l):
    """"Coruña (A)" ou "Coruña, A" -> "A Coruña" """
    l=re.sub(r'\s+',' ',(l or '').replace('|',' ')).strip()
    if m:=re.fullmatch(r"(.+?)(?:, | \()(A|O|Os|As|La|El|Las|Los|L'|Les|Els|Es|Sa|Ses|S')\)?",l):return m[2]+('' if m[2].endswith("'") else ' ')+m[1]
    return l[:40]
def palavras(n):
    w=[x for x in re.split(r'[^a-z0-9]+',simples(re.sub(r"(?<=\b\w)\.(?=\w\b)",'',n))) if x and x not in VAZIAS]
    return list(dict.fromkeys([x for x in w if x not in GERAIS and len(x)>1] or w))[:5]
def grava(p,o):
    os.makedirs(os.path.dirname(p),exist_ok=True);d=gzip.compress(json.dumps(o,ensure_ascii=False,separators=(',',':')).encode(),9,mtime=0);open(p,'wb').write(d);return len(d)
def plano(x,y,z):
    q=2**z;x=(np.asarray(x)+180)/360*q;y=(1-np.arcsinh(np.tan(np.radians(np.asarray(y))))/np.pi)/2*q
    return x.astype(np.int64),y.astype(np.int64),(x%1*4096).astype(np.int64),(y%1*4096).astype(np.int64)

def portas(a):
    """uma parte das portas, já por ordem de quadrado e de rua"""
    t,SAI=a;t=pa.ipc.open_file(t).read_all();c={k:t[k].to_pylist() for k in t.column_names};tot=pt=0;i=0;N=len(t)
    while i<N:
        k=(c['tx'][i],c['ty'][i]);saida=[]
        while i<N and (c['tx'][i],c['ty'][i])==k:
            r=(c['r'][i],c['cp'][i],c['l'][i]);v=set()
            while i<N and (c['tx'][i],c['ty'][i])==k and (c['r'][i],c['cp'][i],c['l'][i])==r:v.add((c['n'][i],c['px'][i],c['py'][i]));i+=1
            s=[*r];ax=ay=0
            for n,x,y in sorted(v,key=lambda k:(int((re.search(r'\d+',k[0]) or [0])[0]),k)):s+=[int(n) if n.isdigit() else n,x-ax,y-ay];ax,ay=x,y;pt+=1
            saida.append(s)
        tot+=grava(f'{SAI}/portas/{k[0]}/{k[1]}.gz',saida)
    return pt,tot
def traduz(col,f):
    """aplica f a cada valor distinto de uma coluna"""
    d=col.combine_chunks().dictionary_encode();return pa.DictionaryArray.from_arrays(d.indices,pa.array([f(x) for x in d.dictionary.to_pylist()],pa.string())).cast(pa.string())
def main():
    ENT,SAI=sys.argv[1:3];os.makedirs(SAI,exist_ok=True)
    if os.listdir(SAI):raise SystemExit(f'{SAI} já tem ficheiros: escolhe uma pasta vazia.')
    t=pq.read_table(ENT+'/moradas.parquet',columns=['r','n','cp','lv','x','y'])
    t=pa.table({'r':traduz(t['r'],bonito),'n':traduz(t['n'],numero),'cp':pc.fill_null(t['cp'],''),'l':traduz(pc.struct_field(pc.list_element(t['lv'],0),'value'),terra),'x':t['x'],'y':t['y']});t=t.filter(pc.not_equal(t['r'],''))
    X,Y=t['x'].to_numpy(),t['y'].to_numpy();tx,ty,px,py=plano(X,Y,13)
    c=t.filter(pc.not_equal(t['n'],''));k=pc.not_equal(t['n'],'').to_numpy().astype(bool)
    c=pa.table({'tx':tx[k],'ty':ty[k],'r':c['r'],'cp':c['cp'],'l':c['l'],'n':c['n'],'px':px[k],'py':py[k]}).sort_by([(x,'ascending') for x in('tx','ty','r','cp','l')])
    # em partes, sem cortar quadrados a meio
    v=c['tx'].to_numpy();b=np.flatnonzero(np.diff(v))+1;cortes=[0];partes=[]
    for i in b:
        if i-cortes[-1]>250000:cortes.append(int(i))
    cortes.append(len(v))
    for i,(p,q) in enumerate(zip(cortes,cortes[1:])):
        n=f'{ENT}/parte{i}.arrow';partes.append((n,SAI))
        with pa.OSFile(n,'wb') as o,pa.ipc.new_file(o,c.schema) as w:w.write_table(c.slice(p,q-p))
    del c
    with mp.Pool(4) as P:R=P.map(portas,partes,chunksize=1)
    for n,_ in partes:os.remove(n)
    print(sum(r[0] for r in R),'portas',sum(r[1] for r in R)//10**6,'MB',flush=True)

    C=collections.defaultdict(list);E=[];vistos=set()
    def novo(s,x,y,d):
        x,y=round(x*1000),round(y*1000)
        if any((s,x+a,y+b) in vistos for a in range(-d,d+1) for b in range(-d,d+1)):return False
        vistos.add((s,x,y));return True
    limpo=lambda n:re.sub(r'\s+',' ',(n or '').replace('|',' ')).strip()[:60]
    def mete(n,tp,l,x,y,c,q=True):
        E.append((n,tp,l,x,y,c))
        if q:a,b,u,v=plano(x,y,12);C[int(a),int(b)].append([n,tp,int(u),int(v),c,l])
    L=pq.read_table(ENT+'/lugares.parquet',columns=['n','c','q','l','x','y','s']);L=L.filter(pc.and_(pc.greater_equal(L['q'],.3),pc.not_equal(pc.fill_null(L['s'],''),'permanently_closed'))).sort_by([('q','descending'),('n','ascending'),('x','ascending'),('y','ascending')])
    for n,c,q,l,x,y in zip(*(L[k].to_pylist() for k in('n','c','q','l','x','y'))):
        n=limpo(n)
        if re.search(r'\w',n) and novo(simples(n),x,y,1):mete(n,TIPO.get(c,'z'),terra(l),x,y,int(q*10),q>=.4)
    # do OpenStreetMap só entra o que tem moradas espanholas perto; a terra é a dessas moradas
    M=dict(zip(zip(np.round(X*100).astype(int).tolist(),np.round(Y*100).astype(int).tolist()),t['l'].to_pylist()))
    perto=sorted(((a,b) for a in range(-4,5) for b in range(-4,5)),key=lambda k:k[0]**2+k[1]**2)
    onde=lambda x,y:next((M[round(x*100)+a,round(y*100)+b] for a,b in perto if (round(x*100)+a,round(y*100)+b) in M),None)
    for f in('uso','infra','edificios'):
        for r in pq.read_table(f'{ENT}/{f}.parquet').to_pylist():
            n=limpo(r['n']);c=r['c']
            if len(re.sub(r'[\W\d_]','',n))<4 or c and c not in OSM:continue
            l=onde(r['x'],r['y'])
            if l and novo(simples(n),r['x'],r['y'],2):mete(n,OSM.get(c,'z'),l,r['x'],r['y'],6)
    nl=len(E)
    g=t.group_by(['r','l']).aggregate([('x','mean'),('y','mean'),('x','count')])
    for r,l,x,y,k in zip(*(g[c].to_pylist() for c in('r','l','x_mean','y_mean','x_count'))):mete(r.replace('|',' '),'',l,x,y,min(9,2+int(math.log2(k))),False)
    nr=len(E)-nl
    # cidades, aldeias e bairros; "Sevilha (Sevilla)" quando em português se diz de outra maneira
    for r in sorted(pq.read_table(ENT+'/terras.parquet').to_pylist(),key=lambda r:(-(r['h'] or 0),r['n'] or '',r['x'],r['y'])):
        n=limpo(terra(r['es'] or r['n']))
        if not n or r['k'] in('county','localadmin','region'):continue
        h=r['h'] or 0;c=min(10,max({'city':8,'town':6,'village':4}.get(r['c'],2),int(math.log10(h)*1.8) if h else 0));pt=limpo(r['pt'])
        nome=f'{pt} ({n})' if pt and simples(pt)!=simples(n) else n
        if limpo(r['n']) and simples(limpo(r['n'])) not in simples(nome) and '/' not in r['n']:nome+=f" ({limpo(r['n'])})" if '(' not in nome else ''
        if novo('y'+simples(n),r['x'],r['y'],10):mete(nome,'y',(onde(r['x'],r['y']) or '') if r['k']!='locality' or c<6 else '',r['x'],r['y'],c,False)
    print(nl,'locais;',nr,'ruas;',len(E)-nl-nr,'terras',flush=True)
    tot=0
    for (x,y),v in C.items():
        T={}
        for a in v:a[5]=T.setdefault(a[5],len(T))
        tot+=grava(f'{SAI}/locais/{x}/{y}.gz',{'t':list(T),'l':v})
    print(len(C),'quadrados',tot//10**6,'MB',flush=True);del C,vistos,M,t,g,L
    # a lista e as palavras vão para o disco: cada processo só carrega as letras que está a fazer
    W=[];K=[]
    for i,e in enumerate(E):
        for w in palavras(e[0]):W.append(w);K.append(i)
    def disco(n,t):
        with pa.OSFile(f'{ENT}/{n}.arrow','wb') as o,pa.ipc.new_file(o,t.schema) as w:w.write_table(t)
    disco('lista',pa.table({k:pa.array([e[i] for e in E]) for i,k in enumerate('ntlxyc')}));del E
    p=pa.table({'p':pc.utf8_slice_codeunits(pa.array(W),0,3),'w':W,'i':pa.array(K,pa.int32())}).sort_by('p');del W,K;disco('palavras',p.select(['w','i']))
    r=pc.run_end_encode(p['p'].combine_chunks());fins=r.run_ends.to_pylist();tarefas=[(p,a,b,ENT,SAI) for p,a,b in zip(r.values.to_pylist(),[0]+fins,fins)];del p
    with mp.get_context('spawn').Pool(3) as P:R=P.map(folhas,sorted(tarefas,key=lambda a:a[1]-a[2]),chunksize=4)
    for n in('lista','palavras'):os.remove(f'{ENT}/{n}.arrow')
    lista={}
    for l,_,_ in R:lista.update(l)
    grava(f'{SAI}/nomes/lista.gz',lista);print(len(lista),'ficheiros de nomes',sum(r[1] for r in R)//10**6,'MB; o maior',max(r[2] for r in R)//1000,'KB')
def folhas(a):
    p,de,ate,ENT,SAI=a;lista={};tot=maior=0
    abre=lambda n:pa.ipc.open_file(pa.memory_map(f'{ENT}/{n}.arrow')).read_all()
    t=abre('palavras').slice(de,ate-de);W,K=t['w'].to_pylist(),t['i'].to_pylist();ids=sorted(set(K))
    e=abre('lista').take(pa.array(ids));EE=dict(zip(ids,zip(*(e[k].to_pylist() for k in 'ntlxyc'))))
    def folha(p,l):
        nonlocal tot,maior
        ids=list(dict.fromkeys(i for w,i in sorted(l,key=lambda k:(k[0]!=p,-EE[k[1]][5],EE[k[1]][0],EE[k[1]][3],EE[k[1]][4]))))
        partida=len(ids)>8000 and len(p)<8
        if partida:
            F=collections.defaultdict(list)
            for w,i in l:
                if len(w)>len(p):F[w[:len(p)+1]].append((w,i))
            for k,v in F.items():folha(k,v)
            ids=ids[:max(1500,min(sum(w==p for w,i in l),15000))]
        T={};L=[]
        for i in ids:n,t,l2,x,y,c=EE[i];L.append(f'{n}|{t}|{T.setdefault(l2,len(T))}|{x:.5f}|{y:.5f}|{c}')
        k=grava(f'{SAI}/nomes/{p}.gz',{'t':list(T),'l':L});tot+=k;maior=max(maior,k);lista[p]=1 if partida else 0
    folha(p,list(zip(W,K)));return lista,tot,maior
if __name__=='__main__':main()

#!/usr/bin/env python3
"""Nomes de ruas ditos pelas vozes do Norteo: docs/vozes/ruas/{voz}/{0..1023}.bin (formato igual ao de vozes.py)
Uso: ruas_vozes.py gravar pasta_dos_modelos lista.json pasta_de_trabalho voz     (pode parar e continuar)
     ruas_vozes.py juntar pasta_de_trabalho docs/vozes/ruas voz [voz ...]
lista.json: [nome, ...] (nomes de ruas do OpenStreetMap, via Overture Maps, ODbL)
A chave de um nome tem de dar o mesmo aqui e em chaveRua, no vozes.js."""
import collections,json,os,re,struct,sys,unicodedata
TROCA=dict(r='rua',av='avenida',ave='avenida',avda='avenida',tv='travessa',trav='travessa',lg='largo',lgo='largo',est='estrada',estr='estrada',pc='praca',pct='praceta',al='alameda',cc='calcada',
 dr='doutor',dra='doutora',eng='engenheiro',engo='engenheiro',arq='arquiteto',arquitecto='arquiteto',prof='professor',profa='professora',sto='santo',sta='santa',s='sao',d='dom',dona='dom',gen='general',alm='almirante',cap='capitao',cor='coronel',
 maj='major',sarg='sargento',ten='tenente',cmdt='comandante',pe='padre',p='padre',sra='senhora',sr='senhor',n='nossa',na='nossa',mq='marques',inf='infante')
def chave(t):
    t=''.join(c for c in unicodedata.normalize('NFD',t.lower().replace('º','').replace('ª','')) if not unicodedata.combining(c))
    return ''.join(TROCA.get(p,p) for p in re.findall('[a-z0-9]+',t) if p not in('de','da','do','das','dos','e'))
def lugar(k):
    h=2166136261
    for c in k.encode():h=(h^c)*16777619&0xffffffff
    return h%1024
A='Rua Travessa Avenida Estrada Praceta Calçada Praça Rotunda Viela Alameda Azinhaga Canada Ponte Vereda Ladeira Rampa Quelha Via Variante Ruela Escadinhas Calçadinha Circular Marginal Quinta Vila Urbanização Radial Autoestrada Azinhaguinha Reta Recta Subida Descida Volta'.split()
O='Largo Beco Caminho Bairro Impasse Cantinho Canto Pátio Recanto Passeio Campo Jardim Túnel Viaduto Parque Eixo Cais Loteamento Casal Terreiro Itinerário Acesso Nó'.split()
EXT={'R.':'Rua','Av.':'Avenida','Tv.':'Travessa','Trav.':'Travessa','Lg.':'Largo','Est.':'Estrada','Dr.':'Doutor','Dr.ª':'Doutora','Drª':'Doutora','Dra.':'Doutora','Eng.':'Engenheiro','Eng.º':'Engenheiro','Engº':'Engenheiro','Arq.':'Arquiteto','Prof.':'Professor','Profª':'Professora','Prof.ª':'Professora','Sto.':'Santo','Sta.':'Santa','S.':'São',
 'Gen.':'General','Alm.':'Almirante','Cap.':'Capitão','Cor.':'Coronel','Maj.':'Major','Ten.':'Tenente','Pe.':'Padre','P.e':'Padre','Pe':'Padre','Sr.':'Senhor','Sr.ª':'Senhora','Srª':'Senhora','Sra.':'Senhora','N.ª':'Nossa','Nª':'Nossa','N.':'Nossa','Nª.':'Nossa','Cmdt.':'Comandante','Sarg.':'Sargento'}
DONAS=('maria','leonor','filipa','amelia','estefania','ines','beatriz','teresa','isabel','catarina','constanca','mafalda','ana','luisa','antonia','rosa','carlota','berta','joana','dinora','mecia','sancha','urraca','brites','francisca','emilia','adelaide','helena','laura','julia')
REIS=dict(I='Primeiro',II='Segundo',III='Terceiro',IV='Quarto',V='Quinto',VI='Sexto',VII='Sétimo',VIII='Oitavo',IX='Nono',X='Décimo',XI='Onze',XII='Doze',XIII='Treze',XIV='Catorze',XVI='Dezasseis',XXI='vinte e um',XXIII='vinte e três')
def num(n):
    from vozes import num as f
    return f(n) if n<1000 else ('mil' if n<2000 else f(n//1000)+' mil')+((' e ' if n%1000<=100 or n%100==0 else ' ')+f(n%1000) if n%1000 else '')
ORD='- primeir segund terceir quart quint sext sétim oitav non décim'.split()
def falar(t):
    """o nome como se diz, ou None se não se deve gravar"""
    t=re.sub(r'\s*\([^)]*\)','',t).strip()
    if not 5<len(t)<=58 or re.search(r'[;/|\\_"*+&:]|\d-|\b(EN|EM|CM|IC|IP|ER|A)[ -]?\d',t):return None
    t=re.sub(r'\b(R|Av|Tv|Lg|Dr|Dra|Eng|Prof|Sto|Sta|S|D|Gen|Alm|Cap)\.(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])',r'\1. ',t);p=t.split();o=[]
    for i,w in enumerate(p):
        s=p[i+1] if i+1<len(p) else '';k=w.rstrip(',')
        if k in('D.','D'):w='Dona' if chave(s) in DONAS else 'Dom'
        elif k in EXT:w=EXT[k]
        elif k in REIS and i>1 and (len(k)>1 or re.match('João|Pedro|Afonso|Manuel|Carlos|Luís|Pio|Paulo|Sancho|Dinis|José|Fernando|Duarte|Sebastião',p[i-1])):w=REIS[k][:-1]+'a' if len(k)<3 and 'Dona' in o else REIS[k]
        elif m:=re.fullmatch(r'(\d+)\.?([ºª°])',k):
            n=int(m[1])
            if not 0<n<=10:return None
            w=ORD[n]+('a' if m[2]=='ª' else 'o')
        elif k.isdigit():w='primeiro' if k in('1','01') and s=='de' else num(int(k)) if int(k)<10000 else None
        elif re.search(r'\d',k):return None
        if w is None:return None
        o.append(w)
    if ' '.join(o)=='segunda Circular':return 'para a segunda Circular.'
    if '.' in ' '.join(o):return None
    g=o[0][:1].upper()+o[0][1:]
    if g not in A+O or len(o)<2:return None
    o[0]=g;return f'para {"a" if g in A else "o"} {" ".join(o)}.'
def escreve(d,B):
    ix={};p=0
    for k,m in B:ix[k]=[p,len(m)];p+=len(m)
    j=json.dumps(ix,separators=(',',':')).encode();open(d,'wb').write(struct.pack('<I',len(j))+j+b''.join(m for _,m in B))
def gravar(modelos,lista,pasta,voz):
    sys.argv=[sys.argv[0],modelos]
    import numpy as np,vozes as v,subprocess,time
    f=v.Piper() if v.VOZES[voz]=='tugao' else v.Supertonic(v.VOZES[voz]);P=f'{pasta}/{voz}';os.makedirs(P,exist_ok=True)
    F={}
    for n in json.load(open(lista)):
        t=falar(n)
        if t:F.setdefault(chave(n),t)
    print(voz,len(F),'nomes',flush=True);t0=time.time();feitos=0;mau=0
    for k,t in F.items():
        d=f'{P}/{k}.mp3'
        if os.path.exists(d):continue
        melhor=None
        for s in range(4):
            try:
                w,sr=f(t,s);w=v.apara(w,sr);dur=len(w)/sr;esp=.37+len(t)*.031 if voz=='rui' else .04+len(t)*.051;erro=abs(np.log(max(dur,.01)/esp))
                if melhor is None or erro<melhor[0]:melhor=(erro,subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af','atempo=.85','-ar','24000','-b:a','24k','-map_metadata','-1','-write_xing','0','-f','mp3','-'],input=w.astype('<f4').tobytes(),stdout=subprocess.PIPE,check=True,timeout=15).stdout)
            except (subprocess.SubprocessError,KeyError):continue
            if erro<.4:break
        if melhor is None or melhor[0]>.7:mau+=1;open(d+'.mau','w').write(t);continue
        open(d+'.t','wb').write(melhor[1]);os.replace(d+'.t',d);feitos+=1
        if feitos%200==0:print(voz,feitos,round(time.time()-t0),'s; maus',mau,flush=True)
    print(voz,'FIM',feitos,'maus',mau,round(time.time()-t0),'s',flush=True)
def juntar(pasta,saida,vozes):
    for voz in vozes:
        L=collections.defaultdict(list)
        for f in sorted(os.listdir(f'{pasta}/{voz}')):
            if f.endswith('.mp3'):L[lugar(f[:-4])].append((f[:-4],open(f'{pasta}/{voz}/{f}','rb').read()))
        os.makedirs(f'{saida}/{voz}',exist_ok=True)
        for n,B in L.items():escreve(f'{saida}/{voz}/{n}.bin',B)
        print(voz,sum(map(len,L.values())),'nomes em',len(L),'ficheiros,',sum(len(m) for B in L.values() for _,m in B)//10**6,'MB')
if __name__=='__main__':
    if sys.argv[1]=='gravar':gravar(*sys.argv[2:6])
    else:juntar(sys.argv[2],sys.argv[3],sys.argv[4:])

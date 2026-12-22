import sys;from base import *
CAM=sys.argv[1];Q=sys.argv[2:]
AB=np.abs
def fatia(t):return liso([(z,w) for z,w in t]+[(z,-w) for z,w in t[::-1]],2)
def carro(nome,lado,topo,cabl,cabt,ombro,rz,rr,vidl,vidf,vidt,alt,far,tras,esc,larg,saia=.36,extra=[],kc=.13,tomb=.34,corte=None):
    ld,cb,tp=liso(lado),liso(cabl),fatia(topo)
    base=lambda x,y,z:smax(smax(poli(z,y,ld,.05),poli(z,x,tp,.03),.26),AB(x)-(larg-.10*np.clip((.62-y)/.5,0,1)-.2*np.clip((y-.70)/.5,0,1)**2),.18)
    cab=lambda x,y,z:smax(smax(poli(z,y,cb,.05),AB(x)-(cabt-tomb*(y-ombro)),.22),poli(z,x,tp,-.08),.25)
    arcos=lambda x,y,z:U(*[I(L(y-rr,z-c)-rr-.07,.40-AB(x)) for c in rz])
    tudo=lambda x,y,z:smax(smin(base(x,y,z),cab(x,y,z),kc),-arcos(x,y,z),.03) if corte is None else smax(smax(smin(base(x,y,z),cab(x,y,z),kc),-arcos(x,y,z),.03),-corte(x,y,z),.04)
    vl=vidl if isinstance(vidl[0],list) else [vidl]
    pl=lambda x,y,z:I(U(*[poli(z,y,v,.055) for v in vl]),.32-AB(x))
    pf=lambda x,y,z:I(caixa2(x/(1-.30*(y-vidf[1])),y-vidf[1],vidf[0],vidf[2],.09),z-vidf[3])
    pt=lambda x,y,z:I(caixa2(x/(1-.30*(y-vidt[1])),y-vidt[1],vidt[0],vidt[2],.09),vidt[3]-z)
    jan=lambda x,y,z:U(pl(x,y,z),pf(x,y,z),pt(x,y,z))
    F=lambda x,y,z:far(AB(x),y,z);K=lambda x,y,z:tras(AB(x),y,z);E=lambda x,y,z:U(y-saia,esc(AB(x),y,z))
    rec=lambda x,y,z:-U(jan(x,y,z),F(x,y,z),K(x,y,z),E(x,y,z))
    dim=max(p[0] for p in lado)+.35;B=((-1.3,1.3),(.05,alt),(-dim,dim));M=((-1.3,1.3),(0,1.2),(-dim,dim))
    fu=lambda d:(lambda x,y,z:tudo(x,y,z)+d)
    P=[('pintura',(tudo,rec),B,.021,5200),('vidro',(fu(.012),lambda x,y,z:jan(x,y,z)-.012),B,.023,1300),('farol',(fu(.004),lambda x,y,z:F(x,y,z)-.01),B,.02,360),('travao',(fu(.004),lambda x,y,z:K(x,y,z)-.01),B,.02,460),
       ('plastico',lambda x,y,z:U(I(tudo(x,y,z)+.01,I(E(x,y,z)-.01,-F(x,y,z),-K(x,y,z))),I(base(x,y,z)+.06,y-rr*2,.1-y)),B,.026,1000)]
    pneu=lambda x,y,z:U(*[I(cilx(AB(x)-(larg-.17),y,z,rr,c,rr,.17,.07),-cilx(AB(x)-(larg+.02),y,z,rr,c,rr*.7,.06,.02)) for c in rz])
    def jante(x,y,z):
        r=[]
        for c in rz:
            a=np.arctan2(y-rr,z-c);R=L(y-rr,z-c);k=5;aa=(a+np.pi/k)%(2*np.pi/k)-np.pi/k
            r.append(I(smin(smin(AB(R*np.sin(aa))-.06*(1-.35*R/rr),AB(R-rr*.64)-.04,.04),R-.1,.04),R-rr*.69,AB(AB(x)-(larg-.045))-.035))
        return U(*r)
    P+=[('pneu',pneu,M,.034,1300),('jante',jante,M,.022,1300)]
    for e in extra:P.append((e[0],e[1](tudo),*e[2:]))
    grava(CAM,nome,P)
T=lambda f,t,w:[(-f,w*.35),(-f+.03,w*.66),(-f+.26,w*.88),(-f+.8,w*.95),(0,w*.97),(t-.8,w*.96),(t-.24,w*.90),(t-.02,w*.70),(t,w*.35)]
esp=lambda y,z,w:('pintura',lambda t:(lambda x,Y,Z:smin(elip(AB(x)-w,Y-y,Z-z,.13,.095,.085),caps(AB(x),Y,Z,(w-.24,y-.07,z+.03),(w,y-.02,z),.03),.04)),((-1.45,1.45),(y-.2,y+.2),(z-.2,z+.2)),.02,420)
mat=lambda y,z:('matricula',lambda t:(lambda x,Y,Z:t(x,Y,Z)-.006,lambda x,Y,Z:I(caixa2(x,Y-y,.24,.055,.015),z-Z)),((-.4,.4),(y-.12,y+.12),(z,z+1)),.02,80)
def carros():
    base=dict(lado=[(-1.74,.36),(-1.80,.66),(-1.56,.88),(-.9,1.02),(1.2,1.07),(1.72,1.0),(1.80,.7),(1.72,.36)],topo=T(1.86,1.86,1.04),cabl=[(-1.12,.78),(-.44,1.46),(.12,1.64),(.86,1.60),(1.46,1.34),(1.68,.86),(1.6,.7)],cabt=.93,ombro=.95,rz=(-1.14,1.12),rr=.40,
      vidl=[[(-.72,1.12),(-.22,1.42),(.14,1.46),(.18,1.12)],[(.38,1.12),(.36,1.46),(.82,1.42),(1.08,1.14)]],vidf=(.64,1.25,.20,-.35),vidt=(.60,1.28,.165,1.0),alt=1.8,
      far=lambda x,y,z:L(x-.68,y-.72,(z+1.70)*.8)-.19,tras=lambda x,y,z:L(x-.70,y-.80,(z-1.72)*.8)-.17,
      esc=lambda x,y,z:U(I(caixa2(x,y-.47,.62,.075,.07),z+1.4),I(caixa2(x,y-.52,.31,.09,.03),1.4-z)),larg=1.03)
    aro=('jante',lambda t:(lambda x,y,z:t(x,y,z)-.012,lambda x,y,z:AB(L(AB(x)-.68,y-.72,(z+1.70)*.8)-.205)-.02),((-1.1,1.1),(.4,1.05),(-2.1,-1.2)),.016,500)
    if 'carro' in Q:carro('carro',**base,extra=[esp(1.12,-.62,1.02),mat(.52,1.4),aro])
    if 'taxi' in Q:
        base2=dict(base);carro('taxi',**base2,extra=[esp(1.12,-.62,1.02),mat(.52,1.4),aro,('cor:#3ddc84',lambda t:(lambda x,y,z:smax(caixa(x,y-1.76,z-.22,.40,.12,.12,.05),AB(x)-.40,.05)),((-.5,.5),(1.55,1.95),(.0,.45)),.018,500)])
    if 'suv' in Q:
        carro('suv',[(-1.88,.42),(-1.94,.82),(-1.76,1.10),(-.95,1.20),(1.4,1.24),(1.84,1.18),(1.92,.8),(1.84,.42)],T(1.99,1.98,1.08),
          [(-1.16,.92),(-.60,1.68),(-.1,1.88),(1.2,1.85),(1.66,1.70),(1.84,1.05),(1.74,.9)],.98,1.14,(-1.24,1.22),.46,
          [[(-.78,1.32),(-.36,1.64),(-.02,1.69),(.02,1.32)],[(.22,1.32),(.20,1.69),(.74,1.69),(.76,1.32)],[(.96,1.32),(.95,1.68),(1.22,1.65),(1.34,1.34)]],(.66,1.47,.21,-.45),(.66,1.50,.17,1.3),2.05,
          lambda x,y,z:I(caixa2(x-.70,y-.95,.20,.06,.05),z+1.3),lambda x,y,z:I(U(caixa2(x,y-1.05,.92,.04,.04),caixa2(x-.80,y-.99,.10,.10,.04)),1.3-z),
          lambda x,y,z:U(I(caixa2(x,y-.67,.56,.13,.07),z+1.4),I(caixa2(x,y-.70,.34,.10,.03),1.4-z)),1.08,saia=.46,
          extra=[esp(1.33,-.70,1.07),mat(.70,1.4),('plastico',lambda t:(lambda x,y,z:U(caps(AB(x),y,z,(.64,1.985,.02),(.62,1.975,1.22),.028),caps(AB(x),y,z,(.64,1.985,.02),(.64,1.86,-.12),.026),caps(AB(x),y,z,(.62,1.975,1.22),(.62,1.86,1.38),.026))),((-.8,.8),(1.75,2.05),(-.3,1.5)),.02,500)])
    if 'desportivo' in Q:
        carro('desportivo',[(-2.06,.26),(-2.14,.48),(-1.92,.76),(-1.34,.93),(-.8,.90),(.6,.95),(1.6,1.03),(2.04,.98),(2.10,.66),(1.96,.30)],T(2.16,2.10,1.10),
          [(-1.18,.62),(-.40,1.18),(.14,1.33),(.75,1.26),(1.55,.98),(1.9,.72),(1.6,.6)],.90,.80,(-1.32,1.28),.385,
          [(-.62,.98),(-.18,1.14),(.18,1.17),(.60,1.13),(.88,.99)],(.62,1.085,.10,-.30),(.52,1.10,.105,.75),1.65,
          lambda x,y,z:I(caixa2(rot(x-.70,y-.61,14)[0],rot(x-.70,y-.61,14)[1],.20,.045,.04),z+1.3),lambda x,y,z:I(caixa2(x,y-.80,.90,.038,.035),1.5-z),
          lambda x,y,z:U(I(caixa2(x-.62,y-.38,.26,.085,.05),z+1.4),I(caixa2(x,y-.60,.60,.11,.05),1.5-z)),1.10,saia=.28,kc=.2,tomb=.5,
          extra=[esp(.98,-.62,1.06),mat(.60,1.5),('pintura',lambda t:(lambda x,y,z:U(smax(caixa(x,y-1.24-.02*AB(x),z-1.86,.96,.035,.17,.03),AB(x)-.96,.03),smax(caixa(AB(x)-.93,y-1.19,z-1.88,.03,.11,.18,.025),-9+x*0,.01))),((-1.1,1.1),(1.0,1.4),(1.6,2.15)),.02,700),('plastico',lambda t:(lambda x,y,z:caps(AB(x),y,z,(.52,.92,1.72),(.52,1.22,1.86),.04)),((-.7,.7),(.8,1.3),(1.6,2)),.02,200),
                 ('jante',lambda t:(lambda x,y,z:I(L(AB(x)-.30,y-.40)-.085,-L(AB(x)-.30,y-.40)+.055,AB(z-2.02)-.1)),((-.5,.5),(.28,.52),(1.85,2.2)),.016,400)])
    if 'carrinha' in Q:
        carro('carrinha',[(-1.98,.38),(-2.04,.72),(-1.86,.98),(-1.3,1.08),(1.4,1.1),(2.0,1.1),(2.06,.7),(2.0,.38)],T(2.10,2.10,1.06),
          [(-1.66,.9),(-1.06,1.80),(-.6,2.10),(1.7,2.12),(2.02,2.0),(2.06,1.0),(1.9,.9)],1.02,1.05,(-1.32,1.28),.42,
          [(-1.14,1.30),(-.80,1.72),(-.42,1.78),(-.42,1.30)],(.76,1.53,.27,-.7),(.66,1.66,.20,1.7),2.35,
          lambda x,y,z:I(caixa2(x-.74,y-.86,.16,.10,.06),z+1.4),lambda x,y,z:I(caixa2(x-.88,y-1.12,.055,.24,.05),1.6-z),
          lambda x,y,z:U(I(caixa2(x,y-.62,.52,.11,.06),z+1.5),I(caixa2(x,y-.64,.34,.09,.03),1.6-z),I(AB(x)-.012,y-1.98,.5-y,1.6-z)),1.05,saia=.42,tomb=.12,extra=[esp(1.32,-1.06,1.08),mat(.64,1.6)])
def bichos():
    X=lambda f:(lambda x,y,z:f(AB(x),y,z))
    olhos=lambda ax,y,z,e=1:[('olho',lambda X_,Y,Z:elip(AB(X_)-ax,Y-y,Z-z,.115*e,.155*e,.08),((-.7,.7),(y-.25,y+.25),(z-.2,z+.2)),.016,500),('brilho',lambda X_,Y,Z:L(AB(X_-.02)-ax,Y-y-.06*e,Z-z+.075)-.036*e,((-.7,.7),(y-.1,y+.2),(z-.2,z+.05)),.012,160)]
    lenco=('pintura',lambda x,y,z:U(smax(AB(L(x,z-.02)-.54)-.13,AB(y-1.25)-.12,.12),I(caixa(*rot(x-.30,y-.97,-12),z-.66,.15,.30,.07,.06))),((-.85,.85),(.5,1.5),(-.85,.9)),.022,1300)
    tronco=lambda x,y,z:smin(elip(x,y-.82,z-.05,.66,.72,.62),elip(x,y-.42,z-.02,.70,.42,.64),.2)
    mem=lambda x,y,z:U(caps(AB(x),y,z,(.54,1.08,-.20),(.46,.78,-.58),.17,.155),elip(AB(x)-.36,y-.2,z+.38,.25,.2,.35))
    cab=lambda x,y,z,l=.88,al=.70:smin(elip(x,y-1.88,z+.05,l,al,.72),elip(AB(x)-.46,y-1.68,z+.16,.42,.36,.44),.2)
    B=((-1.2,1.2),(-.02,2.98),(-1.25,1.9))
    if 'raposa' in Q or 'gato' in Q:
        for nome,cor,branco,ponta in (('raposa','#f07a22','#fff4e6','#33241f'),('gato','#5b6472','#ffffff','#5b6472')):
            if nome not in Q:continue
            rp=nome=='raposa'
            foc=(lambda x,y,z:elip(x,y-1.62,z+.70,.25,.19,.36)) if rp else (lambda x,y,z:elip(x,y-1.62,z+.66,.27,.18,.20))
            ore=lambda x,y,z:smax(caps(AB(x),y,z,(.46,2.12,.02),(.66,2.78,0),.36,.075),AB(z-.02)-.16,.1)
            rabo=(lambda x,y,z:smin(smin(caps(x,y,z,(0,.42,.5),(.18,.62,1.05),.2,.36),caps(x,y,z,(.18,.62,1.05),(.28,1.22,1.36),.36,.33),.12),caps(x,y,z,(.28,1.22,1.36),(.22,1.74,1.30),.33,.06),.12)) if rp else (lambda x,y,z:smin(smin(caps(x,y,z,(0,.36,.5),(.24,.42,1.05),.15),caps(x,y,z,(.24,.42,1.05),(.40,.92,1.34),.15),.1),caps(x,y,z,(.40,.92,1.34),(.24,1.46,1.36),.15,.13),.1))
            pele=lambda x,y,z:U(smin(smin(smin(cab(x,y,z),foc(x,y,z),.22),ore(x,y,z),.1),tronco(x,y,z),.12),mem(x,y,z),rabo(x,y,z))
            cl=1.36 if rp else 1.22
            rec=lambda x,y,z:U(I(U(elip(AB(x)-.42,y-1.54,z+.62,.42,.34,.60),elip(x,y-1.5,z+.75,.34,.24,.5)),z+.1) if rp else I(U(elip(AB(x)-.17,y-1.58,z+.80,.25,.2,.3)),z+.1),elip(x,y-.78,z+.55,.40,.52,.34),I(cl+.12*np.sin(np.arctan2(x-.25,z-1.33)*5)*0-y,.86-z),I(y-.24,AB(x)-.8,z-.2) if not rp else 9+x*0)
            esc=(lambda x,y,z:I(2.60-y,.22-AB(x))) if rp else (lambda x,y,z:9+x*0)
            if not rp:cl=1.22
            grava(CAM,nome,[('cor:'+cor,(pele,lambda x,y,z:-U(rec(x,y,z),esc(x,y,z))),B,.028,4600),('cor:'+branco,(pele,rec),B,.028,2200)]+([('cor:'+ponta,(pele,esc),B,.022,500)] if rp else [])+[('cor:#ff9fb0' if not rp else 'cor:#33241f',lambda x,y,z:elip(x,y-(1.70 if rp else 1.68),z+(1.03 if rp else .855),.10 if rp else .075,.075 if rp else .05,.07),((-.2,.2),(1.5,1.9),(-1.25,-.7)),.014,240),
              ('cor:#ffc2cc' if not rp else 'cor:#33241f',(lambda x,y,z:ore(x,y,z)-.012,lambda x,y,z:I(smax(caps(AB(x),y,z,(.47,2.2,-.12),(.62,2.6,-.12),.19,.05),AB(z+.2)-.2,.02),z+.04)),((-1,1),(2,2.9),(-.4,0)),.02,500)]+olhos(.35,1.90,-.71)+[lenco])
    if 'panda' in Q:
        pele=lambda x,y,z:smin(smin(cab(x,y,z,.94,.74),elip(x,y-1.62,z+.64,.30,.21,.24),.2),tronco(x,y,z),.12)
        pt=lambda x,y,z:U(mem(x,y,z),L(AB(x)-.68,y-2.50,(z-.02)*1.3)-.27)
        manch=lambda x,y,z:I(elip(*rot(AB(x)-.37,y-1.86,-32),z+.75,.17,.26,.34),z+.3)
        cinta=lambda x,y,z:smax(AB(y-1.12)-.17,L(x,z)-1.0,.02)
        grava(CAM,'panda',[('cor:#ffffff',(pele,lambda x,y,z:-U(manch(x,y,z),cinta(x,y,z))),B,.028,4200),('cor:#1d1f24',(pele,lambda x,y,z:U(manch(x,y,z),cinta(x,y,z))),B,.026,1600),('cor:#1d1f24',pt,B,.028,2200),
          ('cor:#1d1f24',lambda x,y,z:elip(x,y-1.70,z+.875,.10,.065,.06),((-.2,.2),(1.5,1.9),(-1.1,-.7)),.014,200),('cor:#ffffff',lambda x,y,z:L(x,y-.52,z-.72)-.16,((-.3,.3),(.3,.8),(.5,1)),.022,300)]+olhos(.34,1.88,-.735,.82)+[lenco])
    if 'dino' in Q:
        foc=lambda x,y,z:elip(x,y-1.66,z+.66,.50,.32,.42)
        rabo=lambda x,y,z:smin(caps(x,y,z,(0,.45,.45),(0,.34,1.15),.44,.27),caps(x,y,z,(0,.34,1.15),(.10,.52,1.80),.27,.07),.12)
        pele=lambda x,y,z:smin(smin(smin(smin(cab(x,y,z,.80,.72),foc(x,y,z),.18),tronco(x,y,z),.14),rabo(x,y,z),.16),mem(x,y,z),.05)
        bar=lambda x,y,z:I(elip(x,y-.74,z+.58,.42,.56,.40),z+.2)
        esp_=[(2.62,-.10,.24,0),(2.42,.42,.27,38),(2.0,.74,.27,70),(1.40,.72,.25,72),(.98,.78,.24,50),(.76,1.18,.20,15),(.72,1.55,.15,20)]
        def cr(x,y,z):
            r=[]
            for (a,b,k,g) in esp_:
                u,w=rot(z-b,y-a,g);r.append(smax(poli(u,w,liso([(-k,-.14),(0,k*1.15),(k,-.14)],1),.03),AB(x)-.085,.07))
            return U(*r)
        grava(CAM,'dino',[('pintura',(pele,lambda x,y,z:-bar(x,y,z)),B,.028,5200),('cor:#fff3c9',(pele,bar),B,.028,900),('cor:#ffb52e',cr,((-.3,.3),(.4,3),(-.5,1.9)),.022,1300),('cor:#0e0c0e',lambda x,y,z:elip(AB(x)-.16,y-1.82,z+1.02,.045,.04,.04),((-.3,.3),(1.7,1.95),(-1.15,-.9)),.012,200),
           ('cor:#ff9fb0',(lambda x,y,z:pele(x,y,z)-.006,lambda x,y,z:I(elip(AB(x)-.56,y-1.62,z+.6,.13,.085,.4),z+.2)),((-1,1),(1.4,1.85),(-1.2,-.1)),.02,200)]+olhos(.40,2.02,-.66,1.05))
    if 'pinguim' in Q:
        pele=lambda x,y,z:smin(smin(elip(x,y-1.0,z-.02,.86,.98,.78),elip(x,y-1.92,z+.02,.80,.70,.70),.3),elip(x,y-.36,z-.72,.24,.14,.30),.12)
        asa=lambda x,y,z:elip(*rot(AB(x)-.90,y-1.05,24),z-.0,.13,.56,.32)
        rec=lambda x,y,z:I(U(elip(AB(x)-.30,y-1.86,z+.62,.38,.42,.42),elip(x,y-.92,z+.62,.62,.80,.46)),z+.05)
        lc=('pintura',lambda x,y,z:U(smax(AB(L(x,z-.02)-.72)-.12,AB(y-1.46)-.12,.12),I(caixa(*rot(x-.36,y-1.14,-10),z-.80,.15,.32,.07,.06))),((-1,1),(.6,1.7),(-1,1.1)),.024,1300)
        grava(CAM,'pinguim',[('cor:#27324a',(pele,lambda x,y,z:-rec(x,y,z)),B,.028,3600),('cor:#ffffff',(pele,rec),B,.028,1300),('cor:#27324a',asa,B,.028,900),
          ('cor:#ffa51f',lambda x,y,z:U(elip(AB(x)-.36,y-.10,z+.42,.30,.11,.40),smin(elip(x,y-1.74,z+.80,.20,.09,.24),elip(x,y-1.70,z+.76,.15,.06,.17),.03)),((-.8,.8),(-.03,2),(-1.15,.1)),.022,1300)]+olhos(.33,1.96,-.655)+[lc])
    if 'astronauta' in Q:
        fato=lambda x,y,z:smin(U(smin(tronco(x,y,z),caps(AB(x),y,z,(.52,1.10,-.05),(.74,.66,-.30),.21,.19),.06),elip(AB(x)-.34,y-.22,z+.14,.29,.24,.38)),9+x*0,.01)
        cap=lambda x,y,z:elip(x,y-1.98,z,.94,.86,.86)
        vis=lambda x,y,z:I(caixa2(x,y-1.94,.66,.46,.38),z+.05)
        moch=lambda x,y,z:caixa(x,y-.98,z-.72,.52,.56,.24,.16)
        grava(CAM,'astronauta',[('cor:#f4f6fa',(cap,lambda x,y,z:-vis(x,y,z)),B,.028,2600),('vidro',lambda x,y,z:elip(x,y-1.98,z,.90,.82,.82),B,.028,1500),('cor:#f4f6fa',fato,B,.028,2600),
          ('pintura',lambda x,y,z:U(moch(x,y,z),I(smax(AB(L(x*.92,z)-.62)-.12,AB(y-1.24)-.10,.1)),I(AB(L(AB(x)-.70,y-.76,z+.24)-.21)-.02,AB(rot(AB(x)-.70,y-.76,-32)[1])-.05),caixa(AB(x)-.95,y-1.98,z,.08,.24,.24,.07)),B,.024,2400),
          ('travao',lambda x,y,z:caixa(AB(x)-.28,y-1.22,z-.95,.10,.06,.05,.04),((-.5,.5),(1.05,1.4),(.8,1.1)),.018,240),('jante',lambda x,y,z:U(I(L(AB(x)-.24,z-.72)-.13,y-.46,.30-y)),((-.5,.5),(.2,.6),(.5,.95)),.02,300),
          ('brilho',lambda x,y,z:elip(*rot(x+.34,y-2.16,35),z+.80,.05,.13,.06),((-.6,0),(1.9,2.4),(-1,-.6)),.014,160),('farol',lambda x,y,z:caixa(x,y-.95,z+.60,.20,.12,.06,.04),((-.3,.3),(.8,1.1),(-.8,-.5)),.02,160)])
if 'seta' in Q:
    V=[(0,-1.75),(1.34,1.32),(0,.74),(-1.34,1.32)]
    # duas faces inclinadas a partir da crista; a altura segue a distância à borda, por isso acaba certinha
    d=lambda x,z,r=0:poli(x,z,V,r)
    cima=lambda x,y,z:smax(smax(d(x,z,.03),y-(.52+.60*np.clip((z+2.0)/1.9,0,1)*(1-np.sqrt(x*x+.006)/(.16+.46*np.clip(z+1.75,0,4)))),.08),.40-y,.05)
    aro=lambda x,y,z:smax(smax(d(x,z,.27),AB(y-.32)-.20,.16),-I(d(x,z,.075),.40-y),.03)
    BB=((-1.8,1.8),(.05,1.35),(-2.15,1.8));grava(CAM,'seta',[('pintura',cima,BB,.02,4200),('branco',aro,BB,.024,3200)])
if 'foguetao' in Q:
    per=liso([(-2.0,0),(-1.85,.16),(-1.3,.50),(-.4,.72),(.6,.70),(1.25,.50),(1.35,0)],2);per=per+[(a,-b) for a,b in per[::-1]]
    cy=.95;corpo=lambda x,y,z:poli(z,L(x,y-cy),per,.02)
    nariz=lambda x,y,z:z+1.18
    def alh(x,y,z):
        r=[]
        for g in (90,210,330):
            u,w=rot(x,y-cy,-g+90 if g==90 else -(g-90));r.append(smax(poli(z,w,liso([(.35,.45),(.95,1.28),(1.62,1.42),(1.55,1.05),(1.10,.45)],2),.03),AB(u)-.085,.08))
        return U(*r)
    jan=lambda x,y,z:L(x,z+.42)-.27
    BB=((-1.6,1.6),(-.4,2.6),(-2.2,2.5))
    grava(CAM,'foguetao',[('branco',(corpo,lambda x,y,z:-U(nariz(x,y,z),I(jan(x,y,z)-.08,cy-y))),BB,.028,3200),('pintura',(corpo,nariz),BB,.026,900),('pintura',alh,BB,.026,2200),
      ('jante',(lambda x,y,z:corpo(x,y,z)-.02,lambda x,y,z:I(jan(x,y,z)-.09,-jan(x,y,z),cy-y)),BB,.022,900),('vidro',(lambda x,y,z:corpo(x,y,z)+.0,lambda x,y,z:I(jan(x,y,z)-.01,cy-y)),BB,.022,400),
      ('plastico',lambda x,y,z:I(L(x,y-cy)-.36-.12*(z-1.3),1.2-z,z-1.56),BB,.026,500),('chama:#ff8a1f',lambda x,y,z:elip(x,y-cy,z-1.72,.30,.30,.62),((-.5,.5),(.4,1.5),(1.2,2.5)),.026,500),('chama:#ffe26a',lambda x,y,z:elip(x,y-cy,z-1.62,.315,.315,.36),((-.5,.5),(.4,1.5),(1.2,2.2)),.024,400)])

if 'pickup' in Q:
    cx_=lambda x,y,z:caixa(x,y-1.22,z-1.24,.80,.52,.70,.06)
    carro('pickup',[(-1.98,.42),(-2.04,.80),(-1.86,1.06),(-1.0,1.15),(1.5,1.17),(2.02,1.16),(2.08,.8),(2.0,.42)],T(2.12,2.12,1.06),
      [(-1.16,.92),(-.62,1.62),(-.16,1.82),(.22,1.80),(.46,1.62),(.56,1.0),(.4,.9)],.96,1.10,(-1.32,1.30),.45,
      [[(-.80,1.28),(-.40,1.60),(-.12,1.65),(-.10,1.28)],[(.08,1.28),(.08,1.65),(.22,1.62),(.30,1.28)]],(.66,1.43,.20,-.45),(.64,1.44,.14,.2),2.0,
      lambda x,y,z:I(caixa2(x-.72,y-.90,.17,.085,.05),z+1.4),lambda x,y,z:I(caixa2(x-.90,y-.86,.07,.19,.05),1.5-z),
      lambda x,y,z:U(I(caixa2(x,y-.72,.50,.16,.07),z+1.5),I(caixa2(x,y-.66,.30,.08,.03),1.6-z),I(caixa2(x,y-.98,.17,.04,.03),1.6-z)),1.07,saia=.46,corte=cx_,
      extra=[esp(1.30,-.72,1.07),mat(.66,1.6),('plastico',lambda t:(lambda x,y,z:U(I(caixa(x,y-.74,z-1.24,.79,.05,.69,.03)),*[caixa(x-a,y-.79,z-1.24,.045,.02,.66,.015) for a in(-.6,-.36,-.12,.12,.36,.6)])),((-.9,.9),(.6,.9),(.4,2.05)),.024,500),
        ('plastico',lambda t:(lambda x,y,z:U(caps(AB(x),y,z,(.72,1.12,.66),(.62,1.66,.62),.035),caps(x,y,z,(-.62,1.66,.62),(.62,1.66,.62),.035))),((-.8,.8),(1.05,1.75),(.5,.75)),.02,300)])
if 'camiao' in Q:
    carro('camiao',[(-2.2,.40),(-2.24,.62),(-2.15,.86),(-1.2,.90),(1.6,.80),(2.24,.80),(2.28,.6),(2.2,.42)],T(2.32,2.32,1.06),
      [(-2.18,.55),(-2.26,1.15),(-2.02,1.98),(-1.74,2.12),(-1.20,2.12),(-1.08,1.98),(-1.08,.55)],1.03,.95,(-1.62,1.18),.42,
      [(-1.92,1.32),(-1.78,1.78),(-1.36,1.78),(-1.36,1.32)],(.84,1.60,.27,-1.7),(.4,9,.1,1),2.35,
      lambda x,y,z:I(caixa2(x-.76,y-.80,.15,.08,.05),z+1.8),lambda x,y,z:I(caixa2(x-.80,y-.62,.15,.065,.03),1.9-z),
      lambda x,y,z:U(I(caixa2(x,y-.98,.62,.09,.05),z+1.8),I(caixa2(x,y-.62,.32,.08,.03),1.9-z)),1.06,saia=.46,tomb=.05,
      extra=[esp(1.55,-1.98,1.12),mat(.62,1.9),('branco',lambda t:(lambda x,y,z:caixa(x,y-1.62,z-.66,1.06,.80,1.62,.07)),((-1.2,1.2),(.7,2.5),(-1.1,2.4)),.034,1600),
        ('pintura',lambda t:(lambda x,y,z:caixa(x,y-1.02,z-.66,1.075,.11,1.635,.05)),((-1.2,1.2),(.85,1.2),(-1.1,2.4)),.03,700),
        ('plastico',lambda t:(lambda x,y,z:U(I(AB(x)-.012,AB(y-1.72)-.62,AB(z-2.285)-.01),*[caps(x,y,z,(a,1.2,2.30),(a,2.3,2.30),.02) for a in(-.28,.28)])),((-.4,.4),(1,2.45),(2.2,2.4)),.02,400)])
if 'formula' in Q:
    ld=liso([(-2.05,.20),(-2.15,.30),(-1.2,.52),(-.5,.66),(.0,.70),(.35,1.06),(.62,1.10),(1.5,.62),(2.0,.46),(2.0,.20)])
    tp=fatia([(-2.1,.13),(-1.2,.20),(-.5,.34),(.3,.36),(1.2,.26),(2.0,.14)])
    casco=lambda x,y,z:smax(smax(poli(z,y,ld,.03),poli(z,x,tp,.02),.16),AB(x)-.44,.1)
    pods=lambda x,y,z:smax(smax(poli(z,x,fatia([(-.30,.86),(-.1,.90),(.5,.86),(1.1,.55),(1.6,.24)]),.02),AB(y-.42+.05*z)-.21,.14),-.55-z,.05)
    furo=lambda x,y,z:elip(x,y-.86,z+.12,.24,.36,.36)
    corpo=lambda x,y,z:smax(smin(casco(x,y,z),pods(x,y,z),.10),-furo(x,y,z),.04)
    asaf=lambda x,y,z:U(caixa(x,y-.22,z+2.02,1.02,.028,.24,.02),caixa(x,y-.31,z+1.86,1.0,.022,.11,.02),caixa(AB(x)-1.02,y-.29,z+2.0,.028,.13,.28,.02))
    asat=lambda x,y,z:U(caixa(x,y-1.08,z-2.0,.80,.03,.19,.02),caixa(x,y-1.18,z-2.12,.80,.025,.09,.02),caixa(AB(x)-.80,y-.95,z-2.03,.03,.31,.25,.03))
    R=[(-1.38,.90,.40,.20),(1.42,.88,.45,.25)]
    roda=lambda x,y,z:U(*[I(cilx(AB(x)-w,y,z,r,c,r,l,.08),-cilx(AB(x)-w-l,y,z,r,c,r*.60,.05,.02)) for c,w,r,l in R])
    jan=lambda x,y,z:U(*[I(U(L(y-r,z-c)-.09,AB(L(y-r,z-c)-r*.55)-.035,*[I(AB(rot(y-r,z-c,g)[0])-.03,L(y-r,z-c)-r*.55) for g in(0,36,72,108,144)]),AB(AB(x)-w-l+.02)-.03) for c,w,r,l in R])
    BB=((-1.25,1.25),(.02,1.4),(-2.4,2.4))
    faixa=lambda x,y,z:I(AB(x)-.10,.5-y,z-.9)
    grava(CAM,'formula',[('pintura',(corpo,lambda x,y,z:-faixa(x,y,z)),BB,.024,5200),('branco',(corpo,faixa),BB,.022,600),('plastico',lambda x,y,z:U(asaf(x,y,z),caixa(x,y-.13,z-.5,.80,.03,1.5,.02),*[caps(AB(x),y,z,(.2,.42,c),(w-.1,r,c+d),.03) for c,w,r,_ in R for d in(-.16,.16)]),BB,.022,1800),
      ('pintura',asat,((-1,1),(.5,1.4),(1.7,2.4)),.02,900),('pneu',roda,BB,.028,2600),('jante',jan,BB,.02,1700),
      ('plastico',lambda x,y,z:U(caps(x,y,z,(0,.76,-.62),(0,1.05,-.50),.035),L(np.maximum(L(x*1.15,(z+.12))-.40,-9)*1.0,(y-1.08))*1.0-.04 if False else np.sqrt((L(x*1.25,z+.10)-.40)**2+(y-1.07)**2)-.042),((-.6,.6),(.65,1.2),(-.75,.5)),.02,900),
      ('cor:#ffd23d',lambda x,y,z:elip(x,y-.92,z+.06,.17,.19,.20),((-.3,.3),(.65,1.2),(-.35,.25)),.018,500),('vidro',lambda x,y,z:I(elip(x,y-.93,z+.07,.178,.12,.208),z+.12,AB(y-.95)-.06),((-.3,.3),(.75,1.1),(-.4,.0)),.016,200),
      ('travao',lambda x,y,z:caixa(x,y-.42,z-2.04,.07,.09,.04,.02),((-.15,.15),(.25,.6),(1.9,2.2)),.018,120)])
if 'aguia' in Q:
    A=AB;alt=lambda x:.95+.30*np.clip(A(x)/2.1,0,1)**1.4  # asas a subir para as pontas
    corpo=lambda x,y,z:smin(elip(x,y-.95,z-.05,.40,.36,1.05),elip(x,y-1.02,z+.72,.30,.29,.42),.25)
    asa1=liso([(.0,-.62),(.9,-.92),(1.55,-.72),(1.75,-.20),(1.2,.28),(.6,.52),(.0,.60)],2)
    pen=[((1.45,-.62),(2.18,-.50)),((1.50,-.42),(2.24,-.16)),((1.48,-.22),(2.16,.20)),((1.38,-.02),(1.98,.52)),((1.20,.10),(1.70,.74)),((.98,.20),(1.36,.84)),((.74,.28),(1.02,.84)),((.50,.34),(.68,.80))]
    def cap2(a,b,p,q,r1,r2):
        p=np.array(p);q=np.array(q);d=q-p;t=np.clip(((a-p[0])*d[0]+(b-p[1])*d[1])/(d@d),0,1);return L(a-p[0]-d[0]*t,b-p[1]-d[1]*t)-(r1+(r2-r1)*t)
    def asas(x,y,z):
        a=A(x);d=smin(poli(a,z,asa1),U(*[cap2(a,z,p,q,.13,.085) for p,q in pen]),.03);e=.10-.028*np.clip(a,0,2.2);return smax(d,A(y-alt(x))-e,.07)
    def coberta(x,y,z):
        a=A(x);return smax(poli(a,z,liso([(.0,-.60),(.9,-.89),(1.5,-.70),(1.55,-.40),(.95,-.16),(.0,.10)],2)),A(y-alt(x))-(.135-.03*np.clip(a,0,2.2)),.06)
    cauda=lambda x,y,z:smax(U(*[cap2(x,z,(0,.75),(s*1.0,1.98-A(s)*.35),.10,.13) for s in(-.52,-.27,0,.27,.52)]),A(y-.93)-.05,.05)
    cab=lambda x,y,z:smin(elip(x,y-1.12,z+1.12,.30,.29,.36),elip(x,y-1.04,z+.80,.29,.27,.36),.15)
    bico=lambda x,y,z:smin(caps(x,y,z,(0,1.13,-1.40),(0,1.07,-1.62),.115,.075),caps(x,y,z,(0,1.07,-1.62),(0,.93,-1.70),.07,.02),.03)
    BB=((-2.5,2.5),(.4,1.6),(-1.9,2.3))
    grava(CAM,'aguia',[('cor:#4a2f20',lambda x,y,z:smin(asas(x,y,z),corpo(x,y,z),.10),BB,.026,6500),('cor:#7a4e30',coberta,BB,.026,1800),('cor:#fff9ef',lambda x,y,z:U(cab(x,y,z),cauda(x,y,z)),BB,.026,2400),('cor:#ffb21a',bico,((-.3,.3),(.8,1.4),(-1.85,-1.2)),.016,500),
      ('olho',lambda x,y,z:L(A(x)-.235,y-1.19,z+1.28)-.055,((-.4,.4),(1.05,1.35),(-1.45,-1.1)),.014,260)])
carros();bichos()

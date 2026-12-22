import numpy as np, json, struct
from skimage.measure import marching_cubes
import fast_simplification as fs
L=lambda *a:np.sqrt(sum(x*x for x in a))
def smin(a,b,k=.1):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k=.1):return -smin(-a,-b,k)
def U(*a):
    r=a[0]
    for x in a[1:]:r=np.minimum(r,x)
    return r
def I(*a):
    r=a[0]
    for x in a[1:]:r=np.maximum(r,x)
    return r
def poli(px,py,V,r=0):
    V=np.array(V,float);d=np.full(px.shape,1e9);s=np.ones(px.shape);n=len(V);j=n-1
    for i in range(n):
        e=V[j]-V[i];wx=px-V[i][0];wy=py-V[i][1];t=np.clip((wx*e[0]+wy*e[1])/(e@e),0,1)
        d=np.minimum(d,(wx-e[0]*t)**2+(wy-e[1]*t)**2)
        a=py>=V[i][1];b=py<V[j][1];c=e[0]*wy>e[1]*wx
        s=np.where((a&b&c)|(~a&~b&~c),-s,s);j=i
    return s*np.sqrt(d)-r
def caixa2(x,y,w,h,r):
    a=np.abs(x)-w+r;b=np.abs(y)-h+r;return L(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-r
def caixa(x,y,z,w,h,d,r):
    a=np.abs(x)-w+r;b=np.abs(y)-h+r;c=np.abs(z)-d+r;return L(*(np.maximum(q,0) for q in(a,b,c)))+np.minimum(I(a,b,c),0)-r
def elip(x,y,z,a,b,c):
    k0=L(x/a,y/b,z/c);k1=L(x/a**2,y/b**2,z/c**2);return k0*(k0-1)/np.maximum(k1,1e-6)
def caps(x,y,z,a,b,r1,r2=None):
    a=np.array(a,float);b=np.array(b,float);r2=r1 if r2 is None else r2;d=b-a;t=np.clip(((x-a[0])*d[0]+(y-a[1])*d[1]+(z-a[2])*d[2])/(d@d),0,1)
    return L(x-a[0]-d[0]*t,y-a[1]-d[1]*t,z-a[2]-d[2]*t)-(r1+(r2-r1)*t)
def cilx(x,y,z,cy,cz,r,w,ar=.04):
    a=L(y-cy,z-cz)-r+ar;b=np.abs(x)-w+ar;return L(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-ar
def rot(a,b,g):
    c,s=np.cos(np.radians(g)),np.sin(np.radians(g));return a*c-b*s,a*s+b*c
def liso(V,n=2):
    V=[np.array(p,float) for p in V]
    for _ in range(n):V=[q for i in range(len(V)) for q in (V[i]*.75+V[(i+1)%len(V)]*.25,V[i]*.25+V[(i+1)%len(V)]*.75)]
    return V
def malha(f,cx,h=.022,alvo=3000):
    par=f if isinstance(f,tuple) else None
    if par:f=lambda x,y,z:np.maximum(par[0](x,y,z),par[1](x,y,z))
    (x0,x1),(y0,y1),(z0,z1)=cx
    X,Y,Z=np.meshgrid(np.arange(x0,x1+h,h),np.arange(y0,y1+h,h),np.arange(z0,z1+h,h),indexing='ij')
    D=f(X,Y,Z).astype(np.float32)
    v,t,_,_=marching_cubes(D,0,spacing=(h,h,h));v+=np.array([x0,y0,z0])
    if par: # aresta viva: encosta os pontos do recorte às duas superfícies
        v=v.astype(float);e=1e-3;ps=np.nonzero((np.abs(par[0](*v.T))<h*.95)&(np.abs(par[1](*v.T))<h*.95))[0]
        w=v[ps].copy()
        for _ in range(5):
            for g in par:
                d=g(*w.T);G=np.stack([g(w[:,0]+e,w[:,1],w[:,2])-g(w[:,0]-e,w[:,1],w[:,2]),g(w[:,0],w[:,1]+e,w[:,2])-g(w[:,0],w[:,1]-e,w[:,2]),g(w[:,0],w[:,1],w[:,2]+e)-g(w[:,0],w[:,1],w[:,2]-e)],1)/(2*e)
                w-=(d/np.maximum((G*G).sum(1),.2))[:,None]*G
        ok=np.linalg.norm(w-v[ps],axis=1)<h*1.8;v[ps[ok]]=w[ok]
    if len(t)>alvo:v,t=fs.simplify(v.astype(np.float32),t.astype(np.int32),1-alvo/len(t),agg=4)
    v=np.asarray(v,float);e=.006
    # normais pela inclinação da forma: lisas onde é liso
    nf=par[0] if par else f;g=lambda a,b,c:nf(v[:,0]+a,v[:,1]+b,v[:,2]+c)
    n=np.stack([g(e,0,0)-g(-e,0,0),g(0,e,0)-g(0,-e,0),g(0,0,e)-g(0,0,-e)],1);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
    a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]];q=np.cross(b-a,c-a);vira=np.einsum('ij,ij->i',q,n[t].sum(1))<0;t=np.asarray(t).copy();t[vira]=t[vira][:,::-1]
    return v,n,t
def grava(cam,nome,partes):
    """partes: [(material, f, caixa, h, alvo)]"""
    cab=[];corpo=b'';tot=0
    for m,f,cx,h,al in partes:
        v,n,t=malha(f,cx,h,al);assert len(v)<65536;tot+=len(t)
        q=np.round(np.clip(v/4,-1,1)*32767).astype('<i2');nn=np.round(n*127).astype('i1')
        cab.append([m,len(v),len(t)*3]);b=q.tobytes();b+=b'\0'*(-len(b)%4);corpo+=b;b=nn.tobytes();b+=b'\0'*(-len(b)%4);corpo+=b;b=t.astype('<u2').tobytes();b+=b'\0'*(-len(b)%4);corpo+=b
    c=json.dumps(cab,separators=(',',':')).encode();c+=b' '*(-len(c)%4);open(f'{cam}/{nome}.bin','wb').write(struct.pack('<I',len(c))+c+corpo);print(nome,tot,'triângulos',(len(corpo)+len(c))//1024,'KB',flush=True)

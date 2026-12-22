/* Bonecos em 3D, modelados aqui (desenhos próprios). A frente de cada um aponta para -z (norte).
   Um só renderizador fora do ecrã desenha para as telas que forem precisas. */
import * as T from "./lib/three.module.min.js";

const mat=(cor,o={})=>new T.MeshPhysicalMaterial({color:cor,roughness:.5,metalness:0,...o});
const pintura=c=>mat(c,{roughness:.32,metalness:.15,clearcoat:1,clearcoatRoughness:.06});
const vidro=()=>mat("#0d1420",{roughness:.08,metalness:.3,clearcoat:1});
const preto=()=>mat("#15181c",{roughness:.75}), prata=()=>mat("#d5dbe2",{roughness:.25,metalness:.85});
const luz=(c,i=1)=>new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:i,roughness:.3});
const peca=(g,m,x=0,y=0,z=0)=>{const p=new T.Mesh(g,m);p.position.set(x,y,z);return p};
const caixa=(w,h,d,m,x,y,z,r=.05)=>{
  const f=new T.Shape(), a=w/2-r, b=h/2-r;
  f.absarc(a,b,r,0,Math.PI/2);f.absarc(-a,b,r,Math.PI/2,Math.PI);f.absarc(-a,-b,r,Math.PI,1.5*Math.PI);f.absarc(a,-b,r,1.5*Math.PI,2*Math.PI);
  const g=new T.ExtrudeGeometry(f,{depth:Math.max(.01,d-2*r*.6),bevelEnabled:true,bevelSize:r*.5,bevelThickness:r*.6,bevelSegments:3,curveSegments:5});g.center();
  return peca(g,m,x,y,z)};
const bola=(m,x,y,z,sx,sy=sx,sz=sx)=>{const p=peca(new T.SphereGeometry(1,28,20),m,x,y,z);p.scale.set(sx,sy,sz);return p};
const tubo=(m,a,b,r)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),p=new T.Mesh(new T.CapsuleGeometry(r,A.distanceTo(B),6,14),m);p.position.copy(A).add(B).multiplyScalar(.5);p.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize());return p};

/* Casco: cortes [z, meia largura, y de baixo, y de cima] ligados numa superfície lisa. n: 2 oval, 6 quase caixa */
function casco(cortes,m,n=3){
  const N=40, M=36, v=[], ix=[], sinal=(x,e)=>Math.sign(x)*Math.abs(x)**e;
  const cs=[0,1,2,3].map(k=>cortes.map(c=>c[k])), L=cortes.length-1;
  const em=(a,t)=>{const i=Math.min(L-1,Math.floor(t)),f=t-i,p=j=>a[Math.max(0,Math.min(L,j))],d0=(p(i+1)-p(i-1))/2,d1=(p(i+2)-p(i))/2,s=f*f,c=s*f;return (2*c-3*s+1)*p(i)+(c-2*s+f)*d0+(3*s-2*c)*p(i+1)+(c-s)*d1};
  for(let i=0;i<=N;i++){const t=i/N*L,[z,w,b,c]=cs.map(a=>em(a,t));
    for(let j=0;j<M;j++){const a=j/M*2*Math.PI;v.push(w*sinal(Math.cos(a),2/n),(b+c)/2+(c-b)/2*sinal(Math.sin(a),2/n),z)}}
  for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=i*M+j,b=i*M+(j+1)%M;ix.push(a,b,a+M,b,b+M,a+M)}
  for(const [i,vira] of [[0,1],[N,0]]){const o=v.length/3,[z,,b,c]=cs.map(a=>em(a,i/N*L));v.push(0,(b+c)/2,z);
    for(let j=0;j<M;j++){const a=i*M+j,d=i*M+(j+1)%M;vira?ix.push(o,d,a):ix.push(o,a,d)}}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
  m.side=T.DoubleSide;return new T.Mesh(g,m);
}
function rodas(g,x,zs,r,larg=.28){
  for(const z of zs)for(const s of [-1,1]){
    const p=peca(new T.CylinderGeometry(r,r,larg,30),preto(),s*x,r,z);p.rotation.z=Math.PI/2;g.add(p);
    const j=peca(new T.CylinderGeometry(r*.62,r*.62,larg+.02,24),prata(),s*x,r,z);j.rotation.z=Math.PI/2;g.add(j);
    const c=peca(new T.CylinderGeometry(r*.2,r*.2,larg+.05,12),preto(),s*x,r,z);c.rotation.z=Math.PI/2;g.add(c)}
}
const FEITIOS={
  jipe(c){const g=new T.Group(),p=pintura(c),pr=preto();
    g.add(casco([[-1.95,.8,.5,1],[-1.85,.86,.42,1.06],[-.6,.9,.4,1.12],[1.7,.9,.4,1.14],[1.9,.86,.45,1.1]],p,6));
    g.add(casco([[-.85,.74,1,1.1],[-.5,.78,1,1.72],[1.6,.78,1,1.74],[1.82,.76,1,1.66]],vidro(),6));
    g.add(casco([[-.55,.76,1.68,1.8],[-.4,.82,1.66,1.86],[1.65,.82,1.66,1.88],[1.85,.76,1.68,1.8]],p,6));
    for(const x of [-.79,.79])for(const z of [-.42,.45,1.72])g.add(caixa(.07,.66,.12,p,x,1.4,z,.03));
    for(const x of [-.6,.6])g.add(tubo(pr,[x,1.97,-.2],[x,1.97,1.5],.035));for(const z of [-.1,.45,1,1.45])g.add(tubo(pr,[-.6,1.97,z],[.6,1.97,z],.03));
    rodas(g,.9,[-1.25,1.2],.47,.34);
    for(const z of [-1.25,1.2])for(const x of [-1,1])g.add(caixa(.3,.12,1.15,pr,x*.94,.98,z,.05));
    g.add(caixa(1.8,.2,.2,pr,0,.52,-1.98,.06),caixa(1.8,.2,.2,pr,0,.52,1.96,.06));
    const r=peca(new T.CylinderGeometry(.4,.4,.24,30).rotateX(Math.PI/2),pr,0,1.05,2.08),t=peca(new T.CylinderGeometry(.25,.25,.27,24).rotateX(Math.PI/2),prata(),0,1.05,2.08);g.add(r,t);
    for(const x of [-1,1]){g.add(bola(luz("#f6fbff",1.4),x*.58,.86,-1.94,.15,.15,.07));g.add(caixa(.13,.28,.07,luz("#ff2018",1.5),x*.74,.9,1.92,.04));g.add(caixa(.12,.18,.1,pr,x*1,1.28,-.5,.04))}
    return g},
  mota(c){const g=new T.Group(),p=pintura(c),pr=preto(),fato=mat("#2a3038",{roughness:.8});
    for(const z of [-1.05,1.05]){const r=peca(new T.TorusGeometry(.4,.14,14,32).rotateY(Math.PI/2),pr,0,.52,z),d=peca(new T.CylinderGeometry(.3,.3,.08,24).rotateZ(Math.PI/2),prata(),0,.52,z);g.add(r,d)}
    g.add(casco([[-1.1,.1,.75,.95],[-.8,.26,.6,1.12],[-.2,.32,.4,1.16],[.4,.24,.5,.98],[1.1,.18,.85,1.06],[1.45,.08,1,1.12]],p,2.4));
    g.add(casco([[0,.16,.98,1.06],[.4,.22,.94,1.06],[.95,.18,1,1.1]],pr,3));
    for(const x of [-.13,.13])g.add(tubo(prata(),[x,.52,-1.05],[x*1.3,1.15,-.72],.045));g.add(tubo(pr,[-.52,1.26,-.6],[.52,1.26,-.6],.045));
    g.add(bola(luz("#f6fbff",1.4),0,.92,-1.12,.13));g.add(caixa(.26,.1,.06,luz("#ff2018",1.6),0,1.06,1.46,.03));g.add(tubo(prata(),[.24,.5,.2],[.26,.62,1.2],.075));
    g.add(casco([[-.45,.2,1.45,1.8],[-.2,.36,1.2,1.92],[.2,.36,1.04,1.8],[.5,.28,1.02,1.4]],fato,2.6));
    for(const x of [-1,1]){g.add(tubo(fato,[x*.33,1.68,-.2],[x*.46,1.32,-.55],.09));g.add(bola(pr,x*.46,1.28,-.6,.1));g.add(tubo(fato,[x*.24,1.12,.3],[x*.36,.95,-.2],.13));g.add(tubo(fato,[x*.36,.95,-.2],[x*.32,.5,.2],.1))}
    g.add(bola(p,0,2.08,-.3,.33,.34,.37));g.add(bola(vidro(),0,2.08,-.42,.28,.17,.29));return g},
  descapotavel(c){const g=new T.Group(),p=pintura(c),pr=preto(),banco=mat("#8c2f2a",{roughness:.7});
    g.add(casco([[-2.05,.6,.3,.55],[-1.9,.86,.2,.72],[-1.2,.98,.16,.86],[-.4,.94,.16,.9],[.6,.94,.16,.92],[1.4,1,.18,1],[1.9,.9,.24,.94],[2.05,.68,.36,.8]],p,3));
    for(const z of [-1.28,1.28])for(const x of [-1,1])g.add(bola(p,x*.76,.56,z,.29,.46,.62));
    g.add(caixa(1.36,.1,1.75,pr,0,.93,.42,.045));
    for(const x of [-.36,.36]){g.add(caixa(.5,.2,.55,banco,x,1.02,.42,.08));const e=caixa(.5,.6,.16,banco,x,1.24,.78,.07);e.rotation.x=.22;g.add(e);g.add(caixa(.28,.18,.12,banco,x,1.6,.87,.05))}
    const v=caixa(1.4,.42,.05,vidro(),0,1.16,-.42,.02);v.rotation.x=.6;g.add(v);
    const w=peca(new T.TorusGeometry(.16,.035,10,24),pr,-.36,1.16,-.1);w.rotation.x=.5;g.add(w);
    for(const x of [-1,1]){g.add(bola(luz("#f4fbff",1.4),x*.62,.68,-1.84,.2,.13,.13));g.add(caixa(.36,.13,.08,luz("#ff2018",1.5),x*.56,.78,1.99,.04));g.add(bola(p,x*1.02,1.08,-.5,.14,.1,.1));g.add(peca(new T.CylinderGeometry(.07,.07,.12,14).rotateX(Math.PI/2),prata(),x*.42,.34,2))}
    g.add(caixa(1,.2,.06,pr,0,.44,-2,.04));rodas(g,.88,[-1.28,1.28],.4,.32);return g},
  /* bichos e companhia: vão num carrinho pequeno, redondo */
};

/* redondinhos com cara: olhos grandes e sorriso, virados para a frente (-z) */
const cara=(g,y,z,l=.3,t=.26,sorri=true)=>{
  for(const s of [-1,1])g.add(bola(mat("#fff",{roughness:.15,clearcoat:1}),s*l,y,z,t,t*1.22,t*.55),bola(preto(),s*l*.92,y+.01,z-t*.4,t*.56,t*.74,t*.28),bola(luz("#fff",.7),s*l*.92+t*.2,y+t*.36,z-t*.66,t*.17,t*.2,t*.08));
  if(sorri){const b=new T.Mesh(new T.TorusGeometry(l*.62,t*.15,10,24,Math.PI),preto());b.rotation.z=Math.PI;b.position.set(0,y-t*1.05,z-t*.42);g.add(b)}
};
Object.assign(FEITIOS,{
  navegacao(c){const g=new T.Group(),s=new T.Shape();s.moveTo(0,1.42);s.lineTo(1.04,-1.02);s.quadraticCurveTo(1.12,-1.32,.82,-1.2);s.lineTo(0,-.78);s.lineTo(-.82,-1.2);s.quadraticCurveTo(-1.12,-1.32,-1.04,-1.02);s.closePath();
    g.add(peca(new T.CylinderGeometry(2.12,2.22,.2,64),mat("#fff",{roughness:.28,clearcoat:1}),0,.2,0),peca(new T.CylinderGeometry(1.86,1.86,.06,64),mat(new T.Color(c).multiplyScalar(.72),{roughness:.85}),0,.33,0));
    const x=new T.Mesh(new T.ExtrudeGeometry(s,{depth:.3,bevelSize:.12,bevelThickness:.14,bevelSegments:6,curveSegments:12}),mat("#fff",{roughness:.22,clearcoat:1}));x.rotation.x=-Math.PI/2;x.position.set(0,.5,.08);g.add(x);return g},
});

/* Os novos: formas contínuas, esculpidas por ferramentas/bonecos e guardadas em bonecos/*.bin
   (cabeçalho JSON com [material, pontos, índices] e, por peça, posições, normais e triângulos) */
const NOVOS=new Set(["carro","desportivo","suv","carrinha","pickup","taxi","camiao","formula","aguia","foguetao","seta"]);
const TINTA={
  pintura:c=>({color:c,roughness:.34,clearcoat:1,clearcoatRoughness:.04}),vidro:()=>({color:"#0b1016",roughness:.06,clearcoat:1}),
  farol:()=>({color:"#f4f8ff",roughness:.12,emissive:"#dfeaff",emissiveIntensity:.12,clearcoat:1}),travao:()=>({color:"#d0101c",emissive:"#ff1420",emissiveIntensity:.55,roughness:.15,clearcoat:1}),
  plastico:()=>({color:"#16181c",roughness:.55}),pneu:()=>({color:"#131417",roughness:.8}),jante:()=>({color:"#dfe4ea",roughness:.22,metalness:.75}),matricula:()=>({color:"#f3f5f7",roughness:.5}),
  branco:()=>({color:"#fff",roughness:.25,clearcoat:1}),olho:()=>({color:"#0e0c0e",roughness:.05,clearcoat:1}),
  cor:c=>({color:c,roughness:.5,clearcoat:.35,clearcoatRoughness:.3}),chama:c=>({color:c,emissive:c,emissiveIntensity:.8})
};
const pecas=new Map(), pedidos=new Map();
export const pronto=t=>!NOVOS.has(t)||pecas.has(t);
export const carregar=t=>{
  if(pronto(t))return Promise.resolve();
  if(!pedidos.has(t))pedidos.set(t,(async()=>{
    const r=await fetch(`bonecos/${t}.bin`);if(!r.ok)throw Error(r.status);
    const b=await r.arrayBuffer(), n=new DataView(b).getUint32(0,true), l=[];let o=4+n;
    const tira=(T_,q)=>{const a=new T_(b,o,q);o+=a.byteLength;o+=-o&3;return a};
    for(const [m,nv,ni] of JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)))){
      const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(tira(Int16Array,nv*3),3,true));g.setAttribute("normal",new T.BufferAttribute(tira(Int8Array,nv*3),3,true));g.setIndex(new T.BufferAttribute(tira(Uint16Array,ni),1));l.push([m,g]);
    }
    pecas.set(t,l);
  })().catch(e=>{pedidos.delete(t);throw e}));
  return pedidos.get(t);
};
function montar(t,c){
  const g=new T.Group();
  for(const [m,q] of pecas.get(t)){const [k,x]=m.split(":"), p=new T.Mesh(q,new T.MeshPhysicalMaterial(TINTA[k](x||c)));p.scale.setScalar(4);g.add(p)}
  /* todos do mesmo tamanho no mapa */
  const z=new T.Box3().setFromObject(g).getSize(new T.Vector3());g.scale.setScalar(4.5/Math.max(z.x*1.08,z.y*1.3,z.z));
  return g;
}

let R, cena, luzes, cam, dono, halo, atual="", feitos=new Map();
function preparar(){
  R=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.02;
  /* reflexos: um estúdio simples, com painéis de luz; os novos têm um mais contrastado */
  const pm=new T.PMREMGenerator(R), estudio=(fundo,l,q)=>{const e=new T.Scene();e.background=new T.Color(fundo);
    for(const [c,i,w,h,x,y,z] of l){const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);e.add(m)}
    return pm.fromScene(e,q).texture};
  luzes=[estudio("#7d8896",[["#fff",7,6,4,0,7,2],["#fff",4,3,6,-7,4,0],["#dcebff",3,3,6,7,4,-2],["#fff",2.5,8,2,0,4,8],["#2c333c",1,30,30,0,-4,0]],.03),
    estudio("#59606c",[["#fff",3.2,7,3,0,7,3.5],["#fff",2.2,2.5,7,-7,3.5,0],["#dcebff",1.6,2.5,7,7,3.5,-1],["#fff",1.3,9,1.6,0,3.5,8],["#fff",1.3,9,1.6,0,3.5,-8],["#1d2127",1,30,30,0,-4,0]],.02)];
  pm.dispose();cena=new T.Scene();
  const s=new T.DirectionalLight("#fff",1.7);s.position.set(-3,7,3);cena.add(s);
  cam=new T.PerspectiveCamera(26,1,.1,60);
  /* sombra suave no chão */
  const k=document.createElement("canvas");k.width=k.height=128;const x=k.getContext("2d"),gr=x.createRadialGradient(64,64,8,64,64,64);gr.addColorStop(0,"rgba(0,0,0,.62)");gr.addColorStop(.55,"rgba(0,0,0,.34)");gr.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=gr;x.fillRect(0,0,128,128);
  const sombra=new T.Mesh(new T.PlaneGeometry(3.5,5.8),new T.MeshBasicMaterial({map:new T.CanvasTexture(k),transparent:true,depthWrite:false}));sombra.rotation.x=-Math.PI/2;sombra.position.y=.01;
  dono=new T.Group();dono.add(sombra);cena.add(dono);
  const chao=(g,cor,o)=>{const m=new T.Mesh(g,new T.MeshBasicMaterial({color:cor,transparent:true,opacity:o,depthWrite:false}));m.rotation.x=-Math.PI/2;halo.add(m)};
  halo=new T.Group();chao(new T.CircleGeometry(2.75,64),"#5f79ff",.2);chao(new T.RingGeometry(2.68,2.8,64),"#5f79ff",.75);cena.add(halo);
}
/* Desenha o boneco na tela 2D; graus: para onde aponta em relação ao cimo do ecrã; inclina: a do mapa (0 = de cima) */
/* antes, carregar(tipo) */
export function desenhar3d(tela,tipo,cor,graus,inclina,aureola=true){
  if(!R)preparar();
  halo.visible=aureola;
  const k=tipo+cor;
  if(k!==atual){
    if(!feitos.has(k)){feitos.set(k,NOVOS.has(tipo)?montar(tipo,cor):FEITIOS[tipo](cor))}
    if(dono.children[1])dono.remove(dono.children[1]);dono.add(feitos.get(k));atual=k;
    const novo=NOVOS.has(tipo);cena.environment=luzes[+novo];R.toneMapping=novo?T.NoToneMapping:T.ACESFilmicToneMapping;
  }
  const n=tela.width;R.setSize(n,n,false);
  dono.rotation.y=-graus*Math.PI/180;
  const a=(90-Math.min(62,Math.max(inclina,12)))*Math.PI/180, d=12.4;
  cam.position.set(0,.55+Math.sin(a)*d,Math.cos(a)*d);cam.lookAt(0,.55,0);
  R.render(cena,cam);
  const x=tela.getContext("2d");x.clearRect(0,0,n,n);x.drawImage(R.domElement,0,0,n,n);
}

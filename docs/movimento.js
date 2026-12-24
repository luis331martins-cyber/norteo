/* Saber se o carro está parado sem GPS (túneis), pela vibração que o aparelho sente.
   Cada aparelho e cada carro tremem à sua maneira: aprende-se com o GPS bom, a andar e parado,
   e só se usa quando as duas coisas se distinguem bem. Na dúvida, diz-se que anda. */
const CHAVE="gps:tremor", MIN_ANDA=40, MIN_QUIETO=8;
let mem={a:[],q:[]};try{const m=JSON.parse(localStorage.getItem(CHAVE));if(Array.isArray(m?.a)&&Array.isArray(m?.q))mem=m}catch{}
let soma=0, soma2=0, n=0, inicio=0, nivel=null, quando=0, baixos=0, altos=0, quieto=false, ouvi=false, guardado=0;
function sentir(e){
  const g=e.accelerationIncludingGravity;if(!g||g.x==null||g.y==null||g.z==null)return;
  const t=performance.now(), m=Math.hypot(g.x,g.y,g.z);ouvi=true;
  if(t-inicio>2500){inicio=t;soma=soma2=n=0}
  soma+=m;soma2+=m*m;n++;
  if(t-inicio<1000||n<8)return;
  nivel=Math.sqrt(Math.max(0,soma2/n-(soma/n)**2));quando=t;inicio=t;soma=soma2=n=0;
  const l=limiar();
  if(l==null){baixos=altos=0;quieto=false;return}
  if(nivel<l){baixos++;altos=0;if(baixos>=3)quieto=true}else{altos++;baixos=0;if(altos>=2)quieto=false}
}
const parte=(l,k)=>[...l].sort((a,b)=>a-b)[Math.floor((l.length-1)*k)];
/* a fronteira entre parado e a andar, ou null se ainda não se sabe ou não se distinguem */
export function limiar(){
  if(mem.a.length<MIN_ANDA||mem.q.length<MIN_QUIETO)return null;
  const q=Math.max(parte(mem.q,.9),1e-3), a=parte(mem.a,.05);
  return a>q*1.4?Math.sqrt(a*q):null;
}
let visto=0;
export function aprender(vel){
  if(nivel==null||quando===visto||performance.now()-quando>1500)return;
  visto=quando;
  const l=vel>2?mem.a:vel<.3?mem.q:null;if(!l)return;
  l.push(+nivel.toFixed(4));if(l.length>120)l.shift();
  if(Date.now()-guardado>20000){guardado=Date.now();try{localStorage.setItem(CHAVE,JSON.stringify(mem))}catch{}}
}
export const parado=()=>quieto&&performance.now()-quando<2500;
export const estadoSensor=()=>!ouvi?"nada":limiar()!=null?"pronto":"aprender";
if(typeof DeviceMotionEvent!=="undefined")addEventListener("devicemotion",sentir);
/* o iPhone só deixa depois de perguntar, e só a partir de um toque */
let pedido=false;
export function pedirSensor(){
  if(pedido||ouvi||typeof DeviceMotionEvent==="undefined"||!DeviceMotionEvent.requestPermission)return;
  pedido=true;DeviceMotionEvent.requestPermission().catch(()=>{});
}

/* Limites de velocidade do OpenStreetMap (Overpass), para quando não há percurso com limites do TomTom.
   Pede as estradas à volta de uma vez e procura nelas a cada posição, para fazer poucos pedidos. */
import {dist,rumo} from "./rota.js";
/* públicos e às vezes cheios: se um falhar, tenta o outro a seguir */
const FONTES=["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"];
const RAIO=1100, rad=Math.PI/180, MLAT=111195;

/* "50", "PT:urban"… → km/h, ou null se não der para saber */
export function valor(m){
  if(!m)return null;
  const n=/^(\d+)( ?km\/h)?$/.exec(m);if(n)return +n[1]||null;
  const z={urban:50,rural:90,trunk:100,motorway:120,living_street:20}[/^PT:(\w+)$/.exec(m)?.[1]];
  return z||null;
}
/* Estrada onde vais: a mais perto que tenha a mesma direção. Devolve o limite, ou null. */
export function limiteEm(vias,p,dir){
  const kx=Math.cos(p[1]*rad)*MLAT;let m=null;
  for(const v of vias)for(let i=0;i<v.pts.length-1;i++){
    const a=v.pts[i],b=v.pts[i+1],ax=(a[0]-p[0])*kx,ay=(a[1]-p[1])*MLAT,vx=(b[0]-a[0])*kx,vy=(b[1]-a[1])*MLAT,n=vx*vx+vy*vy;
    if(!n)continue;
    const u=Math.max(0,Math.min(1,-(ax*vx+ay*vy)/n)), d=Math.hypot(ax+u*vx,ay+u*vy);
    if(d>25)continue;
    let dif=0, tras=false;
    if(dir!=null){
      dif=Math.abs((rumo(a,b)-dir+540)%360-180);
      if(dif>90){tras=true;dif=180-dif}
      if(dif>35||(tras&&v.sentido===1)||(!tras&&v.sentido===-1))continue;
    }
    const nota=d+dif/3;
    if(!m||nota<m.nota)m={nota,v,tras};
  }
  return m&&(valor(m.tras?m.v.tras:m.v.frente)??valor(m.v.ambos));
}
export function ler(j){
  return j.elements.filter(e=>e.geometry).map(({tags:t,geometry:g})=>({pts:g.map(q=>[q.lon,q.lat]),ambos:t.maxspeed,frente:t["maxspeed:forward"],tras:t["maxspeed:backward"],
    sentido:t.oneway==="-1"?-1:t.oneway==="yes"||t.junction==="roundabout"||t.highway==="motorway"?1:0}));
}

/* ---------- guardados com a app (ferramentas/limites.py), para não depender de ninguém ---------- */
const TIPO={motorway:0,trunk:1,primary:2,secondary:3,tertiary:4,minor:5,service:6}, quadros=new Map();
const canto=(x,y)=>[x/4096*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(y+1)/4096)))/rad];
function quadro(p){
  const x=Math.floor((p[0]+180)/360*4096), y=Math.floor((1-Math.asinh(Math.tan(p[1]*rad))/Math.PI)/2*4096), k=x+"/"+y;let q=quadros.get(k);
  if(!q||q.falhou&&Date.now()>q.falhou){
    q={vias:null};quadros.set(k,q);if(quadros.size>9)quadros.delete(quadros.keys().next().value);
    fetch(`limites/${k}.json`).then(r=>{if(r.status===404)return null;if(!r.ok)throw 0;return r.json()}).then(l=>{
      if(!l){q.nada=true;return}
      const [cx,cy]=canto(x,y);
      q.vias=l.map(([f,t,s,c,...n])=>{const pts=[];let a=0,b=0,x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(let i=0;i<n.length;i+=2){a+=n[i];b+=n[i+1];const u=cx+a/1e5,v=cy+b/1e5;pts.push([u,v]);x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v)}
        return {pts,caixa:[x0-4e-4,y0-3e-4,x1+4e-4,y1+3e-4],classe:c,sentido:s,frente:f||null,tras:t>0?t:t===0?f:null}});
    }).catch(()=>{q.falhou=Date.now()+15000});
  }
  return q;
}
/* devolve o limite, null se a estrada não o tem indicado, ou undefined se não há dados guardados para aqui.
   aqui: a estrada do mapa por baixo do carro; se for de outro tipo, o limite é da estrada do lado e não serve */
export function limiteGuardado(p,dir,aqui){
  const q=quadro(p);if(q.nada)return undefined;if(!q.vias)return q.falhou?undefined:null;
  const t=TIPO[aqui?.classe], l=q.vias.filter(({caixa:c,classe})=>p[0]>c[0]&&p[0]<c[2]&&p[1]>c[1]&&p[1]<c[3]&&(t==null||t===classe));
  return l.length?limiteEm(l,p,dir):null;
}

let vias=[], centro=null, aPedir=false, espera=0, qual=0, falhas=0;
export function limiteOSM(p,dir,vel){
  /* em andamento, pede mais para a frente do que para trás */
  const f=dir!=null?Math.min(600,vel*25):0, c=[p[0]+f*Math.sin((dir||0)*rad)/(MLAT*Math.cos(p[1]*rad)),p[1]+f*Math.cos((dir||0)*rad)/MLAT];
  if(!aPedir&&Date.now()>espera&&(!centro||dist(centro,c)>650))pedir(c);
  return centro&&dist(centro,p)<RAIO?limiteEm(vias,p,dir):null;
}
async function pedir(c){
  aPedir=true;
  try{
    const q=`[out:json][timeout:10];way(around:${RAIO},${c[1].toFixed(4)},${c[0].toFixed(4)})[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$"];out tags geom;`;
    const r=await fetch(FONTES[qual],{method:"POST",body:new URLSearchParams({data:q}),signal:AbortSignal.timeout?.(12000)});
    if(!r.ok)throw new Error(r.status);
    vias=ler(await r.json());centro=c;falhas=0;espera=Date.now()+8000;
  }catch(e){qual=(qual+1)%FONTES.length;espera=Date.now()+Math.min(60000,3000*2**falhas++)} // cada vez mais devagar
  finally{aPedir=false}
}

/* ---------- quando o OpenStreetMap não diz ---------- */
/* TomTom (com a chave): o limite da rua onde vais. Vale enquanto seguires por ela, até 250 m */
let tt=null, ttPede=false, ttEspera=0;
export function limiteTT(base,chave,p,dir,vel,conta){
  if(!chave||dir==null)return null;
  const vale=tt&&dist(tt.p,p)<250&&Math.abs((tt.dir-dir+540)%360-180)<35;
  if(!vale&&!ttPede&&vel>2&&Date.now()>ttEspera&&conta()){
    ttPede=true;
    fetch(`${base}search/2/reverseGeocode/${p[1].toFixed(6)},${p[0].toFixed(6)}.json?returnSpeedLimit=true&heading=${Math.round(dir)}&radius=40&key=${encodeURIComponent(chave)}`,{signal:AbortSignal.timeout?.(8000)})
      .then(r=>r.ok?r.json():Promise.reject(new Error(r.status))).then(j=>{const m=/^([\d.]+)\s*(KPH|MPH)$/i.exec(j.addresses?.[0]?.address?.speedLimit||"");tt={p,dir,v:m?Math.round(m[1]*(/m/i.test(m[2][0])?1.609:1)/5)*5:null};ttEspera=Date.now()+12000})
      .catch(()=>{ttEspera=Date.now()+60000}).finally(()=>{ttPede=false});
  }
  return vale?tt.v:null;
}
/* Sem nada disso, o limite geral da lei para o tipo de estrada: é uma estimativa, e no ecrã aparece a cinzento.
   vias: [{pts, classe, sub, ramo}] do próprio mapa */
export function viaAqui(vias,p,dir){
  const kx=Math.cos(p[1]*rad)*MLAT;let m=null;
  for(const v of vias)for(let i=0;i<v.pts.length-1;i++){
    const a=v.pts[i],b=v.pts[i+1],ax=(a[0]-p[0])*kx,ay=(a[1]-p[1])*MLAT,vx=(b[0]-a[0])*kx,vy=(b[1]-a[1])*MLAT,n=vx*vx+vy*vy;if(!n)continue;
    const u=Math.max(0,Math.min(1,-(ax*vx+ay*vy)/n)), d=Math.hypot(ax+u*vx,ay+u*vy);if(d>30)continue;
    let dif=0;if(dir!=null){dif=Math.abs((rumo(a,b)-dir+540)%360-180);if(dif>90)dif=180-dif;if(dif>35)continue}
    const nota=d+dif/3;if(!m||nota<m.nota)m={nota,v};
  }
  return m&&m.v;
}
export function limiteGeral(via,casas,espanha){
  if(!via)return null;
  const {classe,sub,ramo}=via;
  if(sub==="living_street")return 20;
  if(ramo)return 60; // nos acessos, por precaução
  if(classe==="motorway")return 120;
  if(!casas)return 90;
  return espanha&&["minor","service"].includes(classe)?30:50;
}

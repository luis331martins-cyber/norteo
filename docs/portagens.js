/* Praças de portagem de Portugal (portagens.json, feito com ferramentas/portagens.py a partir do OpenStreetMap).
   Só as que têm cabines: nos pórticos não há faixa para escolher. Quase nenhuma diz de que lado fica a Via Verde, por isso a app também não diz. */
import {dist,rumo} from "./rota.js";
let pracas=[];
export const prontas=fetch("portagens.json").then(r=>r.ok?r.json():[]).then(l=>{pracas=l;feita=null}).catch(()=>{});
const dif=(a,b)=>Math.abs((a-b+540)%360-180);
let feita=null, noPercurso=[];
/* As praças por onde o percurso passa mesmo, com a distância desde o início. Faz-se uma vez por percurso. */
export function doPercurso(rota){
  if(feita===rota)return noPercurso;
  const {pts,cum}=rota, o=[];
  let x0=180,x1=-180,y0=90,y1=-90;for(const [x,y] of pts){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  const perto=pracas.map((g,n)=>({g,n,p:g.l[g.l.length>>1]})).filter(({p:[x,y]})=>x>x0-.001&&x<x1+.001&&y>y0-.001&&y<y1+.001);
  for(const {g,n} of perto){
    const [x,y]=g.l[0], kx=111320*Math.cos(y*Math.PI/180), ky=110574;let m=null;
    for(let i=0;i<pts.length-1;i++){
      const a=pts[i], b=pts[i+1];
      if(Math.min(a[1],b[1])>y+.0015||Math.max(a[1],b[1])<y-.0015||Math.min(a[0],b[0])>x+.002||Math.max(a[0],b[0])<x-.002)continue;
      if(g.r!=null&&dif(rumo(a,b),g.r)>45)continue;
      for(const c of g.l){
        const ax=(a[0]-c[0])*kx, ay=(a[1]-c[1])*ky, vx=(b[0]-a[0])*kx, vy=(b[1]-a[1])*ky, q=vx*vx+vy*vy, u=q?Math.max(0,Math.min(1,-(ax*vx+ay*vy)/q)):0, f=Math.hypot(ax+u*vx,ay+u*vy);
        if(f<(g.m?45:12)&&(!m||f<m.f))m={f,n,em:cum[i]+u*(cum[i+1]-cum[i])};
      }
    }
    if(m)o.push(m);
  }
  feita=rota;return noPercurso=o.sort((a,b)=>a.em-b.em);
}
/* A próxima praça, ou null. Sem percurso só se adivinha: em frente, no mesmo sentido e, nos ramais, já devagar e perto
   (quem segue a direito na autoestrada passa ao lado deles). */
export function proxima(p,sentido,vel,longe,rota,em){
  if(rota&&em!=null){
    const q=doPercurso(rota).find(q=>q.em>em+15);
    return q&&q.em-em<=(pracas[q.n].m?longe:Math.min(longe,450))?{n:q.n,d:q.em-em}:null;
  }
  let m=null;
  pracas.forEach((g,n)=>{
    if(Math.abs(g.l[0][1]-p[1])>.012||!g.m&&vel>22||g.r!=null&&dif(g.r,sentido)>30)return;
    for(const c of g.l){const d=dist(p,c);if(d>15&&d<=(g.m?longe:250)&&dif(rumo(p,c),sentido)<18&&(!m||d<m.d))m={n,d}}
  });
  return m;
}

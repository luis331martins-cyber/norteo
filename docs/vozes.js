/* Vozes do Norteo: frases já gravadas (ferramentas/vozes.py), iguais em qualquer aparelho. Cada voz é um ficheiro com as frases todas em MP3. */
export const GRAVADAS={rui:["Rui","homem"],ines:["Inês","mulher"],marta:["Marta","mulher"]};
const RITMO={"0.85":"devagar","1":"normal","1.2":"depressa"};
const guardadas=new Map();
let ctx=null, vez=0, atocar=[];
/* o iPhone só deixa haver som depois de um toque */
export function acordar(){
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  try{ctx||=new C();if(ctx.state!=="running")ctx.resume().catch(()=>{})}catch(e){}
}
export function carregar(voz,ritmo){
  const k=`${voz}-${RITMO[ritmo]||"normal"}`;let v=guardadas.get(k);
  if(!v){
    v={pronta:null};guardadas.set(k,v);
    v.vem=fetch(`vozes/${k}.bin`).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).then(b=>{const n=new DataView(b).getUint32(0,true);return v.pronta={b,i:JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),de:4+n,feitas:new Map()}});
    v.vem.catch(()=>guardadas.delete(k));
  }
  return v;
}
const abre=(v,k)=>{
  let p=v.feitas.get(k);
  if(!p){const [a,n]=v.i[k], s=v.b.slice(v.de+a,v.de+a+n);p=new Promise((ok,mal)=>{const r=ctx.decodeAudioData(s,ok,mal);r?.catch?.(mal)});v.feitas.set(k,p);p.catch(()=>v.feitas.delete(k))}
  return p;
};
/* no rádio, o setup (1.5 ou mais) pede ao Android para baixar a música enquanto se fala */
const baixar=sim=>{try{if(!window.AndroidVoz?.baixar)return false;window.AndroidVoz.baixar(sim);return true}catch(e){return false}};
/* No iPhone, com o botão de silêncio ligado, só o tipo "playback" se ouve. Mas pode parar a música: usa-se só enquanto se fala, e a seguir larga-se o som para ela voltar. */
/* Mais alto do que a gravação, com um limitador para não distorcer: 30 é o som original e 100 é mais de três vezes */
let saida=null;
function sair(volume){
  if(!saida){
    const g=ctx.createGain(), c=ctx.createDynamicsCompressor();
    c.threshold.value=-8;c.knee.value=4;c.ratio.value=20;c.attack.value=.002;c.release.value=.12;
    g.connect(c);c.connect(ctx.destination);saida=g;
  }
  saida.gain.value=Math.max(.05,volume/30);return saida;
}
let solta=null;
const largar=()=>{const f=solta;solta=null;f?.()};
function pegar(silencio){
  const s=navigator.audioSession;if(!s)return;
  try{s.type=silencio?"playback":"transient"}catch(e){}
  solta=()=>{try{s.type="auto"}catch(e){}if(silencio)ctx.suspend().catch(()=>{})};
}
export function calarGravada(fica){if(!fica)largar();vez++;if(atocar.length){for(const f of atocar)try{f.stop()}catch(e){}baixar(false)}atocar=[]}
/* Diz as frases seguidas. Dá false se não puder (sem ficheiro, sem frase, sem som), para falar a voz do aparelho. */
export async function dizerGravada(voz,ritmo,frases,espera,silencio,volume=70){
  calarGravada(true);const eu=vez;acordar();if(!ctx)return false;
  const c=carregar(voz,ritmo);
  try{
    const v=c.pronta||(espera?await c.vem:null);if(!v||!frases.length||frases.some(f=>!v.i[f]))return false;
    if(ctx.state!=="running")await Promise.race([ctx.resume(),new Promise(ok=>setTimeout(ok,600))]);
    if(ctx.state!=="running")return eu!==vez;
    const sons=await Promise.all(frases.map(f=>abre(v,f)));if(eu!==vez)return true;
    /* baixa a música enquanto fala, onde o iPhone o permite */
    pegar(silencio);
    let t=ctx.currentTime+(baixar(true)?.25:.05);
    atocar=sons.map(b=>{const f=ctx.createBufferSource();f.buffer=b;f.connect(sair(volume));f.start(t);t+=b.duration;return f});
    atocar.at(-1).onended=()=>{if(eu===vez){atocar=[];baixar(false);largar()}};
    return true;
  }catch(e){return eu!==vez}
}
/* ---------- que frases dizer ---------- */
const longe=m=>m<950?String(Math.max(50,Math.round(m/50)*50)):`${Math.round(m/500)/2}km`;
export const daqui=m=>"a"+longe(m), daquiA=m=>"d"+longe(m);
/* "… (A 1)", "… na N10 …": a primeira estrada com número, sem contar a direção */
export function estrada(t){
  const m=/(?:^|[^\wÀ-ú])(A|IC|IP|EN|N)[ -]?(\d{1,3})(?![\d-])/.exec(t.replace(/\(direção[^)]*\)/g,""));
  if(!m)return [];
  const p=m[1]==="EN"?"N":m[1], n=+m[2];return n>=1&&n<={A:54,IC:37,IP:9,N:398}[p]?[p+n]:[];
}
export function manobra(p){
  const s=p.seta, nada=["chegada","partida","barco","volta"];
  return [s==="rotunda"&&p.saida>=1&&p.saida<=8?s+p.saida:s,...nada.includes(s)?[]:estrada(p.texto)];
}
export const limite=v=>v?["lim"+v]:[];
export const demora=s=>{const m=Math.round(s/60);return m>=1&&m<60?["mais"+m]:[]};

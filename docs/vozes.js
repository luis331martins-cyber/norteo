/* Vozes do Norteo: frases já gravadas (ferramentas/vozes.py), iguais em qualquer aparelho. Cada voz é um ficheiro com as frases todas em MP3. */
export const GRAVADAS={rui:["Rui","homem"],ines:["Inês","mulher"],marta:["Marta","mulher"]};
/* o ritmo normal é a gravação a 85 %: a conduzir, mais depressa custava a perceber */
const RITMO={"0.85":"lenta","1":"devagar","1.2":"normal"};
const guardadas=new Map();
let ctx=null, vez=0, atocar=[];
/* o iPhone só deixa haver som depois de um toque */
export function acordar(){
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  try{ctx||=new C();if(ctx.state!=="running")ctx.resume().catch(()=>{})}catch(e){}
}
export function carregar(voz,ritmo){
  const k=`${voz}-${RITMO[ritmo]||"devagar"}`;let v=guardadas.get(k);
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
/* Para se ouvir por cima do barulho do carro: tira os graves que só gastam força, realça a zona da voz, iguala o que é baixo e o que é alto,
   e só depois sobe. No fim, um limitador suave, para nunca estalar. */
export function reforco(c,volume){
  const n=(t,o)=>{const x=c.createBiquadFilter();x.type=t;for(const k in o)x[k].value=o[k];return x};
  const comp=(l,r,j,a,s)=>{const x=c.createDynamicsCompressor();x.threshold.value=l;x.ratio.value=r;x.knee.value=j;x.attack.value=a;x.release.value=s;return x};
  const corte=c.createWaveShaper(), k=new Float32Array(4097);for(let i=0;i<4097;i++)k[i]=.96*Math.tanh((i/2048-1)*4);corte.curve=k;corte.oversample="2x";
  const forca=c.createGain(), sai=c.createGain(), p=[n("highpass",{frequency:140,Q:.7}),n("peaking",{frequency:2600,Q:.7,gain:4}),comp(-26,4,8,.004,.15),forca,corte,sai];
  p.forEach((x,i)=>p[i+1]&&x.connect(p[i+1]));sai.connect(c.destination);
  /* até 70 sobe o som; daí para cima aperta-se mais a voz, que já não cabe mais alto */
  return {entra:p[0],volume:v=>{forca.gain.value=.9*Math.pow(10,Math.max(0,v-70)/30*.2);sai.gain.value=Math.pow(10,-Math.max(0,70-v)/60*.9)}};
}
let saida=null;
function sair(volume){saida||=reforco(ctx,volume);saida.volume(volume);return saida.entra}
/* Apitos: dois toques agudos para a velocidade; "tlim-tlom" para radares e outros alertas. Cada nota: [quando, Hz, duração] */
const APITOS={vel:[[0,1250,.13],[.21,1250,.13]],alerta:[[0,1320,.2],[.2,990,.38]]};
const DURA={vel:.4,alerta:.62};
function notas(c,tipo,volume,t,para){
  const g=c.createGain();g.gain.value=.75*Math.pow(10,-Math.max(0,70-volume)/60*.9)*(1+Math.max(0,volume-70)/100);g.connect(para);
  return APITOS[tipo].map(([q,hz,d])=>{
    const o=c.createOscillator(), e=c.createGain(), a=t+q;o.type="triangle";o.frequency.value=hz;
    e.gain.setValueAtTime(0,a);e.gain.linearRampToValueAtTime(1,a+.008);e.gain.setValueAtTime(1,a+d*(tipo==="vel"?.8:.15));e.gain.linearRampToValueAtTime(0,a+d);
    o.connect(e);e.connect(g);o.start(a);o.stop(a+d+.02);return o});
}
/* Só o apito. Não corta a instrução que esteja a ser dita. */
export async function apitar(tipo,volume=70,silencio){
  acordar();if(!ctx)return false;
  try{
    if(ctx.state!=="running")await Promise.race([ctx.resume(),new Promise(ok=>setTimeout(ok,600))]);
    if(ctx.state!=="running")return false;
    const so=!atocar.length, eu=vez;if(so)pegar(silencio);
    const l=notas(ctx,tipo,volume,ctx.currentTime+(so&&baixar(true)?.25:.03),ctx.destination);
    l.at(-1).onended=()=>{if(so&&eu===vez&&!atocar.length){baixar(false);largar()}};
    return true;
  }catch(e){return false}
}
let solta=null;
const largar=()=>{const f=solta;solta=null;f?.()};
function pegar(silencio){
  const s=navigator.audioSession;if(!s)return;
  try{s.type=silencio?"playback":"transient"}catch(e){}
  solta=()=>{try{s.type="auto"}catch(e){}if(silencio)ctx?.suspend().catch(()=>{})};
}
/* Para a voz do aparelho, que não passa por aqui: pede na mesma o som ao iPhone, para a música baixar.
   Um som a zero mantém o pedido vivo. Dá a função que devolve o som no fim. */
export function pedirSom(silencio){
  if(!navigator.audioSession)return ()=>{};
  acordar();pegar(silencio);const minha=solta;let q=null;
  try{q=ctx.createBufferSource();q.buffer=ctx.createBuffer(1,2205,22050);q.loop=true;q.connect(ctx.destination);q.start()}catch(e){q=null}
  return ()=>{try{q?.stop()}catch(e){}q=null;if(solta===minha)largar()};
}
export function calarGravada(fica){if(!fica)largar();vez++;if(atocar.length){for(const f of atocar)try{f.stop()}catch(e){}baixar(false)}atocar=[]}
/* Diz as frases seguidas. Dá false se não puder (sem ficheiro, sem frase, sem som), para falar a voz do aparelho. */
export async function dizerGravada(voz,ritmo,frases,espera,silencio,volume=70,bip){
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
    /* uma pausa curta depois da distância, para dar tempo de perceber */
    const bips=bip?notas(ctx,bip,volume,t,ctx.destination):[];if(bip)t+=DURA[bip]+.08;
    atocar=sons.map((b,i)=>{const f=ctx.createBufferSource();f.buffer=b;f.connect(sair(volume));f.start(t);t+=b.duration+(/^d\d/.test(frases[i])?.2:.09);return f});
    atocar.unshift(...bips);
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

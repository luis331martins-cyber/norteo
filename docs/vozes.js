/* Vozes do Norteo: frases já gravadas (ferramentas/vozes.py), iguais em qualquer aparelho. Cada voz é um ficheiro com as frases todas em MP3. */
export const GRAVADAS={rui:["Rui","homem"],ines:["Inês","mulher"],marta:["Marta","mulher"],tiago:["Tiago","homem"]};
/* o ritmo normal é a gravação a 85 %: a conduzir, mais depressa custava a perceber */
const RITMO={"0.85":"lenta","1":"devagar","1.2":"normal"};
const guardadas=new Map();
const ler=b=>{const n=new DataView(b).getUint32(0,true);return {b,i:JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),de:4+n,feitas:new Map()}};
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
    v.vem=fetch(`vozes/${k}.bin`).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).then(b=>v.pronta=ler(b));
    v.vem.catch(()=>guardadas.delete(k));
  }
  return v;
}
/* Nomes de ruas gravados: as mais comuns e as da zona, em pequenos ficheiros que se vão buscar quando há percurso.
   A chave tem de dar o mesmo que em ferramentas/ruas_vozes.py. */
const TROCA={"r":"rua","av":"avenida","ave":"avenida","avda":"avenida","tv":"travessa","trav":"travessa","lg":"largo","lgo":"largo","est":"estrada","estr":"estrada","pc":"praca","pct":"praceta","al":"alameda","cc":"calcada","dr":"doutor","dra":"doutora","eng":"engenheiro","engo":"engenheiro","arq":"arquiteto","arquitecto":"arquiteto","prof":"professor","profa":"professora","sto":"santo","sta":"santa","s":"sao","d":"dom","dona":"dom","gen":"general","alm":"almirante","cap":"capitao","cor":"coronel","maj":"major","sarg":"sargento","ten":"tenente","cmdt":"comandante","pe":"padre","p":"padre","sra":"senhora","sr":"senhor","n":"nossa","na":"nossa","mq":"marques","inf":"infante"};
export const chaveRua=t=>(t.toLowerCase().replace(/[ºª]/g,"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").match(/[a-z0-9]+/g)||[]).filter(p=>!/^(de|da|do|das|dos|e)$/.test(p)).map(p=>Object.hasOwn(TROCA,p)?TROCA[p]:p).join("");
const lugarRua=k=>{let h=2166136261;for(let i=0;i<k.length;i++)h=Math.imul(h^k.charCodeAt(i),16777619);return (h>>>0)%1024};
const ruas=new Map();
function rua(voz,k){
  const u=`vozes/ruas/${voz}/${lugarRua(k)}.bin`;let v=ruas.get(u);
  if(!v){
    v={pronta:null};ruas.set(u,v);
    v.vem=fetch(u).then(r=>{if(r.status===404)return null;if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}).then(b=>v.pronta=b?ler(b):{i:{}});
    v.vem.catch(()=>ruas.delete(u));
    if(ruas.size>120)ruas.delete(ruas.keys().next().value);
  }
  return v;
}
/* vai buscar os nomes das ruas do percurso, uns de cada vez, para já lá estarem quando forem precisos */
let vezRuas=0;
export async function trazerRuas(voz,nomes){
  const eu=++vezRuas;
  for(const n of new Set(nomes.filter(Boolean).slice(0,100).map(chaveRua)))if(n){if(eu!==vezRuas)return;try{await rua(voz,n).vem}catch(e){}}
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
/* Sons dos alertas, feitos na hora. Cada nota: [quando, Hz, duração, onda, Hz no fim, "fica"=som cheio até ao fim]. A última nota é a que acaba mais tarde. */
export const SONS={
  toques:["Dois toques",[[0,1250,.13,"triangle",0,1],[.21,1250,.13,"triangle",0,1]]],
  tlim:["Tlim-tlom",[[0,1320,.2,"triangle"],[.2,990,.38,"triangle"]]],
  rapido:["Três toques rápidos",[[0,1650,.07,"triangle",0,1],[.12,1650,.07,"triangle",0,1],[.24,1650,.07,"triangle",0,1]]],
  sino:["Campainha",[[0,3140,.35,"sine"],[0,1570,.8,"triangle"]]],
  subir:["A subir",[[0,880,.12,"triangle",0,1],[.13,1175,.12,"triangle",0,1],[.26,1568,.3,"triangle"]]],
  sonar:["Sonar",[[0,1100,.75,"triangle",900]]],
  sirene:["Sirene",[[0,750,.26,"triangle",1500,1],[.27,1500,.26,"triangle",750,1],[.54,750,.26,"triangle",1500,1]]],
  buzina:["Buzina",[[0,466,.16,"square",0,1],[.24,466,.3,"square",0,1]]],
  descer:["A descer",[[0,1568,.12,"triangle",0,1],[.13,1175,.12,"triangle",0,1],[.26,880,.3,"triangle"]]],
  harpa:["Harpa",[[0,784,.5,"triangle",0,0,.38],[.09,988,.5,"triangle",0,0,.38],[.18,1175,.5,"triangle",0,0,.38],[.27,1568,.6,"triangle",0,0,.38]]],
  xilofone:["Xilofone",[[0,1047,.16,"triangle"],[.15,1319,.16,"triangle"],[.3,1568,.16,"triangle"],[.45,1319,.3,"triangle"]]],
  gota:["Gotas",[[0,900,.09,"triangle",2200,1],[.17,900,.09,"triangle",2200,1]]],
  suave:["Suave",[[0,740,.4,"sine",0,0,.6],[.28,988,.6,"sine",0,0,.6]]],
  estrelas:["Estrelinhas",[[0,2093,.09,"triangle"],[.08,2637,.09,"triangle",0,0,.6],[.16,3136,.09,"triangle",0,0,.6],[.24,4186,.35,"triangle",0,0,.6]]],
  digital:["Digital",[[0,2000,.05,"square",0,1],[.09,2000,.05,"square",0,1],[.18,2000,.05,"square",0,1],[.27,2000,.05,"square",0,1]]],
  telefone:["Telefone",[0,1,2,3,4,5,6,7].map(i=>[i*.055,i%2?1700:1350,.05,"triangle",0,1])],
  alarme:["Alarme",[0,1,2,3].map(i=>[i*.17,i%2?740:1100,.16,"triangle",0,1])],
  grave:["Dois graves",[[0,330,.16,"square",0,1],[.24,262,.32,"square",0,1]]]
};
const som=t=>(Object.hasOwn(SONS,t)?SONS[t]:SONS.toques)[1];
export const duraSom=t=>{const [q,,d]=som(t).at(-1);return q+d};
/* para uma instrução não ser cortada por um alerta que pode esperar um segundo */
export const aFalar=()=>atocar.length>0||!!window.speechSynthesis?.speaking;
export function notas(c,tipo,volume,t,para){
  const g=c.createGain();g.gain.value=.75*Math.pow(10,-Math.max(0,70-volume)/60*.9)*(1+Math.max(0,volume-70)/100);g.connect(para);
  const junto=som(tipo)[1]?.[0]===0; /* duas notas ao mesmo tempo: mais baixas, para não estalar */
  return som(tipo).map(([q,hz,d,onda,fim,fica,forca=1])=>{
    const o=c.createOscillator(), e=c.createGain(), a=t+q, f=(onda==="square"?.5:junto?.6:1)*forca;o.type=onda;o.frequency.value=hz;o.frequency.setValueAtTime(hz,a);
    if(fim)o.frequency.linearRampToValueAtTime(fim,a+d);
    e.gain.setValueAtTime(0,a);e.gain.linearRampToValueAtTime(f,a+.008);e.gain.setValueAtTime(f,a+d*(fica?.8:.15));e.gain.linearRampToValueAtTime(0,a+d);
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
export async function dizerGravada(voz,ritmo,frases,espera,silencio,volume=70,bip,nome){
  calarGravada(true);const eu=vez;acordar();if(!ctx)return false;
  const c=carregar(voz,ritmo);
  try{
    const v=c.pronta||(espera?await c.vem:null);if(!v||!frases.length||frases.some(f=>!v.i[f]))return false;
    if(ctx.state!=="running")await Promise.race([ctx.resume(),new Promise(ok=>setTimeout(ok,600))]);
    if(ctx.state!=="running")return eu!==vez;
    const sons=await Promise.all(frases.map(f=>abre(v,f)));if(eu!==vez)return true;
    /* o nome da rua, se já cá estiver; se não, diz-se o resto sem esperar */
    if(nome)try{const k=chaveRua(nome), r=k&&rua(voz,k).pronta;if(r&&Object.hasOwn(r.i,k)){sons.push(await abre(r,k));frases=[...frases,"rua"]}}catch(e){}
    if(eu!==vez)return true;
    /* baixa a música enquanto fala, onde o iPhone o permite */
    pegar(silencio);
    let t=ctx.currentTime+(baixar(true)?.25:.05);
    /* uma pausa curta depois da distância, para dar tempo de perceber */
    const bips=bip?notas(ctx,bip,volume,t,ctx.destination):[];if(bip)t+=duraSom(bip)+.08;
    atocar=sons.map((b,i)=>{const f=ctx.createBufferSource();f.buffer=b;f.connect(sair(volume));f.start(t);t+=b.duration+(/^d\d/.test(frases[i])?.2:.09);return f});
    atocar.unshift(...bips);
    atocar.at(-1).onended=()=>{if(eu===vez){atocar=[];baixar(false);largar()}};
    return true;
  }catch(e){return eu!==vez}
}
/* ---------- que frases dizer ---------- */
const longe=m=>m<925?String(Math.max(50,Math.round(m/50)*50)):`${Math.round(m/500)/2}km`;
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

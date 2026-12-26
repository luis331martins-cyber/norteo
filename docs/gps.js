import {LOCAIS,icone as iconeLocal,locaisPerto,procurar,condiz} from "./locais.js";
import {GRAVADAS,acordar,carregar,calarGravada,dizerGravada,daqui,daquiA,manobra,limite,demora,apitar,pedirSom,estrada,trazerRuas,SONS,duraSom,aFalar} from "./vozes.js";
import {aprender,parado,pedirSensor,estadoSensor} from "./movimento.js";
import {fotosDe,juntarFoto,apagarFoto} from "./fotos.js";
import {problemas,desenho as desenhoProblema,frase,minutos} from "./transito.js";
import * as radares from "./radares.js";
import * as portagens from "./portagens.js";
import {emPortugal,emEspanha,portasPerto,semNumero,portaEm,porta,numeroEscrito} from "./portas.js";
import {sitioEm,dist,rumo,metros,tempo,preparar,prepararTomTom,cortar,porOnde,parecida,nomeTransito,colar,progresso,ligacoes,noWaze,sitioDoTexto,musicas,sistema,falado,metrosFalados,altura} from "./rota.js";
import {BONECOS,NOMES,CORES} from "./bonecos.js";
import {vestirMapa,satelite,continente} from "./estilo.js";
import {TIPOS,sinal} from "./alertas.js";
import * as casa from "./conta.js";
import {icone} from "./icones.js";
import {limiteOSM,limiteTT,limiteGeral,limiteGuardado,viaAqui} from "./limites.js";
/* Serviços abertos, sem chave nem conta: mapa (OpenFreeMap), moradas (Photon) e percursos (OSRM da FOSSGIS) */
const MAPA="https://tiles.openfreemap.org/styles/liberty";
const MORADAS="https://photon.komoot.io/api/";
const MORADAS2="https://nominatim.openstreetmap.org/search"; // só quando a primeira falha
const PERCURSO={car:"routed-car/route/v1/driving",foot:"routed-foot/route/v1/foot",bike:"routed-bike/route/v1/bike"};
/* Trânsito (só com a chave de cada um): percurso com instruções na API v1, desenho no mapa na Orbis v2 */
const TT="https://api.tomtom.com/";
const TT_MAPA=(o,escuro)=>`${TT}maps/orbis/traffic/${o}/raster/tile/{z}/{x}/{y}?apiVersion=2&tileSize=512&style=${escuro?"dark":"light"}&key=${encodeURIComponent(chave)}`;
const TT_NUMEROS=`${TT}maps/orbis/traffic/flow/vector/tile/{z}/{x}/{y}?apiVersion=2&attributes=${encodeURIComponent("tags(road_category,relative_speed,road_closure,part_of_two_way_road)")}&key=`;
const LISBOA=[-9.14,38.72];

const $=id=>document.getElementById(id);
const LISTAS=["favoritos","minhas","alertas","recentes"], NA_CONTA=["tomtom","verTransito","casa","trabalho","estacionado","definicoes",...LISTAS];
let aReceber=false, primeiraVez=false, tEnviar=0, aEnviar=false;
const ler=(k,d)=>{try{return JSON.parse(localStorage.getItem("gps:"+k))??d}catch(e){return d}};
const guardar=(k,v)=>{try{localStorage.setItem("gps:"+k,JSON.stringify(v))}catch(e){}if(/^(casa|trabalho|favoritos|estacionado)$/.test(k))setTimeout(marcarMeus);if(NA_CONTA.includes(k))mudou(k)};
const el=(t,txt,c)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(c)e.className=c;return e};

let chave=ler("tomtom",""), verTransito=ler("verTransito",true);
let eu=null;            // {p:[lon,lat], prec, rumo, vel}
let destino=null;       // {nome, morada, p}
let modo=ler("modo","car");if(!PERCURSO[modo])modo="car";
let rota=null, opcoes=[], viagem=null, centrar=true, pediu=0;

/* ---------- avisos ---------- */
let tAviso;
function aviso(t,ms=5000){$("aviso").textContent=t;$("aviso").hidden=false;clearTimeout(tAviso);if(ms)tAviso=setTimeout(()=>$("aviso").hidden=true,ms)}

/* Abre a app instalada, nunca a página dela; se nada acontecer, diz porquê */
const SO=sistema();
function abreApp(n,u){
  const a=el("a",n);a.href=u;
  if(SO==="web"){a.target="_blank";a.rel="noopener"}
  else if(SO!=="apk")a.addEventListener("click",()=>setTimeout(()=>{if(!document.hidden)aviso(`Se não abriu, é porque o ${n} não está instalado neste aparelho.`,6000)},2500));
  return a;
}

/* ---------- mapa ---------- */
/* Definições: ficam neste aparelho e na conta, se houver. As que faltam usam estas. */
const DEF={tema:"auto",mapa:"desenho",paises:["PT","ES"],fotos:true,predios:true,portas:true,grande:false,avisos:true,qualvoz:"g:rui",volume:"70",ritmo:"1",vel:true,limites:true,margem:"0",avisovel:"voz",avisoale:"voz",somvel:"toques",somale:"tlim",radarvezes:"2",cedo:"1",fala:"tudo",nomes:true,caminho:"fastest",terra:false,ecra:false,luzes:false,crianca:false,estaciona:true,notas:true,leitor:"",av_portagem:true,viaverde:true,av_policia:true,av_perigo:true,av_buraco:true,av_lomba:true,av_obras:true,av_escola:true,limite:"0",portagens:false,autoestradas:false,barcos:false,meus:true,radares:true,silencio:true,tam:"normal",boneco:"carro",corBoneco:"azul"};
let def={...DEF,...ler("definicoes",{})};
/* Espanha passou a ter lista própria: junta-se uma vez a quem só tinha Portugal */
if(!def.comEspanha){def.comEspanha=true;if(def.paises.join()==="PT")def.paises=["PT","ES"]}
if(!def.qualvoz)def.qualvoz=DEF.qualvoz;
if(def.vozvel===false)def.avisovel="nada";delete def.vozvel; // antes só havia ligado e desligado
/* a bolinha era a escolha de origem antes de haver bonecos em 3D */
if(!ler("tres",false)){guardar("tres",true);if(def.boneco==="bolinha"){def.boneco="carro";guardar("definicoes",def)}}
/* Automático: de noite quando o sol está abaixo do horizonte, no sítio onde estás (erro de poucos minutos) */
function semSol(){
  const [lon,lat]=eu?.p||ler("onde",null)||LISBOA, g=Math.PI/180, d=new Date(), dias=d/864e5-10957.5; // dias desde 1/1/2000, 12h UTC
  const a=(357.529+.98560028*dias)*g, l=(280.459+.98564736*dias+1.915*Math.sin(a)+.02*Math.sin(2*a))*g, e=23.439*g;
  const h=((18.697374558+24.06570982441908*dias)*15+lon)*g-Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)), dec=Math.asin(Math.sin(e)*Math.sin(l));
  return Math.sin(lat*g)*Math.sin(dec)+Math.cos(lat*g)*Math.cos(dec)*Math.cos(h)<Math.sin(-.83*g);
}
/* no iPhone, o Automático segue o tema do iPhone; no rádio, que costuma ter sempre o mesmo tema, segue o sol */
const temaIOS=SO==="ios"&&matchMedia("(prefers-color-scheme:dark)");
const noite=()=>def.tema==="auto"?temaIOS?temaIOS.matches:semSol():def.tema==="escuro";
/* o mapa, no Automático, segue sempre o sol: claro de dia, escuro a partir do pôr do sol */
const mapaEscuro=()=>def.tema==="auto"?semSol():noite();
let vestida=null, mapaVestido=null;
let mini=ler("mini",false)===true;document.body.classList.toggle("mini",mini);
function vestir(){
  vestida=noite();guardar("noite",vestida);$("musica").hidden=!def.notas;
  const r=document.documentElement;r.dataset.tema=noite()?"escuro":"claro";
  r.classList.toggle("grande",def.grande);r.style.setProperty("--tam",{pequeno:"70px",normal:"88px",grande:"120px"}[def.tam]||"88px");
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{m.removeAttribute("media");m.content=noite()?"#000000":"#ffffff"});
}
vestir();
const largo=matchMedia("(min-width:640px) and (orientation:landscape)");
const ultimo=ler("onde",null);
let mapa=null;
/* Modo leve, para rádios e aparelhos fracos: sem prédios em 3D, menos nitidez e menos inclinação (não desenha até ao horizonte).
   No rádio liga-se sozinho, até se escolher outra coisa nas definições. */
const LEVE=()=>def.leve??!!window.AndroidVoz, nitidez=()=>LEVE()?Math.min(devicePixelRatio||1,1.25):devicePixelRatio||1;
/* já há mapa à vista; próxima tentativa; quantas já falharam */
let temMapa=false, tMapa=0, falhas=0;
try{
  mapa=new maplibregl.Map({transformRequest:pedidoMapa,container:"mapa",style:{version:8,sources:{},layers:[]},center:ultimo||LISBOA,zoom:ultimo?14:6,attributionControl:false,maxPitch:70,
    fadeDuration:LEVE()?0:300,pixelRatio:nitidez(),
    locale:{"AttributionControl.ToggleAttribution":"Mostrar créditos do mapa"}});
}catch(e){aviso("Este aparelho não consegue mostrar o mapa. A pesquisa e os botões das outras apps funcionam.",0)}

/* Satélite: que fotografias usar onde estás. Perto da fronteira e fora do continente, as do TomTom, se houver chave. */
const eSat=()=>def.mapa==="sat";
let satAgora="";
const satQual=()=>{const p=eu?.p||mapa?.getCenter().toArray()||LISBOA, pt=continente(p);return {pt,tt:!!chave&&(!pt||p[0]>-7.5||p[1]>41.75)}};
/* O desenho do mapa é pedido aqui e não pela biblioteca, que fica presa se o primeiro pedido falhar.
   Fica uma cópia no aparelho, para abrir logo mesmo com a rede fraca. */
let planta=null, aPedir=null;
const guardada=()=>{try{const t=localStorage.getItem("gps:planta");return t&&JSON.parse(t).sources?t:null}catch(e){return null}};
const pedirPlanta=()=>aPedir||=(async()=>{
  const c=new AbortController(), t=setTimeout(()=>c.abort(),20000);
  try{
    const r=await fetch(MAPA,{signal:c.signal});if(!r.ok)throw Object.assign(new Error("mapa"),{status:r.status});
    const x=await r.text();if(!JSON.parse(x).sources)throw new Error("mapa");
    planta=x;try{localStorage.setItem("gps:planta",x)}catch(e){}
  }finally{clearTimeout(t);aPedir=null}
})();
function estilo(){
  if(!mapa)return;
  temMapa=false;clearTimeout(tMapa);tMapa=0;
  if(!planta){planta=guardada();if(!planta){pedirPlanta().then(estilo,mapaFalhou);return}pedirPlanta().catch(()=>{})}
  const n=mapaVestido=mapaEscuro(), q=satQual(), sat=eSat();satAgora=sat?JSON.stringify(q):"";
  const e=vestirMapa(null,JSON.parse(planta),n||sat,def.portas,neutras=comTransito());
  mapa.setStyle(sat?satelite(e,{pt:q.pt,chave:q.tt?chave:"",noite:n}):e,{diff:false});
}
/* Se o mapa falhar, volta a pedi-lo sozinho, cada vez com mais calma, e só avisa à terceira */
const AVISO_MAPA="O mapa ainda não abriu";
function outraTentativa(){clearTimeout(tMapa);tMapa=0;if(!temMapa)estilo()}
function mapaFalhou(e){
  if(tMapa)return;
  falhas++;tMapa=setTimeout(outraTentativa,Math.min(30,2**falhas)*1000);
  if(falhas>=3)aviso(`${AVISO_MAPA}. ${navigator.onLine?"Tens internet, mas o servidor do mapa não responde":"Este aparelho está sem internet"}. Continuo a tentar. (${e?.status||"sem resposta"})`,0);
}
function verSat(){if(eSat()&&satAgora!==JSON.stringify(satQual()))estilo()}
const rever=()=>{if(noite()!==vestida)vestir();if(mapaEscuro()!==mapaVestido)estilo()};
setInterval(rever,6e4);
temaIOS&&temaIOS.addEventListener?.("change",rever);document.addEventListener("visibilitychange",()=>{if(!document.hidden)rever()});
const troco=(c,nivel)=>({type:"Feature",properties:{nivel},geometry:{type:"LineString",coordinates:c}});
const geo=()=>({type:"FeatureCollection",features:rota?[...(viagem?[]:opcoes).flatMap((r,i)=>r===rota?[]:[{...troco(r.pts,-2),id:i}]),troco(rota.pts,-1),...(rota.transito||[]).filter(t=>t.ate>t.de).map(t=>troco(rota.pts.slice(t.de,t.ate+1),t.nivel))]:[]});
/* O trânsito pede-se sempre fresco, sem usar o que o aparelho guardou, e conta-se quanto se gasta:
   o TomTom dá 200 mil quadrados grátis por mês, a dividir pelos aparelhos da mesma chave. */
const gasto={mes:"",n:0,...ler("ttmes",null)};
function pedidoMapa(url){
  if(!url.includes("orbis/traffic/"))return;
  const m=new Date().toISOString().slice(0,7);if(gasto.mes!==m){gasto.mes=m;gasto.n=0}
  if(++gasto.n%25===0)guardar("ttmes",gasto);
  return {url,cache:"no-cache"};
}
/* de minuto a minuto a andar; de 3 em 3 parado há um bocado, ou se já se gastou muito este mês */
let frescoT=Date.now(), andouT=Date.now();
function refrescarTransito(){
  if(eu?.vel>1.5)andouT=Date.now();
  if(document.hidden||!navigator.onLine||!chave||!verTransito||!mapa?.getLayer("rota"))return;
  const calma=Date.now()-andouT>3e5||gasto.n>8e4;
  if(Date.now()-frescoT<(calma?178e3:58e3))return;
  frescoT=Date.now();haNumeros();trazerProblemas();
  for(const o of ["flow","incidents"])if(mapa.getSource("tt-"+o))mapa.refreshTiles("tt-"+o);
}
setInterval(refrescarTransito,5000);document.addEventListener("visibilitychange",()=>setTimeout(refrescarTransito,500));
/* Cores do trânsito em todas as estradas, por baixo do percurso */
const comTransito=()=>!!(chave&&verTransito);
let neutras=false;
/* As cores do trânsito são nossas: o TomTom dá a percentagem da velocidade normal a que se anda.
   Numa vila, andar a um terço é um semáforo; numa autoestrada é uma fila. Se os números não vierem, ficam os desenhos dele. */
let numeros={k:"",ok:null};
async function haNumeros(){
  if(numeros.k===chave)return;
  const k=chave;numeros={k,ok:null};
  try{
    const r=await fetch((TT_NUMEROS+encodeURIComponent(k)).replace("{z}/{x}/{y}","12/1944/1569"),{signal:AbortSignal.timeout?.(9000)}), t=r.ok?new TextDecoder("latin1").decode(await r.arrayBuffer()):"";
    if(k!==chave)return;
    numeros.ok=t.includes("Traffic flow")&&t.includes("relative_speed");
  }catch{if(k===chave)numeros={k:"",ok:null};return} // sem rede: volta a tentar da próxima vez
  if(numeros.ok)camadaTransito();
}
const depressa=["match",["get","road_category"],["motorway","motorway_link","trunk","trunk_link"],true,false], ritmo=["to-number",["get","relative_speed"],1];
const corRitmo=(verde,amarelo,laranja,vermelho)=>["case",depressa,["step",ritmo,vermelho,.35,laranja,.55,amarelo,.75,verde],["step",ritmo,vermelho,.2,laranja,.3,amarelo,.6,verde]];
function camadaNumeros(){
  mapa.addSource("tt-flow",{type:"vector",tiles:[TT_NUMEROS+encodeURIComponent(chave)],maxzoom:16});
  const largo=a=>["interpolate",["linear"],["zoom"],8,1.2+a,12,2.4+a,15,5+a,18,11+a], lado=["interpolate",["linear"],["zoom"],...[[11,0],[13,1.4],[15,3],[18,7]].flatMap(([z,d])=>[z,["case",["to-boolean",["get","part_of_two_way_road"]],d,0]])];
  const comum={type:"line",source:"tt-flow","source-layer":"Traffic flow",filter:["all",["has","relative_speed"],["!",["to-boolean",["get","road_closure"]]]],layout:{"line-cap":"round","line-join":"round","line-sort-key":["-",1,ritmo]}};
  const e=mapaEscuro(), c=e?corRitmo("#23a866","#d9a514","#e8701a","#e02d1b"):corRitmo("#35c47a","#f5bd1f","#f57c1f","#e8321c"), b=e?corRitmo("#0f5c37","#7d5d07","#86400d","#7d150b"):corRitmo("#1f8f55","#b98a08","#b95508","#a51c0e");
  mapa.addLayer({...comum,id:"tt-flow-borda",paint:{"line-color":b,"line-width":largo(1.6),"line-offset":lado}},"rota-borda");
  mapa.addLayer({...comum,id:"tt-flow",paint:{"line-color":c,"line-width":largo(0),"line-offset":lado}},"rota-borda");
}
function camadaTransito(){
  if(!mapa?.getLayer("rota"))return;
  if(neutras!==comTransito()){trazerProblemas();return estilo()} // muda a cor das estradas e volta aqui
  for(const o of ["flow","incidents"]){
    for(const l of ["tt-"+o,"tt-"+o+"-borda"])if(mapa.getLayer(l))mapa.removeLayer(l);
    if(mapa.getSource("tt-"+o))mapa.removeSource("tt-"+o);
    if(!chave||!verTransito||o==="incidents"&&!semLista)continue;
    if(o==="flow"){haNumeros();if(numeros.ok){camadaNumeros();continue}}
    mapa.addSource("tt-"+o,{type:"raster",tiles:[TT_MAPA(o,mapaEscuro())],tileSize:512,maxzoom:18});
    mapa.addLayer({id:"tt-"+o,type:"raster",source:"tt-"+o},"rota-borda");
  }
  linhasTransito();trazerProblemas();
}
/* Números das portas à volta do que se vê; onde os há do INE, escondem-se os do OpenStreetMap, que são os mesmos mas menos */
/* onde há um ícone de um local mesmo em cima da porta, o número sobe para não ficar tapado */
let comIcone=new Set();const chao=(p,a=0,b=0)=>(Math.round(p[0]*5e4)+a)+","+(Math.round(p[1]*5e4)+b); // quadrados de 2 m
let portasFeitas=null, pedidoPortas=0, minhas=ler("minhas",[])||[];
/* a tua correção que substitui uma porta do INE ("tapa" é o sítio da porta antiga) */
const corrigida=p=>minhas.find(m=>dist(m.tapa||m.p,p)<(m.tapa?1:8));
async function portasNoMapa(){
  if(!mapa||!def.portas||mapa.getZoom()<15.3||!mapa.getLayer("rota"))return;
  const p=mapa.getCenter().toArray();if(portasFeitas&&dist(portasFeitas,p)<250)return;
  const vez=++pedidoPortas;let l;
  let v;try{l=await portasPerto(p,900);v=await semNumero(p,900)}catch(e){return}
  if(vez!==pedidoPortas||!mapa.getLayer("rota")||!def.portas)return;
  portasFeitas=p;listaINE=l;listaSem=v;comOSM=false;desenharPortas();clearTimeout(tTT);tTT=setTimeout(numerosTT,900);
}
/* Filas, acidentes, cortes e obras com marcadores nossos, de pé e fáceis de ler.
   Se o TomTom não der a lista, ficam os desenhos dele (semLista). */
let filas=[], filasEm=null, filasT=0, semLista=false, aTrazer=false, marcosTT=[];
async function trazerProblemas(){
  if(!mapa||!chave||!verTransito){filas=[];filasEm=null;return pintarFilas()}
  const p=mapa.getCenter().toArray();
  if(document.hidden||aTrazer||mapa.getZoom()<9||filasEm&&dist(filasEm,p)<8000&&Date.now()-filasT<17e4)return pintarFilas();
  aTrazer=true;const k=chave;let falhou=false;
  try{const l=await problemas(TT,k,p);if(k===chave){filas=l;filasEm=p}}catch(e){falhou=/^\d+$|resposta/.test(e.message)}
  filasT=Date.now();filasEm??=p;aTrazer=false;
  if(falhou!==semLista){semLista=falhou;if(falhou)filas=[];return camadaTransito()}
  linhasTransito();pintarFilas();
}
/* as estradas cortadas não têm cor no trânsito: ficam a tracejado */
function linhasTransito(){
  if(!mapa?.getLayer("rota-borda"))return;
  const d={type:"FeatureCollection",features:chave&&verTransito?filas.filter(q=>q.tipo===8&&q.pts.length>1).map(q=>({type:"Feature",properties:{},geometry:{type:"LineString",coordinates:q.pts}})):[]};
  if(mapa.getSource("cortes"))return mapa.getSource("cortes").setData(d);
  mapa.addSource("cortes",{type:"geojson",data:d});
  mapa.addLayer({id:"cortes",type:"line",source:"cortes",minzoom:12,paint:{"line-color":"#c5221f","line-width":["interpolate",["linear"],["zoom"],12,2,17,6],"line-dasharray":[1.5,1]}},"rota-borda");
}
/* Só os mais importantes do que se vê, sem ficarem uns por cima dos outros; as obras e os cortes sem demora só aparecem ao perto */
function pintarFilas(){
  if(!mapa)return;
  const z=mapa.getZoom(), w=mapa.getContainer().clientWidth, h=mapa.getContainer().clientHeight, postos=[], escolhidos=new Set();
  /* o marcador tem 100 por 50 pontos, com o bico em baixo: não pode ficar atrás dos painéis */
  const caixas=["topo","painel","esq","lado","vel","manobra","viagem","reportar"].map(i=>$(i)?.getBoundingClientRect()).filter(r=>r?.width);
  const livre=s=>s.x>54&&s.x<w-54&&s.y>70&&s.y<h-4&&!caixas.some(r=>s.x>r.left-50&&s.x<r.right+50&&s.y>r.top-4&&s.y<r.bottom+54);
  if(z>=10)for(const q of filas){
    if(escolhidos.size>=(LEVE()?6:10))break;
    if(q.atraso<60&&z<(q.peso>=65?12:14.5))continue;
    /* numa fila comprida, o sítio dela que está à vista mais perto do meio do ecrã */
    const passo=Math.max(1,Math.floor(q.pts.length/30));let onde=null,m=1e9;
    q.pts.forEach((p,i)=>{if(i%passo&&i!==q.pts.length>>1)return;const s=mapa.project(p);if(!livre(s))return;const d=Math.hypot(s.x-w/2,s.y-h/2);if(d<m){m=d;onde=[p,s]}});
    const antigo=q.m&&(()=>{const s=mapa.project(q.m.getLngLat());return livre(s)?[q.m.getLngLat().toArray(),s]:null})();
    onde=antigo||onde;if(!onde||postos.some(s=>Math.abs(s.x-onde[1].x)<96&&Math.abs(s.y-onde[1].y)<52))continue;
    postos.push(onde[1]);escolhidos.add(q);
    if(q.m)q.m.setLngLat(onde[0]);
    else{
      const b=el("button",null,"fila-tt");b.style.setProperty("--c",q.cor);b.innerHTML=`<i>${desenhoProblema(q)}</i>${q.atraso>=60?`<b>${minutos(q.atraso)}</b>`:""}`;
      b.setAttribute("aria-label",frase(q));b.onclick=e=>{e.stopPropagation();aviso(frase(q),7000)};
      q.m=new maplibregl.Marker({element:b,anchor:"bottom"}).setLngLat(onde[0]).addTo(mapa);marcosTT.push(q);
    }
  }
  marcosTT=marcosTT.filter(q=>{if(escolhidos.has(q))return true;q.m.remove();q.m=null;return false});
}
mapa?.on("moveend",trazerProblemas);
/* Junta às do INE as que só o OpenStreetMap tem. Os quadrados do mapa podem ainda estar a chegar: repete-se quando ele acaba. */
let listaINE=[], listaSem=[], comOSM=false;
/* Em viagem só interessam os números à volta do destino */
const filtroPortas=()=>viagem&&destino?["all",["<",["abs",["-",["get","x"],destino.p[0]]],.0015],["<",["abs",["-",["get","y"],destino.p[1]]],.0011]]:["all"];
function numerosDaViagem(){if(mapa?.getLayer("ine"))mapa.setFilter("ine",filtroPortas());if(mapa?.getLayer("portas"))mapa.setLayoutProperty("portas","visibility",viagem||listaINE.length?"none":"visible")}
function desenharPortas(){
  if(!mapa.getLayer("rota"))return;
  const l=listaINE.filter(q=>!corrigida(q.p)), n=mapaEscuro()||eSat(), osm=mapa.getLayer("portas");
  for(const q of listaSem){const t=doTT.get(idDe(q.p));if(t&&!corrigida(q.p))l.push({...q,n:t})}
  for(const m of minhas)if(m.rua&&!m.oculto&&dist(m.p,portasFeitas)<1200)l.push({n:m.nome.slice(m.rua.length+1),rua:m.rua,morada:m.morada,p:m.p});
  if(l.length&&osm){
    const k=Math.cos(portasFeitas[1]*Math.PI/180), casa=([x,y])=>[Math.floor(x*k*7422),Math.floor(y*7422)], ha=new Set(listaINE.map(q=>casa(q.p).join())), vistos=new Set(); // casas de 15 m
    for(const f of mapa.querySourceFeatures(osm.source,{sourceLayer:"housenumber"})){
      const p=f.geometry.coordinates, t=String(f.properties.housenumber), [x,y]=casa(p);if(f.geometry.type!=="Point"||vistos.has(t+x+","+y)||corrigida(p))continue;
      let perto=false;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)perto||=ha.has(`${x+a},${y+b}`);
      if(!perto){vistos.add(t+x+","+y);l.push({n:t,p})}
    }
  }
  const dados={type:"FeatureCollection",features:l.map(q=>({type:"Feature",properties:{n:q.n,sobe:comIcone.has(chao(q.p)),rua:q.rua||"",morada:q.morada||"",x:q.p[0],y:q.p[1]},geometry:{type:"Point",coordinates:q.p}}))};
  if(mapa.getSource("ine"))mapa.getSource("ine").setData(dados);
  else{
    mapa.addSource("ine",{type:"geojson",data:dados,maxzoom:16});
    const poi=mapa.getStyle().layers.find(c=>c.id==="portas"||/^poi_/.test(c.id))?.id;
    /* nunca uns por cima dos outros: aproximando, aparecem mais */
    mapa.addLayer({id:"ine",type:"symbol",source:"ine",minzoom:16.4,filter:filtroPortas(),layout:{"text-field":["get","n"],"text-font":["Noto Sans Bold"],"text-size":["interpolate",["linear"],["zoom"],16.4,11,18,13,20,17],"text-padding":["step",["zoom"],6,17.5,4,18.5,2],"symbol-sort-key":["case",["get","sobe"],0,1],"text-anchor":["case",["get","sobe"],"bottom","center"],"text-offset":["case",["get","sobe"],["literal",[0,-1.8]],["literal",[0,0]]]},
      paint:{"text-color":eSat()?"#ffe08a":n?"#b4b4ba":"#6a6a70","text-halo-color":n?"#0c0c0e":"#ffffff","text-halo-width":1.4}},poi);
  }
  if(osm)mapa.setLayoutProperty("portas","visibility",viagem||listaINE.length?"none":"visible");
  casasEmFalta();
}
/* Onde o INE tem uma porta e o mapa não tem prédio nenhum, desenha-se uma casa simples, virada como as portas vizinhas. O tamanho é aproximado. */
function casasEmFalta(){
  const fonte=mapa.getStyle().layers.find(c=>c["source-layer"]==="building")?.source, feitas=[];
  if(!mapa.getLayer("rota-borda"))return;
  if(def.predios&&!LEVE()&&!eSat()&&fonte&&comOSM&&portasFeitas){
    const K=111320, k=Math.cos(portasFeitas[1]*Math.PI/180)*K, xy=p=>[(p[0]-portasFeitas[0])*k,(p[1]-portasFeitas[1])*K], L=20, cel=(x,y)=>Math.floor(x/L)+","+Math.floor(y/L);
    const caixas=new Map(), portas=new Map(), todas=[];
    for(const f of mapa.querySourceFeatures(fonte,{sourceLayer:"building"}))for(const pol of f.geometry.type==="MultiPolygon"?f.geometry.coordinates:f.geometry.type==="Polygon"?[f.geometry.coordinates]:[]){
      const v=pol[0].map(xy);
      let a=1/0,b=1/0,c=-1/0,d=-1/0;for(const [x,y] of v){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}
      if(c<-800||a>800||d<-800||b>800)continue;
      for(let x=Math.floor((a-9)/L);x<=(c+9)/L;x++)for(let y=Math.floor((b-9)/L);y<=(d+9)/L;y++){const q=x+","+y;caixas.has(q)?caixas.get(q).push(v):caixas.set(q,[v])}
    }
    /* distância de um ponto a um prédio; 0 se estiver lá dentro */
    const ate=(v,x,y)=>{let m=1/0,dentro=false;for(let i=0,j=v.length-1;i<v.length;j=i++){
      const [ax,ay]=v[j],[bx,by]=v[i],dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
      m=Math.min(m,Math.hypot(ax+t*dx-x,ay+t*dy-y));if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)dentro=!dentro}return dentro?0:m};
    for(const q of [...minhas,...listaINE,...listaSem]){
      const [x,y]=xy(q.p);if(Math.abs(x)>700||Math.abs(y)>700)continue;
      let perto=null,dm=60;const gx=Math.floor(x/L),gy=Math.floor(y/L);
      for(let i=-3;i<4;i++)for(let j=-3;j<4;j++)for(const o of portas.get(gx+i+","+(gy+j))||[]){const d=Math.hypot(o.x-x,o.y-y);if(d<dm){dm=d;perto=o}}
      if(perto&&dm<6)continue; // a mesma casa
      const o={x,y,viz:perto,dm};todas.push(o);if(perto&&dm<perto.dm){perto.dm=dm;perto.viz=o}
      const c=cel(x,y);portas.has(c)?portas.get(c).push(o):portas.set(c,[o]);
    }
    for(const o of todas){
      if((caixas.get(cel(o.x,o.y))||[]).some(v=>ate(v,o.x,o.y)<8))continue;
      const a=o.viz?Math.atan2(o.viz.y-o.y,o.viz.x-o.x):0, w=Math.max(3,Math.min(5,o.dm/2)), h=4.5, c=Math.cos(a), s=Math.sin(a);
      feitas.push({type:"Feature",properties:{render_height:6},geometry:{type:"Polygon",coordinates:[[[-w,-h],[w,-h],[w,h],[-w,h],[-w,-h]].map(([u,v])=>[portasFeitas[0]+(o.x+u*c-v*s)/k,portasFeitas[1]+(o.y+u*s+v*c)/K])]}});
    }
  }
  const dados={type:"FeatureCollection",features:feitas};
  if(mapa.getSource("casas"))return mapa.getSource("casas").setData(dados);
  if(!feitas.length)return;
  mapa.addSource("casas",{type:"geojson",data:dados,maxzoom:16});
  /* iguais aos prédios do mapa */
  for(const id of ["predios-sombra","predios","predios-telhado"]){const m=mapa.getStyle().layers.find(l=>l.id===id);if(m)mapa.addLayer({id:"casas-"+id,type:m.type,source:"casas",minzoom:Math.max(15,m.minzoom),paint:m.paint},"rota-borda")}
}
/* ---------- casa, trabalho e favoritos no mapa ---------- */
let marcasMinhas=[], placas=[];
/* alfinete branco com bico; o desenho lá dentro ocupa 24x24 */
const ALFINETE={
  casa:["#2f6bff",'<path d="M5.500 11v9.500h13V11L12 5.500Z" fill="#ffd9a0"/><path d="M15.800 4.500h2.400v4l-2.400-2Z" fill="#b3261e"/><path d="M12 2.600 1.800 11.300l1.700 2L12 6.100l8.500 7.200 1.700-2Z" fill="#e5392f"/><path d="M9.800 20.500v-5.200a2.200 2.200 0 0 1 4.400 0v5.200Z" fill="#7a3b12"/>'],
  trabalho:["#6741d9",'<path d="M8.300 7V4.800c0-.9.700-1.600 1.600-1.600h4.200c.9 0 1.600.7 1.600 1.600V7" fill="none" stroke="#5b3413" stroke-width="2"/><rect x="2" y="6.800" width="20" height="13.700" rx="2.600" fill="#a9642a"/><path d="M2 9.400c0-1.500 1.100-2.600 2.600-2.600h14.800c1.500 0 2.600 1.100 2.600 2.600v3.100c-6 2.300-14 2.300-20 0Z" fill="#c98343"/><rect x="10" y="11.700" width="4" height="4" rx="1" fill="#ffd34d"/>'],
  favoritos:["#e09a00",'<path d="m12 2 3 6.300 7 .9-5.100 4.800 1.300 6.900L12 17.500l-6.200 3.400 1.300-6.900L2 9.200l7-.9Z" fill="#ffb800"/><path d="m12 2 3 6.300 7 .9-10 3.800Z" fill="#ffd34d"/>']};
const alfinete=k=>`<svg viewBox="0 0 48 58" width="48" height="58" aria-hidden="true"><path d="M24 57c-1.200 0-2-.7-2.700-1.800L16.500 46A23 23 0 1 1 31.500 46l-4.800 9.200C26 56.300 25.200 57 24 57Z" fill="#fff"/><circle cx="24" cy="24" r="19" fill="#eef4ff" stroke="${ALFINETE[k][0]}" stroke-width="2.500"/><g transform="translate(11 10.500) scale(1.083)">${ALFINETE[k][1]}</g></svg>`;
function marcarMeus(){
  if(!mapa)return;for(const m of marcasMinhas)m.remove();marcasMinhas=[];const ja=[];
  for(const [k,d,nome] of [["casa",ler("casa",null),"Casa"],["trabalho",ler("trabalho",null),"Trabalho"],...favoritos.map(f=>["favoritos",f,f.nome])]){
    if(!d?.p||ja.some(p=>dist(p,d.p)<15))continue;ja.push(d.p);
    const b=el("button",null,"meu "+k);b.setAttribute("aria-label",nome);b.innerHTML=alfinete(k);
    b.onclick=e=>{e.stopPropagation();if(!viagem)abrir({...d,nome:k==="favoritos"?d.nome:nome})};
    marcasMinhas.push(new maplibregl.Marker({element:b,anchor:"bottom"}).setLngLat(d.p).addTo(mapa));
  }
  const c=ler("estacionado",null);
  if(c?.p){const b=el("button","P","estac");b.setAttribute("aria-label","O teu carro");
    b.onclick=e=>{e.stopPropagation();if(!viagem)abrir({nome:"O teu carro",morada:"Deixaste-o aqui "+haQuanto(c.t),p:c.p},false)};
    marcasMinhas.push(new maplibregl.Marker({element:b}).setLngLat(c.p).addTo(mapa));taparP()}
  afastarPlacas();
}
/* ---------- restaurantes, lojas, empresas e serviços no mapa ---------- */
let locaisFeitos=null, pedidoLocais=0;const imgLocais={};
async function locaisNoMapa(){
  if(!mapa||!def.portas||mapa.getZoom()<14.5||!mapa.getLayer("rota"))return;
  const p=mapa.getCenter().toArray();if(locaisFeitos&&dist(locaisFeitos,p)<700)return;
  const vez=++pedidoLocais;let l;try{l=await locaisPerto(p,2500)}catch(e){return}
  await Promise.all(Object.keys(LOCAIS).map(async t=>{if(imgLocais[t])return;const i=new Image(64,64);i.src="data:image/svg+xml,"+encodeURIComponent(iconeLocal(t,64));try{await i.decode();imgLocais[t]=i}catch(e){}}));
  if(vez!==pedidoLocais||!mapa.getLayer("rota")||!def.portas)return;
  locaisFeitos=p;const n=mapaEscuro()||eSat();
  comIcone=new Set(l.flatMap(d=>[-1,0,1].flatMap(a=>[-1,0,1].map(b=>chao(d.p,a,b)))));if(portasFeitas&&listaINE.length)desenharPortas();
  const dados={type:"FeatureCollection",features:l.map(d=>({type:"Feature",properties:{nome:d.nome,tipo:d.tipo,c:d.certeza-(d.tipo==="z"?4:0),x:d.p[0],y:d.p[1]},geometry:{type:"Point",coordinates:d.p}}))};
  /* em Portugal, os nossos substituem os do OpenStreetMap, para não virem a dobrar */
  for(const c of mapa.getStyle().layers)if(/^poi_r/.test(c.id))mapa.setLayoutProperty(c.id,"visibility",l.length?"none":"visible");
  if(mapa.getSource("locais"))return mapa.getSource("locais").setData(dados);
  for(const t in imgLocais)if(!mapa.hasImage("l-"+t))mapa.addImage("l-"+t,imgLocais[t],{pixelRatio:2});
  mapa.addSource("locais",{type:"geojson",data:dados,maxzoom:16});
  mapa.addLayer({id:"locais",type:"symbol",source:"locais",minzoom:14.5,layout:{"icon-image":["concat","l-",["get","tipo"]],"icon-size":["interpolate",["linear"],["zoom"],14.5,.55,17,.8],"symbol-sort-key":["-",0,["get","c"]],"text-field":["get","nome"],"text-font":["Noto Sans Regular"],"text-size":["interpolate",["linear"],["zoom"],14.5,11,17,13],"text-anchor":"top","text-offset":[0,.95],"text-max-width":8,"text-optional":true,"icon-padding":4},
    paint:{"text-color":["match",["get","tipo"],...Object.entries(LOCAIS).flatMap(([t,v])=>[t,n?"#ececee":v[1]]),n?"#ececee":"#3c3c40"],"text-halo-color":n?"#0c0c0e":"#ffffff","text-halo-width":1.5}},mapa.getLayer("poi_transit")?"poi_transit":undefined);
}
mapa?.on("moveend",locaisNoMapa);
/* tocar num local ou num número: ir até lá */
mapa?.on("click",e=>{
  if(viagem)return;if(aNumerar)return tocarPorta(e);const {x,y}=e.point, r=14, onde=e.lngLat.toArray();
  if(opcoes.length>1&&mapa.getLayer("rota")){const f=mapa.queryRenderedFeatures([[x-r,y-r],[x+r,y+r]],{layers:["rota"]}).map(f=>f.properties.nivel);if(f.includes(-1))return;if(f.includes(-2)){const p=onde, k=opcoes.map((o,i)=>[o===rota?1/0:colar(o,p).fora,i]).sort((a,b)=>a[0]-b[0])[0][1];return escolherTrajeto(k)}}
  const s=mapa.getLayer("locais")&&mapa.queryRenderedFeatures([[x-6,y-6],[x+6,y+6]],{layers:["locais"]})[0]?.properties;
  if(s)return abrirLocal({nome:s.nome,tipo:s.tipo,morada:"",p:[s.x,s.y]});
  if(!mapa.getLayer("ine"))return;
  const f=mapa.queryRenderedFeatures([[x-r,y-r],[x+r,y+r]],{layers:["ine"]}).map(f=>f.properties).filter(q=>q.rua).sort((a,b)=>dist([a.x,a.y],onde)-dist([b.x,b.y],onde))[0];
  if(f)abrir({nome:`${f.rua} ${f.n}`,morada:f.morada,p:[f.x,f.y],porta:[f.x,f.y]});
});
/* Casas que o INE tem sem número: pergunta-se ao TomTom (com a tua chave) pelas que estão perto do meio do mapa. Só se aceitam portas certas,
   nunca números calculados, e nada fica guardado: só em memória. No máximo 300 perguntas por dia. */
const doTT=new Map();let aPerguntar=false, tTT;
const idDe=p=>p[0].toFixed(6)+","+p[1].toFixed(6);
async function numerosTT(){
  if(!chave||aPerguntar||viagem||!def.portas||!mapa||mapa.getZoom()<16||!portasFeitas)return;
  const hoje=new Date().toDateString();let c=ler("ttdia",null);if(c?.d!==hoje)c={d:hoje,n:0};
  const m=mapa.getCenter().toArray(), l=listaSem.map(q=>({q,d:dist(m,q.p)})).filter(o=>o.d<180&&!doTT.has(idDe(o.q.p))&&!corrigida(o.q.p)).sort((a,b)=>a.d-b.d).slice(0,Math.min(20,300-c.n)).map(o=>o.q);
  if(!l.length)return;
  aPerguntar=true;let novos=0, parar=false;
  const um=async()=>{for(let q;!parar&&(q=l.shift());)try{
    c.n++;
    const r=await fetch(`${TT}search/2/reverseGeocode/${q.p[1].toFixed(6)},${q.p[0].toFixed(6)}.json?language=pt-PT&radius=30&returnMatchType=true&key=${encodeURIComponent(chave)}`);
    if(!r.ok){parar=true;break}
    const a=(await r.json()).addresses?.[0], [lat,lon]=String(a?.position||"").split(",").map(Number), certo=a?.matchType==="AddressPoint"&&a.address?.streetNumber&&dist([lon,lat],q.p)<15;
    doTT.set(idDe(q.p),certo?String(a.address.streetNumber):"");if(certo)novos++;
  }catch(e){parar=true}};
  await Promise.all([um(),um(),um()]);
  aPerguntar=false;guardar("ttdia",c);if(novos)desenharPortas();
}
mapa?.on("moveend",()=>{clearTimeout(tTT);tTT=setTimeout(numerosTT,900)});
mapa?.on("idle",()=>{if(def.portas&&portasFeitas&&listaINE.length&&!comOSM&&mapa.getLayer("ine")){comOSM=true;desenharPortas()}});
/* Prédios com volume, nos dois mapas; o percurso é desenhado por cima, para nunca ficar tapado */
let marcos=null, tMarcos=0;
function trazerMarcos(){if(Date.now()<tMarcos)return;tMarcos=Date.now()+20000;fetch("marcos.json").then(r=>r.ok?r.json():Promise.reject()).then(d=>{marcos=d;predios()}).catch(()=>setTimeout(()=>marcos||predios(),21000))}
function predios(){
  if(!mapa?.getLayer("rota-borda"))return;
  for(const id of ["marcos","predios-telhado","predios","predios-sombra","building-3d"])if(mapa.getLayer(id))mapa.removeLayer(id);
  if(mapa.getLayer("building")){mapa.setLayerZoomRange("building",13,24);mapa.moveLayer("building","rota-borda")} // a planta, por baixo do volume
  const fonte=mapa.getStyle().layers.find(c=>c["source-layer"]==="building")?.source;
  if(!def.predios||LEVE()||!fonte||eSat())return;
  /* cores calmas; as casas ficam baixas, para não tapar as ruas, e as torres e os monumentos sobressaem */
  const n=mapaEscuro(), ESCALA=v=>["interpolate",["linear"],v,0,0,5,2.5,20,11,40,28,80,62,200,155], alto=ESCALA(["max",["coalesce",["get","render_height"],6],5]), pe=ESCALA(["coalesce",["get","render_min_height"],0]);
  const cresce=v=>["interpolate",["linear"],["zoom"],14,0,15.2,v], comum={source:fonte,"source-layer":"building",filter:["all",["!",["has","hide_3d"]],["!",["in",["floor",["/",["coalesce",["id"],0],10]],["literal",marcos?.fora||[]]]]]};
  mapa.setLight({anchor:"map",position:[1.3,235,52],color:"#fff",intensity:n?.36:.34});
  mapa.addLayer({id:"predios-sombra",type:"fill",...comum,minzoom:15,paint:{"fill-color":n?"#000":"#55555c","fill-opacity":["interpolate",["linear"],["zoom"],15,0,16,n?.35:.12],"fill-antialias":false,
    "fill-translate":["interpolate",["exponential",2],["zoom"],15,[2,-1.4],19,[12,-8]],"fill-translate-anchor":"map"}},"rota-borda");
  mapa.addLayer({id:"predios",type:"fill-extrusion",...comum,minzoom:14,paint:{
    "fill-extrusion-color":["interpolate",["linear"],alto,0,n?"#242427":"#dfdfe2",16,n?"#2e2e32":"#d2d2d6",70,n?"#3a3a40":"#c3c3c9"],
    "fill-extrusion-height":cresce(alto),"fill-extrusion-base":cresce(pe),"fill-extrusion-vertical-gradient":true}},"rota-borda");
  /* telhado só um pouco mais claro do que as paredes */
  mapa.addLayer({id:"predios-telhado",type:"fill-extrusion",...comum,minzoom:15.2,paint:{
    "fill-extrusion-color":["interpolate",["linear"],alto,2,n?"#303034":"#ececee",16,n?"#3b3b40":"#e4e4e7",70,n?"#4a4a51":"#d8d8dd"],
    "fill-extrusion-height":["+",alto,.4],"fill-extrusion-base":alto,"fill-extrusion-vertical-gradient":false}},"rota-borda");
  if(!marcos)return trazerMarcos();
  /* estádios, pontes e monumentos (ferramentas/marcos.py), nas mesmas alturas dos prédios */
  if(!mapa.getSource("marcos"))mapa.addSource("marcos",{type:"geojson",data:marcos,tolerance:.1});
  const cor=["to-color",["get","c"],n?"#5b5b62":"#cfcfd4"];
  mapa.addLayer({id:"marcos",type:"fill-extrusion",source:"marcos",minzoom:14,paint:{"fill-extrusion-color":n?["interpolate",["linear"],.3,0,cor,1,"#121214"]:cor,
    "fill-extrusion-height":cresce(ESCALA(["get","h"])),"fill-extrusion-base":cresce(ESCALA(["get","b"])),"fill-extrusion-vertical-gradient":true}},"rota-borda");
}
if(mapa){
  mapa.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:"OSRM/FOSSGIS · Photon · Nominatim · TomTom · Portas: INE e CNIG (CC BY 4.0) · Radares: ANSR · Locais: Overture Maps, Foursquare, OpenStreetMap · Fotos: DGT, Wikimedia"}),"bottom-left");
  estilo();
  mapa.on("style.load",()=>{
    const cs=mapa.getStyle().layers;
    /* por cima de todas as estradas (a ordem muda de estilo para estilo) e por baixo dos nomes que vêm depois */
    const estrada=cs.map(c=>c["source-layer"]).lastIndexOf("transportation"), antes=estrada<0?undefined:cs[estrada+1]?.id, tinta={"line-cap":"round","line-join":"round"};
    mapa.addSource("rota",{type:"geojson",data:geo()});
    mapa.addLayer({id:"rota-borda",type:"line",source:"rota",layout:tinta,paint:{"line-color":mapaEscuro()&&!eSat()?"#000000":"#ffffff","line-width":["interpolate",["linear"],["zoom"],10,8,15,13,18,24]}},antes);
    mapa.addLayer({id:"rota",type:"line",source:"rota",layout:tinta,paint:{"line-color":["match",["get","nivel"],-2,mapaEscuro()&&!eSat()?"#8a8a92":"#8e8e96",-1,mapaEscuro()?"#2fd173":"#12a150",1,"#f2a600",2,"#ea6a00",3,"#c5221f",4,"#7a0c0c","#f2a600"],"line-width":["interpolate",["linear"],["zoom"],10,5,15,8.5,18,17]}},antes);
    predios();camadaTransito();radaresNoMapa();
    portasFeitas=null;portasNoMapa();locaisFeitos=null;locaisNoMapa();
  });
  mapa.on("moveend",portasNoMapa);
  /* Os créditos aparecem abertos e recolhem-se para o ⓘ */
  /* os créditos começam fechados no "i", com o OpenStreetMap à vista uns segundos */
  const cred=document.querySelector(".maplibregl-ctrl-attrib"), fecha=()=>{if(!cred.classList.contains("maplibregl-compact-show"))return;cred.classList.remove("maplibregl-compact-show");cred.removeAttribute("open");olha.disconnect()}, olha=new MutationObserver(fecha);
  if(cred){olha.observe(cred,{attributes:true,attributeFilter:["class"]});fecha();cred.parentElement.classList.add("inicio");setTimeout(()=>{olha.disconnect();cred.parentElement.classList.remove("inicio")},6000)}
  /* só contam as falhas do próprio mapa, não as do trânsito, das fotografias ou das letras */
  const BASE="openmaptiles", emFalta=new Map();
  const pedirTiras=()=>{if(!emFalta.size||!temMapa||!mapa.getSource(BASE))return;const l=[...emFalta.values()];emFalta.clear();mapa.refreshTiles(BASE,l)};
  mapa.on("sourcedata",e=>{
    if(e.sourceId!==BASE||!e.tile||temMapa)return;
    temMapa=true;falhas=0;clearTimeout(tMapa);tMapa=0;if($("aviso").textContent.startsWith(AVISO_MAPA))$("aviso").hidden=true;
  });
  mapa.on("error",e=>{
    if(e.sourceId!==BASE)return;
    const c=e.tile?.tileID?.canonical;if(c)emFalta.set(`${c.z}/${c.x}/${c.y}`,{z:c.z,x:c.x,y:c.y});
    if(!temMapa)mapaFalhou(e.error);
  });
  addEventListener("online",()=>{if(temMapa)pedirTiras();else if(tMapa)outraTentativa()});
  setInterval(()=>{if(!document.hidden&&navigator.onLine)pedirTiras()},15000);
  mapa.on("dragstart",()=>porCentrar(false));
  mapa.on("rotate",pintarEu);mapa.on("pitch",pintarEu);
  /* uma só vista: os dedos arrastam e aproximam, mas não rodam nem inclinam o mapa */
  mapa.dragRotate.disable();mapa.touchZoomRotate.disableRotation();mapa.touchPitch.disable();mapa.keyboard.disableRotation();
  /* Toque demorado: escolher um ponto do mapa como destino */
  let t0;const largar=()=>clearTimeout(t0);
  const escolher=async l=>{
    if(viagem)return;
    const d={nome:"Ponto no mapa",morada:`${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`,p:[l.lng,l.lat]};abrir(d,false);
    const m=await moradaDe(d.p);if(!m)return;
    Object.assign(d,m);if(destino===d&&!viagem){$("nome").textContent=d.nome;$("morada").textContent=d.morada}
  };
  mapa.on("touchstart",e=>{largar();if(e.points.length===1)t0=setTimeout(()=>escolher(e.lngLat),600)});
  for(const n of ["touchend","touchcancel","touchmove","move"])mapa.on(n,largar);
  mapa.on("contextmenu",e=>{largar();escolher(e.lngLat)});
}
/* O teu boneco. Em 3D, é desenhado outra vez quando o mapa roda ou inclina; sem 3D neste aparelho, fica a seta plana. */
const pontoEu=mapa&&new maplibregl.Marker({element:el("div",null,"ponto"),subpixelPositioning:true});
let m3d=null, pedido3d=null, sem3d=false;
const abrir3d=()=>pedido3d||=import("./bonecos3d.js").then(m=>{m3d=m}).catch(()=>{sem3d=true});
const corBoneco=()=>(CORES[def.corBoneco]||CORES.azul)[1];
let virado=0, tentar3d=0;const vistasEu=new Map();
function pintarSeta(){const e=pontoEu.getElement();e.classList.remove("tres");e.innerHTML=BONECOS.seta[1](corBoneco());pontoEu.setRotationAlignment("map").setPitchAlignment("map").setRotation(virado)}
/* O coupé é desenhado: em viagem, com o mapa inclinado, vê-se de trás; no resto (e nas curvas apertadas), de cima. */
function pintarCoupe(e){
  const desvio=Math.abs(volta(mapa.getBearing(),viradoAgora())), tras=!!viagem&&mapa.getPitch()>=25&&desvio<(e.dataset.k==="coupe-tras"?40:22), k=tras?"coupe-tras":"coupe-cima";
  if(e.dataset.k!==k){
    e.dataset.k=k;e.classList.add("tres");
    const i=el("img");i.alt="";i.className=k;i.src=`bonecos/${k}.svg`;e.replaceChildren(i);
    pontoEu.setRotationAlignment(tras?"viewport":"map").setPitchAlignment(tras?"viewport":"map");
  }
  pontoEu.setRotation(tras?0:viradoAgora());
}
function pintarEu(){
  if(!mapa||!eu)return;
  const e=pontoEu.getElement(), tipo=NOMES[def.boneco]?def.boneco:"carro", plano=tipo==="bolinha"||sem3d;
  e.classList.toggle("coupe",tipo==="coupe");
  if(tipo==="coupe")return pintarCoupe(e);
  if(plano){
    const b=tipo==="bolinha"&&eu.rumo==null?"bolinha":"seta", k=b+def.corBoneco;
    if(e.dataset.k!==k){e.dataset.k=k;e.classList.remove("tres");e.innerHTML=BONECOS[b][1](corBoneco());pontoEu.setRotationAlignment("map").setPitchAlignment("map")}
    pontoEu.setRotation(b==="bolinha"?0:viradoAgora());return;
  }
  if(!m3d){abrir3d().then(pintarEu);return}
  /* sem rede na primeira vez, fica a seta plana e tenta outra vez mais tarde */
  if(!m3d.pronto(tipo)){if(!e.dataset.k)pintarSeta();if(Date.now()>tentar3d){tentar3d=Date.now()+15000;m3d.carregar(tipo).then(()=>{tentar3d=0;pintarEu()}).catch(()=>{})}return}
  const passo=LEVE()?4:2, graus=Math.round((viradoAgora()-mapa.getBearing())/passo)*passo, inclina=Math.round(mapa.getPitch()/2)*2, k=[tipo,def.corBoneco,graus,inclina].join();
  if(e.dataset.k===k)return;
  /* cada posição do carro só se desenha uma vez: depois troca-se a imagem, para as curvas não pesarem */
  const n=Math.min(420,Math.round(168*nitidez())), kk=k+"/"+n;let t=vistasEu.get(kk);
  if(!t){
    t=el("canvas");t.width=t.height=n;
    try{m3d.desenhar3d(t,tipo,corBoneco(),graus,inclina)}catch(x){sem3d=true;e.dataset.k="";return pintarEu()}
    vistasEu.set(kk,t);if(vistasEu.size>100)vistasEu.delete(vistasEu.keys().next().value);
  }
  if(!e.classList.contains("tres")||e.firstElementChild?.tagName!=="CANVAS"){e.classList.add("tres");pontoEu.setRotationAlignment("viewport").setPitchAlignment("viewport").setRotation(0)}
  e.replaceChildren(t);e.dataset.k=k;
}
const pontoFim=mapa&&new maplibregl.Marker({color:"#d93025",draggable:true});
const desenhar=()=>{mapa?.getSource("rota")?.setData(geo());pintarBaloes()};

/* Espaço ocupado pelos painéis, para o que interessa ficar na parte livre do mapa */
function margens(){
  const alt=e=>e.hidden?0:e.offsetHeight+10;
  if(largo.matches)return {top:50,bottom:50,right:60,left:Math.max($("painel").offsetWidth,$("viagem").offsetWidth,$("topo").offsetWidth)+50};
  return {top:Math.max(alt($("manobra")),50)+30,bottom:Math.max(alt($("painel")),alt($("viagem")))+40,left:40,right:40};
}
function arrumar(){
  /* a pesquisar, a folha tapa tudo: os botões ficam onde estavam */
  if(document.body.classList.contains("pesquisa"))return;
  const raiz=document.documentElement.style, alto=e=>e.hidden||!e.offsetHeight?innerHeight:e.getBoundingClientRect().top;
  raiz.setProperty("--manobra",$("manobra").getBoundingClientRect().bottom+"px");
  raiz.setProperty("--baixo",innerHeight-Math.min(alto($("painel")),alto($("viagem")),alto($("topo")))+"px");
}
for(const n of ["manobra","topo"])new ResizeObserver(arrumar).observe($(n));new ResizeObserver(arrumar).observe($("painel"));new ResizeObserver(arrumar).observe($("viagem"));
addEventListener("resize",arrumar);

function porCentrar(v){centrar=v;$("eu").setAttribute("aria-pressed",v);if(v)camara()}
/* A vista é sempre a mesma: inclinada, atrás do carro e virada para onde ele vai */
const INCLINA=()=>LEVE()?42:60, PERTO=17;
let perto0=PERTO; // sem destino, respeita-se a distância que escolheste com os dedos
mapa?.on("zoomend",e=>{if(e.originalEvent)perto0=Math.max(16.3,Math.min(mapa.getZoom(),18.5))});
/* O carro anda sozinho entre as posições do GPS, que só chegam uma vez por segundo: com a velocidade, a aceleração e a rotação
   que leva e, em viagem, por cima da linha do percurso, para fazer as curvas pela estrada. Quando chega a posição seguinte,
   a diferença desfaz-se aos poucos, em vez de dar um salto. O mapa vai preso ao carro, no mesmo quadro. */
let mostra=null, mov=null, aAndar=false, quadroT=0, camera=null;
const viradoAgora=()=>mostra?mostra.r:virado, volta=(a,b)=>((b-a+540)%360+360)%360-180, G=Math.PI/180;
const mais=(p,m,r)=>[p[0]+m*Math.sin(r*G)/(111320*Math.cos(p[1]*G)),p[1]+m*Math.cos(r*G)/111320];
const segue=()=>centrar&&!!eu&&(!!viagem||!destino);
/* a direção vê-se de um pouco atrás até um pouco à frente: nas curvas, o carro vira aos poucos */
function noPercurso(r,em){
  const fim=r.cum.at(-1), a=sitioEm(r,Math.max(0,em-5)), b=sitioEm(r,Math.min(fim,em+9));
  return {p:sitioEm(r,em).p,r:dist(a.p,b.p)>1?rumo(a.p,b.p):sitioEm(r,em).rumo};
}
function previsto(t){
  const s=Math.max(0,Math.min(2.6,(t-mov.t0)/1000)), pára=mov.a<0?-mov.v/mov.a:1e9, u=Math.min(s,pára), d=mov.v*u+.5*mov.a*u*u;
  if(mov.rota)return {em:Math.min(mov.rota.cum.at(-1),mov.em+d)};
  return {p:mais(mov.p,d,mov.r+mov.w*u/2),r:mov.r+mov.w*u};
}
/* onde está o carro neste instante */
function passoCarro(t){
  if(t-quadroT<2)return;
  const dt=Math.min(.25,(t-quadroT)/1000), q=previsto(t), k=Math.exp(-(t-mov.t0)/420);let p,r;quadroT=t;
  if(mov.rota){
    let em=q.em+mov.falta*k;if(em<mov.ult&&mov.ult-em<12)em=mov.ult;
    mov.ult=em;const z=noPercurso(mov.rota,em);p=z.p;r=mov.v>.5?z.r:mostra.r;
  }else{p=q.p;r=q.r}
  p=[p[0]+mov.erro[0]*k,p[1]+mov.erro[1]*k];
  mostra={p,r:(mostra.r+volta(mostra.r,r)*(1-Math.exp(-dt/.18))+360)%360};
  mov.vivo=t-mov.t0<2600&&(mov.v>.3||t-mov.t0<1800||Math.abs(volta(mostra.r,r))>.5);
}
function quadroCarro(t){
  if(!mov||!mov.vivo){aAndar=false;return}
  /* enquanto o mapa segue o carro, é o próprio mapa que pede cada passo, para irem no mesmo quadro */
  if(!(segue()&&mapa.isEasing())){passoCarro(performance.now());pontoEu.setLngLat(mostra.p);pintarEu()}
  requestAnimationFrame(quadroCarro);
}
function moverCarro(atraso){
  const t=performance.now(), v=eu.vel>1?eu.vel:0, antes=mov, dt=antes?(t-antes.chegou)/1000:0, novo={chegou:t,t0:t-atraso*1000,v,a:0,w:0,falta:0,erro:[0,0],vivo:true,r:virado};
  if(antes&&dt>.25&&dt<3.5&&v){
    novo.a=Math.max(-5,Math.min(3.5,(v-antes.v)/dt))*.8;
    if(v>2&&antes.v>1)novo.w=Math.max(-45,Math.min(45,volta(antes.r,virado)/dt))*.6;
  }
  if(viagem?.ponto&&viagem.em!=null&&rota.cum){novo.rota=rota;novo.em=viagem.em}
  else novo.p=!v&&mostra&&dist(mostra.p,eu.p)<4?mostra.p:eu.p; // parado, o GPS treme: o carro não
  mov=novo;
  const q=previsto(t), z=novo.rota?noPercurso(novo.rota,q.em):q;
  if(!mostra||document.hidden||dist(mostra.p,z.p)>150){mostra={p:z.p,r:z.r};novo.ult=q.em;quadroT=t}
  else if(novo.rota&&antes?.rota===rota){novo.falta=antes.ult-q.em;novo.ult=antes.ult}
  else{novo.erro=[mostra.p[0]-z.p[0],mostra.p[1]-z.p[1]];novo.ult=q.em??0}
  if(!aAndar){aAndar=true;quadroT=t;requestAnimationFrame(quadroCarro)}
}
/* em cada quadro da animação do mapa: o centro é o carro, e o mapa roda atrás dele com um pouco de folga */
if(mapa)mapa.transformCameraUpdate=()=>{
  if(!camera||!mostra||!mov||!segue()||!mapa.isEasing())return {};
  const t=performance.now(), dt=Math.min(.25,(t-camera.t)/1000);camera.t=t;passoCarro(t);
  const k=Math.max(0,1-(t-camera.t0)/700), f=k*k*(3-2*k);
  camera.r+=volta(camera.r,mostra.r)*(1-Math.exp(-dt/.45));
  const c=[mostra.p[0]+camera.fora[0]*f,mostra.p[1]+camera.fora[1]*f];
  return c.every(isFinite)&&isFinite(camera.r)?{center:new maplibregl.LngLat(...c),bearing:camera.r}:{};
};
mapa?.on("move",()=>{if(camera&&mostra&&segue()&&mapa.isEasing()){pontoEu.setLngLat(mostra.p);pintarEu();agulha()}});
/* parado, o GPS treme um metro ou dois: não vale a pena redesenhar o mapa por isso */
function irPara(o){
  const c=mapa.getCenter().toArray(), p=mostra?.p||eu.p;
  if(!mapa.isMoving()&&!mov?.v){
    const q=mapa.getPadding();
    if(dist(c,p)<.5&&Math.abs(volta(mapa.getBearing(),viradoAgora()))<2&&Math.abs(mapa.getZoom()-o.zoom)<.02&&Math.abs(mapa.getPitch()-o.pitch)<.5&&["top","bottom","left","right"].every(k=>Math.abs((q[k]||0)-o.padding[k])<2))return;
  }
  const t=performance.now();
  /* a voltar ao carro (ou no começo), o mapa vai até ele em vez de saltar */
  if(!camera||t-camera.t>400||!mapa.isEasing())camera={t,t0:t,r:mapa.getBearing(),fora:[c[0]-p[0],c[1]-p[1]]};
  mapa.easeTo({...o,center:p,bearing:viradoAgora(),duration:3000,easing:x=>Math.min(1,x*3000/700)});
}
function camara(){
  if(!mapa||!eu||!centrar)return;
  if(viagem){
    const m=margens(), h=mapa.getContainer().clientHeight;
    irPara({zoom:PERTO,pitch:INCLINA(),padding:{...m,top:Math.max(m.top,h*.35)}});
  }else{
    /* sem destino: o carro em baixo e o mapa virado para onde vais */
    const h=mapa.getContainer().clientHeight, baixo=document.body.classList.contains("pesquisa")||mini?0:$("topo").offsetHeight;
    irPara({zoom:perto0,pitch:INCLINA(),
      padding:largo.matches?{top:h*.35,bottom:0,left:mini?0:$("topo").offsetWidth,right:0}:{top:(h-baixo)*.42,bottom:baixo,left:0,right:0}});
  }
}
/* abertura: sai mal o mapa esteja desenhado, ao tocar, ou ao fim de 3,5 segundos para não te prender */
{
  const ab=$("abertura"), t0=performance.now();let r;
  const sai=()=>{clearInterval(r);if(!ab||ab.classList.contains("sai"))return;ab.classList.add("sai");setTimeout(()=>ab.remove(),500)};
  if(ab){
    ab.onclick=sai;
    if(!mapa)sai();
    r=setInterval(()=>{let feito=false;try{feito=mapa.getStyle().layers.length>1&&mapa.isStyleLoaded()&&mapa.areTilesLoaded()}catch{}if(feito||performance.now()-t0>3500)sai()},150);
  }
}
/* bússola: vive no velocímetro e aponta sempre o norte. O botão de cima só aparece a quem desligou a velocidade */
const agulha=()=>{const t=`rotate(${Math.round(-mapa.getBearing()*2)/2||0}deg)`;if($("agulha").style.transform===t)return;$("agulha").style.transform=t;$("bussola").firstElementChild.style.transform=t};
if(mapa){mapa.on("rotate",agulha);agulha()}
$("bussola").onclick=()=>$("eu").click();
/* ---------- fundo do mapa: desenho ou satélite ---------- */
function pintarVista(){
  for(const b of document.querySelectorAll("[data-mapa]"))b.setAttribute("aria-pressed",b.dataset.mapa===def.mapa);
  const q=satQual();$("nvista").textContent=!eSat()?"":q.pt?"São fotografias aéreas de 2025. Gastam mais dados móveis do que o mapa.":q.tt?"Gasta mais dados móveis do que o mapa.":"Aqui o satélite precisa da chave do TomTom (Trânsito, aqui em baixo). Sem ela, só há em Portugal continental.";
}
$("dmapas").addEventListener("click",e=>{
  const b=e.target.closest("[data-mapa]");if(!b)return;
  if(def.mapa!==b.dataset.mapa){def.mapa=b.dataset.mapa;guardar("definicoes",def);estilo()}
  pintarVista();
});
$("eu").onclick=()=>{if(!eu){ligarGps();aviso("À procura da tua localização…")}porCentrar(true)};
porCentrar(true);

/* ---------- localização ---------- */
let gps=null;
function ligarGps(){
  if(!navigator.geolocation)return aviso("Este browser não dá acesso à localização.",0);
  if(gps!=null)navigator.geolocation.clearWatch(gps);
  gps=navigator.geolocation.watchPosition(posicao,e=>{
    if(e.code===1){eu=null;aviso("Sem acesso à localização. Autoriza-a nas Definições do telemóvel para veres o percurso.",9000);if(destino&&!rota)resumo("Sem a tua localização não dá para calcular o percurso. Autoriza-a, ou abre noutra app.",true,true)}
    else if(!eu)aviso("Ainda sem sinal de GPS.");
  },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
}
/* ---------- túneis: sem GPS, ou com posições erradas ----------
   O carro continua pelo percurso (ou pela estrada) à velocidade que levava. As posições vindas das antenas, repetidas ou impossíveis não contam. */
let boa=null, sem=null, saiuTunel=0;   // última posição de confiança; estado sem sinal
function tunelAqui(p,r){
  if(!mapa?.getLayer("rota")||mapa.getZoom()<13)return false;
  const s=mapa.project(p), h=mapa.getContainer();if(s.x<0||s.y<0||s.x>h.clientWidth||s.y>h.clientHeight)return false;
  return !!viaAqui(viasEm(s,60).filter(v=>v.tunel),p,r);
}
/* quanto tempo se pode andar sem sinal: nos túneis até 4 minutos, fora deles só meio. O tempo parado não conta, até 20 minutos */
const prazo=()=>(sem?.tunel?24e4:3e4)+Math.min(12e5,sem?.quieto||0);
function suspeita(c,t){
  if(!boa||boa.v<4)return false;
  const p=[c.longitude,c.latitude], idade=(t-boa.t)/1000;if(t-boa.t>prazo())return false;
  if(dist(p,boa.p)<.5)return true;                                  // a mesma posição, repetida
  if(c.accuracy>Math.max(50,boa.prec*2.5))return true;              // veio das antenas, não do GPS
  const longe=viagem&&rota&&viagem.em!=null?colar(rota,p,viagem.em).fora>Math.max(45,c.accuracy*1.5):dist(p,sem?.p||boa.p)>(boa.v+12)*Math.max(1,sem?2+idade*.4:idade)+c.accuracy+30;
  const parou=boa.v>8&&c.speed!=null&&c.speed<=2, noTunel=()=>sem?.tunel||tunelAqui(mais(boa.p,30,boa.r),boa.r);
  /* fora dos túneis, uma posição possível conta logo: podes ter virado noutra rua */
  const mau=sem?.tunel?longe||c.speed!=null&&c.speed<=2&&c.accuracy>20:longe&&dist(p,boa.p)>(boa.v+20)*idade+c.accuracy+40||parou&&noTunel();
  /* três seguidas de acordo umas com as outras: afinal é verdade. Num túnel são precisas muitas mais, e a mexer-se */
  const tunel=noTunel();
  if(!mau){boa.maus=0;return false}
  const a=boa.ult;boa.maus=a&&dist(a.p,p)<(boa.v+15)*Math.max(1,(t-a.t)/1000)+20?(boa.maus||0)+1:1;boa.ult={p,t};
  return tunel?boa.maus<(c.speed>2?5:20)||c.accuracy>25:boa.maus<3||c.accuracy>40;
}
function semSinal(){
  if(!eu||!boa||boa.v<4||document.hidden)return;
  const t=Date.now(), idade=t-boa.t;if(idade<2400||sem&&t-sem.t<950)return;
  if(!sem)sem={t:boa.t,p:boa.p,r:boa.r,v:boa.v,quieto:0,tunel:false};
  if(tunelAqui(sem.p,sem.r))sem.tunel=true;
  if(idade>prazo()){if(!sem.fim){sem.fim=true;eu={...eu,vel:0,rumo:null};velocidade()}return}
  const dt=Math.min(3,(t-sem.t)/1000);
  /* o sensor sentiu que o carro parou: fica quieto; ao arrancar, ganha velocidade aos poucos */
  if(parado()){sem.quieto+=t-sem.t;sem.t=t;sem.v=0;aplicar({longitude:sem.p[0],latitude:sem.p[1],accuracy:12,speed:0,heading:null},0,true,true);return}
  sem.v=Math.min(boa.v,sem.v+dt*1.8);
  const d=sem.v*dt;sem.t=t;
  if(viagem&&rota?.cum&&viagem.em!=null&&!viagem.fora&&!viagem.contra){const em=Math.min(rota.cum.at(-1)-40,viagem.em+d);if(em<=viagem.em)return;const q=sitioEm(rota,em);sem.p=q.p;sem.r=q.rumo}
  else{
    sem.p=mais(sem.p,d,sem.r);
    const s=mapa?.getLayer("rota")&&mapa.project(sem.p), l=s?viasEm(s,60):[], v=viaAqui(sem.tunel?l.filter(x=>x.tunel):l,sem.p,sem.r);
    if(v){const cum=[0];for(let i=1;i<v.pts.length;i++)cum.push(cum[i-1]+dist(v.pts[i-1],v.pts[i]));const q=colar({pts:v.pts,cum},sem.p);if(q.fora<25){sem.p=q.ponto;sem.r=Math.abs(volta(sem.r,q.rumo))>90?(q.rumo+180)%360:q.rumo}}
  }
  aplicar({longitude:sem.p[0],latitude:sem.p[1],accuracy:12,speed:sem.v,heading:sem.r},0,idade>3800,true);
}
setInterval(semSinal,250);
let antes=null;
function posicao({coords:c0,timestamp:quando}){
  if(suspeita(c0,Date.now()))return semSinal();
  if(sem){if(sem.tunel&&Date.now()-boa.t>4500)saiuTunel=Date.now();sem=null}
  /* há rádios que não dizem a velocidade nem a direção: tiram-se das duas últimas posições */
  let c=c0;const aqui=[c.longitude,c.latitude], t=quando||Date.now(), dt=antes?(t-antes.t)/1000:0;
  if(c.speed==null&&dt>.4&&dt<15){
    const d=dist(antes.p,aqui), v=d>Math.max(3,c.accuracy/4)?d/dt:0;
    c={longitude:c.longitude,latitude:c.latitude,accuracy:c.accuracy,speed:v<70?v:0,heading:v>1?rumo(antes.p,aqui):null};
  }
  if(!antes||dt>.4)antes={p:aqui,t};
  /* quanto tempo a posição demorou a chegar, se o relógio do aparelho o souber dizer */
  const velha=quando?(Date.now()-quando)/1000:0;
  aplicar(c,velha>0&&velha<1.5?velha:.1);
  aprender(eu.vel);
  boa={p:eu.p,t:Date.now(),v:eu.vel,r:eu.rumo??virado,prec:eu.prec};
}
function aplicar(c,velha,cego=false,suposto=false){
  const primeira=!eu, anda=c.speed>1&&c.heading!=null&&!isNaN(c.heading);
  eu={p:[c.longitude,c.latitude],prec:c.accuracy,rumo:anda?c.heading:null,vel:c.speed||0,cego,suposto};
  if(mapa){
    if(anda)virado=c.heading;
    if(primeira||!mostra)pontoEu.setLngLat(eu.p).addTo(mapa);
  }
  if(primeira){guardar("onde",eu.p);if(destino&&!rota)calcular()}
  if(viagem)avancar();
  if(mapa)moverCarro(velha);
  velocidade();avisarMeus();avisarPortagem();lembrar();verSat();if(def.radares)radares.renovar(eu.p).then(n=>{if(n){radaresNoMapa();contarRadares()}});
  if(!destino||viagem)camara();
}
ligarGps();

/* ---------- velocidade e limite ---------- */
let passou=false;
const max0=(a,b)=>{const m=a&&b?Math.min(a,b):a||b;return m?m/.75:0};
/* há casas à volta? (para saber se vale o limite das localidades) */
let casas=null, aContar=false;
function haCasas(){
  const p=eu.p;
  if(!aContar&&(!casas||dist(casas.p,p)>60)){
    aContar=true;
    portasPerto(p,120).then(l=>{let n=l.length;if(n<8&&mapa?.getLayer("rota")&&!emPortugal(p)){const s=mapa.project(p);n=new Set(mapa.queryRenderedFeatures([[s.x-120,s.y-120],[s.x+120,s.y+120]]).filter(f=>f.sourceLayer==="building").map(f=>f.id??JSON.stringify(f.geometry.coordinates[0]?.[0]))).size}casas={p,sim:n>=8}}).catch(()=>{casas={p,sim:casas?.sim??true}}).finally(()=>{aContar=false});
  }
  return casas?.sim??true;
}
/* a estrada do mapa por baixo do carro */
let via=null;
const viasEm=(s,d)=>mapa.queryRenderedFeatures([[s.x-d,s.y-d],[s.x+d,s.y+d]]).filter(f=>f.sourceLayer==="transportation"&&!/path|rail|transit|ferry|pier|track/.test(f.properties.class)).flatMap(f=>(f.geometry.type==="LineString"?[f.geometry.coordinates]:f.geometry.type==="MultiLineString"?f.geometry.coordinates:[]).map(pts=>({pts,classe:f.properties.class,sub:f.properties.subclass,ramo:+f.properties.ramp===1,tunel:f.properties.brunnel==="tunnel"})));
function viaDoMapa(){
  if(!mapa?.getLayer("rota"))return null;
  if(via&&Date.now()-via.t<(LEVE()?2500:900)&&Math.abs(volta(via.r??0,eu.rumo??0))<25)return via.v;
  const s=mapa.project(eu.p), h=mapa.getContainer();
  if(s.x<0||s.y<0||s.x>h.clientWidth||s.y>h.clientHeight||mapa.getZoom()<14)return null;
  const v=viasEm(s,40);
  via={t:Date.now(),r:eu.rumo,v:viaAqui(v,eu.p,eu.rumo)||viaAqui(v,eu.p,null)};return via.v;
}
const limiteDaLei=v=>emPortugal(eu.p)||emEspanha(eu.p)?limiteGeral(v,haCasas(),!emPortugal(eu.p)):null;
/* no máximo 400 perguntas por dia ao TomTom, para não gastar as que são dadas de graça */
const contaLimites=()=>{const d=new Date().toDateString(), c=ler("limitesHoje",null), n=c?.d===d?c.n:0;if(n>=400)return false;guardar("limitesHoje",{d,n:n+1});return true};
let ultimoLim=null;
function velocidade(){
  $("bussola").hidden=!!def.vel;$("vel").hidden=!def.vel||!eu||(!!destino&&!viagem);
  if(!eu)return;
  const kmh=Math.round(eu.vel*3.6), carro=!viagem||modo==="car", naRota=viagem&&!viagem.fora&&viagem.em!=null&&rota.limites;
  let lim=null, estima=false;
  if(def.limites&&carro){
    lim=naRota&&rota.limites.find(l=>viagem.em>=l.de&&viagem.em<l.ate)?.kmh||null;
    const aqui=!lim&&eu.prec<100?viaDoMapa():null;
    if(!lim&&eu.prec<60){
      const g=limiteGuardado(eu.p,eu.rumo,aqui);
      lim=(g===undefined?limiteOSM(eu.p,eu.rumo,eu.vel):g)||limiteTT(TT,chave,eu.p,eu.rumo,eu.vel,contaLimites);
    }
    /* num cruzamento ou num túnel pode falhar uns segundos: fica o último */
    if(lim)ultimoLim={v:lim,t:Date.now()};
    else if(ultimoLim&&Date.now()-ultimoLim.t<4000)lim=ultimoLim.v;
    else{const q=limiteDaLei(aqui);if(q){lim=q;estima=true}}
  }
  /* vermelho sempre que se passa o limite que está à vista, mesmo o estimado; a voz só fala do que é certo */
  const teu=+def.limite||0, demais=!eu.cego&&(!!(lim&&kmh>lim+ +def.margem)||!!(teu&&kmh>teu));
  $("vel").classList.toggle("semgps",!!eu.cego);$("unid").textContent=eu.cego?"sem GPS":"km/h";
  $("kmh").textContent=kmh;$("vel").classList.toggle("tres",kmh>99);$("vel").classList.toggle("demais",demais);
  /* o arco: com limite, três quartos são o limite; sem limite, vai até 160 */
  $("cheio").style.strokeDashoffset=100-100*Math.min(1,kmh/(max0(lim,teu)||160));$("cheio").style.opacity=kmh?1:0;
  $("vel").classList.toggle("comlimite",!!lim);$("limite").hidden=!lim;$("limite").textContent=lim||"";$("limite").classList.toggle("estima",estima);$("limite").setAttribute("aria-label",lim?`Limite ${estima?"provável ":""}${lim}`:"");
  /* a voz avisa uma vez; só volta a avisar depois de abrandar */
  const certo=estima?null:lim, max=certo&&teu?Math.min(certo,teu):certo||teu;
  const falar=!eu.cego&&!!(certo&&kmh>certo+ +def.margem)||!eu.cego&&!!(teu&&kmh>teu);
  if(falar&&!passou){passou=true;alertar("avisovel",`Atenção, o limite é ${max}`,["atencao",...limite(max)])}
  else if(max?kmh<=max-2:!demais)passou=false;
}

/* ---------- pesquisa ---------- */
let tQ, cQ;
function linha(d){
  const b=el("button",null,"res"), s=el("span");s.append(el("b",d.nome));
  if(d.tipo!=null&&(d.tipo===""||LOCAIS[d.tipo])){const i=el("em");i.innerHTML=iconeLocal(d.tipo,34);b.append(i)}
  const nota=[d.tipo&&d.tipo!=="z"?LOCAIS[d.tipo]?.[0]:"",d.morada].filter(Boolean).join(" · ");if(nota)s.append(el("small",nota));
  b.append(s);if(eu)b.append(el("i",metros(dist(eu.p,d.p))));
  b.onclick=()=>abrirLocal(d);return b;
}
function mostrar(titulo,itens,nota){
  const l=$("lista");l.replaceChildren();
  if(titulo)l.append(el("h2",titulo));
  l.append(...itens.map(linha));if(nota)l.append(el("p",nota,"nota"));
  l.hidden=!l.children.length;l.scrollTop=0;
}
const recentes=()=>{const r=ler("recentes",[]);mostrar(r.length?"Recentes":"",r)};
function local(f){
  const p=f.properties.geocoding||f.properties, rua=[p.street,p.housenumber].filter(Boolean).join(" "), nome=p.name||rua||p.city||"Local";
  return {nome,morada:[...new Set([p.name&&rua,p.postcode,p.district,p.city,p.county,p.country==="Portugal"?"":p.country])].filter(x=>x&&x!==nome).slice(0,3).join(", "),p:f.geometry.coordinates};
}
/* Números de porta: o OpenStreetMap tem poucos fora das cidades; com a chave, pergunta-se ao TomTom */
function moradaTT(a,p){
  const nome=[a.streetName||a.street,a.streetNumber].filter(Boolean).join(" ");
  return nome&&{nome,morada:[...new Set([a.extendedPostalCode||a.postalCode,a.municipalitySubdivision,a.municipality,a.countryCode==="PT"?"":a.country])].filter(Boolean).slice(0,3).join(", "),p};
}
async function noTomTom(q,c0,signal,onde){
  const u=new URL(`${TT}search/2/search/${encodeURIComponent(q)}.json`);
  for(const [k,v] of Object.entries({key:chave,language:"pt-PT",limit:6,lat:c0[1].toFixed(2),lon:c0[0].toFixed(2)}))u.searchParams.set(k,v);
  if(onde.length)u.searchParams.set("countrySet",onde.join());
  const r=await fetch(u,{signal:AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(6000)]):signal});if(!r.ok)return [];
  return (await r.json()).results.map(x=>{
    const a=x.address||{}, p=[x.position.lon,x.position.lat], m=moradaTT(a,p);
    if(x.type==="POI"&&x.poi?.name)return {nome:x.poi.name,morada:m?[m.nome,m.morada].filter(Boolean).join(", "):a.municipality||"",p,tipo:"z"};
    return a.streetNumber?m:null;
  }).filter(Boolean);
}
/* Morada de um sítio em que se carregou no mapa */
async function moradaDe(p){
  const minha=minhas.filter(m=>!m.oculto&&dist(m.p,p)<12).sort((a,b)=>dist(a.p,p)-dist(b.p,p))[0];
  try{const m=await portaEm(p);if(minha&&(!m||corrigida(m.p)||dist(minha.p,p)<=dist(m.p,p)))return minha;if(m){const c=corrigida(m.p);return c?.oculto?{nome:c.nome,morada:c.morada,p}:c||{...m,p,porta:m.p}}}catch(e){if(minha)return minha}
  if(chave)try{
    const r=await fetch(`${TT}search/2/reverseGeocode/${p[1].toFixed(6)},${p[0].toFixed(6)}.json?language=pt-PT&radius=100&key=${encodeURIComponent(chave)}`);
    const m=r.ok&&moradaTT((await r.json()).addresses?.[0]?.address||{},p);if(m)return m;
  }catch(e){}
  try{
    const r=await fetch(`https://photon.komoot.io/reverse?lon=${p[0].toFixed(6)}&lat=${p[1].toFixed(6)}&radius=0.1&limit=1&lang=default`);
    const f=r.ok&&(await r.json()).features[0];return f?{...local(f),p}:null;
  }catch(e){return null}
}
/* Rua encontrada mas sem a porta: procura-a nas moradas do INE */
async function portasINE(q,ruas,u,signal){
  const e=numeroEscrito(q);if(!e)return [];
  try{
    const l=await Promise.all(ruas.slice(0,4).map(f=>{const p=f.properties.geocoding||f.properties;return porta(p.street||p.name||"",e.n,f.geometry.coordinates)}));
    return l.filter(d=>d&&!corrigida(d.p)).reduce((a,d)=>juntar(a,[d]),[]);
  }catch(x){return []}
}
/* junta as listas sem repetir a mesma porta */
const juntar=(a,b)=>[...a,...b.filter(d=>!a.some(n=>n.nome===d.nome&&n.morada.slice(0,5)===d.morada.slice(0,5)||dist(n.p,d.p)<15))];
const igual=(a,b)=>simples(a.nome)===simples(b.nome)&&dist(a.p,b.p)<250;
const unir=(...ls)=>{const o=[];for(const d of ls.flat())if(d&&!o.some(x=>igual(x,d)||x.nome===d.nome&&x.morada===d.morada||!x.tipo&&!d.tipo&&/\d/.test(x.nome)&&dist(x.p,d.p)<15))o.push(d);return o};
/* Junta quatro fontes, e mostra cada uma mal chega: o que guardaste, a nossa lista (locais e ruas de Portugal), o OpenStreetMap e, com chave, o TomTom */
const PAISES={PT:"Portugal",ES:"Espanha",FR:"França",DE:"Alemanha",CH:"Suíça",LU:"Luxemburgo",BE:"Bélgica",NL:"Países Baixos",GB:"Reino Unido",IT:"Itália"};
/* [] é todo o mundo. Fora de Portugal, "só Portugal" não faria sentido. */
const ondeProcurar=()=>eu&&!emPortugal(eu.p)&&!(def.paises.includes("ES")&&emEspanha(eu.p))&&["PT","PT,ES"].includes(def.paises.join())?[]:def.paises;
async function sitioColado(s){
  if(!s.p)return mostrar("",[],"Este link não traz o sítio. No Waze, abre o local, toca em Partilhar e copia o link. Também podes colar as coordenadas.");
  cQ?.abort();const c=cQ=new AbortController(), d={nome:s.nome||"Sítio que colaste",morada:"",p:s.p};mostrar("",[d]);
  const m=await moradaDe(s.p);if(c!==cQ||c.signal.aborted||!m)return;
  mostrar("",[s.nome?{...d,morada:[m.nome,m.morada].filter(Boolean).join(", ")}:{...m,p:s.p}]);
}
async function pesquisar(q,onde=ondeProcurar()){
  const colado=sitioDoTexto(q);if(colado)return sitioColado(colado);
  cQ?.abort();const c=cQ=new AbortController(), vivo=()=>c===cQ&&!c.signal.aborted, aqui=(onde.length?onde:["PT","ES"]).filter(k=>k==="PT"||k==="ES"), nosso=aqui.length>0;
  const c0=eu?.p||ultimo||LISBOA, e=numeroEscrito(q), f={meus:minhasDe(q),portas:[],nossos:[],terras:[],osm:[],tt:[]};let falta=3, rede=false;
  const pintar=()=>{
    if(!vivo())return;
    const l=unir(f.meus,f.portas,f.terras,f.nossos,f.tt,f.osm).slice(0,14);
    if(l.length)mostrar(f.nossos.aviso&&!f.meus.length&&!f.portas.length&&!f.tt.length&&!f.osm.length?f.nossos.aviso:"",l);
    else if(!falta)mostrar("",[],!navigator.onLine||!rede?navigator.onLine?"A pesquisa não respondeu. Tenta daqui a pouco.":"Sem rede para pesquisar.":"Nada encontrado.");
    if(!l.length&&!falta&&rede&&onde.length){const b=el("button","Procurar em todos os países","todos");b.onclick=()=>pesquisar(q,[]);$("lista").append(b)}
    if(!l.length&&!falta&&navigator.onLine){const a=abreApp("Waze",noWaze(q,SO));a.className="todos";a.textContent="Procurar no Waze";$("lista").append(a,el("p","No Waze, abre o local, toca em Partilhar e copia o link. Volta aqui e cola-o na pesquisa: o Norteo leva-te lá.","nota"))}
    else if($("lista").hidden)mostrar("",[],"À procura…");
  };
  const fim=p=>p.then(()=>{rede=true},()=>{}).then(()=>{falta--;pintar()});
  await Promise.all([
    fim((async()=>{
      if(!nosso)return;f.nossos=await procurar(e?e.resto:q,c0,12,aqui);pintar();
      if(e){
        const ruas=f.nossos.filter(d=>!d.tipo).slice(0,4), l=await Promise.all(ruas.map(r=>porta(r.nome,e.n,r.p,2500)));
        f.portas=unir(l.filter(d=>d&&!corrigida(d.p)));if(f.portas.length)f.nossos=f.nossos.filter(d=>!d.tipo).slice(0,4);
        else if(!ruas.length)f.nossos=unir(await procurar(q,c0,12,aqui),f.nossos);
      }
    })()),
    fim((async()=>{const l=(await deFora(q,c0,c.signal,onde)).filter(d=>(!onde.length||!d.pais||onde.includes(d.pais))&&(d.terra||condiz(e?e.resto:q,d.nome+" "+d.morada))&&!f.nossos.some(n=>n.tipo==="y"&&d.terra&&n.nome===d.nome&&dist(n.p,d.p)<15000));f.terras=l.filter(d=>d.terra&&(simples(d.nome).startsWith(simples(q).slice(0,40))||condiz(q,d.nome)));f.osm=l.filter(d=>!f.terras.includes(d));if(e&&!f.portas.length)f.portas=await portasINE(q,l.filter(d=>d.rua).map(d=>d.f),null,c.signal)})()),
    fim(chave?noTomTom(q,c0,c.signal,onde).then(l=>{f.tt=l}):Promise.resolve())
  ]);
}
/* OpenStreetMap: Photon e, se falhar, Nominatim. Vai só a zona (cerca de 1 km), não a posição exata. */
async function deFora(q,c0,signal,onde){
  const pede=async(outra,onde)=>{
    const u=new URL(outra?MORADAS:MORADAS2);u.searchParams.set("q",q);u.searchParams.set("limit",onde.length>1?"20":"8");
    if(outra){u.searchParams.set("lang","default");u.searchParams.set("lon",c0[0].toFixed(2));u.searchParams.set("lat",c0[1].toFixed(2));if(onde.length===1)u.searchParams.set("countrycode",onde[0])}
    else{u.searchParams.set("format","geocodejson");u.searchParams.set("addressdetails","1");u.searchParams.set("accept-language","pt");u.searchParams.set("viewbox",[c0[0]-.5,c0[1]+.5,c0[0]+.5,c0[1]-.5].map(x=>x.toFixed(2)).join());if(onde.length)u.searchParams.set("countrycodes",onde.join().toLowerCase())}
    const r=await fetch(u,{signal});if(!r.ok)throw new Error(r.status);
    return (await r.json()).features.map(f=>{const p=f.properties.geocoding||f.properties;return {...local(f),f,pais:(p.countrycode||p.country_code||"").toUpperCase(),terra:p.osm_key==="place"||p.osm_value==="administrative",rua:!!p.street||p.osm_key==="highway"}});
  };
  /* vários países: pergunta por cada um, senão o que está mais perto tapa os outros */
  try{
    if(onde.length<2||onde.length>4)return await pede(true,onde);
    const l=(await Promise.allSettled(onde.map(k=>pede(true,[k])))).filter(r=>r.status==="fulfilled").map(r=>r.value);if(!l.length)throw new Error("fotão");
    const o=[];for(let i=0;l.some(x=>x[i]);i++)for(const x of l)if(x[i])o.push(x[i]);return o;
  }catch(e){if(signal.aborted||!navigator.onLine)throw e;await new Promise(r=>setTimeout(r,1200));if(signal.aborted)throw e;return pede(false,onde)}
}
$("q").oninput=()=>{
  const q=$("q").value.trim();$("limpar").hidden=!$("q").value;clearTimeout(tQ);
  if(q.length<3){cQ?.abort();recentes();return}
  tQ=setTimeout(()=>pesquisar(q),350);
};
$("q").onfocus=()=>{aPesquisar(true);if($("q").value.trim().length<3)recentes();else $("q").oninput()};
$("q").onkeydown=e=>{
  if(e.key==="Enter"){clearTimeout(tQ);const q=$("q").value.trim();if(q)pesquisar(q);$("q").blur()}
  if(e.key==="Escape"){limpar();$("q").blur()}
};
/* Encolher e abrir a pesquisa: fica como a deixaste neste aparelho */
function encolher(v){if(v===mini)return;mini=v;guardar("mini",v);document.body.classList.toggle("mini",v);arrumar();camara();pintarFilas()}
{let y=null;const g=$("pega");g.onclick=()=>encolher(true);
g.onpointerdown=e=>{y=e.clientY;g.setPointerCapture?.(e.pointerId)};g.onpointermove=e=>{if(y!==null&&e.clientY-y>14){y=null;encolher(true)}};g.onpointerup=g.onpointercancel=()=>{y=null}}
$("abrirp").onclick=()=>encolher(false);
const aPesquisar=v=>{document.body.classList.toggle("pesquisa",v);arrumar()};
function limpar(){aPesquisar(false);clearTimeout(tQ);cQ?.abort();$("q").value="";$("limpar").hidden=true;$("lista").hidden=true}
$("limpar").onclick=()=>{limpar();$("q").focus()};
$("cancelar").onclick=()=>{limpar();$("q").blur()};
$("mapa").addEventListener("pointerdown",()=>{$("lista").hidden=true;aPesquisar(false);$("q").blur()});

/* ---------- Casa e Trabalho ---------- */
const FAV={casa:"Casa",trabalho:"Trabalho"};
$("atalhos").onclick=e=>{
  const b=e.target.closest("button"), k=b?.dataset.a;if(b?.dataset.p)return perto(b);if(!k)return;
  if(k==="favoritos"){pintarFavoritos();return $("dfavoritos").showModal()}
  const d=ler(k,null);if(d)return abrir({...d,nome:FAV[k]},false);
  definirFav=k;$("fvtit").textContent=`Onde fica: ${FAV[k]}?`;$("dfav").showModal();
};
let definirFav=null, aEscolher=null;
$("fvaqui").onclick=()=>{$("dfav").close();guardarAqui(definirFav)};
$("fvprocura").onclick=()=>{aEscolher=definirFav;$("dfav").close();aviso(`Pesquisa a morada e toca em “Guardar como ${FAV[definirFav]}”.`);$("q").focus()};
/* ---------- favoritos: os locais que quiseres, com o nome que lhes deres ---------- */
let favoritos=ler("favoritos",[]), porNome=null;
setTimeout(marcarMeus);
const favEm=p=>favoritos.find(f=>dist(f.p,p)<15);
function pintarFavoritos(){
  $("lfav").replaceChildren(...favoritos.map(f=>{
    const l=el("div",null,"fila"), b=linha(f), n=el("button","Mudar"), x=el("button","Apagar");
    b.onclick=()=>{$("dfavoritos").close();abrir(f,false)};
    n.setAttribute("aria-label",`Mudar o nome de ${f.nome}`);n.onclick=()=>darNome(f);
    x.className="apagar";x.setAttribute("aria-label",`Apagar ${f.nome}`);x.onclick=()=>{if(confirm(`Apagar ${f.nome} dos favoritos?`)){favoritos=favoritos.filter(y=>y!==f);guardarFavoritos()}};
    l.append(b,n,x);return l;
  }));
  $("semfav").hidden=!!favoritos.length;
}
function guardarFavoritos(){guardar("favoritos",favoritos);pintarFavoritos();pintarEstrela()}
function pintarEstrela(){const f=destino&&favEm(destino.p);$("favoritar").textContent=f?"★ Favorito":"☆ Favorito";$("favoritar").setAttribute("aria-pressed",!!f)}
function darNome(f){porNome=f;$("nomefav").value=f.nome==="Ponto no mapa"?"":f.nome;$("dnome").showModal();$("nomefav").select()}
$("fnome").onsubmit=e=>{
  e.preventDefault();const nome=$("nomefav").value.trim();if(!nome||!porNome)return;
  const n={nome,morada:porNome.morada||"",p:porNome.p}, i=favoritos.indexOf(porNome);
  favoritos=i<0?[...favoritos,n].slice(-100):favoritos.with?favoritos.with(i,n):favoritos.map((x,j)=>j===i?n:x);
  porNome=null;guardarFavoritos();$("dnome").close();aviso(`${nome}: guardado nos favoritos.`);
};
$("nfechar").onclick=()=>$("dnome").close();
$("favoritar").onclick=()=>{
  if(!destino)return;const f=favEm(destino.p);
  if(f){if(confirm(`Tirar ${f.nome} dos favoritos?`)){favoritos=favoritos.filter(y=>y!==f);guardarFavoritos()}return}
  darNome({nome:destino.nome,morada:destino.nome==="Ponto no mapa"?destino.morada:[destino.nome,destino.morada].filter(Boolean).join(", "),p:destino.p});
};
async function favoritoAqui(){
  if(!seiOnde())return;const p=eu.p, m=await moradaDe(p);
  darNome({nome:m?.nome||"",morada:m?[m.nome,m.morada].filter(Boolean).join(", "):"",p});
}
$("favaqui").onclick=favoritoAqui;
/* Guarda o sítio onde estás agora */
const seiOnde=()=>{if(eu&&eu.prec<=60)return true;aviso(eu?"A localização ainda não está certa. Espera um pouco.":"Ainda sem a tua localização.");return false};
async function guardarAqui(k){
  if(!seiOnde())return;
  const p=eu.p, velho=ler(k,null);if(velho&&dist(velho.p,p)>30&&!confirm(`Já tens ${FAV[k]} guardado noutro sítio. Trocar para aqui?`))return;
  const m=await moradaDe(p);
  guardar(k,{nome:FAV[k],morada:m?[m.nome,m.morada].filter(Boolean).join(", "):"",p});
  encherDef();aviso(`${FAV[k]}: guardado onde estás.`);
}
$("aqui").onclick=async e=>{
  const k=e.target.closest("button")?.dataset.aqui;if(!k)return;$("dreportar").close();
  if(k==="favorito")return favoritoAqui();
  if(k==="trabalho")return guardarAqui(k);
  if(k==="rua")return numerarRua();
  if(viagem)return aviso("Termina primeiro a viagem.");
  portaAqui(k==="casa"?k:null);
};
/* Casa ou número, onde estás: mostra as portas mais perto, porque o GPS pode apontar para a do lado, e deixa trocar logo o número */
async function portaAqui(k){
  if(!seiOnde())return;
  const p=eu.p, l=[...(await portasPerto(p,60).catch(()=>[])).filter(q=>!corrigida(q.p)).map(q=>({n:q.n,d:{nome:`${q.rua} ${q.n}`,morada:q.morada,p:q.p,porta:q.p}})),
    ...minhas.filter(m=>!m.oculto).map(m=>({n:/(\d+\s?\p{L}?)$/u.exec(m.nome)?.[1]||m.nome,d:m}))].map(q=>({...q,m:dist(p,q.d.p)})).filter(q=>q.m<60).sort((a,b)=>a.m-b.m).slice(0,8);
  const usar=q=>{
    const d=q?q.d:{nome:"",morada:"",p};
    corr={d:{...d,nome:k?FAV[k]:d.nome},p:d.p,aqui:true,k,antes:[d.nome,d.morada].filter(Boolean).join(", ")};$("novamorada").value=corr.antes;
    for(const b of $("vizinhas").children)b.setAttribute("aria-pressed",b.q===q);
  };
  $("vizinhas").replaceChildren(...l.map(q=>{const b=el("button",q.n);b.type="button";b.q=q;b.setAttribute("aria-label",q.d.nome);b.onclick=()=>usar(q);return b}));
  $("lvizinhas").hidden=!l.length;$("ondefica").hidden=true;$("titcorrigir").textContent=k?"A tua casa":"Número da porta";
  $("mnota").textContent="Se o número mudou, escreve o novo aqui em cima.";usar(l[0]);$("dcorrigir").showModal();
}
$("accoes").onclick=e=>{
  const k=e.target.dataset.g;if(!k)return;
  guardar(k,{nome:FAV[k],morada:destino.nome===FAV[k]?destino.morada:[destino.nome,destino.morada].filter(Boolean).join(", "),p:destino.p});
  aviso(`Guardado como ${FAV[k]}.`);
};

/* ---------- moradas corrigidas por ti: número no mapa e primeiras na pesquisa ---------- */
let corr=null;
const simples=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function minhasDe(q){const t=simples(q).split(/[\s,]+/).filter(Boolean);return [...minhas.filter(m=>!m.oculto),...favoritos].filter(d=>{const m=simples(d.nome+" "+d.morada);return t.every(x=>/^\d/.test(x)?m.split(/[\s,]+/).includes(x):m.includes(x))})}
const verPlacas=()=>{const v=mapa.getZoom()>=14.5;placas.forEach(m=>m.getElement().hidden=!v)};
function pintarPlacas(){
  if(!mapa)return;placas.forEach(m=>m.remove());
  placas=minhas.filter(d=>!d.oculto&&!d.rua).map(d=>{const b=el("button",/(\d+\s?\p{L}?)$/u.exec(d.nome)?.[1]||"•","porta");b.setAttribute("aria-label",d.nome);b.onclick=e=>{e.stopPropagation();if(!viagem)abrir(d)};return new maplibregl.Marker({element:b}).setLngLat(d.p).addTo(mapa)});
  verPlacas();afastarPlacas();
}
/* a placa desce quando a Casa, o Trabalho ou um favorito estão na mesma porta, para o alfinete não tapar o número */
function afastarPlacas(){const l=[ler("casa",null),ler("trabalho",null),...favoritos].filter(Boolean);for(const m of placas){const q=m.getLngLat();m.setOffset([0,l.some(d=>dist(d.p,[q.lng,q.lat])<8)?18:0])}}
pintarPlacas();mapa?.on("zoom",verPlacas);
/* "Rua X, 27, Terra" → nome "Rua X 27" e morada "Terra" */
function partir(t){
  const p=t.split(",").map(x=>x.trim()).filter(Boolean);if(/^(n\.?\s?[ºo°]?\s*)?\d+\s?\p{L}?$/iu.test(p[1]||""))p.splice(0,2,p[0]+" "+p[1].replace(/^\D+/,""));
  return {nome:p[0],morada:p.slice(1).join(", ")};
}
const favDe=d=>Object.keys(FAV).find(k=>FAV[k]===d.nome);
function corrigir(p,nota){
  if(!destino||viagem)return;corr={d:destino,p:p||destino.p};
  $("lvizinhas").hidden=true;$("ondefica").hidden=false;$("titcorrigir").textContent="Corrigir a morada";
  $("novamorada").value=favDe(destino)?destino.morada:destino.nome==="Ponto no mapa"?"":[destino.nome,destino.morada].filter(Boolean).join(", ");
  $("mnota").textContent=nota||"";$("dcorrigir").showModal();
}
$("corrigir").onclick=()=>corrigir();
$("mfechar").onclick=()=>$("dcorrigir").close();
$("dcorrigir").addEventListener("close",()=>{if(destino)pontoFim?.setLngLat(destino.p)});
$("maqui").onclick=()=>{
  if(!eu||eu.prec>40){$("mnota").textContent="A localização ainda não está certa. Espera um pouco ou acerta no mapa.";return}
  corr.p=eu.p;$("mnota").textContent="O alfinete vai para o sítio onde estás.";
};
$("mmapa").onclick=()=>{$("dcorrigir").close();mapa?.easeTo({center:destino.p,zoom:18,pitch:0,padding:margens()});aviso("Arrasta o alfinete vermelho para a porta certa.",8000)};
pontoFim?.on("dragend",()=>{const l=pontoFim.getLngLat();if(viagem)pontoFim.setLngLat(destino.p);else corrigir([l.lng,l.lat],"O alfinete fica no sítio novo.")});
$("fcorrigir").onsubmit=async e=>{
  e.preventDefault();const m=partir($("novamorada").value);if(!m.nome||!corr)return;
  const aqui=corr.aqui, feito=t=>{$("dcorrigir").close();encherDef();if(destino)fechar();porCentrar(true);aviso(t)};
  if(aqui&&corr.k&&corr.antes===$("novamorada").value.trim()){guardar(corr.k,{nome:FAV[corr.k],morada:corr.antes,p:corr.p});return feito(`${FAV[corr.k]}: ${m.nome}.`)}
  const {d:velho,p}=corr, k=favDe(velho), antes=minhas.find(x=>dist(x.p,velho.p)<5);corr=null;
  const tapa=velho.porta&&dist(velho.porta,velho.p)<20&&velho.porta||antes?.tapa||(await portaEm(p,15).catch(()=>null))?.p, n={...m,p,...tapa&&{tapa}};
  const outra=x=>dist(x.p,velho.p)>5&&dist(x.p,p)>5;
  minhas=[n,...minhas.filter(outra)].slice(0,500);guardar("minhas",minhas);
  for(const f of Object.keys(FAV)){const g=ler(f,null);if(f===k||g&&dist(g.p,velho.p)<5)guardar(f,{nome:FAV[f],morada:[m.nome,m.morada].filter(Boolean).join(", "),p})}
  if(favoritos.some(f=>dist(f.p,velho.p)<5)){favoritos=favoritos.map(f=>dist(f.p,velho.p)<5?{...f,morada:[m.nome,m.morada].filter(Boolean).join(", "),p}:f);guardarFavoritos()}
  guardar("recentes",ler("recentes",[]).filter(outra));
  pintarPlacas();if(portasFeitas)desenharPortas();
  if(aqui)return feito(`${k?FAV[k]+": ":""}${m.nome}.`);
  $("dcorrigir").close();
  abrir(k?ler(k,null):n,!k);aviso("Morada corrigida.");
};

/* ---------- números da rua: a rua vista de cima, toca-se numa porta e escreve-se o número certo ---------- */
let aNumerar=false, portasRua=[], portaRua=null, tRua=0;
const numeroDe=m=>/(\d+\s?\p{L}?)$/u.exec(m.nome)?.[1]||"";
async function numerarRua(){
  if(viagem)return aviso("Termina primeiro a viagem.");if(!mapa?.getLayer("rota"))return aviso("O mapa ainda não abriu.");
  const c=centrar&&eu?eu.p:mapa.getCenter().toArray();
  $("definicoes").close();if(destino)fechar();aNumerar=true;document.body.classList.add("anumerar");$("numerar").hidden=false;porCentrar(false);
  for(const k of ["ine","portas","locais"])if(mapa.getLayer(k))mapa.setLayoutProperty(k,"visibility","none");
  mapa.easeTo({center:c,zoom:18.4,pitch:0,bearing:0,padding:{top:0,left:0,right:0,bottom:0},duration:600});
  await verRua(c);
}
async function verRua(c=mapa.getCenter().toArray()){
  if(!aNumerar)return;const vez=++tRua;
  const [a,b]=await Promise.all([portasPerto(c,350),semNumero(c,350)]).catch(()=>[null]);if(vez!==tRua||!aNumerar)return;
  if(!a){$("numerarj").textContent="Sem rede para ver as portas desta rua.";return}
  portasRua=[...a,...b.map(q=>({...q,n:""}))].filter(q=>!corrigida(q.p)).concat(minhas.filter(m=>dist(m.p,c)<350).map(m=>({n:m.oculto?"":numeroDe(m),rua:m.rua||m.nome.replace(/\s*\d+\s?\p{L}?$/u,""),morada:m.morada,p:m.p,minha:m})));
  const dados={type:"FeatureCollection",features:portasRua.map((q,i)=>({type:"Feature",properties:{i,n:q.n||"?",feito:!!q.minha},geometry:{type:"Point",coordinates:q.p}}))};
  if(mapa.getSource("editar"))mapa.getSource("editar").setData(dados);
  else{
    mapa.addSource("editar",{type:"geojson",data:dados});
    mapa.addLayer({id:"editar-b",type:"circle",source:"editar",paint:{"circle-radius":["interpolate",["linear"],["zoom"],16.5,7,18.4,14,20,19],"circle-color":["case",["get","feito"],"#12833f","#0b0c0f"],"circle-stroke-color":"#ffffff","circle-stroke-width":1.5}});
    mapa.addLayer({id:"editar",type:"symbol",source:"editar",layout:{"text-field":["get","n"],"text-font":["Noto Sans Bold"],"text-size":["interpolate",["linear"],["zoom"],16.5,8,18.4,13,20,17],"text-allow-overlap":true,"text-ignore-placement":true},paint:{"text-color":"#ffffff"}});
  }
}
mapa?.on("moveend",()=>{if(aNumerar)verRua()});
async function tocarPorta(e){
  const {x,y}=e.point, p=e.lngLat.toArray();
  let q=portasRua.map(q=>{const a=mapa.project(q.p);return {q,d:Math.hypot(a.x-x,a.y-y)}}).filter(o=>o.d<24).sort((a,b)=>a.d-b.d)[0]?.q;
  if(!q){const r=portasRua.filter(o=>o.rua).map(o=>({o,d:dist(o.p,p)})).filter(o=>o.d<80).sort((a,b)=>a.d-b.d)[0]?.o;if(!r)return aviso("Toca mais perto das casas da rua.");q={n:"",rua:r.rua,morada:r.morada,p,nova:true}}
  portaRua=q;$("nurua").textContent=q.rua;$("nunum").value=q.n;$("nunum").inputMode="numeric";$("nusem").hidden=!q.n;$("nutit").textContent=q.nova?"Porta nova: que número é?":q.n?`Agora está o ${q.n}. Qual é o certo?`:"Que número é esta porta?";
  $("dnumero").showModal();$("nunum").focus();$("nunum").select();
}
function porNumero(n){
  const q=portaRua;$("dnumero").close();if(!q||n===q.n&&!q.nova||!n&&q.nova)return;
  const v=q.minha, resto=minhas.filter(m=>m!==v), tapa=v?v.tapa:q.p;
  if(!n&&v&&!tapa)minhas=resto;
  else minhas=[{nome:n?`${q.rua} ${n}`:q.rua,morada:q.morada||"",p:q.p,...tapa&&{tapa},...(!v||v.rua)&&{rua:q.rua},...!n&&{oculto:true}},...resto].slice(0,500);
  guardar("minhas",minhas);
  if(n)for(const f of Object.keys(FAV)){const g=ler(f,null);if(g&&dist(g.p,q.p)<5)guardar(f,{...g,morada:[`${q.rua} ${n}`,q.morada].filter(Boolean).join(", ")})}
  guardar("recentes",ler("recentes",[]).filter(d=>dist(d.p,q.p)>5));
  portaRua=null;verRua();
}
$("fnumero").onsubmit=e=>{e.preventDefault();const n=$("nunum").value.trim().toUpperCase().replace(/\s+/g,"");if(!/^\d{1,5}[A-Z]?$/.test(n)){$("nuerro").textContent="Escreve só o número, por exemplo 11 ou 97A.";return}porNumero(n)};
$("dnumero").addEventListener("close",()=>{$("nuerro").textContent=""});
$("nusem").onclick=()=>porNumero("");
$("nuletra").onclick=()=>{const i=$("nunum");i.blur();i.inputMode="text";i.focus()};
$("nufechar").onclick=()=>$("dnumero").close();
$("numerarfim").onclick=()=>{
  aNumerar=false;tRua++;document.body.classList.remove("anumerar");$("numerar").hidden=true;
  for(const k of ["editar","editar-b"])if(mapa.getLayer(k))mapa.removeLayer(k);if(mapa.getSource("editar"))mapa.removeSource("editar");
  for(const k of ["ine","locais"])if(mapa.getLayer(k))mapa.setLayoutProperty(k,"visibility","visible");
  numerosDaViagem();pintarPlacas();if(portasFeitas)desenharPortas();porCentrar(true);aviso("Os números ficaram guardados.");
};
$("drua").onclick=numerarRua;

/* ---------- perto de mim ---------- */
async function perto(b){
  const c0=eu?.p||(mapa&&mapa.getCenter().toArray())||LISBOA, nome=b.textContent.trim();
  cQ?.abort();const c=cQ=new AbortController();clearTimeout(tQ);
  aPesquisar(true);mostrar(nome,[],"À procura…");
  const t={"amenity:fuel":"g","amenity:restaurant":"r","amenity:cafe":"c","amenity:pharmacy":"f","shop:supermarket":"s"}[b.dataset.p];
  if(t)try{
    const l=(await locaisPerto(c0,15000)).filter(d=>d.tipo===t&&d.certeza>=5&&(t!=="s"||/lidl|pingo|continente|aldi|intermarch|minipre|mercadona|auchan|super|mini ?mercado|spar|covir|amanhecer|froiz|leclerc/i.test(d.nome))).sort((x,y)=>dist(c0,x.p)-dist(c0,y.p)).slice(0,30);
    if(c.signal.aborted)return;if(l.length)return mostrar(nome,l);
  }catch(e){}
  const u=new URL("https://photon.komoot.io/reverse");
  for(const [k,v] of Object.entries({lon:c0[0].toFixed(3),lat:c0[1].toFixed(3),osm_tag:b.dataset.p,radius:15,limit:20,lang:"default"}))u.searchParams.set(k,v);
  for(let vez=0;vez<3;vez++)try{
    const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status);
    const itens=(await r.json()).features.map(f=>{const d=local(f);if(!f.properties.name)d.nome=nome.replace(/Parques/,"Parque");return d}).sort((x,y)=>dist(c0,x.p)-dist(c0,y.p));
    if(c===cQ&&!c.signal.aborted)mostrar(nome,itens,itens.length?"":"Não encontrei nada a menos de 15 km.");
    return;
  }catch(e){if(c.signal.aborted)return;await new Promise(r=>setTimeout(r,900*(vez+1)))}
  if(c===cQ&&!c.signal.aborted)mostrar(nome,[],navigator.onLine?"A pesquisa não respondeu. Tenta daqui a pouco.":"Sem rede para pesquisar.");
}
/* Dizer o destino, onde o browser souber ouvir */
const Ouvido=window.SpeechRecognition||window.webkitSpeechRecognition;
if(Ouvido){
  $("micro").hidden=false;let o=null;
  $("micro").onclick=()=>{
    if(o)return o.stop();
    calar();o=new Ouvido();o.lang="pt-PT";
    const fim=()=>{o=null;$("micro").classList.remove("ouve");$("q").placeholder="Para onde vamos?"};
    o.onresult=e=>{const t=e.results[0][0].transcript;aPesquisar(true);$("q").value=t;$("limpar").hidden=false;pesquisar(t)};
    o.onerror=e=>{fim();if(e.error!=="aborted")aviso(e.error==="not-allowed"||e.error==="service-not-allowed"?"Sem acesso ao microfone. Escreve o destino.":"Não percebi. Tenta outra vez.")};o.onend=fim;
    try{o.start();$("micro").classList.add("ouve");$("q").placeholder="Diz o destino…"}catch(e){fim()}
  };
}
/* com uma app escolhida nas definições, abre logo essa */
$("musica").onclick=()=>{const a=def.leitor&&[...$("players").children].find(a=>a.dataset.n===def.leitor);if(a)a.click();else $("dmusica").showModal()};
$("players").append(...musicas(SO).map(([n,c,u])=>{const a=abreApp(n,u);a.style.setProperty("--c",c);a.dataset.n=n;return a}));
$("players").onclick=()=>$("dmusica").close();

/* ---------- avisos marcados: os teus ficam neste aparelho; a Polícia vai para a casa toda, durante uma hora ---------- */
let daCasa=[];
const chaveDe=a=>a.id||a.t, todos=()=>[...alertas,...daCasa.filter(a=>Date.now()-a.t<casa.DURA)];
let alertas=ler("alertas",[])||[], marcas=[], ditos=new Map();
function pintarMarcas(){
  marcas.forEach(m=>m.remove());
  marcas=!mapa?[]:todos().filter(a=>TIPOS[a.tipo]).map(a=>{
    const b=el("button",null,"marca");b.innerHTML=sinal(a.tipo);b.setAttribute("aria-label",TIPOS[a.tipo][0]+", apagar");
    b.onclick=e=>{e.stopPropagation();const n=TIPOS[a.tipo][0];
      if(a.id){if(confirm(`${n}: ${a.meu?"marcado aqui":"marcado noutro aparelho teu"}, ${haQuanto(a.t)}. Já não está lá? Apaga em todos os aparelhos.`))casa.apagar(a.id).catch(()=>aviso("Não consegui apagar. Vê se tens rede."));return}
      if(confirm(`Apagar “${n}” do mapa?`)){alertas=alertas.filter(x=>x!==a);guardar("alertas",alertas);pintarMarcas()}};
    return new maplibregl.Marker({element:b}).setLngLat(a.p).addTo(mapa)});
}
pintarMarcas();
const haQuanto=t=>{const m=Math.round((Date.now()-t)/6e4);return m<1?"agora mesmo":m<90?`há ${m} min`:m<2160?`há ${Math.round(m/60)} horas`:`há ${Math.round(m/1440)} dias`};
for(const [k,[n]] of Object.entries(TIPOS)){const b=el("button");b.innerHTML=sinal(k);b.append(n);b.dataset.r=k;$("tipos").append(b)}
let onde=null;
$("reportar").onclick=()=>{if(!eu)return aviso("Ainda sem a tua localização.");onde={p:eu.p,rumo:eu.rumo};$("dreportar").showModal()};
$("tipos").onclick=e=>{
  const k=e.target.closest("button")?.dataset.r;if(!k)return;
  if(k==="policia"){$("dreportar").close();return marcarPolicia(onde)}
  const a={tipo:k,...onde,t:Date.now()};ditos.set(chaveDe(a),Date.now()+3e5);
  alertas=[...alertas,a].slice(-200);guardar("alertas",alertas);pintarMarcas();$("dreportar").close();aviso(`${TIPOS[k][0]}: marcado aqui.`);
};
/* Os radares avisam duas vezes: cedo, para dar tempo de abrandar, e outra vez já perto. Dá 0 (nada a dizer), 1 ou 2.
   Se só se apanhar já perto, avisa logo e fica por aí. O segundo espera que acabe a instrução que esteja a ser dita. */
const longeRadar=()=>Math.max(400,Math.min(1000,eu.vel*30))*(+def.cedo||1);
const pertoRadar=()=>Math.max(120,Math.min(300,eu.vel*9));
function vezRadar(c,d){
  const p=pertoRadar(), c2=c+"#2", t=Date.now()+6e4;
  if(!ditos.has(c)){ditos.set(c,t);if(d<p*1.6||def.radarvezes==="1")ditos.set(c2,t);return 1}
  if(d>p||ditos.has(c2)||d>p*.5&&aFalar())return 0;
  ditos.set(c2,t);return 2;
}
const esquecer=c=>{for(const k of [c,c+"#2"])if(ditos.get(k)<Date.now())ditos.delete(k)};
/* Avisa quando te aproximas, uma vez por passagem. Se o marcaste em andamento, só no mesmo sentido. */
const desvio=(a,b)=>Math.abs((a-b+540)%360-180);
function avisarMeus(){
  if(!eu||eu.rumo==null)return;
  const perto=Math.max(150,Math.min(600,eu.vel*18)), seus=def.meus?todos():[];
  for(const a of seus){
    if(!TIPOS[a.tipo]||def["av_"+a.tipo]===false)continue;
    const d=dist(eu.p,a.p), c=chaveDe(a), pol=a.tipo==="policia", rad=a.tipo==="radar", longe=pol?Math.max(400,perto*1.6):rad?longeRadar():perto;
    if(d>longe*2){esquecer(c);continue}
    if(d>longe||d<15||ditos.has(rad?c+"#2":c)||desvio(rumo(eu.p,a.p),eu.rumo)>40||(!pol&&a.rumo!=null&&desvio(a.rumo,eu.rumo)>60))continue;
    if(rad){if(!vezRadar(c,d))continue}else ditos.set(c,Date.now()+6e4);
    aviso(`${TIPOS[a.tipo][0]} a ${metros(d)}`,7000);alertar("avisoale",`${TIPOS[a.tipo][1]} daqui a ${metrosFalados(d)}`,[a.tipo,daqui(d)]);return;
  }
  avisarRadar(seus);
}
/* Portagem à frente: uma vez, a tempo de escolher a faixa. Espera que acabe o que estiver a ser dito. */
function avisarPortagem(){
  if(!def.av_portagem||!eu||eu.rumo==null||eu.vel<3)return;
  const longe=Math.max(500,Math.min(1000,eu.vel*30)), certo=viagem&&!viagem.fora&&viagem.em!=null;
  if(viagem&&!certo)return;
  const q=portagens.proxima(eu.p,eu.rumo,eu.vel,longe,certo?rota:null,certo?viagem.em:null);if(!q)return;
  const c="t"+q.n;if(ditos.get(c)>Date.now()||q.d>200&&(aFalar()||Date.now()-ditoEm<4500))return;
  ditos.set(c,Date.now()+18e4);
  aviso(`Portagem a ${metros(q.d)}${def.viaverde?": vai para a faixa da Via Verde":""}`,9000);
  alertar("avisoale",`Portagem daqui a ${metrosFalados(q.d)}${def.viaverde?". Vai para a faixa da Via Verde":""}`,["portagem",daqui(q.d),...def.viaverde?["viaverde"]:[]]);
}
/* Radares fixos: com ou sem percurso, acima de 18 km/h, e com mais antecedência quanto mais depressa */
function avisarRadar(seus){
  if(!def.radares||eu.vel<5||!radares.permitido(eu.p))return;
  const base=longeRadar();
  for(const r of radares.lista()){
    if(Math.abs(r.p[1]-eu.p[1])>.08)continue;
    /* velocidade média nos dois sentidos: só se conhece uma das pontas, por isso conta-se o troço todo */
    const d=dist(eu.p,r.p), c="r"+r.p, zona=r.m&&!r.s, longe=zona?r.m+400:base;
    if(d>longe*2){esquecer(c);continue}
    if(d>longe||d<15||ditos.has(zona?c:c+"#2")||desvio(rumo(eu.p,r.p),eu.rumo)>(zona?45:30)||!radares.paraMim(r,eu.rumo)||seus.some(a=>a.tipo==="radar"&&dist(a.p,r.p)<120))continue;
    let n=1;if(zona)ditos.set(c,Date.now()+6e4);else if(!(n=vezRadar(c,d)))continue;
    if(n===2){aviso(`${r.m?"Radar de velocidade média":"Radar"} a ${metros(d)}${r.v?`, limite ${r.v}`:""}`,6000);alertar("avisoale",`Radar daqui a ${metrosFalados(d)}`,["radar",daqui(d)]);return}
    if(r.m){const km=(r.m/1000).toLocaleString("pt-PT",{maximumFractionDigits:1});
      aviso(`Velocidade média: ${r.e}, ${km} km, limite ${r.v}`,9000);alertar("avisoale",zona?`Zona de velocidade média na ${r.e}. O limite é ${r.v}`:`Radar de velocidade média daqui a ${metrosFalados(d)}, durante ${km} quilómetros. O limite é ${r.v}`,zona?["zona",...limite(r.v)]:["media",daqui(d),...limite(r.v)]);return}
    aviso(`Radar a ${metros(d)}${r.v?`, limite ${r.v}`:""}`,8000);alertar("avisoale",`Radar daqui a ${metrosFalados(d)}${r.v?`. O limite é ${r.v}`:""}`,["radar",daqui(d),...limite(r.v)]);return;
  }
}
async function radaresNoMapa(){
  if(!mapa?.getLayer("rota"))return;
  const dados={type:"FeatureCollection",features:(def.radares?radares.lista():[]).map(r=>({type:"Feature",properties:{},geometry:{type:"Point",coordinates:r.p}}))};
  if(mapa.getSource("radares"))return mapa.getSource("radares").setData(dados);
  if(!desenhoRadar){const i=new Image(96,96);i.src="data:image/svg+xml,"+encodeURIComponent(sinal("radar").replace("<svg ",'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" '));try{await i.decode()}catch(e){return}desenhoRadar=i}
  if(!mapa.getLayer("rota")||mapa.getSource("radares"))return;
  if(!mapa.hasImage("radar"))mapa.addImage("radar",desenhoRadar,{pixelRatio:2});
  mapa.addSource("radares",{type:"geojson",data:dados});
  mapa.addLayer({id:"radares",type:"symbol",source:"radares",minzoom:10,layout:{"icon-image":"radar","icon-size":["interpolate",["linear"],["zoom"],10,.4,15,.75],"icon-allow-overlap":true}});
}
let desenhoRadar=null;
radares.prontos.then(()=>{radaresNoMapa();contarRadares()});
function contarRadares(){
  const e=radares.estado();
  $("dradares").textContent=eu&&!radares.permitido(eu.p)?"Só em Portugal e Espanha":e.oficiais?`${e.oficiais} oficiais${e.outros?` e mais ${e.outros} na tua região`:""}`:"A lista ainda não chegou";
}

/* ---------- a tua conta: os mesmos dados em todos os aparelhos ---------- */
/* Listas juntam-se quando se entra; no resto vale o que está na conta */
/* dependem da força, do ecrã e das vozes de cada aparelho */
const DO_APARELHO=["tema","silencio","predios","grande","tam","qualvoz","volume","leve","ecra","notas","leitor"];
const paraConta=(k,v)=>k==="definicoes"&&v?Object.fromEntries(Object.entries(v).filter(([x])=>!DO_APARELHO.includes(x))):v;
const MOSTRAR={
  tomtom:v=>{chave=v||"";queixa=0;camadaTransito();verSat();numerosTT()},
  verTransito:v=>{verTransito=v!==false;camadaTransito()},
  favoritos:v=>{favoritos=v||[];pintarFavoritos();pintarEstrela()},
  minhas:v=>{minhas=v||[];pintarPlacas();if(portasFeitas)desenharPortas()},
  alertas:v=>{alertas=v||[];pintarMarcas()},
  definicoes:v=>{const antes=JSON.stringify([def.tema,def.mapa,def.portas]);def={...def,...v};vestir();if(JSON.stringify([def.tema,def.mapa,def.portas])!==antes)estilo();camara();pintarEu();pintarPaises();radaresNoMapa();velocidade()}
};
function daConta(k,v){
  if(k==="definicoes")v={...def,...v};
  if(JSON.stringify(ler(k,null))===JSON.stringify(v))return;
  aReceber=true;guardar(k,v);aReceber=false;MOSTRAR[k]?.(v);
  if($("definicoes").open)encherDef();
}
/* o que mudou aqui e a conta ainda não tem; fica guardado para quando houver rede */
const porEnviar=()=>new Set(ler("porEnviar",[]));
function mudou(k){
  if(aReceber||!ler("conta",null))return;
  guardar("porEnviar",[...porEnviar().add(k)]);clearTimeout(tEnviar);tEnviar=setTimeout(enviar,700);
}
async function enviar(){
  const l=[...porEnviar()];if(!l.length||!casa.ligado()||primeiraVez||aEnviar)return;
  aEnviar=true;const o=Object.fromEntries(l.map(k=>[k,paraConta(k,ler(k,null))]));
  try{
    await casa.escrever(o);
    guardar("porEnviar",[...porEnviar()].filter(k=>!(k in o)||JSON.stringify(paraConta(k,ler(k,null)))!==JSON.stringify(o[k])));
  }catch(e){}
  aEnviar=false;if(porEnviar().size){clearTimeout(tEnviar);tEnviar=setTimeout(enviar,5000)}
}
function receberDados(o){
  if(primeiraVez){
    for(const k of NA_CONTA){
      const meu=ler(k,null), dela=o[k];
      if(LISTAS.includes(k)&&meu?.length){
        const junto=[...dela||[],...meu.filter(x=>!(dela||[]).some(y=>dist(x.p,y.p)<15&&(x.tipo||"")===(y.tipo||"")))];
        if(junto.length!==(dela||[]).length)guardar("porEnviar",[...porEnviar().add(k)]);
        daConta(k,k==="recentes"?junto.slice(0,8):junto);
      }else if(dela!=null&&dela!=="")daConta(k,dela);
      else if(meu!=null&&meu!=="")guardar("porEnviar",[...porEnviar().add(k)]);
    }
    primeiraVez=false;enviar();return;
  }
  const fica=porEnviar();for(const k of NA_CONTA)if(k in o&&!fica.has(k))daConta(k,o[k]);
}
let conhecidos=null, porMarcar=null;
function receberAvisos(l){
  daCasa=l;pintarMarcas();
  /* os que chegam de novo de outro aparelho, a menos de 15 km, dizem-se logo */
  for(const a of l){
    if(conhecidos&&!conhecidos.has(a.id)&&!a.meu&&def.av_policia&&eu&&dist(eu.p,a.p)<15000){const d=dist(eu.p,a.p);aviso(`Marcaram ${TIPOS[a.tipo]?.[0].toLowerCase()||"um aviso"} a ${metros(d)} daqui`,8000);alertar("avisoale",`Marcaram polícia a ${metrosFalados(d)} daqui`,["marcaram",daqui(d)])}
    if(a.meu&&!ditos.has(a.id)&&Date.now()-a.t<6e4)ditos.set(a.id,Date.now()+3e5);
  }
  conhecidos=new Set(l.map(a=>a.id));
}
setInterval(()=>{if(daCasa.some(a=>Date.now()-a.t>=casa.DURA)){daCasa=daCasa.filter(a=>Date.now()-a.t<casa.DURA);pintarMarcas()}},3e4);
let aLigar=null;
const ligarConta=()=>aLigar||=(async()=>{
  conhecidos=null;let espera=[], pronto=false;
  const c=await casa.ligar({dados:o=>pronto?receberDados(o):espera.push(o),avisos:receberAvisos,cair:()=>{daCasa=[];pintarMarcas()}});
  if(!c)return null;
  const velha=ler("conta",null);
  if(velha?.uid!==c.uid){
    /* outra conta neste aparelho: não misturar os dados de uma com os da outra sem perguntar */
    const outra=ler("ultimaConta",null);
    if(outra&&outra!==c.uid&&NA_CONTA.some(k=>LISTAS.includes(k)?ler(k,[])?.length:/casa|trabalho|tomtom/.test(k)&&ler(k,null))&&!confirm("Este aparelho tem dados de outra conta. Juntá-los a esta?")){
      aReceber=true;for(const k of NA_CONTA)if(k!=="definicoes"&&k!=="verTransito"){const v=LISTAS.includes(k)?[]:null;guardar(k,v);MOSTRAR[k]?.(v)}aReceber=false;
    }
    guardar("porEnviar",[]);primeiraVez=true;
  }
  guardar("conta",c);guardar("ultimaConta",c.uid);
  pronto=true;espera.forEach(receberDados);if(!primeiraVez)enviar();
  return c;
})().finally(()=>aLigar=null);
const porqueConta=e=>{const c=e.code||"";return e.message==="tempo"?`O servidor das contas não respondeu. Vê a internet e se a data e a hora do aparelho estão certas, e tenta outra vez. (passo ${e.passo})`:e.message==="casa"?"Esse e-mail já é da app Casa Martins. Cria a conta do Norteo com outro e-mail ou só com um nome."
  :/email-already/.test(c)?"Já existe uma conta com esse nome. Se é tua, toca em Entrar.":/weak-password/.test(c)?"A palavra-passe tem de ter pelo menos 6 letras ou números.":/invalid-email|missing-email/.test(c)?"Esse e-mail ou nome não serve. Usa só letras, números e pontos."
  :/invalid|wrong|not-found|missing-password/.test(c)?"O nome ou a palavra-passe não estão certos. Se ainda não tens conta, toca em Criar conta.":c==="auth/too-many-requests"?"Demasiadas tentativas. Espera uns minutos.":"Não consegui ligar. Vê se tens rede e tenta outra vez."};
async function marcarPolicia(o){
  try{
    if(!casa.ligado()&&!await ligarConta()){porMarcar=o;return pedirConta()}
    const foi=casa.marcar("policia",o.p,o.rumo).then(()=>true);
    const r=await Promise.race([foi,new Promise(r=>setTimeout(()=>r(false),8000))]);
    aviso(r?"Polícia marcada. Aparece em todos os aparelhos com a tua conta.":"Sem rede. Segue quando a ligação voltar, se deixares a app aberta.",7000);
  }catch(e){aviso(porqueConta(e),8000)}
}
let criar=false;
function modoConta(n){
  criar=n;$("centrar").setAttribute("aria-pressed",!n);$("cnova").setAttribute("aria-pressed",n);$("ctit").textContent=n?"Criar conta":"Entrar no Norteo";$("cok").textContent=n?"Criar conta":"Entrar";
  $("cpin").autocomplete=n?"new-password":"current-password";$("cpin").placeholder=n?"Palavra-passe (6 ou mais)":"Palavra-passe";$("cesqueci").hidden=n;$("cerro").textContent="";
}
$("centrar").onclick=()=>modoConta(false);
function pedirConta(){modoConta(false);$("cpin").value="";$("dconta").showModal()}
for(const b of document.querySelectorAll(".olho"))b.onclick=()=>{const v=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",v);b.setAttribute("aria-label",v?"Esconder a palavra-passe":"Mostrar a palavra-passe");b.previousElementSibling.type=v?"text":"password"};
for(const d of ["dconta","dsenha"])$(d).addEventListener("close",()=>{for(const b of $(d).querySelectorAll(".olho[aria-pressed=true]"))b.click()});
async function abrirConta(nova){
  const b=[$("cok"),$("cnova"),$("centrar")];if(b[0].disabled||!$("fconta").reportValidity())return;b.forEach(x=>x.disabled=true);$("cerro").textContent="A entrar…";$("cpin").blur();$("cnome").blur();
  const lento=setTimeout(()=>{$("cerro").textContent="A rede está lenta. Continuo a tentar…"},8000);
  try{
    await casa.entrar($("cnome").value,$("cpin").value,nova);$("cpin").value="";
    await ligarConta();$("dconta").close();encherDef();
    const o=porMarcar;porMarcar=null;if(o)marcarPolicia(o);else aviso(nova?"Conta criada. Entra com ela no outro aparelho.":"Entraste. Os teus dados estão a chegar.",7000);
  }catch(x){clearTimeout(lento);$("cerro").textContent=porqueConta(x)}
  clearTimeout(lento);b.forEach(x=>x.disabled=false);
}
$("fconta").onsubmit=e=>{e.preventDefault();abrirConta(criar)};
$("cnova").onclick=()=>modoConta(true);
$("cesqueci").onclick=async()=>{
  const q=$("cnome").value.trim();
  if(!q.includes("@")){$("cerro").textContent=q?"As contas só com nome não têm como recuperar a palavra-passe.":"Escreve primeiro o teu e-mail.";return}
  try{await casa.recuperar(q);$("cerro").textContent="Se houver conta com esse e-mail, chega lá uma mensagem para escolheres outra palavra-passe."}catch(e){$("cerro").textContent=porqueConta(e)}
};
$("cfechar").onclick=()=>$("dconta").close();
$("dconta").addEventListener("close",()=>{if(!casa.ligado())porMarcar=null});
/* a tua sessão: mudar a palavra-passe, ou terminar */
function pintarConta(){
  const c=ler("conta",null);$("dligar").hidden=!!c;$("quemsou").hidden=$("dbotoes").hidden=!c;if(!c)return;
  $("cletra").textContent=c.nome[0].toUpperCase();$("dquem").textContent=c.nome;
  $("sinc").textContent=!casa.ligado()?"Sem ligação à conta. O que mudares segue quando houver rede.":porEnviar().size?"A enviar as últimas mudanças…":"Está tudo guardado na conta.";
}
$("smudar").onclick=()=>{$("fsenha").reset();$("squem").value=ler("conta",null)?.nome||"";$("serro").textContent="";$("dsenha").showModal()};
$("scancelar").onclick=()=>$("dsenha").close();$("snao").onclick=()=>$("dsair").close();
$("fsenha").onsubmit=async e=>{
  e.preventDefault();const b=$("sguardar");if(b.disabled)return;b.disabled=true;$("serro").textContent="Um momento…";
  try{await casa.mudarSenha($("satual").value,$("snova").value);$("dsenha").close();aviso("Palavra-passe mudada. Usa a nova nos outros aparelhos.",7000)}
  catch(x){$("serro").textContent=/wrong-password|invalid-credential|invalid-login/.test(x.code||"")?"A palavra-passe atual não está certa.":x.message==="sessao"?"A sessão já terminou. Termina sessão e entra outra vez.":porqueConta(x)}
  b.disabled=false;
};
$("csair").onclick=async()=>{
  const b=$("csair");b.disabled=true;if(porEnviar().size&&casa.ligado())await Promise.race([enviar(),new Promise(r=>setTimeout(r,4000))]);b.disabled=false;
  $("satexto").textContent=porEnviar().size?"Há mudanças que ainda não chegaram à conta. Ficam só neste aparelho.":"O que tens guardado fica neste aparelho e na tua conta. Para voltares a entrar, precisas da palavra-passe.";$("dsair").showModal();
};
$("ssim").onclick=()=>{
  localStorage.removeItem("gps:conta");daCasa=[];pintarMarcas();$("dsair").close();encherDef();aviso("Sessão terminada. O que tens guardado continua neste aparelho.");casa.sair().catch(()=>{});
};
$("dligar").onclick=async()=>{
  try{if(await ligarConta())encherDef();else{porMarcar=null;pedirConta()}}catch(e){pedirConta();$("cerro").textContent=porqueConta(e)}
};
{const tenta=()=>{if(ler("conta",null)&&!casa.ligado())ligarConta().then(c=>{if(!c)localStorage.removeItem("gps:conta")}).catch(()=>{});else enviar()};
localStorage.removeItem("gps:familia");tenta();addEventListener("online",tenta);setInterval(tenta,6e4)}

/* ---------- destino e percurso ---------- */
/* Os locais trazem só a terra: a rua e o número vêm da porta mais perto */
async function abrirLocal(d){
  const l={nome:d.nome,morada:d.morada||"",p:d.p,...d.porta&&{porta:d.porta}};abrir(l);
  if(!d.tipo||d.tipo==="y"||/\d/.test(l.morada))return;
  const m=await portaEm(d.p,40).catch(()=>null);if(!m)return;
  l.morada=[m.nome,m.morada].filter(Boolean).join(", ");
  if(destino===l){$("morada").textContent=l.morada;guardar("recentes",[l,...ler("recentes",[]).filter(x=>dist(x.p,l.p)>20)].slice(0,8))}
}
let cFotos;
function fotografias(d){
  cFotos?.abort();const c=cFotos=new AbortController(), t=$("fotos");t.replaceChildren();t.hidden=true;t.scrollLeft=0;
  if(!def.fotos)return;
  fotosDe(d,c.signal,l=>{
    if(c!==cFotos||destino!==d)return;
    t.replaceChildren(...l.map(f=>{
      const g=el("figure"), leg=el("figcaption"), i=new Image();i.alt=f.titulo||d.nome;i.referrerPolicy="no-referrer";i.onerror=()=>g.remove();i.src=f.url;g.append(i);
      if(f.cima)g.append(el("i"));
      if(f.titulo)leg.append(el("b",f.titulo),el("br"));
      if(f.link){const a=el("a",f.autor);a.href=f.link;a.target="_blank";a.rel="noopener";leg.append(a)}else leg.append(f.autor);
      g.append(leg);
      if(f.id){const x=el("button","✕");x.setAttribute("aria-label","Apagar a tua foto");x.onclick=()=>{if(confirm("Apagar esta foto?"))apagarFoto(f.id).then(()=>destino===d&&fotografias(d),()=>aviso("Não consegui apagar a foto."))};g.append(x)}
      return g}));
    /* o rádio (setup Android) não sabe escolher ficheiros */
    if(SO!=="apk"){
      const n=el("label",null,"junta"), i=el("input");i.type="file";i.accept="image/*";n.append(el("b","+"),"Foto",i);
      i.onchange=async()=>{const f=i.files[0];if(!f)return;try{await juntarFoto(d.p,f);if(destino===d)fotografias(d)}catch(e){aviso("Não consegui guardar a foto.")}};t.append(n);
    }
    t.hidden=!t.children.length;
  });
}
function abrir(d,lembrar=true){
  limpar();$("q").blur();destino=d;porCentrar(false);
  if(lembrar)guardar("recentes",[d,...ler("recentes",[]).filter(x=>dist(x.p,d.p)>20)].slice(0,8));
  $("nome").textContent=d.nome;$("morada").textContent=d.morada||"";pintarEstrela();abrirMais(!!aEscolher);aEscolher=null;$("painel").hidden=false;$("painel").scrollTop=0;velocidade();document.body.classList.add("destino");fotografias(d);
  if(mapa){pontoFim.setLngLat(d.p).addTo(mapa);mapa.easeTo({center:d.p,zoom:14,padding:margens()})}
  porModo(modo);
}
function fechar(){document.body.classList.remove("destino");destino=null;rota=null;opcoes=[];clearTimeout(tOutra);pediu++;$("painel").hidden=true;pontoFim?.remove();desenhar();porCentrar(true);velocidade()}
$("fechar").onclick=fechar;
function porModo(m){
  modo=m;guardar("modo",m);
  for(const b of $("modos").children)b.setAttribute("aria-pressed",b.dataset.m===m);
  $("apps").replaceChildren(...ligacoes(destino.p,m,SO).map(([n,u])=>abreApp(n,u)));
  calcular();
}
$("modos").onclick=e=>{const m=e.target.closest("button")?.dataset.m;if(m)porModo(m)};
/* as outras apps só aparecem quando o Norteo não consegue mesmo dar o percurso */
function resumo(t,erro,outras){$("resumo").className=erro?"erro":"";$("resumo").textContent=t;$("recurso").hidden=!outras}

/* Percurso de carro com trânsito */
async function pedirTomTom(){
  const u=new URL(`${TT}routing/1/calculateRoute/${[eu.p,destino.p].map(p=>p[1]+","+p[0]).join(":")}/json`);
  for(const [k,v] of Object.entries({key:chave,traffic:"true",travelMode:"car",instructionsType:"text",language:"pt-PT",sectionType:"traffic",maxAlternatives:!viagem||viagem.minha?"2":"0"}))u.searchParams.set(k,v);
  u.searchParams.append("sectionType","speedLimit");
  for(const [k,v] of [["portagens","tollRoads"],["autoestradas","motorways"],["barcos","ferries"],["terra","unpavedRoads"]])if(def[k])u.searchParams.append("avoid",v);
  if(/^(shortest|eco)$/.test(def.caminho))u.searchParams.set("routeType",def.caminho);
  if(eu.rumo!=null)u.searchParams.set("vehicleHeading",Math.round(eu.rumo)%360);
  const r=await fetch(u,{signal:AbortSignal.timeout?.(9000)});
  if(!r.ok)throw Object.assign(new Error("tomtom"),{estado:r.status});
  const l=(await r.json()).routes;return [prepararTomTom(l[0]),...l.slice(1).flatMap(x=>{try{return [prepararTomTom(x)]}catch(e){return []}})];
}
const semTransito=e=>e===401||e===403?"O TomTom não aceitou a chave do trânsito.":e===429?"Chegaste ao limite de pedidos do TomTom.":"O TomTom não respondeu.";
let queixa=0;
/* Definições: pergunta mesmo ao TomTom se a chave serve, em vez de dizer "Ligado" só por ela existir */
async function estadoTransito(){
  const d=$("dtt"),k=chave;if(!k){d.textContent="Desligado, falta a chave";return}
  d.textContent="A verificar…";let t;
  try{const r=await fetch(`${TT}maps/orbis/traffic/flow/raster/tile/12/1944/1569?apiVersion=2&key=${encodeURIComponent(k)}`,{signal:AbortSignal.timeout?.(9000)});t=!r.ok?semTransito(r.status):verTransito?"A funcionar"+(numeros.ok===false?" (cores do TomTom)":""):"A funcionar, mas escondido no mapa"}
  catch(e){t=navigator.onLine?"O TomTom não respondeu.":"Sem rede para verificar."}
  if(k===chave)d.textContent=t;
}
async function pedir(depressa){
  const n=++pediu;
  /* saíste do caminho: se o TomTom não responder logo, pede-se também ao serviço livre e fica o primeiro que chegar */
  if(depressa&&modo==="car"&&chave){
    let t;const tt=pedirTomTom(), livre=new Promise((ok,mal)=>{t=setTimeout(ok,1800);tt.catch(()=>{clearTimeout(t);ok()})}).then(()=>pedirLivre()).then(l=>{l[0].provisoria=true;return l});
    livre.catch(()=>{});
    try{const l=await Promise.any([tt,livre]);clearTimeout(t);return n===pediu?l:null}
    catch(e){if(n!==pediu)return null;throw (e.errors||[]).find(x=>x.message==="caminho")||e}
  }
  if(modo==="car"&&chave){
    try{const t=await pedirTomTom();return n===pediu?t:null}
    catch(e){
      if(n!==pediu)return null;
      /* sem o TomTom, segue-se com o percurso normal; avisa no máximo de 10 em 10 minutos */
      if(Date.now()-queixa>6e5){queixa=Date.now();aviso(semTransito(e.estado)+" O percurso não conta com o trânsito.",8000)}
    }
  }
  try{const r=await pedirLivre();return n===pediu?r:null}   // null: entretanto mudou o destino ou o modo
  catch(e){if(n!==pediu)return null;throw e}
}
/* Percurso sem chave, em dois serviços: se o primeiro falhar ou demorar mais de 4 segundos, pede-se também ao segundo e fica o que responder antes.
   A pé e de bicicleta só há um, e repete-se o pedido. */
async function pedirLivre(){
  const um=`https://routing.openstreetmap.de/${PERCURSO[modo]}/`, dois=modo==="car"?"https://router.project-osrm.org/route/v1/driving/":um, sitios=`${eu.p.join()};${destino.p.join()}`;
  const fim=new AbortController(), prazo=setTimeout(()=>fim.abort(),25000);
  /* em andamento, o caminho novo começa para o lado para onde vais, em vez de te mandar voltar logo para trás */
  const lado=viagem&&eu.rumo!=null&&eu.vel>3?`&bearings=${Math.round(eu.rumo)%360},60;`:"";
  const a=async(base,l=lado)=>{
    const r=await fetch(`${base}${sitios}?overview=full&geometries=geojson&steps=true&alternatives=${!viagem||viagem.minha?3:"false"}${l}`,{signal:fim.signal}), j=await r.json().catch(()=>({}));
    if(l&&j.code!=="Ok")return a(base,"");
    if(j.code==="NoRoute"||j.code==="NoSegment")throw new Error("caminho");
    if(!r.ok||j.code!=="Ok")throw new Error("servico");
    return j.routes.slice(0,3).map(preparar);
  };
  const p=a(um), q=new Promise(ok=>{const t=setTimeout(ok,viagem?1500:4000);p.then(()=>{},()=>{clearTimeout(t);setTimeout(ok,dois===um?800:0)})}).then(()=>fim.signal.aborted?p:a(dois));
  try{return await Promise.any([p,q])}
  catch(e){throw (e.errors||[]).find(x=>x.message==="caminho")||new Error("servico")}
  finally{clearTimeout(prazo);fim.abort()}
}
/* Os últimos percursos ficam no aparelho: sem rede, serve o que passa por onde estás e acaba no mesmo sítio */
function guardarPercurso(r,d,m){
  if(r.guardado||r.pts.length>12000)return;
  const {distancia,duracao,passos,limites}=r, pts=r.pts.map(p=>p.map(x=>+x.toFixed(5)));
  guardar("percursos",[{m,fim:d.p,r:{pts,distancia,duracao,passos,limites}},...ler("percursos",[]).filter(x=>x.m!==m||dist(x.fim,d.p)>60||dist(x.r.pts[0],pts[0])>300)].slice(0,6));
}
function percursoGuardado(){
  for(const {m,fim,r} of ler("percursos",[])){
    if(m!==modo||dist(fim,destino.p)>60)continue;
    const cum=[0];for(let i=1;i<r.pts.length;i++)cum.push(cum[i-1]+dist(r.pts[i-1],r.pts[i]));
    const t={...r,cum,total:cum[cum.length-1]}, c=colar(t,eu.p);if(c.fora<80&&t.total-c.em>50)return {...cortar(t,c),guardado:true};
  }
  return null;
}
/* sem percurso, continua a tentar sozinho */
let tOutra;const outraVez=()=>{if(destino&&!rota&&!viagem&&eu)calcular()};
addEventListener("online",outraVez);
/* o tempo de cada trajeto, em cima da linha, onde ela está mais longe das outras */
let baloes=[], baloesDe=null;
function pintarBaloes(){
  const l=!viagem&&opcoes.length>1?opcoes:null;
  if(l!==baloesDe){
    baloes.forEach(m=>m.remove());baloes=[];baloesDe=l;if(!l||!mapa)return;
    const poucos=r=>{const n=Math.max(1,Math.floor(r.pts.length/90));return r.pts.filter((_,i)=>i%n===0)}, L=l.map(poucos);
    l.forEach((r,i)=>{let o=null,m=-1;for(const p of L[i].slice(2,-2)){const d=Math.min(...L.flatMap((x,k)=>k===i?[]:x.map(q=>dist(p,q))));if(d>m){m=d;o=p}}
      const b=el("button",tempo(r.duracao),"tempo");b.setAttribute("aria-label",`Trajeto de ${tempo(r.duracao)}`);b.onclick=e=>{e.stopPropagation();escolherTrajeto(i)};
      /* do lado de fora da linha, para não ficarem uns por cima dos outros */
      o??=r.pts[r.pts.length>>1];const outros=L.flatMap((x,k)=>k===i?[]:x), q=outros.reduce((a,q)=>dist(o,q)<dist(o,a)?q:a);
      baloes.push(new maplibregl.Marker({element:b,anchor:o[0]<q[0]?"right":"left",offset:[o[0]<q[0]?-8:8,0]}).setLngLat(o).addTo(mapa))});
  }
  baloes.forEach((m,i)=>m.getElement().setAttribute("aria-pressed",l[i]===rota));
}
/* escolher um dos trajetos, no painel, no tempo ou tocando na linha do mapa */
function escolherTrajeto(i){
  const r=rota=opcoes[i];[...$("trajetos").children].forEach((b,k)=>b.setAttribute("aria-pressed",k===i));desenhar();guardarPercurso(r,destino,modo);
  resumo("");$("resumo").append(el("b",tempo(r.duracao)),`${metros(r.distancia)}${r.guardado?", sem rede: percurso que já tinhas feito":modo!=="car"?"":!r.transito?`, sem contar com o trânsito${chave&&(def.portagens||def.autoestradas||def.barcos)?" nem evitar estradas":""}`:r.atraso>=60?`, com ${tempo(r.atraso)} de trânsito`:", sem demoras no trânsito"}`);
  $("passos").replaceChildren(...r.passos.map(p=>{const l=el("li");const b=el("b");b.innerHTML=icone(p.seta,p.saida);l.append(b,el("span",p.texto),el("i",p.dist?metros(p.dist):""));return l}));
  $("seguir").disabled=$("verpassos").disabled=false;
}
async function calcular(){
  clearTimeout(tOutra);rota=null;opcoes=[];$("trajetos").hidden=true;pediu++;desenhar();$("seguir").disabled=$("verpassos").disabled=true;abrirPassos(false);
  if(!eu)return resumo("À espera da tua localização…");
  resumo("A calcular o percurso…");
  const d=destino, m=modo;
  try{
    let l;try{l=await pedir()}catch(e){const r=e.message!=="caminho"&&d===destino&&m===modo&&percursoGuardado();if(!r)throw e;l=[r]}
    if(!l)return;
    opcoes=l;const vias=porOnde(l);$("trajetos").hidden=l.length<2;
    $("trajetos").replaceChildren(...l.length<2?[]:l.map((r,i)=>{const b=el("button"), dif=Math.round(r.duracao/60)-Math.min(...l.map(x=>Math.round(x.duracao/60)));b.append(el("i",dif?`+${tempo(dif*60)}`:"Mais rápido",dif?"mais":""),el("b",tempo(r.duracao)),el("small",[vias[i],metros(r.distancia)].filter(Boolean).join(" · ")));b.onclick=()=>escolherTrajeto(i);return b}));
    escolherTrajeto(0);
    if(mapa){
      const b=new maplibregl.LngLatBounds();l.forEach(r=>r.pts.forEach(p=>b.extend(p)));
      mapa.easeTo({padding:{top:0,bottom:0,left:0,right:0},duration:0});
      mapa.fitBounds(b,{padding:margens(),maxZoom:16,bearing:0,pitch:0});
    }
  }catch(e){
    if(d!==destino||m!==modo)return;
    resumo(e.message==="caminho"?"Não há caminho até aqui neste modo.":navigator.onLine?"O serviço de percursos não respondeu. Continuo a tentar…":"Estás sem rede. Calculo o percurso assim que ela voltar.",true,e.message!=="caminho");
    if(e.message!=="caminho")tOutra=setTimeout(outraVez,8000);
  }
}
function abrirPassos(v){$("passos").hidden=!v;$("verpassos").setAttribute("aria-expanded",v);$("verpassos").textContent=v?"Fechar passos":"Passos"}
/* o resto das opções fica recolhido; abre-se sozinho quando se anda a escolher a Casa ou o Trabalho */
function abrirMais(v){$("extra").hidden=!v;$("maisop").setAttribute("aria-expanded",v);$("maisop").textContent=v?"Menos":"Mais"}
$("maisop").onclick=()=>{abrirMais($("extra").hidden);if(!$("extra").hidden)$("extra").scrollIntoView({block:"nearest",behavior:"smooth"})};
$("verpassos").onclick=()=>abrirPassos($("passos").hidden);

/* ---------- voz ---------- */
let voz=ler("voz",true);
$("voz").setAttribute("aria-pressed",voz);
/* as vozes em português que o aparelho tem: primeiro as de Portugal */
function vozes(){
  const vistas=new Set(), l=[];
  for(const v of window.speechSynthesis?.getVoices()||[]){const id=v.voiceURI||v.name;if(/^pt/i.test(v.lang)&&!vistas.has(id)){vistas.add(id);l.push({v,id,pt:/^pt[-_]PT/i.test(v.lang)})}}
  l.sort((a,b)=>b.pt-a.pt);let n=0;
  for(const x of l){n++;const nome=x.v.name.replace(/\s*\(.*$/,"").trim();x.nome=(!nome||/^(pt[-_]|portugu)/i.test(nome)?`Voz ${n}`:nome)+(/enhanced|premium|melhorad/i.test(x.v.name+x.id)?", melhorada":"")+(x.pt?"":" (Brasil)")}
  return l;
}
function encherVozes(){
  const l=vozes(), s=$("dqualvoz"), o=(t,v)=>{const e=el("option",t);e.value=v;return e};
  const grupo=(n,x)=>{const e=el("optgroup");e.label=n;e.append(...x);return e};
  s.replaceChildren(grupo("Do Norteo",Object.entries(GRAVADAS).map(([k,[n,q]])=>o(`${n} (${q})`,"g:"+k))),grupo("Deste aparelho",l.length?l.map(x=>o(`${x.nome}, do aparelho`,x.id)):[o("A do aparelho","aparelho")]));
  s.value=gravada()?def.qualvoz:l.find(x=>x.id===def.qualvoz)?.id||l[0]?.id||"aparelho";
  $("dvozes").textContent=gravada()?gravada()==="rui"?"Não diz os nomes das ruas":"Diz os nomes das ruas mais comuns e das da tua zona":SO==="ios"?"Diz também os nomes das ruas, mas toca mais baixo do que as do Norteo":"Diz também os nomes das ruas";
}
/* o Chrome só sabe as vozes um pouco depois de abrir */
window.speechSynthesis?.addEventListener?.("voiceschanged",()=>{if($("definicoes").open)encherVozes()});
const gravada=()=>{const g=/^g:(\w+)$/.exec(def.qualvoz)?.[1];return GRAVADAS[g]?g:null};
/* t: a frase toda, para a voz do aparelho; frases: as gravações que dizem o mesmo */
async function dizer(t,frases,espera,silencio=SO==="ios"&&def.silencio,bip,nome){
  if(!voz)return;
  ditoEm=Date.now();
  const g=gravada();
  if(g&&frases){window.speechSynthesis?.cancel();if(await dizerGravada(g,def.ritmo,frases,espera,silencio,+def.volume,bip,nome)||!voz)return}
  if(bip&&await apitar(bip,+def.volume,silencio)){setTimeout(()=>{if(voz)doAparelho(t,silencio)},duraSom(bip)*1000+130);return}
  doAparelho(t,silencio);
}
/* Alertas: k diz qual das escolhas vale (velocidade, ou radares e o resto). O botão do altifalante cala tudo. */
let ditoEm=0;
function alertar(k,t,frases,espera,silencio=SO==="ios"&&def.silencio){
  ditoEm=Date.now();
  const m=def[k], bip=k==="avisovel"?def.somvel:def.somale;if(!voz||m==="nada")return;
  return m==="apito"?apitar(bip,+def.volume,silencio):dizer(t,frases,espera,silencio,m==="ambos"?bip:undefined);
}
/* aqui foste tu que pediste: ouve-se mesmo em silêncio */
function exemplo(){return dizer("Daqui a 200 metros, vira à direita",["d200","vira-dir"],true,SO==="ios")}
function calar(){calarGravada();window.speechSynthesis?.cancel();devolver?.();devolver=null}
for(const e of ["pointerdown","click"])document.addEventListener(e,()=>{if(voz)acordar()},{passive:true,capture:true});
/* a voz vem logo ao abrir, para depois funcionar sem rede */
setTimeout(()=>{if(voz&&gravada())carregar(gravada(),def.ritmo)},4000);
let devolver=null;
function doAparelho(t,silencio){
  if(!window.speechSynthesis)return;
  const f=new SpeechSynthesisUtterance(falado(t)), v=vozes(), q=v.find(x=>x.id===def.qualvoz)||v[0];
  f.volume=Math.min(1,+def.volume/50);
  f.voice=q?.v||null;f.lang=q?.v.lang.replace("_","-")||"pt-PT";f.rate=(+def.ritmo||1)*.88;
  speechSynthesis.cancel();devolver?.();
  const fim=devolver=pedirSom(silencio), acaba=()=>{fim();if(devolver===fim)devolver=null};
  f.onend=f.onerror=acaba;setTimeout(acaba,2e4);
  speechSynthesis.speak(f);
}
function porVoz(v){voz=v;guardar("voz",v);$("voz").setAttribute("aria-pressed",v);if(v)dizer("Voz ligada",["ligada"],true);else calar()}
$("voz").onclick=()=>porVoz(!voz);
/* Cada manobra é dita no máximo duas vezes: a aproximar e em cima dela */
function anunciar(v,g){
  const a=altura(g.ate,eu.vel);
  if(v.dito?.p!==g.prox)v.dito={p:g.prox,a:v.dito?.texto===g.prox.texto?v.dito.a:0}; // percurso renovado: não repete a mesma manobra
  if(a<=v.dito.a)return;
  /* só uma vez: a tempo de mudar de faixa, mas já perto */
  if(def.fala==="pouco"&&(v.dito.a||a===1&&g.ate>Math.max(90,eu.vel*14)))return;
  v.dito.a=a;
  const fim=g.prox.seta==="chegada", nome=nomeADizer(g.prox);
  if(a===2){if(!fim)dizer(g.prox.texto,manobra(g.prox),undefined,undefined,undefined,nome)}
  else dizer(`Daqui a ${metrosFalados(g.ate)}, ${fim?"chegas ao destino":g.prox.texto[0].toLowerCase()+g.prox.texto.slice(1)}`,[daquiA(g.ate),...manobra(g.prox)],undefined,undefined,undefined,nome);
}
/* o nome da rua para onde se vira, quando é ele que a instrução diz e não o número da estrada */
const nomeADizer=p=>def.nomes&&p.rua&&!["chegada","partida","barco"].includes(p.seta)&&p.texto.includes(p.rua)&&!estrada(p.texto).length?p.rua:"";
let comNomes=null;
const nomesDoPercurso=()=>{const k=viagem&&rota&&gravada();if(k&&(comNomes?.r!==rota||comNomes.k!==k)){comNomes={r:rota,k};trazerRuas(k,rota.passos.map(nomeADizer))}};

/* ---------- seguir o percurso ---------- */
let ecra=null;
async function ecraLigado(){try{if((viagem||def.ecra)&&!document.hidden&&(!ecra||ecra.released))ecra=await navigator.wakeLock?.request("screen")}catch(e){}}
document.addEventListener("visibilitychange",ecraLigado);
document.addEventListener("click",()=>{if(def.ecra&&(!ecra||ecra.released))ecraLigado()});ecraLigado();
/* ---------- onde ficou o carro, e lembretes ---------- */
/* Ao chegar, guarda-se o sítio; se ainda andares à procura de lugar, o P vai atrás de ti. Sai do mapa quando voltas a arrancar. */
let aArrumar=null, luzesEm=0;
function chegar(){
  if(modo!=="car")return;
  if(def.estaciona){aArrumar={t:Date.now(),de:eu.p};guardar("estacionado",{p:eu.p,t:Date.now()})}
  if(def.crianca)setTimeout(()=>{aviso("Antes de saíres: vê se não fica ninguém nem nada no carro.",12000);if(voz&&def.avisoale!=="nada")apitar(def.somale,+def.volume,SO==="ios"&&def.silencio)},3500);
}
/* ao pé do carro, o P não faz falta e tapava o boneco */
function taparP(){const b=document.querySelector(".estac"), c=b&&ler("estacionado",null);if(c)b.style.visibility=eu&&dist(c.p,eu.p)<30?"hidden":""}
function lembrar(){
  if(!eu||eu.suposto)return;
  taparP();
  if(eu.vel>2.5){
    if(aArrumar&&Date.now()-aArrumar.t<9e5&&dist(aArrumar.de,eu.p)<700)guardar("estacionado",{p:eu.p,t:Date.now()});
    else{aArrumar=null;const c=ler("estacionado",null);if(c&&eu.vel>5&&dist(c.p,eu.p)<400)guardar("estacionado",null)}
  }
  if(def.luzes&&eu.vel>4&&semSol()){
    if(Date.now()-luzesEm>18e5){aviso("Já é de noite: vê se tens as luzes ligadas.",9000);if(voz&&def.avisoale!=="nada")apitar(def.somale,+def.volume,SO==="ios"&&def.silencio)}
    luzesEm=Date.now();
  }
}
$("seguir").onclick=()=>{
  if(!rota||!eu)return;
  viagem={em:null,rumo:0,fora:0,novo:Date.now(),minha:opcoes.indexOf(rota)>0};desenhar();
  $("aviso").hidden=true;document.body.classList.add("emviagem");numerosDaViagem();
  $("painel").hidden=$("topo").hidden=true;$("manobra").hidden=$("viagem").hidden=false;
  dizer(`A caminho de ${destino.nome}. ${rota.passos[0].texto}`,["acaminho",...manobra(rota.passos[0])]); // no toque, senão o iPhone não deixa falar
  pedirSensor();avancar();velocidade();if(viagem){porCentrar(true);ecraLigado()}
};
function terminar(){
  document.body.classList.remove("emviagem");
  calar();
  viagem=null;numerosDaViagem();if(!def.ecra){ecra?.release().catch(()=>{});ecra=null}
  $("manobra").hidden=$("viagem").hidden=true;$("topo").hidden=false;
  fechar();
}
$("parar").onclick=()=>{if(viagem&&eu&&destino&&dist(eu.p,destino.p)<250)chegar();terminar()};
function avancar(){
  nomesDoPercurso();
  const v=viagem, c=colar(rota,eu.p,v.em);
  /* saíste do caminho: longe dele ou, mais cedo, um pouco afastado e virado para outro lado. Meia-volta: em cima dele, mas ao contrário */
  const calma=Date.now()-saiuTunel<8000, torto=!calma&&eu.rumo!=null&&eu.vel>3?Math.abs(volta(c.rumo,eu.rumo)):0;
  /* nas saídas das estradas rápidas vai-se quase a par: conta o ir-se afastando */
  if(!eu.suposto)v.antes=[...(v.antes||[]).slice(-3),c.fora];const afasta=!calma&&eu.vel>12&&v.antes?.length>3&&c.fora-v.antes[0]>6;
  /* uma posição suposta (sem sinal) não prova que estás no caminho nem fora dele */
  const fora=eu.suposto?v.fora>0:c.fora>Math.max(calma?75:modo==="car"?35:28,eu.prec*1.2)||!calma&&((torto>32||afasta||v.fora&&c.fora>=v.antes.at(-2))&&c.fora>Math.max(13,eu.prec*1.1)), dito=fora&&(v.fora>=1||v.aPedir);
  if(!eu.suposto){v.fora=fora?v.fora+1:0;v.contra=!fora&&torto>140?(v.contra||0)+1:0}
  v.ponto=fora||v.contra>1?null:c.ponto;
  if(!fora&&!v.contra&&v.vezes&&Date.now()-v.novo>20000)v.vezes=0;
  if(!fora){v.em=c.em;v.rumo=c.rumo}else if(eu.rumo!=null)v.rumo=eu.rumo;
  if((v.fora>=2||v.contra>=3)&&!v.aPedir&&Date.now()-v.novo>(v.espera??10000))refazer(v);
  const g=progresso(rota,v.em??c.em);
  if(!fora&&g.faltaDist<25){chegar();terminar();aviso("Chegaste ao destino.",7000);dizer("Chegaste ao destino",["chegaste"]);return}
  if(!fora){anunciar(v,g);avisarTransito(v)}
  /* De 3 em 3 minutos volta a pedir o melhor caminho com o trânsito do momento */
  if((rota.transito||rota.provisoria)&&!fora&&!v.aPedir&&Date.now()-v.novo>(rota.provisoria?15e3:18e4))refazer(v,true);
  /* a barra da manobra enche desde que ela passou a ser a próxima (no máximo, o último quilómetro) */
  if(v.de!==g.prox){v.de=g.prox;v.deDist=Math.max(60,Math.min(1000,g.ate))}
  $("manobra").style.setProperty("--anda",dito?0:Math.max(0,Math.min(1,1-g.ate/v.deDist)).toFixed(3));
  const ic=dito?["recalcula"]:[g.prox.seta,g.prox.saida];
  if($("mseta").dataset.i!==String(ic)){$("mseta").dataset.i=String(ic);$("mseta").innerHTML=icone(...ic)}
  $("mdist").textContent=dito?"Fora do percurso":metros(g.ate);
  $("mtexto").textContent=dito?(v.aPedir?"A calcular outro caminho…":"Volta à linha azul ou continua"):g.prox.texto;
  $("vtempo").textContent=new Date(Date.now()+g.faltaTempo*1000).toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"});
  $("vresto").textContent=`${tempo(g.faltaTempo)}, ${metros(g.faltaDist)}`;
}
/* Diz uma vez cada demora, a menos de 2 km */
function avisarTransito(v){
  if(!def.avisos)return;
  const t=(rota.transito||[]).find(t=>t.em>v.em&&t.em-v.em<2000&&(t.atraso>=60||t.tipo==="ROAD_CLOSURE"));
  if(!t||v.vistos?.some(p=>dist(p,rota.pts[t.de])<500))return;
  (v.vistos??=[]).push(rota.pts[t.de]);
  const a=t.atraso>=60?`, mais ${tempo(t.atraso)}`:"";
  aviso(`${nomeTransito(t)} daqui a ${metros(t.em-v.em)}${a}`,8000);
  alertar("avisoale",`${nomeTransito(t)} daqui a ${metrosFalados(t.em-v.em)}${a.replace("min","minutos")}`,[{JAM:"transito",ROAD_WORK:"obras",ROAD_CLOSURE:"cortada"}[t.tipo]||"demora",daqui(t.em-v.em),...demora(t.atraso)]);
}
async function refazer(v,calado){
  v.aPedir=true;v.novo=Date.now();
  /* pode voltar a calcular daqui a 4 segundos; se for preciso muitas vezes seguidas, vai espaçando */
  if(!calado){v.vezes=(v.vezes||0)+1;v.espera=[4000,4000,6000,10000][Math.min(v.vezes-1,3)]}
  try{
    const l=await pedir(!calado);let r=l&&l[0];
    /* se escolheste outro trajeto, atualizar o trânsito não te muda de caminho; se saíste dele, começa-se de novo */
    if(l&&v.minha){if(calado){const n=l.map(x=>parecida(rota,x)), k=n.indexOf(Math.max(...n));r=n[k]>=.8?l[k]:null}else v.minha=false}
    if(r&&viagem===v){rota=r;opcoes=[r];v.em=null;v.fora=0;v.contra=0;v.antes=[];if(calado&&v.dito)v.dito={...v.dito,texto:v.dito.p.texto};desenhar();avancar();camara()}}
  catch(e){if(viagem===v&&!calado)aviso("Não consegui recalcular. Tento outra vez a seguir.")}
  finally{v.aPedir=false;if(!calado)v.novo=Date.now()}
}

/* ---------- definições ---------- */
const campos=[...document.querySelectorAll("[data-d]")];
function pintarPaises(){
  $("dpaises").replaceChildren(...[["","Todo o mundo"],...Object.entries(PAISES)].map(([k,n])=>{
    const b=el("button",n);b.setAttribute("aria-pressed",k?def.paises.includes(k):!def.paises.length);
    b.onclick=()=>{def.paises=!k?[]:def.paises.includes(k)?def.paises.filter(x=>x!==k):[...def.paises,k];if(k&&!def.paises.length)def.paises=["PT"];guardar("definicoes",def);pintarPaises()};
    return b}));
}
pintarPaises();
/* Diz quantas portas há nos dados à volta de ti, para se perceber porque não aparecem */
async function contarPortas(){
  const d=$("dportas"), diz=t=>{d.textContent=t};
  if(!eu)return diz("Aparecem ao aproximar");
  if(!emPortugal(eu.p)&&!emEspanha(eu.p))return diz("Aparecem ao aproximar, onde os houver");
  try{
    const l=[...(await portasPerto(eu.p,900)).filter(q=>!corrigida(q.p)),...minhas].map(q=>dist(eu.p,q.p)), n=l.filter(x=>x<200).length, m=l.reduce((a,b)=>Math.min(a,b),1/0);
    diz(n?`Há ${n===1?"1 porta":n+" portas"} com número a menos de 200 m de ti. Aproxima o mapa para ${n===1?"a":"as"} ver.`:m<900?`Não há números registados a menos de 200 m de ti. O mais perto fica a ${metros(m)}.`:"Não há números registados na zona onde estás.");
  }catch(e){diz("Não consegui carregar os números. Vê se tens rede.")}
}
function encherDef(){
  contarPortas();contarRadares();pintarVista();
  for(const c of campos)c.type==="checkbox"?c.checked=c.dataset.d==="leve"?LEVE():c.dataset.d==="predios"?def.predios&&!LEVE():def[c.dataset.d]:c.value=def[c.dataset.d];
  $("dvoz").checked=voz;encherVozes();
  fetch("lista.json").then(r=>r.json()).then(d=>{$("dlista").textContent=`Locais e moradas de ${d.dia.split("-").reverse().join("/")}`}).catch(()=>{});
  $("ntema").textContent=temaIOS?"Automático: o mapa fica claro de dia e escuro a partir do pôr do sol. Os menus seguem o tema do iPhone.":"Automático: claro de dia e escuro a partir do pôr do sol.";
  for(const b of $("temas").children)b.setAttribute("aria-pressed",b.dataset.t===def.tema);
  for(const k of ["caminho","portagens","autoestradas","barcos","terra"])document.querySelector(`[data-d=${k}]`).disabled=!chave;
  $("devitar").hidden=!!chave;estadoTransito();$("dabrir").textContent=chave?"Mudar":"Ligar";
  for(const k of ["casa","trabalho"]){const d=ler(k,null);$("d"+k).textContent=d?d.morada||"Guardado":"Por definir";document.querySelector(`[data-apaga=${k}]`).disabled=!d}
  $("dminhas").textContent=minhas.length?`${minhas.length} no mapa`:"Nenhuma";document.querySelector("[data-apaga=minhas]").disabled=!minhas.length;
  $("dalertas").textContent=alertas.length?`${alertas.length} no mapa`:"Nenhum";document.querySelector("[data-apaga=alertas]").disabled=!alertas.length;
  {const c=ler("estacionado",null);$("destacionado").textContent=c?"Deixado aqui "+haQuanto(c.t):"Ainda não está marcado";document.querySelector("[data-apaga=estacionado]").disabled=!c}
  for(const k of Object.keys(TIPOS)){const c=document.querySelector(`[data-d=av_${k}]`);if(c)c.disabled=!def.meus}
  for(const k of ["radarvezes","cedo"])document.querySelector(`[data-d=${k}]`).disabled=!def.radares&&!def.meus;
  document.querySelector("[data-d=viaverde]").disabled=!def.av_portagem;
  pintarConta();
  const n=ler("recentes",[]).length;$("drecentes").textContent=n?`${n} ${n===1?"guardada":"guardadas"}`:"Nenhuma";document.querySelector("[data-apaga=recentes]").disabled=!n;
}
function encherBonecos(){
  $("bonecos").replaceChildren(...Object.entries(NOMES).map(([k,n])=>{
    const b=el("button");b.dataset.boneco=k;b.setAttribute("aria-pressed",def.boneco===k);
    if(k==="coupe"){const i=el("img");i.alt="";i.src="bonecos/coupe-lado.svg";b.append(i)}
    else if(k==="bolinha"||(sem3d&&k==="seta"))b.innerHTML=BONECOS[k][1](corBoneco());
    else if(!sem3d){const t=el("canvas");t.width=t.height=220;b.append(t)}
    b.append(n);return b}));
  if(!sem3d)abrir3d().then(()=>{if(m3d)for(const t of $("bonecos").querySelectorAll("canvas")){const k=t.parentNode.dataset.boneco;m3d.carregar(k).then(()=>{if(t.isConnected)m3d.desenhar3d(t,k,corBoneco(),215,58,false)}).catch(()=>{})}});
  $("cores").hidden=def.boneco==="coupe"; // o coupé é sempre vermelho
  $("cores").replaceChildren(...Object.entries(CORES).map(([k,[n,c]])=>{const b=el("button"),i=el("i");i.style.background=c;b.append(i);b.dataset.cb=k;b.setAttribute("aria-label",n);b.setAttribute("aria-pressed",def.corBoneco===k);return b}));
}
let mudouRota=false;
/* As definições são uma lista; cada linha abre a sua página */
function pagina(k=""){
  const d=$("definicoes");d.dataset.pg=k;
  for(const s of d.querySelectorAll("section"))s.hidden=k!=="tudo"&&(s.dataset.pg||"")!==k;
  $("dvoltar").hidden=!k;$("dtit").textContent=d.querySelector(`[data-abre=${k||"x"}] b`)?.textContent||"Definições";d.scrollTop=0;
  /* o título da página já diz o mesmo */
  for(const t of d.querySelectorAll("section h2"))t.hidden=t.textContent===$("dtit").textContent;
}
$("dmenu").onclick=e=>{const k=e.target.closest("[data-abre]")?.dataset.abre;if(k){pagina(k);$("dtit").focus()}};
$("dvoltar").onclick=()=>{const k=$("definicoes").dataset.pg;pagina();document.querySelector(`[data-abre=${k}]`)?.focus()};
/* o botão de voltar do telemóvel ou a tecla Esc: primeiro volta à lista */
$("definicoes").oncancel=e=>{if($("definicoes").dataset.pg){e.preventDefault();$("dvoltar").click()}};
$("abredef").onclick=()=>{$("lista").hidden=true;mudouRota=false;encherDef();$("nsensor").textContent={nada:"Sem sensor de movimento: nos túneis, a app não sabe se paraste.",aprender:"Sensor de movimento: a aprender como o carro treme.",pronto:"Sensor de movimento pronto: nos túneis, percebe se paraste."}[estadoSensor()];encherBonecos();pagina();$("definicoes").showModal();$("definicoes").scrollTop=0};
$("fdef").onclick=()=>$("definicoes").close();
/* tocar fora também fecha */
$("definicoes").addEventListener("click",e=>{if(e.target!==$("definicoes"))return;const r=e.target.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)e.target.close()});
$("definicoes").onclose=()=>{if(mudouRota&&destino&&!viagem)calcular();mudouRota=false};
function aplicarLeve(){
  if(mapa){mapa.setPixelRatio(nitidez());mapa._fadeDuration=LEVE()?0:300;const e=pontoEu.getElement();e.dataset.k="";e.replaceChildren();estilo();pintarEu();camara()}
  encherDef();
}
for(const s of document.querySelectorAll("[data-d=somvel],[data-d=somale]"))s.replaceChildren(...Object.entries(SONS).map(([k,[n]])=>{const o=el("option",n);o.value=k;return o}));
$("definicoes").onchange=e=>{
  const c=e.target, k=c.dataset.d;
  if(c===$("dvoz"))return porVoz(c.checked);
  if(!k)return;
  def[k]=c.type==="checkbox"?c.checked:c.value;guardar("definicoes",def);vestir();
  velocidade();
  if(k==="predios"){if(def.predios)def.leve=false;guardar("definicoes",def);aplicarLeve()}
  if(k==="leve")aplicarLeve();
  /* escolher um som é querer ouvi-lo: se estava só a voz, junta-se; se não havia nada, fica só o som */
  if(k==="somvel"||k==="somale"){
    const m=k==="somvel"?"avisovel":"avisoale";if(def[m]==="voz"||def[m]==="nada"){def[m]=def[m]==="voz"?"ambos":"apito";guardar("definicoes",def);encherDef()}
    if(voz){acordar();apitar(def[k],+def.volume,SO==="ios")}else aviso("O som está desligado no altifalante. Liga-o para ouvires os alertas.");
  }
  if((k==="qualvoz"||k==="ritmo"||k==="volume")&&voz){exemplo();encherVozes()}
  if(k==="avisovel"||k==="avisoale"){
    if(!voz)aviso("O som está desligado no altifalante. Liga-o para ouvires os alertas.");
    else k==="avisovel"?alertar(k,"Atenção, o limite é 50",["atencao","lim50"],true,SO==="ios"):alertar(k,"Radar daqui a 200 metros",["radar","a200"],true,SO==="ios");
  }
  if(k==="meus"||k==="radares")encherDef();
  if(k==="ecra"){if(def.ecra)ecraLigado();else if(!viagem){ecra?.release().catch(()=>{});ecra=null}}
  if(k==="portas")estilo();
  if(k==="radares"){radaresNoMapa();if(eu&&def.radares)radares.renovar(eu.p).then(n=>{if(n){radaresNoMapa();contarRadares()}})}
  if(["caminho","portagens","autoestradas","barcos","terra"].includes(k))mudouRota=true;
};
$("definicoes").onclick=e=>{
  const t=e.target.dataset.t;
  if(t){def.tema=t;guardar("definicoes",def);vestir();estilo();return encherDef()}
  const b=e.target.closest("[data-boneco],[data-cb]");
  if(b){
    const s=b.dataset.boneco?"[data-boneco="+(tentar3d=0,def.boneco=b.dataset.boneco)+"]":"[data-cb="+(def.corBoneco=b.dataset.cb)+"]";
    guardar("definicoes",def);encherBonecos();pintarEu();document.querySelector(s).focus({preventScroll:true});return;
  }
  if(e.target.dataset.fixa)return guardarAqui(e.target.dataset.fixa);
  const k=e.target.dataset.apaga;if(k){guardar(k,k==="recentes"||k==="alertas"||k==="minhas"?[]:null);if(k==="minhas"){minhas=[];pintarPlacas();if(portasFeitas)desenharPortas()}if(k==="alertas"){alertas=[];pintarMarcas()}if(k==="estacionado")aArrumar=null;encherDef()}};
$("ouvir").onclick=async()=>{
  const b=$("ouvir");if(!voz){voz=true;guardar("voz",true);$("voz").setAttribute("aria-pressed",true);$("dvoz").checked=true;acordar()}
  b.disabled=true;b.textContent="A carregar…";try{await exemplo()}finally{b.disabled=false;b.textContent="Ouvir"}
};
$("lsilencio").hidden=SO!=="ios";
/* Levar os teus dados para outro aparelho, ou guardá-los antes de instalar outra vez */
const LEVA=["tomtom","verTransito","casa","trabalho","favoritos","minhas","alertas","recentes","definicoes","modo"];
$("dcopiar").onclick=async()=>{
  const o={};for(const k of LEVA){const v=ler(k,null);if(v!=null)o[k]=v}
  const t="RUMO1:"+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))));
  try{await navigator.clipboard.writeText(t);$("dleva").textContent="Copiado. Cola-o já nas Notas e não o partilhes: leva a tua chave e as tuas moradas."}
  catch(e){prompt("Copia este texto e guarda-o nas Notas:",t)}
};
/* Texto só com os números de uma ou mais ruas: junta-os às tuas correções, sem mexer no resto.
   {b:[lon,lat], casa:número, ruas:[{r:rua, m:morada, troca:1 se substitui os números que lá estão, v:[[número,dx,dy],…]}]}, dx e dy em milionésimos de grau */
async function juntarRuas(t){
  const diz=t=>{$("dleva").textContent=t};let o, l=[], velhas=[], casa=null;
  try{
    o=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g,"")),c=>c.charCodeAt(0))));
    for(const {r,m,troca,v} of o.ruas){
      const n=v.map(([n,x,y])=>{const p=[o.b[0]+x/1e6,o.b[1]+y/1e6];if(!p.every(Number.isFinite)||!/^\d{1,5}[A-Z]?$/.test(n))throw 0;return {nome:`${r} ${n}`,morada:m,p,tapa:p,rua:r}});
      if(!n.length)continue;
      l.push(...n);if(!casa&&troca&&o.casa)casa=n.find(d=>d.nome===`${r} ${o.casa}`);
      if(troca){
        const w=t=>simples(t).split(/[^a-z0-9]+/).filter(x=>x&&!/^(rua|r|de|da|do|das|dos)$/.test(x)).join(" "), c=n[0].p, perto=d=>n.some(q=>dist(q.p,d.p)<25);
        for(const d of [...await portasPerto(c,400),...await semNumero(c,400)])if(w(d.rua)===w(r)&&perto(d))velhas.push({nome:d.rua,morada:d.morada,p:d.p,tapa:d.p,rua:d.rua,oculto:true});
      }
    }
    if(!l.length)throw 0;
  }catch(e){diz(navigator.onLine?"Esse texto não está completo. Copia-o outra vez.":"Sem rede. Tenta outra vez quando tiveres.");return}
  const ruas=[...new Set(l.map(d=>d.rua))];
  if(!confirm(`Pôr ${l.length} números em ${ruas.join(" e ")}?${casa?` A tua Casa fica no ${o.casa}.`:""}`))return;
  /* saem as correções antigas destas portas */
  const nova=[...l,...velhas], fica=m=>!nova.some(d=>dist(d.p,m.p)<4||m.tapa&&dist(d.p,m.tapa)<4);
  minhas=[...nova,...minhas.filter(fica)].slice(0,500);guardar("minhas",minhas);
  if(casa)guardar("casa",{nome:FAV.casa,morada:[casa.nome,casa.morada].filter(Boolean).join(", "),p:casa.p});
  pintarPlacas();if(portasFeitas)desenharPortas();encherDef();diz(`${l.length} números guardados.`);
}
$("dcolar").onclick=()=>{
  const t=(prompt("Cola aqui o texto que copiaste:")||"").trim();if(!t)return;
  if(t.startsWith("RUMORUA:"))return juntarRuas(t.slice(8));
  let o;try{if(!t.startsWith("RUMO1:"))throw 0;o=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.slice(6).replace(/\s/g,"")),c=>c.charCodeAt(0))));if(!o||typeof o!=="object")throw 0}
  catch(e){$("dleva").textContent="Esse texto não está completo. Copia-o outra vez.";return}
  if(!confirm("Trocar os dados deste aparelho pelos do texto?"))return;
  for(const k of LEVA)if(k in o)guardar(k,o[k]);
  location.reload();
};
$("dabrir").onclick=()=>{$("definicoes").close();abrirTransito()};

/* ---------- trânsito: chave e botão ---------- */
function abrirTransito(){
  $("tchave").value=chave;$("tver").hidden=!chave;$("tcomo").hidden=!!chave;$("tmapa").checked=verTransito;
  $("testado").textContent="";$("dtransito").showModal();
}
$("tfechar").onclick=()=>$("dtransito").close();
$("tmapa").onchange=()=>{verTransito=$("tmapa").checked;guardar("verTransito",verTransito);camadaTransito()};
$("tguardar").onclick=async()=>{
  const diz=(t,erro)=>{$("testado").className=erro?"erro":"";$("testado").textContent=t};
  const k=$("tchave").value.trim(), usar=()=>{guardar("tomtom",chave=k);queixa=0;camadaTransito();verSat();numerosTT();if(destino&&!viagem)calcular()};
  if(!k){usar();$("dtransito").close();return aviso("Trânsito desligado.")}
  diz("A experimentar a chave…");$("tguardar").disabled=true;
  try{
    /* um percurso curto e um quadrado do mapa: são as duas coisas de que a app precisa */
    const q=encodeURIComponent(k), [a,b]=await Promise.all([fetch(`${TT}routing/1/calculateRoute/38.7139,-9.1393:38.7200,-9.1450/json?key=${q}`),fetch(`${TT}maps/orbis/traffic/flow/raster/tile/12/1944/1569?apiVersion=2&key=${q}`)]);
    const mau=[a,b].find(r=>!r.ok);
    if(mau)return diz(semTransito(mau.status)+(mau.status===401||mau.status===403?" Confirma se a copiaste toda.":""),true);
    verTransito=true;guardar("verTransito",true);usar();$("dtransito").close();aviso("Trânsito ligado.");if($("definicoes").open)estadoTransito();
  }catch(e){diz(navigator.onLine?`O TomTom recusou o pedido. Se limitaste a chave a um domínio, tem de ser ${location.hostname}.`:"Sem rede para experimentar a chave.",true)}
  finally{$("tguardar").disabled=false}
};

/* ---------- instalar ---------- */
let pedido=null;
const instalada=matchMedia("(display-mode:standalone)").matches||navigator.standalone===true;
$("instalar").hidden=instalada;
addEventListener("beforeinstallprompt",e=>{e.preventDefault();pedido=e});
addEventListener("appinstalled",()=>{$("instalar").hidden=true;aviso("Instalada. Abre-a pelo ícone Norteo.")});
$("instalar").onclick=async()=>{
  if(pedido){const p=pedido;pedido=null;p.prompt();return}
  const ios=/iPhone|iPad/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  const passos=ios?["Abre esta página no Safari.","Toca em Partilhar (o quadrado com a seta para cima). Se não o vires, está no menu ⋯.","Escolhe “Adicionar ao ecrã principal” e toca em Adicionar."]
    :/Android/.test(navigator.userAgent)?["Abre esta página no Chrome.","Toca no menu ⋮, no canto de cima.","Escolhe “Instalar app” ou “Adicionar ao ecrã principal”."]
    :["Abre esta página no Chrome ou no Edge.","Carrega no ícone de instalar, à direita na barra do endereço."];
  $("setupios").hidden=SO!=="ios";$("setup").hidden=!/Android/.test(navigator.userAgent);$("ipassos").replaceChildren(...passos.map(t=>el("li",t)));$("comoinstalar").showModal();
};

if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});

/* ---------- atualizar ---------- */
/* igual à versão em sw.js: sobem as duas juntas */
const VERSAO="norteo-v87", nrVersao=v=>v.replace("norteo-v","");
$("dversao").textContent=`Versão ${nrVersao(VERSAO)}`;
async function publicada(){
  const r=await fetch(`sw.js?${Date.now()}`,{cache:"no-store"});if(!r.ok)throw new Error(r.status);
  const v=/VERSION="(norteo-v\d+)"/.exec(await r.text())?.[1];if(!v)throw new Error("versao");return v;
}
/* Instala os ficheiros novos todos e só depois recarrega, para não misturar versões */
async function atualizar(){
  const r=await navigator.serviceWorker?.getRegistration();
  if(r){
    await r.update();const n=r.installing||r.waiting;
    if(n&&n.state!=="activated")await new Promise((ok,mal)=>{const t=setTimeout(()=>mal(new Error("tempo")),45000);const ve=()=>{if(n.state==="activated"){clearTimeout(t);ok()}else if(n.state==="redundant"){clearTimeout(t);mal(new Error("falhou"))}};n.addEventListener("statechange",ve);ve()});
    /* diz ao guarda dos ficheiros para passar à versão nova; se o site ainda estiver a servir a antiga, avisa */
    const v=await new Promise((ok,mal)=>{const m=new MessageChannel();m.port1.onmessage=e=>ok(e.data);setTimeout(()=>mal(new Error("tempo")),8000);r.active.postMessage("usar",[m.port2])});
    if(v===VERSAO)throw new Error("ainda");
  }
  location.reload();
}
async function porAtualizar(b,estado){
  b.disabled=true;estado("A atualizar…");
  try{await atualizar()}catch(e){estado(e.message==="ainda"?"A versão nova ainda está a chegar. Tenta daqui a uns minutos.":"Não consegui atualizar. Vê se tens rede e tenta outra vez.");b.disabled=false}
}
$("datualizar").onclick=async()=>{
  const b=$("datualizar"), estado=t=>{$("dversao").textContent=t};b.disabled=true;estado("A procurar…");
  try{
    if(await publicada()===VERSAO){estado(`Versão ${nrVersao(VERSAO)}. Já tens a mais recente.`);b.disabled=false;return}
  }catch(e){estado("Não consegui ver se há versão nova. Vê se tens rede.");b.disabled=false;return}
  porAtualizar(b,estado);
};
$("novidade").onclick=()=>porAtualizar($("novidade"),t=>{$("btexto").textContent=t});
let calada="";
$("bdepois").onclick=async()=>{$("balao").hidden=true;try{calada=await publicada()}catch(e){}};
let vistoEm=0;
async function haNova(){
  if(document.hidden||Date.now()-vistoEm<6e4)return;
  vistoEm=Date.now();try{const v=await publicada(), ha=v!==VERSAO;$("abredef").classList.toggle("nova",ha);$("balao").hidden=!ha||v===calada}catch(e){vistoEm=0}
}
setTimeout(haNova,2000);document.addEventListener("visibilitychange",haNova);setInterval(haNova,6e5);

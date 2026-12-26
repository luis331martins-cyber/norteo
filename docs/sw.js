/* Service worker do Norteo: guarda só os ficheiros da app. Mapa, moradas e percursos vão sempre à rede.
   Ao mudar ficheiros, sobe a versão. O nome começa por "norteo-" para não se misturar com as outras apps deste endereço. */
const VERSION="norteo-v87";
const SHELL=["./","gps.js","rota.js","bonecos.js","limites.js","icones.js","bonecos3d.js","bonecos/coupe-tras.svg","bonecos/coupe-cima.svg","bonecos/coupe-lado.svg","estilo.js","alertas.js","conta.js","portas.js","locais.js","fotos.js","transito.js","vozes.js","movimento.js","radares.js","radares.json","portagens.js","portagens.json","firebase-config.js","lib/three.module.min.js","lib/maplibre-gl.js","lib/maplibre-gl.css","manifest.json","icons/simbolo8.svg","icons/simbolo8-180.png","icons/simbolo8-192.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting())));
/* A app abre sempre na versão que está em uso; a nova fica guardada ao lado, a app avisa, e só se passa para ela
   quando se toca em Atualizar. A versão em uso fica escrita em "norteo-estado". */
const ESTADO="norteo-estado", MINIMA=58; // sobe MINIMA só se uma versão antiga deixar de poder funcionar
async function emUso(){
  const v=await (await (await caches.open(ESTADO)).match("versao"))?.text();
  return v&&+v.slice(8)>=MINIMA&&await caches.has(v)?v:VERSION;
}
async function usar(v){
  await (await caches.open(ESTADO)).put("versao",new Response(v));
  for(const k of await caches.keys())if(k.startsWith("norteo-")&&k!==v&&k!==VERSION&&k!==ESTADO)await caches.delete(k);
}
self.addEventListener("activate",e=>e.waitUntil(emUso().then(usar).then(()=>self.clients.claim())));
self.addEventListener("message",e=>{if(e.data==="usar")e.waitUntil(usar(VERSION).then(()=>e.ports[0]?.postMessage(VERSION)))});
const DA_APP=new Set(SHELL.map(u=>new URL(u,self.location).pathname));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==location.origin||/\.(apk|mobileconfig)|\/sw\.js/.test(e.request.url))return;
  const pagina=e.request.mode==="navigate", nosso=pagina||DA_APP.has(u.pathname);
  /* Os ficheiros da app saem todos da mesma versão guardada. O resto (moradas, locais, vozes) vai primeiro à rede,
     com "no-cache" para perguntar sempre ao site se mudou, e usa a cópia guardada se não houver rede. */
  e.respondWith((async()=>{
    const c=await caches.open(await emUso()), copia=()=>c.match(pagina?"./":e.request,{ignoreSearch:true});
    if(nosso){const h=await copia();if(h)return h}
    try{const r=await fetch(e.request,{cache:"no-cache"});if(r.ok&&!nosso)e.waitUntil(c.put(e.request,r.clone()));return r}
    catch(x){return await copia()||Response.error()}
  })());
});

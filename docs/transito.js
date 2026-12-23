/* O que se passa na estrada, com os dados do TomTom (só com a chave de cada um): filas, acidentes, cortes e obras.
   Traz a lista à volta de um ponto; o desenho no mapa é feito em gps.js, com marcadores nossos, de pé. */
const LADO=[.24,.19]; // graus para cada lado: cerca de 20 km
const CAMPOS="{incidents{type,geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,delay,from,to,roadNumbers}}}";
/* número do TomTom -> [nome, importância, cor, desenho] */
const FILA='<path d="m5.500 11 1.500-4.200q.4-1 1.500-1h7q1.100 0 1.500 1l1.500 4.200q1.500.5 1.500 2V17h-2.200v1.700h-2V17H8.200v1.700h-2V17H4v-4q0-1.500 1.500-2Z" fill="#fff"/><path d="m7.600 10.400 1-2.900h6.800l1 2.900Z" fill="var(--c)"/><circle cx="7.300" cy="13.700" r="1.100" fill="var(--c)"/><circle cx="16.700" cy="13.700" r="1.100" fill="var(--c)"/>';
const PERIGO='<path d="M12 4.500 20.500 19h-17Z" fill="#fff" stroke="#fff" stroke-width="1.500" stroke-linejoin="round"/><path d="M12 9.500v4.500" stroke="var(--c)" stroke-width="2.200" stroke-linecap="round"/><circle cx="12" cy="16.700" r="1.300" fill="var(--c)"/>';
const CORTE='<path d="M5.500 12h13" stroke="#fff" stroke-width="4.500" stroke-linecap="round"/>';
const OBRAS='<path d="M10.500 5h3l3.500 12H7Z" fill="#fff"/><path d="M9 10.500h6M8 14.300h8" stroke="var(--c)" stroke-width="1.800"/><path d="M5 18.500h14" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/>';
const TIPOS={1:["Acidente",90,"#c5221f",PERIGO],3:["Perigo na estrada",70,"#e8590c",PERIGO],5:["Gelo na estrada",70,"#1c7ed6",PERIGO],6:["Trânsito",50,"",FILA],7:["Via cortada",40,"#e8590c",CORTE],
  8:["Estrada cortada",60,"#c5221f",CORTE],9:["Obras",20,"#e8590c",OBRAS],11:["Estrada inundada",80,"#1c7ed6",PERIGO],14:["Carro avariado",65,"#e8590c",PERIGO]};
const FORCA={1:"#d99400",2:"#ea6a00",3:"#b3120e"};
export const minutos=s=>s<3600?`${Math.max(1,Math.round(s/60))} min`:`${Math.floor(s/3600)} h ${String(Math.round(s%3600/60)).padStart(2,"0")}`;
export const desenho=q=>`<svg viewBox="0 0 24 24" aria-hidden="true" style="--c:${q.cor}">${TIPOS[q.tipo][3]}</svg>`;
export async function problemas(base,chave,[lon,lat]){
  const c=[lon-LADO[0],lat-LADO[1],lon+LADO[0],lat+LADO[1]].map(x=>x.toFixed(4)).join(","), a=new AbortController(), t=setTimeout(()=>a.abort(),12000);
  try{
    const r=await fetch(`${base}traffic/services/5/incidentDetails?bbox=${c}&fields=${encodeURIComponent(CAMPOS)}&language=pt-PT&timeValidityFilter=present&key=${encodeURIComponent(chave)}`,{signal:a.signal});
    if(!r.ok)throw new Error(r.status);
    const l=(await r.json()).incidents;if(!Array.isArray(l))throw new Error("resposta");
    return l.flatMap(i=>{
      const p=i.properties||{}, tipo=p.iconCategory, g=i.geometry||{}, pts=g.type==="Point"?[g.coordinates]:g.coordinates||[], atraso=p.delay||0;
      if(!TIPOS[tipo]||!pts.length||tipo===6&&atraso<60)return [];
      const [nome,peso,cor]=TIPOS[tipo];
      return [{tipo,nome,atraso,pts,p:pts[pts.length>>1],cor:cor||FORCA[p.magnitudeOfDelay]||FORCA[2],peso:peso+Math.min(60,atraso/30),de:p.from||"",ate:p.to||"",vias:(p.roadNumbers||[]).join(", ")}];
    }).sort((x,y)=>y.peso-x.peso);
  }finally{clearTimeout(t)}
}
/* frase para quando se toca no marcador */
export function frase(q){
  const onde=[q.vias&&`na ${q.vias}`,q.de&&q.ate&&q.de!==q.ate?`entre ${q.de} e ${q.ate}`:q.de&&`em ${q.de}`].filter(Boolean).join(", ");
  return `${q.nome}${onde?" "+onde:""}.${q.atraso>=60?` Mais ${minutos(q.atraso)} do que o normal.`:""}`;
}

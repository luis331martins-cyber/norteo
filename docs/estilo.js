/* Aspeto do mapa: parte do estilo "liberty" do OpenFreeMap e pinta-o de novo, limpo, para as estradas e o percurso saltarem à vista */
const CLARO={fundo:"#f6f6f7",zona:"#eeeef0",verde:"#d3e9cf",agua:"#a9d8ea",est:"#ffffff",estB:"#cfcfd4",pri:"#ffe7a6",priB:"#d9b968",auto:"#ffc58a",autoB:"#d6924e",pe:"#e4e4e7",letra:"#3c3c40",halo:"#ffffff",terra:"#26262a",fronteira:"#b9b9bf",comboio:"#d6d6da"};
const ESCURO={fundo:"#121214",zona:"#19191b",verde:"#16281c",agua:"#12303f",est:"#5a5a61",estB:"#060607",pri:"#7c7c85",priB:"#060607",auto:"#a08f6a",autoB:"#060607",pe:"#303034",letra:"#e9e9ec",halo:"#0c0c0e",terra:"#c9c9cf",fronteira:"#55555b",comboio:"#303034"};
/* com o trânsito ligado, as estradas principais ficam em cinzento: amarelo, laranja e vermelho querem sempre dizer trânsito */
const NEUTRO={claro:{pri:"#dde1e7",priB:"#a4aab5",auto:"#c2c8d2",autoB:"#828a98"},escuro:{auto:"#9397a3"}};
const FORA=/^(natural_earth|building-3d|road_area_pattern|landcover_wetland|park_outline)$|hatching/;
/* estradas mais largas do que no original, para se verem bem ao volante */
const largar=(w,k)=>Array.isArray(w)&&w[0]==="interpolate"?w.map((x,i)=>i>3&&i%2===0&&typeof x==="number"?x*k:x):w;
/* Fotografias de Portugal continental (Direção-Geral do Território), sem chave: ao perto as aéreas de 2025, ao longe o satélite de 2023,
   porque as de 2025 só aparecem ao perto. Ficam transparentes fora da fronteira. No resto do mundo, o satélite do TomTom, com a chave. */
const WMS="SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&STYLES=&SRS=EPSG:3857&TRANSPARENT=TRUE&WIDTH=512&HEIGHT=512&BBOX={bbox-epsg-3857}&FORMAT=image/vnd.jpeg-png&LAYERS=";
export const continente=([x,y])=>x>-9.55&&x<-6.18&&y>36.93&&y<42.16;
export function satelite(estilo,{pt,chave,noite}){
  const fora=[], luz=noite?{"raster-brightness-max":.7}:{};
  if(chave){estilo.sources.sattt={type:"raster",tiles:[`https://api.tomtom.com/map/1/tile/sat/main/{z}/{x}/{y}.jpg?key=${encodeURIComponent(chave)}`],tileSize:256,maxzoom:19,attribution:"© TomTom"};fora.push({id:"sattt",type:"raster",source:"sattt",paint:luz})}
  if(pt){
    const b={type:"raster",tileSize:512,bounds:[-9.6,36.9,-6.15,42.2],attribution:"Fotografia: DGT 2025 e 2023"};
    estilo.sources.satlonge={...b,tiles:["https://ortos.dgterritorio.gov.pt/wms/ortosat2023?"+WMS+"ortoSat2023-CorVerdadeira"],minzoom:6,maxzoom:13};
    estilo.sources.satperto={...b,tiles:["https://cartografia.dgterritorio.gov.pt/wms/ortos2025?"+WMS+"Ortos2025-RGB"],minzoom:14,maxzoom:19};
    fora.push({id:"satlonge",type:"raster",source:"satlonge",maxzoom:14,paint:luz},{id:"satperto",type:"raster",source:"satperto",minzoom:14,paint:luz});
  }
  /* a fotografia por cima das zonas pintadas; as estradas ficam só sugeridas e os nomes a branco */
  const cheias=estilo.layers.filter(l=>l.type==="background"||l.type==="fill"), resto=estilo.layers.filter(l=>!cheias.includes(l)&&!(l.type==="line"&&/casing|path|rail/.test(l.id)));
  for(const l of resto){
    if(l.type==="line")l.paint={...l.paint,"line-color":l["source-layer"]==="transportation"?"#ffffff":l.paint["line-color"],"line-opacity":l["source-layer"]==="transportation"?.28:.6};
    else if(l.type==="symbol"&&!/shield/.test(l.id))Object.assign(l.paint,{"text-color":l.id==="portas"?"#ffe08a":"#ffffff","text-halo-color":"#0a0f2a","text-halo-width":1.8});
  }
  estilo.layers=[...cheias,...fora,...resto];
  return estilo;
}
export function vestirMapa(_,estilo,noite,portas=true,neutro=false){
  const c={...noite?ESCURO:CLARO,...neutro?NEUTRO[noite?"escuro":"claro"]:{}};
  estilo.layers=estilo.layers.filter(l=>!FORA.test(l.id)&&(portas||!/^poi_r(7|20)$/.test(l.id)));
  for(const l of estilo.layers){
    const p=l.paint||={}, de=l["source-layer"], id=l.id;
    if(l.type==="background")p["background-color"]=c.fundo;
    else if(l.type==="fill"){
      const cor=de==="water"?c.agua:/wood|grass|park|pitch|track|cemetery/.test(id)?c.verde:/ice|sand/.test(id)?c.fundo:c.zona;
      l.paint={"fill-color":cor};
    }
    else if(l.type==="line"){
      if(de==="waterway")p["line-color"]=c.agua;
      else if(de==="boundary")p["line-color"]=c.fronteira;
      else if(de==="aeroway")p["line-color"]=c.zona;
      else if(/rail/.test(id))p["line-color"]=c.comboio;
      else if(/path/.test(id))p["line-color"]=c.pe;
      else if(de==="transportation"){
        const t=/motorway/.test(id)?"auto":/trunk|primary|secondary/.test(id)?"pri":"est";
        p["line-color"]=c[/casing/.test(id)?t+"B":t];p["line-width"]=largar(p["line-width"],t==="est"?1.15:1.3);
        if(/tunnel/.test(id))p["line-opacity"]=.55;
        l.layout={...l.layout,"line-join":"round"};
      }
    }
    else if(l.type==="symbol"){
      if(/name/.test(JSON.stringify(l.layout?.["text-field"]||"")))l.layout["text-field"]=["coalesce",["get","name:pt"],["get","name"]];
      if(/shield/.test(id))continue;
      Object.assign(p,{"text-color":/^(label|airport)/.test(id)||de==="water_name"||de==="waterway"?c.terra:c.letra,"text-halo-color":c.halo,"text-halo-width":1.6,"text-halo-blur":0});
      if(/highway-name-(minor|major)/.test(id)&&l.layout)l.layout["text-size"]=["interpolate",["linear"],["zoom"],13,12,17,16];
      if(de==="poi")p["icon-opacity"]=noite?.75:.9;
    }
  }
  /* números das portas, ao perto; ficam atrás dos nomes das ruas, que têm prioridade */
  const fonte=estilo.layers.find(l=>l["source-layer"]==="building")?.source, onde=estilo.layers.findIndex(l=>/^poi_/.test(l.id));
  if(portas&&fonte)estilo.layers.splice(onde<0?estilo.layers.length:onde,0,{id:"portas",type:"symbol",source:fonte,"source-layer":"housenumber",minzoom:16,
    layout:{"text-field":["get","housenumber"],"text-font":["Noto Sans Bold"],"text-size":["interpolate",["linear"],["zoom"],16,11,18,13],"text-padding":8},
    paint:{"text-color":noite?"#b4b4ba":"#6a6a70","text-halo-color":c.halo,"text-halo-width":1.6}});
  return estilo;
}

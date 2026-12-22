/* Faz os PNG do símbolo a partir de docs/icons/simbolo8.svg, para o site, o iPhone e a app do rádio. Precisa do playwright.
   Uso: node ferramentas/icones.mjs */
import {createRequire} from 'module';import fs from 'fs';
const {chromium}=createRequire('/')('playwright'), R=new URL('..',import.meta.url).pathname, svg=fs.readFileSync(R+'docs/icons/simbolo8.svg','utf8');
const b=await chromium.launch(), p=await b.newPage();
const f=async(s,n,...onde)=>{await p.setViewportSize({width:n,height:n});await p.setContent(`<body style="margin:0">${s.replace('<svg',`<svg style="display:block" width="${n}" height="${n}"`)}`);const d=await p.screenshot({omitBackground:true});for(const o of onde)fs.writeFileSync(R+o,d)};
await f(svg,180,'docs/icons/simbolo8-180.png','docs/apple-touch-icon.png');
for(const n of [192,512])await f(svg,n,`docs/icons/simbolo8-${n}.png`);
await f(svg,144,'android/res/mipmap-xxhdpi/icone.png');
/* o Android recorta o símbolo: o fundo enche tudo e o desenho fica na zona segura */
const tudo=svg.slice(svg.indexOf('<g id="tudo">'),svg.lastIndexOf('</svg>'));
await f(svg.replace(tudo,''),432,'android/res/mipmap-xxxhdpi/icone_fundo.png');
await f(svg.slice(0,svg.indexOf('</defs>')+7)+`<g transform="translate(256 262) scale(.68) translate(-256 -256)">${tudo}</g></svg>`,432,'android/res/mipmap-xxxhdpi/icone_seta.png');
await b.close();

const fs = require('fs');
const fk = require('fontkit');
const { Resvg } = require('@resvg/resvg-js');

const path = require('path');
const FONT_DIR = process.env.NAL_FONT_DIR || path.join(__dirname, 'fonts');
const F = {
  black: path.join(FONT_DIR, 'Fraunces_900Black.ttf'),
  bold:  path.join(FONT_DIR, 'Fraunces_700Bold.ttf'),
  sansB: path.join(FONT_DIR, 'DMSans_700Bold.ttf'),
  sansR: path.join(FONT_DIR, 'DMSans_400Regular.ttf'),
};
const fonts = { black: fk.openSync(F.black), bold: fk.openSync(F.bold), sansB: fk.openSync(F.sansB), sansR: fk.openSync(F.sansR) };
const fontFiles = Object.values(F);

// Brand — Café Editorial
const C = { papel:'#F3EAD8', espresso:'#2A1E16', terracota:'#C8553D', marigold:'#F2A93B', salvia:'#7E8B5A' };
const W = 1080, H = 1350;

function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function measure(font, text, size){ const r=font.layout(text); let w=0; for(const g of r.glyphs) w+=g.advanceWidth; return w/font.unitsPerEm*size; }
function wrap(font, text, size, maxW){
  const words=text.split(' '); const lines=[]; let cur='';
  for(const wd of words){ const t=cur?cur+' '+wd:wd; if(measure(font,t,size)>maxW && cur){ lines.push(cur); cur=wd; } else cur=t; }
  if(cur) lines.push(cur); return lines;
}

function slideCover(){
  const title='Estos 3 prompts hacen tu mañana en 10 min';
  const lines=wrap(fonts.black,title,96,W-180);
  let ty=430; const tspans=lines.map(l=>{const s=`<text x="90" y="${ty}" font-family="Fraunces" font-weight="900" font-size="96" fill="${C.espresso}">${esc(l)}</text>`;ty+=110;return s;}).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.papel}"/>
  <rect x="0" y="0" width="16" height="${H}" fill="${C.terracota}"/>
  <text x="90" y="150" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${C.terracota}">NO [AI] LÍMITES</text>
  <text x="90" y="250" font-family="Fraunces" font-weight="900" font-size="46" fill="${C.salvia}">Educar · IA sin miedo</text>
  ${tspans}
  <rect x="90" y="${ty+10}" width="150" height="12" fill="${C.marigold}"/>
  <text x="90" y="1230" font-family="DM Sans" font-weight="700" font-size="40" fill="${C.espresso}">@noailimites.ia</text>
  <text x="760" y="1230" font-family="DM Sans" font-weight="400" font-size="34" fill="${C.terracota}">desliza →</text>
  </svg>`;
}

function slideValue(){
  const title='La bandeja de entrada';
  const prompt='"Resume estos correos en 3 bullets y dime cuáles necesitan respuesta hoy."';
  const body='Pega tus correos debajo. En segundos sabes qué es urgente y qué puede esperar.';
  const tl=wrap(fonts.black,title,72,W-330);
  let tyt=245; const titleSpans=tl.map(l=>{const sp=`<text x="300" y="${tyt}" font-family="Fraunces" font-weight="900" font-size="72" fill="${C.espresso}">${esc(l)}</text>`;tyt+=82;return sp;}).join('');
  const pl=wrap(fonts.bold,prompt,40,W-260);
  const bl=wrap(fonts.sansR,body,38,W-180);
  let py=690; const promptSpans=pl.map(l=>{const sp=`<text x="130" y="${py}" font-family="Fraunces" font-weight="700" font-size="40" font-style="italic" fill="${C.terracota}">${esc(l)}</text>`;py+=54;return sp;}).join('');
  const boxH=pl.length*54+70;
  let by=py+70; const bodySpans=bl.map(l=>{const sp=`<text x="90" y="${by}" font-family="DM Sans" font-weight="400" font-size="38" fill="${C.espresso}">${esc(l)}</text>`;by+=52;return sp;}).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.papel}"/>
  <rect x="0" y="0" width="16" height="${H}" fill="${C.terracota}"/>
  <circle cx="180" cy="215" r="80" fill="${C.terracota}"/>
  <text x="180" y="248" text-anchor="middle" font-family="Fraunces" font-weight="900" font-size="90" fill="${C.papel}">1</text>
  ${titleSpans}
  <rect x="90" y="600" width="${W-180}" height="${boxH}" rx="24" fill="none" stroke="${C.terracota}" stroke-width="4"/>
  ${promptSpans}
  ${bodySpans}
  <text x="90" y="1230" font-family="DM Sans" font-weight="700" font-size="40" fill="${C.espresso}">@noailimites.ia</text>
  </svg>`;
}

function slideCTA(){
  const title='Guárdalo pa’ cuando lo necesites';
  const lines=wrap(fonts.black,title,100,W-180);
  let ty=520; const spans=lines.map((l,i)=>{const fill=i===lines.length-1?C.marigold:C.papel;const s=`<text x="90" y="${ty}" font-family="Fraunces" font-weight="900" font-size="100" fill="${fill}">${esc(l)}</text>`;ty+=116;return s;}).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.espresso}"/>
  <rect x="0" y="0" width="16" height="${H}" fill="${C.marigold}"/>
  <text x="90" y="160" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${C.marigold}">NO [AI] LÍMITES</text>
  ${spans}
  <rect x="90" y="${ty+10}" width="180" height="12" fill="${C.terracota}"/>
  <text x="90" y="${ty+140}" font-family="DM Sans" font-weight="400" font-size="42" fill="${C.papel}">Bandeja → resumir. Cobro → redactar.</text>
  <text x="90" y="${ty+195}" font-family="DM Sans" font-weight="400" font-size="42" fill="${C.papel}">Tareas → priorizar. 3 frases, media hora menos.</text>
  <text x="90" y="1200" font-family="DM Sans" font-weight="700" font-size="52" fill="${C.marigold}">Sígueme pa’ más IA en cristiano</text>
  <text x="90" y="1270" font-family="DM Sans" font-weight="700" font-size="44" fill="${C.papel}">@noailimites.ia</text>
  </svg>`;
}

const slides = { '01_cover': slideCover(), '02_valor': slideValue(), '03_cta': slideCTA() };
for(const [name,svg] of Object.entries(slides)){
  const r = new Resvg(svg, { font: { fontFiles, loadSystemFonts:false, defaultFontFamily:'DM Sans' }, fitTo:{ mode:'width', value:1080 } });
  fs.writeFileSync(`NAL_carrusel01_${name}.png`, r.render().asPng());
  console.log('rendered', name);
}
console.log('DONE');

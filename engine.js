// NAL Render Engine — carrusel JSON -> PNG/JPEG buffers (marca Café Editorial)
const fk = require('fontkit');
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');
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

const C = { papel:'#F3EAD8', espresso:'#2A1E16', terracota:'#C8553D', marigold:'#F2A93B', salvia:'#7E8B5A', ocre:'#D9A441' };
const W = 1080, H = 1350, M = 90;

const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const measure = (font, text, size) => { const r=font.layout(text); let w=0; for(const g of r.glyphs) w+=g.advanceWidth; return w/font.unitsPerEm*size; };
function wrap(font, text, size, maxW){
  const words=String(text).split(' '); const lines=[]; let cur='';
  for(const wd of words){ const t=cur?cur+' '+wd:wd; if(measure(font,t,size)>maxW && cur){ lines.push(cur); cur=wd; } else cur=t; }
  if(cur) lines.push(cur); return lines;
}
// Auto-fit: shrink font until it fits in maxLines
function fitTitle(font, text, startSize, maxW, maxLines){
  let size=startSize;
  while(size>36){ const lines=wrap(font,text,size,maxW); if(lines.length<=maxLines) return {size,lines}; size-=4; }
  return {size, lines:wrap(font,text,size,maxW)};
}

function svgTag(inner, bg){ return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${inner}</svg>`; }

// ---------- Slide templates by rol ----------
function coverSlide(c, l){
  const {size,lines}=fitTitle(fonts.black, l.titulo||c.hook, 100, W-2*M, 4);
  let ty=440-(lines.length-2)*Math.max(0,(size*1.15)/2);
  ty=Math.max(ty,360);
  const spans=lines.map(t=>{const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${size}" fill="${C.espresso}">${esc(t)}</text>`;ty+=size*1.15;return s;}).join('');
  const inner=`
  <rect x="0" y="0" width="16" height="${H}" fill="${C.terracota}"/>
  <text x="${M}" y="150" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${C.terracota}">NO [AI] LÍMITES</text>
  <text x="${M}" y="250" font-family="Fraunces" font-weight="900" font-size="46" fill="${C.salvia}">${esc(c.pilar||'')}</text>
  ${spans}
  <rect x="${M}" y="${ty+10}" width="150" height="12" fill="${C.marigold}"/>
  <text x="${M}" y="1230" font-family="DM Sans" font-weight="700" font-size="40" fill="${C.espresso}">@noailimites.ia</text>
  <text x="760" y="1230" font-family="DM Sans" font-weight="400" font-size="34" fill="${C.terracota}">desliza →</text>`;
  return svgTag(inner, C.papel);
}

function valueSlide(c, l, idx){
  const hasNum = /^\d+\s*[·.\-]/.test(l.titulo||'') || l.n>1;
  const num = (l.titulo.match(/^(\d+)/)||[])[1] || String(idx);
  const title = (l.titulo||'').replace(/^\d+\s*[·.\-]\s*/,'');
  // detect quote in cuerpo
  const body = l.cuerpo||'';
  const qMatch = body.match(/"([^"]+)"/);
  const quote = qMatch ? qMatch[0] : null;
  const rest = quote ? body.replace(quote,'').trim() : body;
  const tf = fitTitle(fonts.black, title, 72, W-330, 3);
  let tyt=200; const titleSpans=tf.lines.map(t=>{const s=`<text x="300" y="${tyt}" font-family="Fraunces" font-weight="900" font-size="${tf.size}" fill="${C.espresso}">${esc(t)}</text>`;tyt+=tf.size*1.12;return s;}).join('');
  let inner=`
  <rect x="0" y="0" width="16" height="${H}" fill="${C.terracota}"/>
  <circle cx="180" cy="205" r="80" fill="${C.terracota}"/>
  <text x="180" y="238" text-anchor="middle" font-family="Fraunces" font-weight="900" font-size="90" fill="${C.papel}">${esc(num)}</text>
  ${titleSpans}`;
  let y = 600;
  if(quote){
    const pl=wrap(fonts.bold, quote, 40, W-260);
    const boxH=pl.length*54+70;
    inner+=`<rect x="${M}" y="${y}" width="${W-2*M}" height="${boxH}" rx="24" fill="none" stroke="${C.terracota}" stroke-width="4"/>`;
    let py=y+90; inner+=pl.map(t=>{const s=`<text x="130" y="${py}" font-family="Fraunces" font-weight="700" font-size="40" font-style="italic" fill="${C.terracota}">${esc(t)}</text>`;py+=54;return s;}).join('');
    y = y+boxH+90;
  }
  if(rest){
    const bl=wrap(fonts.sansR, rest, 40, W-2*M);
    let by=y+40; inner+=bl.map(t=>{const s=`<text x="${M}" y="${by}" font-family="DM Sans" font-weight="400" font-size="40" fill="${C.espresso}">${esc(t)}</text>`;by+=56;return s;}).join('');
  }
  inner+=`<text x="${M}" y="1230" font-family="DM Sans" font-weight="700" font-size="40" fill="${C.espresso}">@noailimites.ia</text>`;
  return svgTag(inner, C.papel);
}

function recapSlide(c, l){
  const tf=fitTitle(fonts.black, l.titulo||'Guárdalo', 84, W-2*M, 3);
  let ty=360; const titleSpans=tf.lines.map(t=>{const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${tf.size}" fill="${C.espresso}">${esc(t)}</text>`;ty+=tf.size*1.12;return s;}).join('');
  const bl=wrap(fonts.sansR, l.cuerpo||'', 42, W-2*M);
  let by=ty+70; const bodySpans=bl.map(t=>{const s=`<text x="${M}" y="${by}" font-family="DM Sans" font-weight="400" font-size="42" fill="${C.espresso}">${esc(t)}</text>`;by+=58;return s;}).join('');
  const inner=`
  <rect x="0" y="0" width="16" height="${H}" fill="${C.marigold}"/>
  <text x="${M}" y="180" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${C.terracota}">📌 GUÁRDALO</text>
  ${titleSpans}
  <rect x="${M}" y="${ty+20}" width="150" height="12" fill="${C.terracota}"/>
  ${bodySpans}
  <text x="${M}" y="1230" font-family="DM Sans" font-weight="700" font-size="40" fill="${C.espresso}">@noailimites.ia</text>`;
  return svgTag(inner, C.papel);
}

function ctaSlide(c, l){
  const title=l.titulo||'Síguenos';
  const tf=fitTitle(fonts.black, title, 100, W-2*M, 4);
  let ty=440; const titleSpans=tf.lines.map((t,i)=>{const fill=i===tf.lines.length-1?C.marigold:C.papel;const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${tf.size}" fill="${fill}">${esc(t)}</text>`;ty+=tf.size*1.15;return s;}).join('');
  const bl=wrap(fonts.sansR, l.cuerpo||'', 42, W-2*M);
  let by=ty+80; const bodySpans=bl.map(t=>{const s=`<text x="${M}" y="${by}" font-family="DM Sans" font-weight="400" font-size="42" fill="${C.papel}">${esc(t)}</text>`;by+=58;return s;}).join('');
  const inner=`
  <rect x="0" y="0" width="16" height="${H}" fill="${C.marigold}"/>
  <text x="${M}" y="160" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${C.marigold}">NO [AI] LÍMITES</text>
  ${titleSpans}
  <rect x="${M}" y="${ty+20}" width="180" height="12" fill="${C.terracota}"/>
  ${bodySpans}
  <text x="${M}" y="1270" font-family="DM Sans" font-weight="700" font-size="46" fill="${C.papel}">@noailimites.ia</text>`;
  return svgTag(inner, C.espresso);
}

function renderSlideSVG(carousel, lamina, idx){
  const rol=(lamina.rol||'').toLowerCase();
  if(rol==='cover'||idx===1) return coverSlide(carousel, lamina);
  if(rol==='recap') return recapSlide(carousel, lamina);
  if(rol==='cta') return ctaSlide(carousel, lamina);
  return valueSlide(carousel, lamina, idx);
}

function svgToPng(svg){
  const r=new Resvg(svg, { font:{ fontFiles, loadSystemFonts:false, defaultFontFamily:'DM Sans' }, fitTo:{ mode:'width', value:W } });
  return r.render().asPng();
}

// PNG buffer -> JPEG buffer (IG Content API rechaza PNG). Fondo blanco por si acaso.
function pngToJpeg(pngBuffer, quality=90){
  return sharp(pngBuffer).flatten({ background:'#F3EAD8' }).jpeg({ quality, progressive:true, chromaSubsampling:'4:4:4' }).toBuffer();
}

// Main sync: carousel JSON -> [{n, rol, png:Buffer}]
function renderCarousel(carousel){
  return (carousel.laminas||[]).map((l,i)=>{
    const idx=l.n||i+1;
    const svg=renderSlideSVG(carousel, l, idx);
    return { n:idx, rol:l.rol||'valor', png:svgToPng(svg) };
  });
}

// Async: carousel JSON -> [{n, rol, buffer, contentType, ext}] en el formato pedido
async function renderCarouselOut(carousel, { format='jpeg', quality=90 } = {}){
  const slides = renderCarousel(carousel);
  if(format==='png'){
    return slides.map(s => ({ n:s.n, rol:s.rol, buffer:s.png, contentType:'image/png', ext:'png' }));
  }
  return Promise.all(slides.map(async s => ({
    n:s.n, rol:s.rol, buffer: await pngToJpeg(s.png, quality), contentType:'image/jpeg', ext:'jpg'
  })));
}

module.exports = { renderCarousel, renderCarouselOut, renderSlideSVG, svgToPng, pngToJpeg };

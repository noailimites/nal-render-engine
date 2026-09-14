// NAL Render Engine v3 — carrusel JSON -> PNG/JPEG (marca Café Editorial)
// Novedad v2: sistema de VARIANTES para romper la monotonía del feed.
//   · Temas de color por pilar (rotan entre 2 fondos por pilar => grid vivo)
//   · 5 layouts de portada: bigtype · numeral · statement · block · index
//   · Selección automática de layout por señales del contenido (nº, largo)
//   · Overrides opcionales por JSON: { theme, layout, seq }
//   · Auto-fit conservado (nada se corta)
// Compatible: mismo JSON de carrusel; mismos exports que engine.js.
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

const C = { papel:'#F3EAD8', crema2:'#EADFC7', espresso:'#2A1E16', terracota:'#C8553D', marigold:'#F2A93B', salvia:'#7E8B5A', ocre:'#D9A441', ciruela:'#6E4555' };
const W = 1080, H = 1350, M = 90;

// ---------- TEMAS (fondo de portada + tintas) ----------
const THEMES = {
  papel:     { bg:C.papel,     ink:C.espresso, kicker:C.terracota, pil:C.salvia,    accent:C.marigold,  sub:C.terracota, edge:C.terracota },
  espresso:  { bg:C.espresso,  ink:C.papel,    kicker:C.marigold,  pil:C.marigold,  accent:C.terracota, sub:C.marigold,  edge:C.terracota },
  terracota: { bg:C.terracota, ink:C.papel,    kicker:C.papel,     pil:C.marigold,  accent:C.marigold,  sub:C.papel,     edge:C.espresso },
  ciruela:   { bg:C.ciruela,   ink:C.papel,    kicker:C.marigold,  pil:C.marigold,  accent:C.marigold,  sub:C.papel,     edge:C.marigold },
  salvia:    { bg:C.salvia,    ink:C.espresso, kicker:C.espresso,  pil:C.papel,     accent:C.espresso,  sub:C.espresso,  edge:C.espresso },
  marigold:  { bg:C.marigold,  ink:C.espresso, kicker:C.espresso,  pil:C.terracota, accent:C.terracota, sub:C.espresso,  edge:C.espresso },
};
// Cada pilar tiene una PAREJA de fondos; se alterna por seq => piezas seguidas del mismo pilar no se repiten.
const PILAR_GROUNDS = {
  'Educar':           ['papel','salvia'],
  'Inspirar':         ['terracota','ciruela'],
  'Vender':           ['espresso','marigold'],
  'Detrás de cámara': ['salvia','papel'],
  'Anuncio':          ['marigold','terracota'],
};
function hashStr(s){ let h=0; s=String(s||''); for(let i=0;i<s.length;i++){ h=(h*31 + s.charCodeAt(i))>>>0; } return h; }

// Resuelve tema + layout de la portada a partir del carrusel.
function resolveStyle(c){
  const pilar = String(c.pilar||'').trim();
  const seq = Number.isFinite(c.seq) ? c.seq : hashStr((c.titulo_interno||'')+(c.hook||''));
  // tema
  let themeName = c.theme && THEMES[c.theme] ? c.theme
                 : (PILAR_GROUNDS[pilar] || ['papel','espresso'])[seq % 2];
  const theme = THEMES[themeName];
  // layout
  const head = String((c.laminas && c.laminas[0] && c.laminas[0].titulo) || c.hook || '');
  let layout = c.layout;
  if(!layout){
    const words = head.trim().split(/\s+/).length;
    if(/^\s*\d{1,2}\b/.test(head))            layout = 'numeral';      // "5 prompts…", "3 excusas…"
    else if(words <= 6)                        layout = 'statement';    // frase corta y punzante
    else                                       layout = (seq % 2 === 0) ? 'bigtype' : 'block';
  }
  return { theme, themeName, layout, seq };
}

const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const measure = (font, text, size) => { const r=font.layout(text); let w=0; for(const g of r.glyphs) w+=g.advanceWidth; return w/font.unitsPerEm*size; };
function wrap(font, text, size, maxW){
  const words=String(text).split(' '); const lines=[]; let cur='';
  for(const wd of words){ const t=cur?cur+' '+wd:wd; if(measure(font,t,size)>maxW && cur){ lines.push(cur); cur=wd; } else cur=t; }
  if(cur) lines.push(cur); return lines;
}
function fitTitle(font, text, startSize, maxW, maxLines, minSize=36){
  let size=startSize;
  while(size>minSize){ const lines=wrap(font,text,size,maxW); if(lines.length<=maxLines) return {size,lines}; size-=4; }
  return {size, lines:wrap(font,text,size,maxW)};
}
function svgTag(inner, bg){ return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${inner}</svg>`; }

// header/footer comunes de portada
function coverChrome(t, pilar){
  return `
  <rect x="0" y="0" width="16" height="${H}" fill="${t.edge}"/>
  <text x="${M}" y="150" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${t.kicker}">NO [AI] LÍMITES</text>
  <text x="${M}" y="250" font-family="Fraunces" font-weight="900" font-size="46" fill="${t.pil}">${esc(pilar||'')}</text>
  <text x="${M}" y="1230" font-family="DM Sans" font-weight="700" font-size="40" fill="${t.ink}">@noailimites.ia</text>
  <text x="760" y="1230" font-family="DM Sans" font-weight="400" font-size="34" fill="${t.sub}">desliza →</text>`;
}

// pill "GUÁRDALO" para portadas de lista (Educar / how-to) => empuja el save
function savePill(t){
  const w=290, x=W-90-w, y=110;
  return `<rect x="${x}" y="${y}" width="${w}" height="58" rx="29" fill="${t.accent}"/>`
       + `<text x="${x+w/2}" y="${y+40}" text-anchor="middle" font-family="DM Sans" font-weight="700" font-size="28" letter-spacing="3" fill="${t.bg}">GUÁRDALO ↓</text>`;
}
// ---------- LAYOUTS de portada ----------
function coverBigtype(c, l, st){
  const t=st.theme;
  const {size,lines}=fitTitle(fonts.black, l.titulo||c.hook, 104, W-2*M, 4);
  let ty=Math.max(400-(lines.length-2)*30, 360);
  const spans=lines.map(x=>{const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${size}" fill="${t.ink}">${esc(x)}</text>`;ty+=size*1.14;return s;}).join('');
  const inner = coverChrome(t,c.pilar) + spans + `<rect x="${M}" y="${ty+10}" width="150" height="12" fill="${t.accent}"/>`;
  return svgTag(inner, t.bg);
}

function coverStatement(c, l, st){
  const t=st.theme;
  const {size,lines}=fitTitle(fonts.black, l.titulo||c.hook, 118, W-2*M, 4);
  const blockH=lines.length*size*1.12;
  let ty=(H-blockH)/2 + size*0.8; // centrado vertical
  const spans=lines.map(x=>{const s=`<text x="${W/2}" y="${ty}" text-anchor="middle" font-family="Fraunces" font-weight="900" font-size="${size}" fill="${t.ink}">${esc(x)}</text>`;ty+=size*1.12;return s;}).join('');
  const q1y=(H-blockH)/2 - 70;
  const inner = coverChrome(t,c.pilar)
    + `<text x="${W/2}" y="${q1y}" text-anchor="middle" font-family="Fraunces" font-weight="900" font-size="150" fill="${t.accent}">“</text>`
    + spans
    + `<rect x="${W/2-75}" y="${ty+20}" width="150" height="10" fill="${t.accent}"/>`;
  return svgTag(inner, t.bg);
}

function coverNumeral(c, l, st){
  const t=st.theme;
  const head=(l.titulo||c.hook||'');
  const num=(head.match(/^\s*(\d{1,2})/)||[])[1] || '1';
  const rest=head.replace(/^\s*\d{1,2}\s*/,'');
  const {size,lines}=fitTitle(fonts.black, rest, 88, W-2*M, 3);
  const inner = coverChrome(t,c.pilar)
    + savePill(t)
    + `<text x="${M-8}" y="660" font-family="Fraunces" font-weight="900" font-size="360" fill="${t.accent}" opacity="0.95">${esc(num)}</text>`;
  let ty=830; const spans=lines.map(x=>{const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${size}" fill="${t.ink}">${esc(x)}</text>`;ty+=size*1.14;return s;}).join('');
  return svgTag(inner + spans + `<rect x="${M}" y="${ty+10}" width="150" height="12" fill="${t.accent}"/>`, t.bg);
}

function coverBlock(c, l, st){
  const t=st.theme;
  // banda inferior de color de acento; titular en ink del tema sobre la banda
  const bandY=560, bandH=H-bandY;
  const {size,lines}=fitTitle(fonts.black, l.titulo||c.hook, 100, W-2*M, 4);
  let ty=bandY+180; const spans=lines.map(x=>{const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${size}" fill="${t.bg}">${esc(x)}</text>`;ty+=size*1.14;return s;}).join('');
  const inner = `
  <rect x="0" y="0" width="16" height="${H}" fill="${t.edge}"/>
  <text x="${M}" y="150" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${t.kicker}">NO [AI] LÍMITES</text>
  <text x="${M}" y="250" font-family="Fraunces" font-weight="900" font-size="46" fill="${t.pil}">${esc(c.pilar||'')}</text>
  <rect x="${M}" y="360" width="150" height="12" fill="${t.accent}"/>
  <rect x="0" y="${bandY}" width="${W}" height="${bandH}" fill="${t.ink}"/>
  ${spans}
  <text x="${M}" y="1240" font-family="DM Sans" font-weight="700" font-size="40" fill="${t.bg}">@noailimites.ia</text>
  <text x="760" y="1240" font-family="DM Sans" font-weight="400" font-size="34" fill="${t.accent}">desliza →</text>`;
  return svgTag(inner, t.bg);
}

function coverIndex(c, l, st){
  const t=st.theme;
  const {size,lines}=fitTitle(fonts.black, l.titulo||c.hook, 92, W-2*M, 3);
  let ty=380; const spans=lines.map(x=>{const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${size}" fill="${t.ink}">${esc(x)}</text>`;ty+=size*1.14;return s;}).join('');
  // peek de la lista: hasta 3 títulos de las láminas valor
  const items=(c.laminas||[]).filter(x=>String(x.rol||'').toLowerCase()==='valor').slice(0,3)
    .map(x=>(x.titulo||'').replace(/^\d+\s*[·.\-]\s*/,''));
  let iy=ty+90; const itemSpans=items.map((it,i)=>{
    const line=wrap(fonts.sansB, it, 40, W-2*M-70)[0]||it;
    const s=`<text x="${M}" y="${iy}" font-family="DM Sans" font-weight="700" font-size="40" fill="${t.accent}">${esc(String(i+1)+'.')}</text>`+
            `<text x="${M+60}" y="${iy}" font-family="DM Sans" font-weight="400" font-size="40" fill="${t.ink}">${esc(line)}</text>`;
    iy+=70; return s;
  }).join('');
  const inner = coverChrome(t,c.pilar) + spans + `<rect x="${M}" y="${ty+15}" width="150" height="12" fill="${t.accent}"/>` + itemSpans;
  return svgTag(inner, t.bg);
}

function coverSlide(c, l){
  const st=resolveStyle(c);
  switch(st.layout){
    case 'statement': return coverStatement(c,l,st);
    case 'numeral':   return coverNumeral(c,l,st);
    case 'block':     return coverBlock(c,l,st);
    case 'index':     return coverIndex(c,l,st);
    default:          return coverBigtype(c,l,st);
  }
}

// ---------- INTERIORES (papel para legibilidad; acentos por tema) ----------
function valueSlide(c, l, idx){
  const st=resolveStyle(c); const acc=st.theme.accent, edge=st.theme.edge;
  const num = (String(l.titulo||'').match(/^(\d+)/)||[])[1] || String(idx);
  const title = (l.titulo||'').replace(/^\d+\s*[·.\-]\s*/,'');
  const body = l.cuerpo||'';
  const qMatch = body.match(/"([^"]+)"/);
  const quote = qMatch ? qMatch[0] : null;
  const rest = quote ? body.replace(quote,'').trim() : body;
  const tf = fitTitle(fonts.black, title, 72, W-330, 3);
  let tyt=200; const titleSpans=tf.lines.map(t=>{const s=`<text x="300" y="${tyt}" font-family="Fraunces" font-weight="900" font-size="${tf.size}" fill="${C.espresso}">${esc(t)}</text>`;tyt+=tf.size*1.12;return s;}).join('');
  let inner=`
  <rect x="0" y="0" width="16" height="${H}" fill="${edge}"/>
  <circle cx="180" cy="205" r="80" fill="${C.terracota}"/>
  <text x="180" y="238" text-anchor="middle" font-family="Fraunces" font-weight="900" font-size="90" fill="${C.papel}">${esc(num)}</text>
  ${titleSpans}`;
  let y = 600;
  if(quote){
    const pl=wrap(fonts.bold, quote, 40, W-260);
    const boxH=pl.length*54+70;
    inner+=`<rect x="${M}" y="${y}" width="${W-2*M}" height="${boxH}" rx="24" fill="none" stroke="${acc}" stroke-width="4"/>`;
    let py=y+90; inner+=pl.map(t=>{const s=`<text x="130" y="${py}" font-family="Fraunces" font-weight="700" font-size="40" font-style="italic" fill="${st.theme.sub==C.papel?C.terracota:st.theme.sub}">${esc(t)}</text>`;py+=54;return s;}).join('');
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
  const st=resolveStyle(c); const acc=st.theme.accent;
  const items=(c.laminas||[]).filter(x=>String(x.rol||'').toLowerCase()==='valor')
     .map(x=>(x.titulo||'').replace(/^\s*\d+\s*[·.\-)]\s*/,'').trim())
     .filter(Boolean).slice(0,6);
  const tf=fitTitle(fonts.black, l.titulo||'Guárdalo', 76, W-2*M, 2);
  let ty=300; const titleSpans=tf.lines.map(t=>{const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${tf.size}" fill="${C.espresso}">${esc(t)}</text>`;ty+=tf.size*1.12;return s;}).join('');
  let listInner=''; let iy=ty+80;
  if(items.length){
    const rowH=Math.min(100, Math.floor((1150-iy)/items.length));
    items.forEach((it,i)=>{
      const line=wrap(fonts.sansB, it, 40, W-2*M-110)[0]||it;
      listInner+=`<circle cx="${M+34}" cy="${iy-14}" r="30" fill="${C.terracota}"/>`
        +`<text x="${M+34}" y="${iy-1}" text-anchor="middle" font-family="Fraunces" font-weight="900" font-size="34" fill="${C.papel}">${i+1}</text>`
        +`<text x="${M+92}" y="${iy}" font-family="DM Sans" font-weight="700" font-size="40" fill="${C.espresso}">${esc(line)}</text>`;
      iy+=rowH;
    });
  } else {
    const bl=wrap(fonts.sansR, l.cuerpo||'', 42, W-2*M);
    iy=ty+80; listInner=bl.map(t=>{const s=`<text x="${M}" y="${iy}" font-family="DM Sans" font-weight="400" font-size="42" fill="${C.espresso}">${esc(t)}</text>`;iy+=58;return s;}).join('');
  }
  const pillW=340, pillX=W-90-pillW;
  const inner=`
  <rect x="0" y="0" width="16" height="${H}" fill="${acc}"/>
  <rect x="${pillX}" y="110" width="${pillW}" height="58" rx="29" fill="${acc}"/>
  <text x="${pillX+pillW/2}" y="147" text-anchor="middle" font-family="DM Sans" font-weight="700" font-size="26" letter-spacing="2" fill="${C.papel}">CAPTURA ESTA LÁMINA</text>
  <text x="${M}" y="180" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${C.terracota}">CHULETA</text>
  ${titleSpans}
  <rect x="${M}" y="${ty+20}" width="150" height="12" fill="${acc}"/>
  ${listInner}
  <text x="${M}" y="1235" font-family="DM Sans" font-weight="700" font-size="40" fill="${C.espresso}">@noailimites.ia</text>`;
  return svgTag(inner, C.papel);
}

function ctaSlide(c, l){
  const st=resolveStyle(c); const acc=st.theme.accent;
  const title=l.titulo||'Síguenos';
  const tf=fitTitle(fonts.black, title, 100, W-2*M, 4);
  let ty=440; const titleSpans=tf.lines.map((t,i)=>{const fill=i===tf.lines.length-1?acc:C.papel;const s=`<text x="${M}" y="${ty}" font-family="Fraunces" font-weight="900" font-size="${tf.size}" fill="${fill}">${esc(t)}</text>`;ty+=tf.size*1.15;return s;}).join('');
  const bl=wrap(fonts.sansR, l.cuerpo||'', 42, W-2*M);
  let by=ty+80; const bodySpans=bl.map(t=>{const s=`<text x="${M}" y="${by}" font-family="DM Sans" font-weight="400" font-size="42" fill="${C.papel}">${esc(t)}</text>`;by+=58;return s;}).join('');
  const inner=`
  <rect x="0" y="0" width="16" height="${H}" fill="${acc}"/>
  <text x="${M}" y="160" font-family="DM Sans" font-weight="700" font-size="34" letter-spacing="4" fill="${acc}">NO [AI] LÍMITES</text>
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
function pngToJpeg(pngBuffer, quality=90){
  return sharp(pngBuffer).flatten({ background:'#F3EAD8' }).jpeg({ quality, progressive:true, chromaSubsampling:'4:4:4' }).toBuffer();
}
function renderCarousel(carousel){
  return (carousel.laminas||[]).map((l,i)=>{
    const idx=l.n||i+1;
    const svg=renderSlideSVG(carousel, l, idx);
    return { n:idx, rol:l.rol||'valor', png:svgToPng(svg) };
  });
}
async function renderCarouselOut(carousel, { format='jpeg', quality=90 } = {}){
  const slides = renderCarousel(carousel);
  if(format==='png') return slides.map(s => ({ n:s.n, rol:s.rol, buffer:s.png, contentType:'image/png', ext:'png' }));
  return Promise.all(slides.map(async s => ({ n:s.n, rol:s.rol, buffer: await pngToJpeg(s.png, quality), contentType:'image/jpeg', ext:'jpg' })));
}
module.exports = { renderCarousel, renderCarouselOut, renderSlideSVG, svgToPng, pngToJpeg, resolveStyle, coverSlide };

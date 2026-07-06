// NAL Render Engine — servicio HTTP para Pipedream
// POST /render  { carousel:{...}, format?, quality?, slug? } -> { slug, count, images:[{n,rol,filename,contentType,base64}] }
// GET  /        -> health check
//
// Auth opcional: si NAL_RENDER_KEY está seteada, exige header  x-api-key: <key>
// Deploy: Render.com / Railway. Start command:  node server.js   (PORT lo inyecta el host)

const express = require('express');
const { renderCarouselOut } = require('./engine');

const app = express();
app.use(express.json({ limit: '2mb' }));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.NAL_RENDER_KEY || '';
// URL pública del servicio (Render la inyecta como RENDER_EXTERNAL_URL). Necesaria para
// devolver image_url que Meta pueda descargar. Ej: https://nal-render-engine.onrender.com
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');

// Almacén efímero en memoria para servir las imágenes a Meta (Meta las baja una vez).
// TTL corto: se necesitan solo un instante entre render y publish.
const store = new Map(); // id -> { buffer, contentType, expires }
const IMG_TTL_MS = 15 * 60 * 1000;
function putImage(buffer, contentType) {
  const id = require('crypto').randomBytes(9).toString('hex');
  store.set(id, { buffer, contentType, expires: Date.now() + IMG_TTL_MS });
  return id;
}
setInterval(() => {
  const now = Date.now();
  for (const [id, v] of store) if (v.expires < now) store.delete(id);
}, 60 * 1000).unref();

function slugify(s){
  return String(s || 'carrusel')
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")   // quita acentos
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'carrusel';
}

// Middleware de auth (solo si hay key configurada)
app.use((req, res, next) => {
  if (!API_KEY) return next();
  if (req.path === '/') return next();               // health check libre
  if (req.path.startsWith('/img/')) return next();   // imágenes públicas (Meta las descarga)
  if (req.get('x-api-key') === API_KEY) return next();
  return res.status(401).json({ error: 'unauthorized' });
});

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'nal-render-engine', version: '1.1.0' });
});

app.post('/render', async (req, res) => {
  try {
    // Acepta { carousel:{...} } o el carrusel directo en el body
    const carousel = req.body.carousel || req.body;
    if (!carousel || !Array.isArray(carousel.laminas) || carousel.laminas.length === 0) {
      return res.status(400).json({ error: 'body debe incluir un carrusel con "laminas" (array no vacío)' });
    }

    const format = (req.body.format || req.query.format || 'jpeg').toLowerCase();
    const quality = Number(req.body.quality || req.query.quality || 90);
    const slug = slugify(req.body.slug || carousel.slug || carousel.titulo_interno || carousel.hook);

    const slides = await renderCarouselOut(carousel, { format, quality });

    // host=1 (o body.host) → sirve las imágenes desde este servicio y devuelve url pública
    const host = req.body.host === true || req.query.host === '1' || req.body.host === '1';

    const images = slides.map(s => {
      const nn = String(s.n).padStart(2, '0');
      const img = {
        n: s.n,
        rol: s.rol,
        filename: `NAL_${slug}_${nn}_${s.rol}.${s.ext}`,
        contentType: s.contentType,
      };
      if (host) {
        const id = putImage(s.buffer, s.contentType);
        img.url = PUBLIC_BASE_URL ? `${PUBLIC_BASE_URL}/img/${id}.${s.ext}` : `/img/${id}.${s.ext}`;
        if (!PUBLIC_BASE_URL) img.warning = 'PUBLIC_BASE_URL no seteada: url es relativa, Meta no podrá descargarla';
      } else {
        img.base64 = s.buffer.toString('base64');
      }
      return img;
    });

    res.json({ slug, count: images.length, format, hosted: host, images });
  } catch (err) {
    console.error('render error:', err);
    res.status(500).json({ error: 'render failed', detail: String(err && err.message || err) });
  }
});

// Endpoint conveniencia: una sola lámina como binario crudo (?i=index, 1-based)
app.post('/render/one', async (req, res) => {
  try {
    const carousel = req.body.carousel || req.body;
    const format = (req.body.format || req.query.format || 'jpeg').toLowerCase();
    const quality = Number(req.body.quality || req.query.quality || 90);
    const i = Number(req.query.i || req.body.i || 1);
    const slides = await renderCarouselOut(carousel, { format, quality });
    const s = slides[i - 1];
    if (!s) return res.status(404).json({ error: `no existe lámina ${i}` });
    res.set('Content-Type', s.contentType).send(s.buffer);
  } catch (err) {
    console.error('render/one error:', err);
    res.status(500).json({ error: 'render failed', detail: String(err && err.message || err) });
  }
});

// Sirve una imagen alojada (para que Meta la descargue). Público (sin api-key): Meta no manda headers.
app.get('/img/:id', (req, res) => {
  const id = String(req.params.id).replace(/\.(jpg|jpeg|png)$/i, '');
  const item = store.get(id);
  if (!item || item.expires < Date.now()) return res.status(404).send('not found or expired');
  res.set('Content-Type', item.contentType).set('Cache-Control', 'public, max-age=900').send(item.buffer);
});

app.listen(PORT, () => console.log(`NAL render engine escuchando en :${PORT}`));

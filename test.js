// Smoke test del motor + servicio. Corre:  node test.js
const fs = require('fs');
const path = require('path');
const http = require('http');
const { renderCarouselOut } = require('./engine');

const carousel = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample.json'), 'utf8'));

function post(port, pathname, body) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const req = http.request(
      { host: '127.0.0.1', port, path: pathname, method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': data.length } },
      res => { let b = ''; res.on('data', c => (b += c)); res.on('end', () => resolve({ status: res.statusCode, body: b })); }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function main() {
  // 1) Motor -> JPEG
  const slides = await renderCarouselOut(carousel, { format: 'jpeg', quality: 90 });
  const outDir = path.join(__dirname, 'samples');
  let totalKB = 0;
  for (const s of slides) {
    const nn = String(s.n).padStart(2, '0');
    fs.writeFileSync(path.join(outDir, `smoke_${nn}_${s.rol}.jpg`), s.buffer);
    totalKB += s.buffer.length / 1024;
    if (s.buffer.slice(0, 2).toString('hex') !== 'ffd8') throw new Error(`lámina ${s.n} no es JPEG válido`);
  }
  console.log(`✓ Motor: ${slides.length} láminas JPEG OK (${totalKB.toFixed(0)} KB total, ~${(totalKB / slides.length).toFixed(0)} KB c/u)`);

  // 2) Servicio HTTP real
  process.env.PORT = '4599';
  require('./server');
  await new Promise(r => setTimeout(r, 600));
  const res = await post(4599, '/render', { carousel, format: 'jpeg' });
  if (res.status !== 200) throw new Error(`POST /render devolvió ${res.status}: ${res.body}`);
  const json = JSON.parse(res.body);
  if (json.count !== carousel.laminas.length) throw new Error(`esperaba ${carousel.laminas.length} imágenes, recibí ${json.count}`);
  const first = json.images[0];
  if (Buffer.from(first.base64, 'base64').slice(0, 2).toString('hex') !== 'ffd8') throw new Error('base64 no decodifica a JPEG');
  console.log(`✓ Servicio: POST /render -> ${json.count} imágenes, slug="${json.slug}", 1ª="${first.filename}"`);
  console.log('✓ TODO OK');
  process.exit(0);
}
main().catch(e => { console.error('✗ FAIL:', e); process.exit(1); });

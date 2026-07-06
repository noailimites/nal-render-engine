# NAL Render Engine — motor de carruseles (SVG→PNG/JPEG)

Convierte el JSON de un carrusel (salida del Motor, ver `NAL_IG_Fabrica_de_Contenido.md` §7)
en imágenes 1080×1350 con la marca Café Editorial. Determinístico, texto perfecto, gratis.
Salida **JPEG** por defecto (la IG Content API rechaza PNG).

## Correr localmente
```
npm install
npm test          # smoke test: motor + servicio HTTP
npm run render    # render.js -> sample.json a PNG (demo legacy)
npm start         # levanta el servicio HTTP en :3000 (o $PORT)
```

## API del servicio
`server.js` expone:

- `GET /` — health check → `{ ok:true, service, version }`
- `POST /render` — body: un carrusel (con `laminas[]`) o `{ carousel:{...}, format?, quality?, slug? }`
  - `format`: `jpeg` (default) | `png`
  - `quality`: 1–100 (default 90)
  - Respuesta:
    ```json
    { "slug":"...", "count":8, "format":"jpeg",
      "images":[ { "n":1, "rol":"cover", "filename":"NAL_<slug>_01_cover.jpg",
                   "contentType":"image/jpeg", "base64":"..." } ] }
    ```
- `POST /render/one?i=3` — devuelve UNA lámina como binario crudo (útil para debug).

**Auth:** si la env `NAL_RENDER_KEY` está seteada, todo salvo `GET /` exige header
`x-api-key: <key>`. En Pipedream se guarda como secreto compartido.

## Deploy (Render.com — gratis)
1. Sube esta carpeta a un repo Git.
2. Render → **New > Blueprint** → apunta al repo (usa `render.yaml`).
3. Setea `NAL_RENDER_KEY` en el dashboard (secreto).
4. Start command: `node server.js`. Health check: `/`.

Las fuentes viven en `fonts/` (Fraunces + DM Sans) → el bundle es autocontenido,
no depende de fontconfig del sistema. `sharp` trae su binario nativo vía npm.

## Llamarlo desde Pipedream (Workflow A · paso Node)
```js
export default defineComponent({
  async run({ steps }) {
    const carousel = steps.claude_motor.$return_value; // JSON del Motor
    const res = await fetch("https://nal-render-engine.onrender.com/render", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": process.env.NAL_RENDER_KEY },
      body: JSON.stringify({ carousel, format: "jpeg", quality: 90 }),
    });
    const { images } = await res.json();
    // images[i].base64 -> subir a hosting (Spaceship/Cloudinary) -> image_url para Meta
    return images;
  },
});
```

*Fábrica de Contenido IG · No [AI] Límites*

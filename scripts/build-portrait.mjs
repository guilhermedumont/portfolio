/**
 * Recorta o fundo preto das fotos de assets-src e gera as versões do site.
 * Uso: npm run portrait
 */
import sharp from 'sharp'

const PHOTOS = [
  { source: 'assets-src/guilherme-frente.webp', target: 'public/portrait/portrait', sizes: [720, 1254] },
  { source: 'assets-src/guilherme.webp', target: 'public/about/guilherme', sizes: [900] },
]
const BACKGROUND_MAX = 5 // acima disso já não é fundo
const EDGE = 9 // faixa, em px, onde o recorte é suavizado
const DARK = 14 // na borda, até este brilho ainda é sobra do fundo
const SOLID = 54 // brilho a partir do qual um fio de cabelo é opaco

for (const photo of PHOTOS) await cutOut(photo)

async function cutOut({ source, target, sizes }) {
  const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const peak = (i) => Math.max(data[i * 3], data[i * 3 + 1], data[i * 3 + 2])

  // Preenche o fundo a partir das bordas, para não furar áreas escuras do moletom.
  const background = new Uint8Array(w * h)
  const queue = []
  const visit = (i) => {
    if (background[i] || peak(i) > BACKGROUND_MAX) return
    background[i] = 1
    queue.push(i)
  }
  for (let x = 0; x < w; x++) visit(x)
  for (let y = 0; y < h * 0.75; y++) {
    visit(y * w)
    visit(y * w + w - 1)
  }
  while (queue.length) {
    const i = queue.pop()
    const x = i % w
    if (x > 0) visit(i - 1)
    if (x < w - 1) visit(i + 1)
    if (i >= w) visit(i - w)
    if (i < w * (h - 1)) visit(i + w)
  }

  // Distância até o fundo, limitada à faixa de borda.
  let depth = Float32Array.from(background, (b) => (b ? 0 : EDGE))
  for (let pass = 0; pass < EDGE; pass++) {
    const next = depth.slice()
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        next[i] = Math.min(depth[i], depth[i - 1] + 1, depth[i + 1] + 1, depth[i - w] + 1, depth[i + w] + 1)
      }
    depth = next
  }

  const out = Buffer.alloc(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    if (background[i]) continue
    const t = Math.min(1, Math.max(0, (depth[i] / EDGE - 0.4) / 0.6))
    const light = Math.min(1, Math.max(0, (peak(i) - DARK) / (SOLID - DARK)))
    const alpha = Math.max(t * t * (3 - 2 * t), light)
    // Tira o preto misturado na borda, sem estourar a cor.
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, data[i * 3 + c] / Math.max(alpha, 0.35))
    out[i * 4 + 3] = Math.round(alpha * 255)
  }

  await Promise.all(
    sizes.map((size) =>
      sharp(out, { raw: { width: w, height: h, channels: 4 } })
        .resize(size)
        .webp({ quality: 84, alphaQuality: 90, effort: 6 })
        .toFile(`${target}-${size}.webp`)
        .then((file) => console.log(`${target}-${size}.webp`, `${Math.round(file.size / 1024)} KB`)),
    ),
  )
}

/**
 * Capas abstratas provisórias: esferas de vidro e tinta, traçadas por raio.
 * Troque pelas capas reais em public/covers e em src/content/site.ts.
 * Uso: npm run covers
 */
import { availableParallelism } from 'node:os'
import { isMainThread, Worker, workerData } from 'node:worker_threads'
import sharp from 'sharp'

const W = 800
const H = 520
const hex = (h) => [16, 8, 0].map((s) => (((parseInt(h, 16) >> s) & 255) / 255) ** 2.2)

// fundo escuro, fundo claro, três cores de esfera
const PALETTES = [
  ['04103a', '2f7bff', 'cfe2ff', '1546e0', '58d0ff'],
  ['0a1b52', '9cc4ff', 'ffffff', '2a62f5', 'ff9a6b'],
  ['020817', '0f3ec4', '3d8bff', '071a5e', 'b9d6ff'],
  ['10104a', '7a6bff', 'd9d2ff', '3b35d6', '5fc7ff'],
  ['03202e', '1fb5d6', 'd3f7ff', '0b6fb0', '2f7bff'],
  ['0b2a7a', 'e6efff', '2f7bff', 'ffffff', '0a1f66'],
  ['1a0f45', '4b7dff', 'ffb8d2', '2246d8', 'eaf1ff'],
  ['041534', '4aa0ff', '0b2fae', 'f3f8ff', '7de3ff'],
].map((p) => p.map(hex))

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a, b, v) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v))
const hash = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
const noise = (x, y) => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [f, g] = [smooth(0, 1, x - i), smooth(0, 1, y - j)]
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * f
  return a + (hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * f - a) * g
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 5, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 9) * 0.15
const marble = (x, y) => fbm(x + fbm(x, y + 3) * 2.6, y + fbm(x + 7, y) * 2.6)

const LIGHT = [-0.48, 0.66, 0.58]

function render(index) {
  const [dark, bright, ...inks] = PALETTES[index]
  let seed = index * 97 + 13
  const random = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647)
  const balls = Array.from({ length: 34 }, (_, i) => {
    const r = i < 3 ? 0.3 + random() * 0.2 : 0.035 + random() ** 2.4 * 0.2
    return { x: (random() - 0.5) * 3.1, y: (random() - 0.5) * 2, z: r * 0.5 + random() * 0.45, r, ink: inks[i % 3], alt: inks[(i + 1) % 3] }
  })

  // Raios paralelos ao eixo z: basta a altura de cada esfera no ponto.
  const shade = (px, py) => {
    let hit = null
    let top = -1
    let occlusion = 0
    for (const b of balls) {
      const [dx, dy] = [px - b.x, py - b.y]
      const d2 = dx * dx + dy * dy
      if (d2 < b.r * b.r) {
        const z = b.z + Math.sqrt(b.r * b.r - d2)
        if (z > top) [top, hit] = [z, b]
      }
    }
    const ground = hit ? top : 0
    for (const b of balls) {
      if (b === hit || b.z < ground) continue
      const lift = b.z - ground
      const d = Math.hypot(px - b.x - lift * 0.7, py - b.y + lift * 0.9)
      occlusion = Math.max(occlusion, (1 - smooth(b.r * 0.55, b.r * 1.25 + lift * 0.25, d)) * 0.62)
    }

    const m = marble(px * 1.5 + index * 5, py * 1.5)
    if (!hit) {
      const veins = Math.abs(Math.sin(m * 15)) ** 6
      const base = mix(mix(dark, bright, smooth(0.34, 0.68, m)), inks[0], veins * 0.4)
      return base.map((v) => v * (1 - occlusion))
    }
    const n = [(px - hit.x) / hit.r, (py - hit.y) / hit.r, (top - hit.z) / hit.r]
    const diffuse = clamp(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])
    const fresnel = (1 - n[2]) ** 2.4
    const swirl = smooth(0.42, 0.6, marble(n[0] * 0.9 + hit.x * 4, n[1] * 0.9 + hit.y * 4))
    let color = mix(hit.ink, hit.alt, swirl * 0.75).map((v) => v * (0.16 + diffuse * 1.05) * (1 - occlusion * 0.8))
    color = mix(color, bright, fresnel * 0.55)
    const half = [LIGHT[0], LIGHT[1], LIGHT[2] + 1].map((v) => v / Math.hypot(LIGHT[0], LIGHT[1], LIGHT[2] + 1))
    const gloss = clamp(n[0] * half[0] + n[1] * half[1] + n[2] * half[2])
    const spec = gloss ** 180 * 1.6 + gloss ** 22 * 0.16
    return color.map((v) => v + spec)
  }

  const out = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sum = [0, 0, 0]
      for (const [ox, oy] of [[0.25, 0.1], [0.75, 0.35], [0.1, 0.65], [0.6, 0.9]]) {
        const c = shade(((x + ox - W / 2) / H) * 1.6, (-(y + oy - H / 2) / H) * 1.6)
        for (let i = 0; i < 3; i++) sum[i] += c[i] / 4
      }
      for (let i = 0; i < 3; i++) out[(y * W + x) * 3 + i] = clamp(sum[i]) ** (1 / 2.2) * 255
    }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality: 80 })
    .toFile(`public/covers/capa-${index + 1}.webp`)
}

if (isMainThread) {
  // Metade dos núcleos: rápido sem travar o computador.
  const count = Math.max(1, Math.floor(availableParallelism() / 2))
  for (let part = 0; part < count; part++) new Worker(new URL(import.meta.url), { workerData: { part, count } })
} else {
  for (let i = workerData.part; i < PALETTES.length; i += workerData.count) await render(i)
}

/** O contorno é o que se desfaz, então recebe mais partículas que o miolo. */
const EDGE_REACH = 0.03
const EDGE_COPIES = 9

/** Rosto, orelhas e pescoço ficam inteiros. Mesma área de `skin` nos shaders. */
const isSkin = (u: number, v: number) => u > 0.23 && u < 0.79 && v > 0.33 && v < 0.69

/**
 * Uma partícula por ponto visível da foto, mais poeira solta no ambiente.
 * Formato: x, y, luminância (-1 = poeira) e três valores aleatórios.
 */
export function sampleParticles(image: CanvasImageSource, grid: number, dust: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = grid
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, grid, grid)
  const { data } = ctx.getImageData(0, 0, grid, grid)
  const random = Math.random

  const alphaAt = (x: number, y: number) =>
    data[(Math.min(grid - 1, Math.max(0, y)) * grid + Math.min(grid - 1, Math.max(0, x))) * 4 + 3]!
  const reach = Math.round(grid * EDGE_REACH)

  const out: number[] = []
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const i = (y * grid + x) * 4
      if (data[i + 3]! < 128) continue
      const luma = (data[i]! * 0.3 + data[i + 1]! * 0.59 + data[i + 2]! * 0.11) / 255
      const edge =
        !isSkin(x / grid, y / grid) &&
        (alphaAt(x - reach, y) < 128 || alphaAt(x + reach, y) < 128 || alphaAt(x, y - reach) < 128)
      for (let n = edge ? EDGE_COPIES : 1; n > 0; n--) {
        out.push((x + random()) / grid, (y + random()) / grid, luma, random(), random(), random())
      }
    }
  }
  for (let i = 0; i < dust; i++) out.push(random(), random(), -1, random(), random(), random())
  return shuffle(new Float32Array(out))
}

/** Embaralhadas, dá para desenhar só uma parte sem abrir buracos na imagem. */
function shuffle(data: Float32Array<ArrayBuffer>) {
  const size = 6
  for (let i = data.length / size - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const moved = data.slice(i * size, (i + 1) * size)
    data.copyWithin(i * size, j * size, (j + 1) * size)
    data.set(moved, j * size)
  }
  return data
}

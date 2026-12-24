/** x, y, z, tamanho. Ficam atrás da foto, fora da faixa do nome e do rosto. */
const PLACES = [
  [-0.56, 0.36, -0.2, 0.05],
  [-0.38, 0.43, -0.7, 0.02],
  [0.5, 0.34, -0.15, 0.062],
  [0.35, 0.44, -0.6, 0.022],
  [0.72, 0.24, -0.6, 0.026],
  [-0.68, -0.14, -0.3, 0.036],
  [0.6, -0.15, -0.35, 0.03],
] as const

type Vec3 = [number, number, number]

/** Um octaedro alongado e irregular por lugar, com normais por face. */
export function createCrystals() {
  const out: number[] = []
  PLACES.forEach(([x, y, z, size], i) => {
    const vary = (n: number) => 0.75 + 0.5 * Math.abs(Math.sin(i * 12.9 + n * 78.2))
    const top: Vec3 = [0.1, 1.5 * vary(1), 0]
    const bottom: Vec3 = [-0.1, -1.2 * vary(2), 0]
    const belt: Vec3[] = [
      [0.7 * vary(3), 0.1, 0],
      [0, -0.1, -0.6 * vary(4)],
      [-0.65 * vary(5), 0.15, 0],
      [0, 0, 0.6 * vary(6)],
    ]
    belt.forEach((a, k) => {
      const b = belt[(k + 1) % belt.length]!
      for (const face of [
        [a, b, top],
        [b, a, bottom],
      ] as Vec3[][]) {
        const normal = faceNormal(face[0]!, face[1]!, face[2]!)
        face.forEach((point, corner) => {
          const spin = 0.12 + (i % 4) * 0.05
          out.push(...point, ...normal, x, y, z, i * 1.7, spin, size)
          out.push(+(corner === 0), +(corner === 1), +(corner === 2)) // coordenada da face, para as arestas
        })
      }
    })
  })
  return out
}

function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const n: Vec3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
  const length = Math.hypot(...n)
  // Sempre para fora: o sólido é convexo e contém a origem.
  const sign = n[0] * a[0] + n[1] * a[1] + n[2] * a[2] < 0 ? -1 : 1
  return [(n[0] / length) * sign, (n[1] / length) * sign, (n[2] / length) * sign]
}

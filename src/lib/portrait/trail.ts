export const TRAIL_LAYOUT = [2, 2, 2]
const FLOATS = 6
const SIZE = 1500
/** Vida máxima de uma faísca, igual à de `trailVertex`. */
export const SPARK_SECONDS = 2.4
const SPACING = 5 // px entre faíscas

/** Fila circular de faíscas. O movimento delas é calculado no shader. */
export class Trail {
  readonly data = new Float32Array(SIZE * FLOATS).fill(-99)
  dirty = false
  /** Instante da última faísca; depois que ela apaga não há o que desenhar. */
  bornAt = -Infinity
  private next = 0
  private lastX = NaN
  private lastY = NaN

  move(x: number, y: number, time: number) {
    const dx = x - this.lastX
    const dy = y - this.lastY
    this.lastX = x
    this.lastY = y
    const distance = Math.hypot(dx, dy)
    if (!(distance > 0)) return // primeiro ponto ou mouse parado

    const count = Math.min(40, Math.ceil(distance / SPACING))
    for (let i = 0; i < count; i++) {
      const t = Math.random()
      const angle = Math.random() * Math.PI * 2
      const spread = Math.random() * 60
      this.data.set(
        [
          x - dx * t,
          y - dy * t,
          Math.cos(angle) * spread + dx * 2.2,
          Math.sin(angle) * spread + dy * 2.2,
          time,
          Math.random(),
        ],
        this.next * FLOATS,
      )
      this.next = (this.next + 1) % SIZE
    }
    this.dirty = true
    this.bornAt = time
  }

  /** O cursor saiu: a próxima entrada não deve riscar a tela. */
  lift() {
    this.lastX = this.lastY = NaN
  }
}

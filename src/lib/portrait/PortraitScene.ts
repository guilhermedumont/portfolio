import { createCrystals } from './crystals'
import { createProgram, createTexture, type Program } from './gl'
import { sampleParticles } from './particles'
import * as glsl from './shaders'
import { SPARK_SECONDS, Trail, TRAIL_LAYOUT } from './trail'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

interface Options {
  canvas: HTMLCanvasElement
  image: HTMLImageElement
  /** Sem animação contínua: só redesenha quando algo muda. */
  still: boolean
  /** Progresso da rolagem pela hero, de 0 a 1. */
  getScroll: () => number
  onFrame: (scroll: number, tiltX: number, tiltY: number) => void
}

interface Mesh {
  vao: WebGLVertexArrayObject
  buffer: WebGLBuffer
  count: number
}

interface Ring {
  radius: number
  tiltX: number
  tiltZ: number
  phase: number
  speed: number
}

// Inclinação positiva: a frente do anel desce e passa pelo peito, sem cruzar o rosto.
const RINGS: Ring[] = [
  { radius: 0.5, tiltX: 0.68, tiltZ: 0.2, phase: 0.15, speed: 0.07 },
  { radius: 0.62, tiltX: 0.52, tiltZ: -0.3, phase: 0.6, speed: 0.045 },
  { radius: 0.8, tiltX: 0.4, tiltZ: 0.06, phase: 0.35, speed: 0.03 },
]
const RING_STEPS = 260
const RELIEF_STEPS = 40
const INTRO_SECONDS = 2.6

/** A névoa é borrada: 30% da resolução já basta e custa um décimo. */
const FOG_SCALE = 0.3

const MAX_DPR = 1.75
const MIN_DPR = 0.85
const SLOW_FRAME_MS = 24

export class PortraitScene {
  private gl: WebGL2RenderingContext
  private programs: Record<'light' | 'sky' | 'portrait' | 'particles' | 'ring' | 'crystal' | 'trail', Program>
  private quad: Mesh
  private relief: Mesh
  private strip: Mesh
  private points: Mesh
  /** Quantas partículas, do início do buffer, podem aparecer em repouso. */
  private resting: number
  private crystals: Mesh
  private sparks: Mesh
  private trail = new Trail()
  private fog: { texture: WebGLTexture; frame: WebGLFramebuffer; width: number; height: number }

  private view = { width: 1, height: 1 }
  private rect: Rect = { x: 0, y: 0, width: 1, height: 1 }
  private dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
  private pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  private cursor = { x: 0.8, y: 0.2, tx: 0.8, ty: 0.2, heat: 0, energy: 0 }
  private scroll = 0

  private raf = 0
  private last = 0
  private time = 12
  private reveal = 0
  private frameAverage = 16
  private framesSinceResize = 0
  private previous?: { dpr: number; frame: number }
  private qualityLocked = false
  /** Parte das partículas que é desenhada. */
  private density = 1
  private frame = 0

  constructor(private options: Options) {
    const { canvas, image, still } = options
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    })
    if (!gl) throw new Error('WebGL2 indisponível')
    this.gl = gl
    if (still) this.reveal = 1

    // Compila tudo em paralelo; o erro só é consultado no fim.
    this.programs = {
      light: createProgram(gl, glsl.lightVertex, glsl.lightFragment, ['aPosition']),
      sky: createProgram(gl, glsl.lightVertex, glsl.skyFragment, ['aPosition']),
      portrait: createProgram(gl, glsl.portraitVertex, glsl.portraitFragment, ['aPosition']),
      particles: createProgram(gl, glsl.particleVertex, glsl.particleFragment, ['aHome', 'aLuma', 'aSeed']),
      ring: createProgram(gl, glsl.ringVertex, glsl.ringFragment, ['aStrip']),
      crystal: createProgram(gl, glsl.crystalVertex, glsl.crystalFragment, ['aPoint', 'aNormal', 'aCenter', 'aSpin', 'aCorner']),
      trail: createProgram(gl, glsl.trailVertex, glsl.particleFragment, ['aStart', 'aSpeed', 'aLife']),
    }

    Object.values(this.programs).forEach((program) => program.check())

    this.quad = this.createMesh([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1], [2])
    this.relief = this.createMesh(gridTriangles(RELIEF_STEPS), [2])
    this.strip = this.createMesh(
      Array.from({ length: RING_STEPS + 1 }, (_, i) => [i / RING_STEPS, -1, i / RING_STEPS, 1]).flat(),
      [2],
    )
    this.crystals = this.createMesh(createCrystals(), [3, 3, 3, 3, 3])
    this.sparks = this.createMesh(this.trail.data, TRAIL_LAYOUT, gl.DYNAMIC_DRAW)
    const small = window.innerWidth < 820
    const particles = sampleParticles(image, small ? 170 : 270, small ? 260 : 700)
    this.points = this.createMesh(particles.data, [2, 1, 3])
    this.resting = particles.resting

    createTexture(gl, 0, image)
    this.fog = this.createFogTarget()
    gl.enable(gl.BLEND)
    // Cor pré-multiplicada: alfa zero soma luz, alfa um cobre o fundo.
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  resize(width: number, height: number, rect: Rect) {
    this.view = { width, height }
    this.rect = rect
    this.applySize()
    if (!this.raf) this.draw()
  }

  /** Cursor em px, relativo ao canvas. */
  movePointer(x: number, y: number) {
    const { pointer, cursor, rect, view } = this
    pointer.tx = (x / view.width) * 2 - 1
    pointer.ty = (y / view.height) * 2 - 1
    const u = (x - rect.x) / rect.width
    const v = (y - rect.y) / rect.height
    // Mexer rápido dissolve mais.
    cursor.energy = Math.min(1, cursor.energy + Math.hypot(u - cursor.tx, v - cursor.ty) * 2.4)
    cursor.tx = u
    cursor.ty = v
    if (!this.options.still) this.trail.move(x, y, this.time)
  }

  liftPointer() {
    this.trail.lift()
  }

  start() {
    if (this.options.still) return this.draw()
    if (this.raf) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  destroy() {
    this.stop()
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private createMesh(values: number[] | Float32Array<ArrayBuffer>, sizes: number[], usage: number = this.gl.STATIC_DRAW): Mesh {
    const { gl } = this
    const data = values instanceof Float32Array ? values : new Float32Array(values)
    const floats = sizes.reduce((sum, size) => sum + size, 0)
    const vao = gl.createVertexArray()!
    gl.bindVertexArray(vao)
    const buffer = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, usage)
    let offset = 0
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, floats * 4, offset * 4)
      offset += size
    })
    return { vao, buffer, count: data.length / floats }
  }

  private createFogTarget() {
    const { gl } = this
    const texture = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const) {
      gl.texParameteri(gl.TEXTURE_2D, name, value)
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    const frame = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return { texture, frame, width: 1, height: 1 }
  }

  private applySize() {
    const { canvas } = this.options
    canvas.width = Math.round(this.view.width * this.dpr)
    canvas.height = Math.round(this.view.height * this.dpr)
    this.framesSinceResize = 0
    this.frame = 0 // a textura da névoa foi recriada

    const { gl, fog } = this
    fog.width = Math.max(1, Math.round(this.view.width * FOG_SCALE))
    fog.height = Math.max(1, Math.round(this.view.height * FOG_SCALE))
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, fog.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fog.width, fog.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  }

  private loop = (now: number) => {
    const elapsed = now - this.last
    this.last = now
    const dt = Math.min(elapsed / 1000, 0.05)
    this.time += dt
    // Tempo real: numa máquina lenta a foto não pode demorar a aparecer.
    this.reveal = Math.min(1, this.reveal + Math.min(elapsed / 1000, 0.25) / INTRO_SECONDS)
    this.adaptQuality(elapsed)

    const { pointer, cursor } = this
    const slow = 1 - Math.exp(-dt * 3.5)
    const quick = 1 - Math.exp(-dt * 9)
    pointer.x += (pointer.tx - pointer.x) * slow
    pointer.y += (pointer.ty - pointer.y) * slow
    cursor.x += (cursor.tx - cursor.x) * quick
    cursor.y += (cursor.ty - cursor.y) * quick
    cursor.energy *= Math.exp(-dt * 1.1)
    cursor.heat += (cursor.energy - cursor.heat) * slow
    this.scroll += (this.options.getScroll() - this.scroll) * quick

    this.draw()
    this.raf = requestAnimationFrame(this.loop)
  }

  /**
   * Se a máquina não acompanha, baixa a resolução em vez de travar.
   * Se baixar não ajuda, o limite é do navegador (economia de energia, 30 Hz):
   * volta a nitidez anterior e para de tentar.
   */
  private adaptQuality(elapsed: number) {
    if (this.qualityLocked || elapsed > 200) return
    this.frameAverage += (elapsed - this.frameAverage) * 0.05
    if (++this.framesSinceResize < 90) return

    const { previous } = this
    if (previous && this.frameAverage > previous.frame * 0.9) {
      this.dpr = previous.dpr
      this.density = 0.6 // o gargalo não são os pixels: alivia os cálculos
      this.qualityLocked = true
      this.applySize()
    } else if (this.frameAverage > SLOW_FRAME_MS && this.dpr > MIN_DPR) {
      this.previous = { dpr: this.dpr, frame: this.frameAverage }
      this.dpr = Math.max(MIN_DPR, this.dpr * 0.75)
      this.density = Math.max(0.5, this.density * 0.8)
      this.applySize()
    } else {
      this.previous = undefined
    }
  }

  private draw() {
    const { gl, programs, time, scroll, pointer, cursor, rect, view } = this
    const yaw = pointer.x * 0.2 + Math.sin(time * 0.35) * 0.05
    const pitch = pointer.y * 0.09 + Math.sin(time * 0.27) * 0.02
    const reveal = 1 - Math.pow(1 - this.reveal, 3)

    const use = (program: Program) => {
      gl.useProgram(program.handle)
      gl.uniform4f(program.u('uRect'), rect.x, rect.y, rect.width, rect.height)
      gl.uniform2f(program.u('uView'), view.width, view.height)
      gl.uniform1f(program.u('uTime'), time)
      gl.uniform2f(program.u('uTilt'), yaw, pitch)
      gl.uniform3f(program.u('uCursor'), cursor.x, cursor.y, cursor.heat)
      gl.uniform1f(program.u('uReveal'), reveal)
      gl.uniform1f(program.u('uBurst'), scroll)
      return program
    }

    // Névoa primeiro, numa textura pequena que o céu amplia. Ela se move devagar:
    // um quadro sim, outro não, é indistinguível.
    if (this.frame++ % 2 === 0 || this.options.still) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fog.frame)
      gl.viewport(0, 0, this.fog.width, this.fog.height)
      use(programs.light)
      this.drawMesh(this.quad, gl.TRIANGLES)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.uniform1i(use(programs.sky).u('uFog'), 1)
    this.drawMesh(this.quad, gl.TRIANGLES)

    use(programs.crystal)
    this.drawMesh(this.crystals, gl.TRIANGLES)

    this.drawRings(use(programs.ring), false)

    // Partículas e rastro antes da foto: passam por trás, sem cobrir o rosto.
    const particles = use(programs.particles)
    gl.uniform1f(particles.u('uDpr'), this.dpr)
    // O miolo da foto só se solta na entrada e na rolagem.
    const whole = reveal < 1 || scroll > 0.0005
    this.drawMesh(this.points, gl.POINTS, 0, Math.floor(this.resting * this.density))
    if (whole) {
      const inner = this.points.count - this.resting
      this.drawMesh(this.points, gl.POINTS, this.resting, Math.floor(inner * this.density))
    }

    if (this.trail.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sparks.buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.trail.data)
      this.trail.dirty = false
    }
    if (time - this.trail.bornAt < SPARK_SECONDS) {
      const sparks = use(programs.trail)
      gl.uniform1f(sparks.u('uDpr'), this.dpr)
      this.drawMesh(this.sparks, gl.POINTS)
    }

    const portrait = use(programs.portrait)
    gl.uniform1i(portrait.u('uPhoto'), 0)
    gl.uniform3f(portrait.u('uOrbitLight'), ...cometPosition(RINGS[0]!, time))
    this.drawMesh(this.relief, gl.TRIANGLES)

    this.drawRings(use(programs.ring), true)

    this.options.onFrame(scroll, pointer.x, pointer.y)
  }

  private drawRings(program: Program, front: boolean) {
    const { gl } = this
    gl.uniform1f(program.u('uFront'), front ? 1 : 0)
    for (const ring of RINGS) {
      gl.uniform4f(program.u('uRing'), ring.radius, ring.tiltX, ring.tiltZ, ring.phase)
      gl.uniform1f(program.u('uSpeed'), ring.speed)
      this.drawMesh(this.strip, gl.TRIANGLE_STRIP)
    }
  }

  private drawMesh(mesh: Mesh, mode: number, first = 0, count = mesh.count) {
    this.gl.bindVertexArray(mesh.vao)
    this.gl.drawArrays(mode, first, count)
  }
}

/** Mesma conta de `orbit` no shader, para o cometa iluminar o rosto ao passar. */
function cometPosition(ring: Ring, time: number): [number, number, number] {
  const angle = (time * ring.speed + ring.phase - 0.01) * Math.PI * 2
  const x0 = Math.cos(angle) * ring.radius
  const z0 = Math.sin(angle) * ring.radius
  const y1 = -Math.sin(ring.tiltX) * z0
  const z1 = Math.cos(ring.tiltX) * z0
  const c = Math.cos(ring.tiltZ)
  const s = Math.sin(ring.tiltZ)
  return [c * x0 - s * y1, s * x0 + c * y1 + 0.06, z1]
}

function gridTriangles(steps: number) {
  const out: number[] = []
  for (let y = 0; y < steps; y++) {
    for (let x = 0; x < steps; x++) {
      const [l, r, t, b] = [x / steps, (x + 1) / steps, y / steps, (y + 1) / steps]
      out.push(l, t, r, t, l, b, l, b, r, t, r, b)
    }
  }
  return out
}

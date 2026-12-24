import { useEffect, useRef, useState } from 'react'
import type { PortraitScene } from '../lib/portrait/PortraitScene'

/** `flat`: sem WebGL2, a foto comum e o texto aparecem num layout estático. */
type SceneState = 'loading' | 'ready' | 'flat'

/** Tempo de cada trecho do fio de luz do loading; combina com --pace no CSS. */
const STEP_MS = 450
const IGNITE_MS = 950

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Liga a cena WebGL ao DOM. A posição do retrato vem do CSS (a própria <img>),
 * então o layout responsivo fica todo na folha de estilo.
 */
export function usePortraitScene() {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasHostRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const [state, setState] = useState<SceneState>('loading')
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const section = sectionRef.current!
    const stage = stageRef.current!
    const image = imageRef.current!
    // Canvas novo a cada montagem: um contexto WebGL perdido não volta.
    const canvas = document.createElement('canvas')
    canvasHostRef.current!.append(canvas)
    const abort = new AbortController()
    const { signal } = abort
    let scene: PortraitScene | undefined
    let observers: Array<{ disconnect(): void }> = []

    async function setup() {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      // Cada etapa só avança o fio quando termina de verdade. O passo mínimo
      // existe para ele ser visto em conexões rápidas.
      const reach = async (value: number) => {
        if (signal.aborted) return
        setProgress(value)
        if (!still) await wait(STEP_MS)
      }

      // O motor vai num chunk separado e não atrasa o resto da página.
      const engine = import('../lib/portrait/PortraitScene')
      const photo = image.decode()
      photo.catch(() => {}) // o erro é tratado no await abaixo
      await reach(0.12)
      const { PortraitScene } = await engine
      await reach(0.45)
      await photo
      await reach(0.8)
      if (signal.aborted) return

      // Só escreve no CSS o que mudou: em repouso, o navegador não recalcula estilo.
      const written = new Map<string, string>()
      const setVar = (name: string, value: string) => {
        if (written.get(name) === value) return
        written.set(name, value)
        section.style.setProperty(name, value)
      }

      const active = new PortraitScene({
        canvas,
        image,
        still,
        getScroll() {
          const distance = section.offsetHeight - stage.offsetHeight
          if (still || distance <= 0) return 0
          return Math.min(1, Math.max(0, -section.getBoundingClientRect().top / distance))
        },
        onFrame(scroll, x, y) {
          setVar('--scroll', scroll.toFixed(4))
          setVar('--tilt-x', x.toFixed(4))
          setVar('--tilt-y', y.toFixed(4))
          section.toggleAttribute('data-passed', scroll > 0.6)
        },
      })
      scene = active

      const measure = () => {
        const box = stage.getBoundingClientRect()
        if (!box.width) return // oculta: não há o que medir
        const photo = image.getBoundingClientRect()
        active.resize(box.width, box.height, {
          x: photo.left - box.left,
          y: photo.top - box.top,
          width: photo.width,
          height: photo.height,
        })
      }
      measure()
      setProgress(1)
      if (!still) await wait(IGNITE_MS)
      if (signal.aborted) return

      const resize = new ResizeObserver(measure)
      resize.observe(stage)
      // Fora da tela, a animação para.
      const visibility = new IntersectionObserver(([entry]) => {
        if (entry!.isIntersecting) active.start()
        else active.stop()
      })
      visibility.observe(stage)
      observers = [resize, visibility]

      stage.addEventListener(
        'pointermove',
        (event) => {
          const box = stage.getBoundingClientRect()
          active.movePointer(event.clientX - box.left, event.clientY - box.top)
        },
        { signal, passive: true },
      )
      stage.addEventListener('pointerleave', () => active.liftPointer(), { signal })
      canvas.addEventListener(
        'webglcontextlost',
        () => {
          active.stop()
          setState('flat')
        },
        { signal },
      )
      setState('ready')
    }

    setup().catch((error: unknown) => {
      if (signal.aborted) return
      console.warn('Efeito do retrato desativado:', error)
      setState('flat')
    })

    return () => {
      abort.abort()
      observers.forEach((observer) => observer.disconnect())
      scene?.destroy()
      canvas.remove()
      setState('loading')
      setProgress(0)
    }
  }, [])

  return { state, progress, sectionRef, stageRef, canvasHostRef, imageRef }
}

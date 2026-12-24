import { useEffect, useRef } from 'react'

const DRIFT = 34 // px por segundo
const CURVE_ANGLE = 30 // graus na lateral da tela
const CURVE_DEPTH = 170 // px que a lateral avança

/**
 * Fileira infinita sobre uma parede curva. Desliza sozinha, acelera com a
 * rolagem da página e pode ser arrastada com inércia.
 * Os cartões são filhos diretos do elemento, todos da mesma largura.
 */
export function useCurvedRow<T extends HTMLElement>(direction: 1 | -1) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const row = ref.current!
    const cards = [...row.children] as HTMLElement[]
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const abort = new AbortController()
    const options = { signal: abort.signal }

    let step = 1
    let width = 1
    let offset = 0
    let velocity = 0 // px por segundo, somada ao deslize
    let pace = 1 // 1 livre, menor com o mouse em cima
    let hovered = false
    let drag: { id: number; x: number; moved: number } | null = null
    let scrollY = window.scrollY
    let last = 0
    let raf = 0

    const place = () => {
      const loop = step * cards.length
      cards.forEach((card, i) => {
        // Posição do centro do cartão, repetida em volta do centro da tela.
        const x = ((((i * step + offset) % loop) + loop * 1.5) % loop) - loop / 2
        const side = Math.max(-1.6, Math.min(1.6, x / (width / 2)))
        const hidden = Math.abs(x) > width / 2 + step * 1.5
        card.style.visibility = hidden ? 'hidden' : 'visible'
        if (hidden) return
        card.style.transform = `translate3d(${x.toFixed(1)}px,0,${(side * side * CURVE_DEPTH).toFixed(1)}px) rotateY(${(-side * CURVE_ANGLE).toFixed(2)}deg)`
      })
    }

    const measure = () => {
      width = row.clientWidth
      step = cards[0]!.offsetWidth + parseFloat(getComputedStyle(row).columnGap || '0')
      place()
    }

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      const scrolled = window.scrollY - scrollY
      scrollY = window.scrollY
      if (!drag) {
        velocity += scrolled * direction * 2.2
        velocity = Math.max(-1400, Math.min(1400, velocity * Math.exp(-dt * 2.6)))
        pace += ((hovered ? 0.2 : 1) - pace) * (1 - Math.exp(-dt * 5))
        offset += (DRIFT * direction * pace + velocity) * dt
      }
      place()
      raf = requestAnimationFrame(loop)
    }

    const start = () => {
      if (raf || still) return
      last = performance.now()
      scrollY = window.scrollY
      raf = requestAnimationFrame(loop)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }

    row.addEventListener('pointerenter', (e) => (hovered = e.pointerType === 'mouse'), options)
    row.addEventListener('pointerleave', () => (hovered = false), options)
    row.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button) return
        drag = { id: e.pointerId, x: e.clientX, moved: 0 }
        velocity = 0
      },
      options,
    )
    let moveTime = 0
    window.addEventListener(
      'pointermove',
      (e) => {
        if (drag?.id !== e.pointerId) return
        const dx = e.clientX - drag.x
        const dt = Math.max(8, e.timeStamp - moveTime) / 1000
        moveTime = e.timeStamp
        drag.x = e.clientX
        drag.moved += Math.abs(dx)
        offset += dx
        velocity += (dx / dt - velocity) * 0.35
        row.toggleAttribute('data-dragging', drag.moved > 6)
        if (still) place()
      },
      options,
    )
    let suppressClick = false
    const release = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return
      suppressClick = drag.moved > 6
      if (e.timeStamp - moveTime > 90) velocity = 0 // soltou parado
      drag = null
      row.removeAttribute('data-dragging')
    }
    window.addEventListener('pointerup', release, options)
    window.addEventListener('pointercancel', release, options)
    // Arrastar por cima de um link não deve abri-lo.
    row.addEventListener(
      'click',
      (e) => {
        if (suppressClick) e.preventDefault()
        suppressClick = false
      },
      { ...options, capture: true },
    )
    // Pelo teclado, o cartão focado vem para o centro.
    row.addEventListener(
      'focusin',
      (e) => {
        if (!(e.target as HTMLElement).matches(':focus-visible')) return
        const index = cards.findIndex((card) => card.contains(e.target as Node))
        offset = -index * step
        velocity = 0
        hovered = true
        place()
      },
      options,
    )
    row.addEventListener('focusout', () => (hovered = false), options)

    const resize = new ResizeObserver(measure)
    resize.observe(row)
    const visibility = new IntersectionObserver(([entry]) => (entry!.isIntersecting ? start() : stop()))
    visibility.observe(row)

    return () => {
      abort.abort()
      stop()
      resize.disconnect()
      visibility.disconnect()
    }
  }, [direction])

  return ref
}

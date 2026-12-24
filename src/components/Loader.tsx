import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react'
import styles from './Loader.module.css'

interface Props {
  /** Progresso real, de 0 a 1. */
  progress: number
  done: boolean
  /** Foto da hero: o tamanho dela define a curva do planeta. */
  photo: RefObject<HTMLImageElement | null>
}

/** Um fio de luz desenha o horizonte do planeta, na mesma curva da cena WebGL. */
export function Loader({ progress, done, photo }: Props) {
  const [view, setView] = useState({ width: 0, height: 0, radius: 1 })

  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = document.documentElement
      // Mesma conta de `skyFragment`, em shaders.ts.
      setView({ width, height, radius: Math.max(1.5 * (photo.current?.offsetWidth ?? 0), width * 1.05) })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [photo])

  const { width, height, radius } = view
  const top = height * 0.8
  const center = { x: width / 2, y: top + radius }
  const half = Math.asin(Math.min(1, width / 2 / radius)) // ângulo do centro até a lateral da tela
  const side = center.y - Math.cos(half) * radius
  const arc = `M0 ${side}A${radius} ${radius} 0 0 1 ${width} ${side}`

  const style = {
    '--progress': progress,
    '--angle': `${(((progress * 2 - 1) * half) / Math.PI) * 180}deg`,
    '--origin': `${center.x}px ${center.y}px`,
    '--horizon': `${top}px`,
  } as CSSProperties

  return (
    <div className={styles.loader} data-full={progress >= 1} data-done={done} style={style} role="status">
      <span className={styles.label}>{done ? '' : 'Carregando'}</span>
      <div className={styles.dawn} aria-hidden="true" />
      <svg className={styles.sky} width={width} height={height} aria-hidden="true">
        {/* Tapa a luz de trás, para ela terminar na curva e não numa linha reta. */}
        <circle className={styles.planet} cx={center.x} cy={center.y} r={radius} />
        <path className={styles.halo} d={arc} pathLength={1} />
        <path className={styles.glow} d={arc} pathLength={1} />
        <path className={styles.line} d={arc} pathLength={1} />
        <g className={styles.tip}>
          <circle cx={center.x} cy={top} r={16} />
          <circle cx={center.x} cy={top} r={6} />
          <circle cx={center.x} cy={top} r={2.5} />
        </g>
      </svg>
    </div>
  )
}

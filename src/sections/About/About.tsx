import type { CSSProperties } from 'react'
import { site } from '../../content/site'
import styles from './About.module.css'

const { title, photo, lead, sides } = site.about
const words = lead.split(' ')

export function About() {
  return (
    <section id="sobre" className={styles.about}>
      <div className={styles.portrait}>
        <img src={photo} alt="Guilherme Dumont de moletom escuro, olhando para a câmera" width={900} height={900} loading="lazy" decoding="async" />
      </div>
      <div className={styles.copy}>
        <h2>{title}</h2>
        {/* As palavras acendem conforme a rolagem. */}
        <p className={styles.lead}>
          {words.map((word, i) => (
            <span key={i} style={{ '--at': i / words.length } as CSSProperties}>
              {word}{' '}
            </span>
          ))}
        </p>
        <div className={styles.sides}>
          {sides.map((side) => (
            <div key={side.title}>
              <h3>{side.title}</h3>
              <p>{side.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

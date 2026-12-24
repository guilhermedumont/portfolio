import { Loader } from '../../components/Loader'
import { site } from '../../content/site'
import { usePortraitScene } from '../../hooks/usePortraitScene'
import styles from './Hero.module.css'

export function Hero() {
  const { state, progress, sectionRef, stageRef, canvasHostRef, imageRef } = usePortraitScene()
  const { name, lastNameSplit, role, statement, actions } = site
  const fullName = `${name.first} ${name.last}`

  return (
    <section id="inicio" ref={sectionRef} className={styles.hero} data-state={state}>
      <Loader progress={progress} done={state !== 'loading'} photo={imageRef} />
      <div ref={stageRef} className={styles.stage}>
        {/* O nome fica atrás do canvas: as luzes e o retrato passam na frente dele. */}
        <h1 className={styles.name} aria-label={fullName}>
          <span className={styles.first} aria-hidden="true">
            {name.first}
          </span>
          <span className={styles.last} aria-hidden="true">
            {lastNameSplit.map((part) => (
              <span key={part}>{part}</span>
            ))}
          </span>
        </h1>

        <img
          ref={imageRef}
          className={styles.photo}
          src="/portrait/portrait-1254.webp"
          srcSet="/portrait/portrait-720.webp 720w, /portrait/portrait-1254.webp 1254w"
          sizes="(max-width: 820px) 135vw, 66vw"
          width={1254}
          height={1254}
          alt={`Retrato de ${fullName}`}
          fetchPriority="high"
        />
        <div ref={canvasHostRef} className={styles.canvas} aria-hidden="true" />

        <p className={styles.role}>
          {role.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>
        <a className={styles.next} href={actions.primary.href}>
          {actions.primary.label}
        </a>

        <div className={styles.statement}>
          <p>{statement}</p>
          <a className={styles.next} href={actions.secondary.href}>
            {actions.secondary.label}
          </a>
        </div>
      </div>
    </section>
  )
}

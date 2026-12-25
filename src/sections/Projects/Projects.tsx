import { site } from '../../content/site'
import { useCurvedRow } from '../../hooks/useCurvedRow'
import { ProjectCard } from './ProjectCard'
import styles from './Projects.module.css'

const { title, items } = site.projects
const middle = Math.ceil(items.length / 2)

export function Projects() {
  return (
    <section id="projetos" className={styles.projects}>
      <h2 className={styles.title}>{title}</h2>
      <div className={styles.wall}>
        <Row items={items.slice(0, middle)} direction={-1} />
        <Row items={items.slice(middle)} direction={1} />
      </div>
    </section>
  )
}

/** Cartões suficientes para passar da largura da tela sem mostrar emenda. */
const MIN_CARDS = 8

function Row({ items, direction }: { items: typeof site.projects.items; direction: 1 | -1 }) {
  const ref = useCurvedRow<HTMLUListElement>(direction)
  const copies = Math.ceil(MIN_CARDS / items.length)

  return (
    <ul ref={ref} className={styles.row}>
      {Array.from({ length: copies }, (_, copy) =>
        items.map((project) => (
          // As cópias só preenchem o mural: ficam fora do teclado e do leitor de tela.
          <li key={`${copy}-${project.title}`} className={styles.card} inert={copy > 0 && !project.href} aria-hidden={copy > 0}>
            <ProjectCard project={project} copy={copy > 0} />
          </li>
        )),
      )}
    </ul>
  )
}

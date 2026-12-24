import { site } from '../content/site'
import styles from './Header.module.css'

export function Header() {
  return (
    <header className={styles.header}>
      <a className={styles.mark} href="#inicio" aria-label={`${site.name.first} ${site.name.last}, início`}>
        G<i aria-hidden="true" />D
      </a>
      <nav className={styles.nav} aria-label="Principal">
        {site.nav.map((item) => (
          <a key={item.href} href={item.href}>
            {item.label}
          </a>
        ))}
      </nav>
    </header>
  )
}

import { site } from '../content/site'
import styles from './Footer.module.css'

const { name, links } = site

export function Footer() {
  return (
    <footer className={styles.footer}>
      {/* O horizonte do loading e da hero volta para fechar a página. */}
      <div className={styles.planet} aria-hidden="true" />
      <p className={styles.name} aria-hidden="true">
        {name.last}
      </p>
      <div className={styles.base}>
        <p>
          © {new Date().getFullYear()} {name.first} {name.last}
        </p>
        {links.length > 0 && (
          <ul className={styles.links}>
            {links.map((link) => (
              <li key={link.href}>
                <a href={link.href} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        )}
        <a className={styles.top} href="#inicio" aria-label="Voltar ao início">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20V4M5 11l7-7 7 7" />
          </svg>
        </a>
      </div>
    </footer>
  )
}

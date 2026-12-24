import { useRef } from 'react'
import type { Project } from '../../content/site'
import styles from './Projects.module.css'

export function ProjectCard({ project, copy }: { project: Project; copy: boolean }) {
  const video = useRef<HTMLVideoElement>(null)
  const { title, kind, cover, href, preview } = project

  const content = (
    <>
      <img src={cover} alt="" width={800} height={520} loading="lazy" decoding="async" draggable={false} />
      {preview && <video ref={video} src={preview} muted loop playsInline preload="none" />}
      <div className={styles.caption}>
        <h3>{title}</h3>
        <p>{kind}</p>
      </div>
    </>
  )
  const hover = {
    className: styles.face,
    onPointerEnter: () => void video.current?.play().catch(() => {}),
    onPointerLeave: () => video.current?.pause(),
  }

  return href ? (
    <a {...hover} href={href} target="_blank" rel="noreferrer" draggable={false} tabIndex={copy ? -1 : undefined}>
      {content}
    </a>
  ) : (
    <div {...hover}>{content}</div>
  )
}

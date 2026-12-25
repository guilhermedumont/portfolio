export interface Project {
  title: string
  cover: string
  /** Página ou vídeo do projeto. Sem link, o cartão não é clicável. */
  href?: string
  /** Trecho curto e mudo (mp4/webm) que toca ao passar o mouse. */
  preview?: string
}

/** Provisórios: troque título, capa e link pelos trabalhos reais. */
const projects: Project[] = Array.from({ length: 8 }, (_, i) => ({
  title: `Projeto ${i + 1}`,
  cover: `/covers/capa-${i + 1}.webp`,
}))

/** Todo o texto do site fica aqui, separado dos componentes. */
export const site = {
  name: { first: 'Guilherme', last: 'Dumont' },
  /** O sobrenome gigante se divide em volta da cabeça. */
  lastNameSplit: ['Dum', 'ont'],
  nav: [
    { label: 'Projetos', href: '#projetos' },
  ],
  /** Redes e contato, no rodapé. Ex.: { label: 'Instagram', href: 'https://instagram.com/...' } */
  links: [] as Array<{ label: string; href: string }>,
  action: { label: 'Ver projetos', href: '#projetos' },
  projects: {
    title: 'Projetos',
    items: projects,
  },
} as const

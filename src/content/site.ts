export interface Project {
  title: string
  kind: string
  cover: string
  /** Página ou vídeo do projeto. Sem link, o cartão não é clicável. */
  href?: string
  /** Trecho curto e mudo (mp4/webm) que toca ao passar o mouse. */
  preview?: string
}

/** Provisórios: troque título, capa e link pelos trabalhos reais. */
const projects: Project[] = Array.from({ length: 8 }, (_, i) => ({
  title: `Projeto ${i + 1}`,
  kind: i % 2 ? 'Site' : 'Vídeo',
  cover: `/covers/capa-${i + 1}.webp`,
}))

/** Todo o texto do site fica aqui, separado dos componentes. */
export const site = {
  name: { first: 'Guilherme', last: 'Dumont' },
  /** O sobrenome gigante se divide em volta da cabeça. */
  lastNameSplit: ['Dum', 'ont'],
  role: ['Editor de vídeo', 'e programador'],
  statement: 'Edito vídeos e escrevo código. Do primeiro corte ao site no ar.',
  nav: [
    { label: 'Projetos', href: '#projetos' },
    { label: 'Sobre', href: '#sobre' },
    { label: 'Contato', href: '#contato' },
  ],
  actions: {
    primary: { label: 'Ver projetos', href: '#projetos' },
    secondary: { label: 'Falar comigo', href: '#contato' },
  },
  projects: {
    title: 'Projetos',
    /** Faixa acima do mural. Pode virar uma lista de clientes. */
    marks: [
      { icon: 'play', label: 'Edição de vídeo' },
      { icon: 'code', label: 'Programação' },
      { icon: 'window', label: 'Sites' },
    ],
    items: projects,
  },
  about: {
    title: 'Sobre mim',
    photo: '/about/guilherme-900.webp',
    lead: 'Sou Guilherme Dumont. Edito vídeos e programo sites, e levo o cuidado de um para o outro: ritmo no corte, detalhe no código.',
    sides: [
      { title: 'No vídeo', text: 'Escolho o que fica, o que sai e o tempo de cada plano, até a história andar sozinha.' },
      { title: 'No código', text: 'Construo páginas com movimento, luz e profundidade, que abrem rápido em qualquer tela.' },
    ],
  },
} as const

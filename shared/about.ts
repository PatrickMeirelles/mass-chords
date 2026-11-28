/**
 * Content of "Conheça o Cecília" (spec 0002, §6).
 * Nothing here is secret: it is all shown on a public page.
 */
export interface AboutLink {
  label: string;
  url: string;
  icon: 'instagram' | 'linkedin' | 'github' | 'mail' | 'link';
}

export const ABOUT = {
  author: 'Patrick Meirelles',
  role: 'Programador e violonista',
  /** Opens the story, so readers know who is talking before the first paragraph. */
  intro: 'Muito prazer, eu sou o Patrick Meirelles!',
  /** The author's own words, one string per paragraph. */
  story: [
    'Sou programador e toco violão na minha comunidade. Nos últimos tempos, comecei a estudar mais a fundo a liturgia: a Missa, suas normas, seus ritos e os santos que fazem parte da história da nossa fé.',
    'Nesse caminho encontrei São Carlo Acutis, que conheço desde a sua canonização. Me identifiquei muito com ele: um jovem que amava a tecnologia e a colocou a serviço de Deus. Depois, procurando inspiração para a música, encontrei Santa Cecília, padroeira dos músicos.',
    'Este projeto nasceu no dia dela, 22 de novembro de 2026, de uma necessidade simples: deixar a pasta de cifras de lado e ter a Missa inteira organizada, na ordem certa, na palma da mão. Vê-lo no ar foi uma das entregas mais reconfortantes da minha vida, e também para a minha fé.',
    'Espero que ele ajude muitos músicos que servem à nossa liturgia, para que possam se preocupar menos com papéis e rezar mais enquanto tocam. Tudo para a maior glória de Deus.',
  ],
  prayer: 'São Carlo Acutis e Santa Cecília, rogai por nós.',
  links: [
    { label: 'Instagram', url: 'https://www.instagram.com/ptrick_gm', icon: 'instagram' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/patrick-meirelles/', icon: 'linkedin' },
    { label: 'GitHub', url: 'https://github.com/PatrickMeirelles', icon: 'github' },
    { label: 'Email', url: 'mailto:meirelles.dev@gmail.com', icon: 'mail' },
  ] satisfies AboutLink[],
  pix: {
    key: '64d157da-c884-447e-9dca-3a672fad2930',
    receiverName: 'Patrick Meirelles',
    city: 'São Paulo',
    description: 'Apoio ao Cecilia',
  },
} as const;

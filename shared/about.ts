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
  sentence: 'Toco na Missa de domingo e escrevo software durante a semana. Fiz o Cecília para aposentar a pasta de cifras do nosso grupo — e para que ela sirva a outros grupos também.',
  links: [
    { label: 'Instagram', url: 'https://www.instagram.com/ptrick_gm', icon: 'instagram' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/patrick-meirelles/', icon: 'linkedin' },
    { label: 'GitHub', url: 'https://github.com/PatrickMeirelles', icon: 'github' },
  ] satisfies AboutLink[],
  pix: {
    key: '64d157da-c884-447e-9dca-3a672fad2930',
    receiverName: 'Patrick Meirelles',
    city: 'Sao Paulo',
    description: 'Apoio ao Cecilia',
  },
} as const;

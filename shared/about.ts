/**
 * Content of "Conheça o Cecília" (spec 0002, §6).
 * PLACEHOLDER DATA (spec 0002 §10.2): the owner replaces the sentence, links and Pix
 * key before going public. Nothing here is secret: it is shown on a public page.
 */
export interface AboutLink {
  label: string;
  url: string;
  icon: 'instagram' | 'github' | 'mail' | 'link';
}

export const ABOUT = {
  author: 'Patrick Meirelles',
  sentence: 'Toco na Missa de domingo e escrevo software durante a semana. Fiz o Cecília para aposentar a pasta de cifras do nosso grupo — e para que ela sirva a outros grupos também.',
  links: [
    { label: 'Instagram', url: 'https://www.instagram.com/exemplo', icon: 'instagram' },
    { label: 'GitHub', url: 'https://github.com/exemplo', icon: 'github' },
    { label: 'Email', url: 'mailto:contato@exemplo.com', icon: 'mail' },
  ] satisfies AboutLink[],
  pix: {
    key: '123e4567-e89b-12d3-a456-426614174000',
    receiverName: 'Patrick Meirelles',
    city: 'Sao Paulo',
    description: 'Apoio ao Cecilia',
  },
} as const;

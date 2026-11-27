/**
 * Static Pix "copia e cola" (BR Code / EMV MPM) without an amount, for the
 * "Apoie, se quiser" card (spec 0002, §6). Pure, so it is unit tested.
 */

/** CRC16-CCITT (poly 0x1021, init 0xFFFF), as required by the BR Code spec. */
export function crc16(data: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(data)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const field = (id: string, value: string) => {
  if (value.length > 99) throw new Error(`Pix field ${id} is too long`);
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
};

/** Name and city must be plain ASCII: drop accents and anything unusual. */
export const pixText = (s: string, max: number) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export interface PixInput {
  key: string;
  name: string;
  city: string;
  /** Optional short message shown to the payer by some banks. */
  description?: string;
}

export function pixPayload({ key, name, city, description }: PixInput): string {
  const account = field('00', 'br.gov.bcb.pix') + field('01', key.trim()) + (description ? field('02', pixText(description, 40)) : '');
  const body =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') + // BRL
    field('58', 'BR') +
    field('59', pixText(name, 25)) +
    field('60', pixText(city, 15)) +
    field('62', field('05', '***')) +
    '6304';
  return body + crc16(body);
}

import { describe, expect, it } from 'vitest';
import { crc16, pixPayload, pixText } from './pix';

describe('crc16', () => {
  it('matches the CRC-16/CCITT-FALSE check value', () => {
    expect(crc16('123456789')).toBe('29B1');
  });
});

describe('pixPayload', () => {
  it('reproduces the example from the Banco Central BR Code manual', () => {
    expect(pixPayload({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' })).toBe(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D',
    );
  });

  it('has no amount field, so the payer chooses the value', () => {
    expect(pixPayload({ key: 'k@x.com', name: 'A', city: 'B' })).not.toMatch(/54\d\d\d/);
  });

  it('cleans accents and limits name (25) and city (15)', () => {
    expect(pixText('Cecília São João', 25)).toBe('Cecilia Sao Joao');
    const p = pixPayload({ key: 'k@x.com', name: 'José da Conceição Albuquerque Neto', city: 'São José dos Campos' });
    expect(p).toContain('5925Jose da Conceicao Albuque');
    expect(p).toContain('6015Sao Jose dos Ca');
    expect(p.slice(-4)).toBe(crc16(p.slice(0, -4)));
  });

  it('can carry a short description', () => {
    expect(pixPayload({ key: 'k@x.com', name: 'A', city: 'B', description: 'Apoio ao Cecília' })).toContain('0216Apoio ao Cecilia');
  });
});

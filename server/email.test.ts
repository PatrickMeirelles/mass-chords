import { describe, expect, it, vi } from 'vitest';
import { RESEND_URL, resetEmail, sendEmail } from './email';

describe('resetEmail', () => {
  it('greets by first name, escapes HTML and carries the link in both parts', () => {
    const e = resetEmail('a@b.com', '<Ana> Maria', 'https://x.dev/redefinir-senha#tok', 60);
    expect(e.text).toContain('Olá, <Ana>!');
    expect(e.html).toContain('Olá, &#60;Ana&#62;!');
    expect(e.text).toContain('https://x.dev/redefinir-senha#tok');
    expect(e.html).toContain('href="https://x.dev/redefinir-senha#tok"');
    expect(e.text).toContain('60 minutos');
  });
});

describe('sendEmail', () => {
  it('posts to Resend and throws on errors', async () => {
    const fetchFn = vi.fn(async () => new Response('bad', { status: 422 }));
    await expect(sendEmail('k', 'F <f@x.com>', { to: 't@x.com', subject: 's', html: 'h', text: 't' }, fetchFn)).rejects.toThrow('422');
    expect(fetchFn).toHaveBeenCalledWith(RESEND_URL, expect.objectContaining({ method: 'POST' }));
  });
});

/** Transactional email through the Resend REST API (spec 0002, §5.7). */
export const RESEND_URL = 'https://api.resend.com/emails';

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(apiKey: string, from: string, email: Email, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export function resetEmail(to: string, displayName: string, link: string, minutes: number): Email {
  const first = displayName.trim().split(/\s+/)[0] || 'olá';
  const text = [
    `Olá, ${first}!`,
    '',
    'Alguém (provavelmente você) pediu para redefinir a senha da sua conta no Cecília — Cifras da Missa.',
    `Para escolher uma nova senha, abra este link em até ${minutes} minutos:`,
    '',
    link,
    '',
    'Se não foi você, ignore este email: sua senha continua a mesma.',
    '',
    'Santa Cecília, rogai por nós.',
  ].join('\n');
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f6efe4;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#2b2118">
<div style="max-width:480px;margin:0 auto;padding:32px 24px">
<p style="font-family:Georgia,serif;font-size:24px;margin:0 0 24px;color:#7a4b16">Cecília</p>
<p style="font-size:16px;line-height:1.5">Olá, ${escapeHtml(first)}!</p>
<p style="font-size:16px;line-height:1.5">Alguém (provavelmente você) pediu para redefinir a senha da sua conta no Cecília — Cifras da Missa.</p>
<p style="margin:28px 0"><a href="${escapeHtml(link)}" style="background:#d9984f;color:#1f160d;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:999px;display:inline-block">Escolher nova senha</a></p>
<p style="font-size:14px;line-height:1.5;color:#6b5a48">O link vale por ${minutes} minutos e só funciona uma vez. Se não foi você, ignore este email: sua senha continua a mesma.</p>
<p style="font-size:14px;color:#6b5a48;margin-top:32px">Santa Cecília, rogai por nós.</p>
</div></body></html>`;
  return { to, subject: 'Redefinir sua senha do Cecília', html, text };
}

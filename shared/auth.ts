import { z } from 'zod';

/** Account rules (spec 0002, §5). Shared by the forms and the API. */
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_DISPLAY_NAME_LENGTH = 60;
export const QUOTA_BYTES = 500 * 1024 * 1024;
export const QUOTA_SHEETS = 1000;
export const SESSION_DAYS = 60;

/**
 * Very common passwords (lowercased) rejected at sign-up and password change.
 * Short curated list incl. Brazilian favourites; length rules do the rest.
 */
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  '12345678', '123456789', '1234567890', '12345678910', '87654321', '11111111', '00000000', '88888888',
  '12341234', '11223344', '123123123', 'password', 'password1', 'password123', 'passw0rd', 'qwertyui',
  'qwerty123', 'qwertyuiop', 'asdfghjk', 'asdfasdf', 'zxcvbnm1', '1q2w3e4r', '1q2w3e4r5t', 'q1w2e3r4',
  'abc12345', 'abcd1234', 'aa123456', 'iloveyou', 'sunshine', 'princess', 'football', 'baseball',
  'welcome1', 'trustno1', 'superman', 'starwars', 'whatever', 'dragon12', 'letmein1', 'monkey12',
  'senha123', 'senha1234', 'senhasenha', 'mudar123', 'mudar1234', 'trocar123', 'brasil123', 'brasil2026',
  'flamengo', 'flamengo1', 'corinthians', 'palmeiras', 'saopaulo', 'vasco123', 'gremio123', 'cruzeiro',
  'deusefiel', 'jesuscristo', 'jesus123', 'jesuseamor', 'deus1234', 'deusmeama', 'mariamae', 'aleluia1',
  'amorzinho', 'meuamor1', 'familia1', 'cecilia1', 'cecilia123', 'cifras123', 'missa123', 'igreja123',
]);

const collapse = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

export const emailSchema = z
  .string()
  .transform((s) => s.trim().toLowerCase())
  .pipe(z.email('Informe um email válido.').max(254, 'Email muito longo.'));

export const displayNameSchema = z
  .string()
  .transform(collapse)
  .pipe(
    z
      .string()
      .min(1, 'Informe seu nome.')
      .max(MAX_DISPLAY_NAME_LENGTH, `Máximo de ${MAX_DISPLAY_NAME_LENGTH} caracteres.`),
  );

/** Returns a pt-BR problem description, or null when the password is acceptable. */
export function passwordProblem(password: string, email?: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use no máximo ${MAX_PASSWORD_LENGTH} caracteres.`;
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return 'Essa senha é muito comum. Escolha outra.';
  if (/^(.)\1+$/.test(password)) return 'Não use o mesmo caractere repetido.';
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local)) return 'A senha não pode conter seu email.';
  return null;
}

/** 0–4 hint for the sign-up form (not a security boundary). */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 | 4 {
  if (passwordProblem(password)) return 0;
  let score = 1;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return Math.min(score, 4) as 0 | 1 | 2 | 3 | 4;
}

const passwordField = z.string().max(MAX_PASSWORD_LENGTH, `Use no máximo ${MAX_PASSWORD_LENGTH} caracteres.`);

export const signupSchema = z
  .object({
    displayName: displayNameSchema,
    email: emailSchema,
    password: passwordField,
    turnstileToken: z.string().max(4096).optional(),
  })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password, v.email);
    if (problem) ctx.addIssue({ code: 'custom', path: ['password'], message: problem });
  });
export type SignupBody = z.input<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordField.min(1, 'Informe a senha.'),
});
export type LoginBody = z.input<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: passwordField.min(1, 'Informe a senha atual.'),
  newPassword: passwordField,
});

/** Client-side check for the "Confirme a senha" field (typos at sign-up / reset). */
export const confirmProblem = (password: string, confirm: string): string | null =>
  !confirm ? 'Digite a senha de novo.' : confirm !== password ? 'As senhas não coincidem.' : null;

/** Password reset (spec 0002, §5.7). */
export const RESET_TOKEN_MINUTES = 60;
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({
  // 32 random bytes, base64url (43 chars).
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Link inválido.'),
  password: passwordField,
});
export type ResetBody = z.input<typeof resetSchema>;

export const patchMeSchema = z.object({ displayName: displayNameSchema }).strict();

export const meResponseSchema = z.object({
  id: z.string(),
  email: z.email(),
  displayName: z.string(),
  usage: z.object({ bytes: z.number(), sheets: z.number() }),
  quota: z.object({ bytes: z.number(), sheets: z.number() }),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

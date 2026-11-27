import { describe, expect, it } from 'vitest';
import { emailSchema, loginSchema, passwordProblem, passwordStrength, signupSchema } from './auth';

describe('passwordProblem', () => {
  it('enforces length, common passwords, repetition and the email', () => {
    expect(passwordProblem('curta')).toBe('Use pelo menos 8 caracteres.');
    expect(passwordProblem('x'.repeat(129))).toBe('Use no máximo 128 caracteres.');
    expect(passwordProblem('Senha123')).toBe('Essa senha é muito comum. Escolha outra.');
    expect(passwordProblem('aaaaaaaaaa')).toBe('Não use o mesmo caractere repetido.');
    expect(passwordProblem('maria-1234', 'maria@example.com')).toBe('A senha não pode conter seu email.');
    expect(passwordProblem('ana-12345', 'ana@example.com')).toBeNull(); // local part shorter than 4: allowed
    expect(passwordProblem('cantando-a-deus')).toBeNull();
  });

  it('strength hint grows with length and variety', () => {
    expect(passwordStrength('12345678')).toBe(0);
    expect(passwordStrength('cantando')).toBe(1);
    expect(passwordStrength('cantando-a-deus')).toBe(2);
    expect(passwordStrength('Cantando-a-Deus-22')).toBe(4);
  });
});

describe('schemas', () => {
  it('normalizes email and name', () => {
    expect(emailSchema.parse('  Ana@Example.COM ')).toBe('ana@example.com');
    const v = signupSchema.parse({ displayName: ' Ana   Maria ', email: 'ANA@x.com', password: 'cantando-a-deus' });
    expect(v).toMatchObject({ displayName: 'Ana Maria', email: 'ana@x.com' });
  });

  it('reports the password problem on the password field', () => {
    const r = signupSchema.safeParse({ displayName: 'Ana', email: 'ana@x.com', password: '12345678' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]).toMatchObject({ path: ['password'], message: 'Essa senha é muito comum. Escolha outra.' });
  });

  it('login only needs a non-empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success).toBe(true);
  });
});

import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { confirmProblem, passwordStrength, signupSchema } from '../../shared/auth';
import { useSignup } from '../features/auth/api';
import { AuthLayout, Field, PasswordField } from '../features/auth/AuthLayout';
import { Turnstile, TURNSTILE_SITE_KEY } from '../features/auth/Turnstile';
import { ApiRequestError } from '../lib/api';
import { safeReturnPath } from '../lib/session';
import { errorMessage } from './LoginPage';

type FieldName = 'displayName' | 'email' | 'password' | 'confirm';
const STRENGTH = ['Fraca', 'Razoável', 'Boa', 'Forte', 'Muito forte'] as const;

export function SignupPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const signup = useSignup();
  const [values, setValues] = useState({ displayName: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const set = (k: FieldName) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    setErrors((errs) => (errs[k] ? { ...errs, [k]: undefined } : errs));
  };
  const strength = values.password ? passwordStrength(values.password) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const { confirm, ...body } = values;
    const parsed = signupSchema.safeParse({ ...body, turnstileToken: token ?? undefined });
    const next: Partial<Record<FieldName, string>> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const k = issue.path[0] as FieldName;
        next[k] ??= issue.message;
      }
    }
    // Only worth checking once the password itself is acceptable.
    const mismatch = next.password ? null : confirmProblem(body.password, confirm);
    if (mismatch) next.confirm = mismatch;
    if (Object.keys(next).length) return setErrors(next);
    setErrors({});
    if (TURNSTILE_SITE_KEY && !token) return setFormError('Aguarde a verificação de segurança terminar.');
    try {
      await signup.mutateAsync({ ...body, turnstileToken: token ?? undefined });
      navigate(safeReturnPath(params.get('volta')), { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'EMAIL_TAKEN') setErrors({ email: err.message });
      else setFormError(errorMessage(err));
      // A Turnstile token is single-use.
      setToken(null);
      setTurnstileReset((n) => n + 1);
    }
  };

  return (
    <AuthLayout
      art="crown"
      title="Criar conta"
      subtitle="Grátis. Suas cifras ficam guardadas só para você."
      footer={
        <>
          Já tem conta? <Link to="/entrar">Entrar</Link>
        </>
      }
    >
      <form className="auth__form" onSubmit={submit} noValidate>
        <Field label="Seu nome" autoComplete="name" value={values.displayName} onChange={set('displayName')} error={errors.displayName} maxLength={60} autoFocus />
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={set('email')}
          error={errors.email}
          hint={null}
        />
        {errors.email?.startsWith('Já existe') && (
          <p className="auth__hint">
            <Link to="/entrar">Entrar com este email</Link>
          </p>
        )}
        <PasswordField
          label="Senha"
          autoComplete="new-password"
          value={values.password}
          onChange={set('password')}
          error={errors.password}
          hint={
            <p className="auth__hint" aria-live="polite">
              {strength === null ? (
                'Pelo menos 8 caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar.'
              ) : (
                <span className="strength">
                  <span className="strength__bar" data-level={strength} aria-hidden>
                    <span />
                    <span />
                    <span />
                    <span />
                  </span>
                  {STRENGTH[strength]}
                </span>
              )}
            </p>
          }
        />
        <PasswordField
          label="Confirme a senha"
          autoComplete="new-password"
          value={values.confirm}
          onChange={set('confirm')}
          error={errors.confirm}
        />
        <Turnstile onToken={setToken} resetKey={turnstileReset} />
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--lg auth__submit" disabled={signup.isPending}>
          {signup.isPending ? 'Criando sua conta…' : 'Criar conta'}
        </button>
      </form>
    </AuthLayout>
  );
}

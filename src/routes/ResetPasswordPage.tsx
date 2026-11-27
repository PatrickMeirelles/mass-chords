import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { confirmProblem, passwordProblem, passwordStrength } from '../../shared/auth';
import { useResetPassword } from '../features/auth/api';
import { AuthLayout, PasswordField } from '../features/auth/AuthLayout';
import { ApiRequestError } from '../lib/api';
import { errorMessage } from './LoginPage';

const STRENGTH = ['Fraca', 'Razoável', 'Boa', 'Forte', 'Muito forte'] as const;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Reads the token from the fragment once and removes it from the address bar. */
function takeToken(): string | null {
  const token = window.location.hash.slice(1);
  if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);
  return TOKEN.test(token) ? token : null;
}

/** New password from the emailed link (spec 0002, §5.7). */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [token] = useState(takeToken);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [expired, setExpired] = useState(!token);
  const reset = useResetPassword();
  const strength = password ? passwordStrength(password) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(password);
    setError(problem);
    const mismatch = problem ? null : confirmProblem(password, confirm);
    setConfirmError(mismatch);
    if (problem || mismatch) return;
    try {
      await reset.mutateAsync({ token: token!, password });
      navigate('/missas', { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'RESET_TOKEN_INVALID') setExpired(true);
      else setError(errorMessage(err));
    }
  };

  const footer = (
    <>
      Lembrou a senha? <Link to="/entrar">Entrar</Link>
    </>
  );

  if (expired) {
    return (
      <AuthLayout art="crown" title="Link expirado" subtitle="Este link de redefinição expirou ou já foi usado. Peça um novo — ele chega em instantes." footer={footer}>
        <div className="auth__form">
          <Link to="/esqueci-senha" className="btn btn--primary btn--lg auth__submit">
            Pedir novo link
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout art="crown" title="Nova senha" subtitle="Escolha uma nova senha. Os outros aparelhos vão pedir login de novo." footer={footer}>
      <form className="auth__form" onSubmit={submit} noValidate>
        <PasswordField
          label="Nova senha"
          autoComplete="new-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
          error={error}
          autoFocus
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
          label="Confirme a nova senha"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            setConfirmError(null);
          }}
          error={confirmError}
        />
        <button type="submit" className="btn btn--primary btn--lg auth__submit" disabled={reset.isPending}>
          {reset.isPending ? 'Salvando…' : 'Salvar e entrar'}
        </button>
      </form>
    </AuthLayout>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { loginSchema } from '../../shared/auth';
import { useLogin } from '../features/auth/api';
import { AuthLayout, Field, PasswordField } from '../features/auth/AuthLayout';
import { ApiRequestError, NetworkError } from '../lib/api';
import { safeReturnPath } from '../lib/session';

export function errorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) return err.message;
  if (err instanceof NetworkError) return 'Sem conexão. Verifique a internet e tente de novo.';
  return 'Algo deu errado. Tente de novo.';
}

export function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const back = safeReturnPath(params.get('volta'));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Confira os dados.');
    try {
      await login.mutateAsync(parsed.data);
      navigate(back, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <AuthLayout
      title="Entrar"
      subtitle="Bem-vindo de volta. Suas cifras estão te esperando."
      footer={
        <>
          Ainda não tem conta? <Link to={`/cadastro${params.get('volta') ? `?volta=${encodeURIComponent(back)}` : ''}`}>Criar conta</Link>
        </>
      }
    >
      <form className="auth__form" onSubmit={submit} noValidate>
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <PasswordField
          label="Senha"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          hint={
            <p className="auth__hint auth__forgot">
              <Link to="/esqueci-senha" state={{ email }}>
                Esqueci minha senha
              </Link>
            </p>
          }
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--lg auth__submit" disabled={login.isPending}>
          {login.isPending ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </AuthLayout>
  );
}

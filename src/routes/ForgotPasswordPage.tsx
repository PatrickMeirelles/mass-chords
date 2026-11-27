import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { emailSchema } from '../../shared/auth';
import { useForgotPassword } from '../features/auth/api';
import { AuthLayout, Field } from '../features/auth/AuthLayout';
import { errorMessage } from './LoginPage';

/** Asks for a reset link (spec 0002, §5.7). */
export function ForgotPasswordPage() {
  const location = useLocation();
  const initial = (location.state as { email?: string } | null)?.email ?? '';
  const [email, setEmail] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const forgot = useForgotPassword();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Informe um email válido.');
    setError(null);
    try {
      await forgot.mutateAsync(parsed.data);
      setSentTo(parsed.data);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const footer = (
    <>
      Lembrou? <Link to="/entrar">Entrar</Link>
    </>
  );

  if (sentTo) {
    return (
      <AuthLayout title="Confira seu email" subtitle={`Se existir uma conta com ${sentTo}, enviamos um link para escolher uma nova senha.`} footer={footer}>
        <div className="auth__form">
          <p className="auth__hint">O link vale por 1 hora. Não chegou em alguns minutos? Confira a caixa de spam ou peça de novo.</p>
          <button type="button" className="btn btn--ghost auth__submit" onClick={() => setSentTo(null)}>
            Pedir outro link
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Esqueci minha senha" subtitle="Informe seu email e enviaremos um link para você escolher uma nova." footer={footer}>
      <form className="auth__form" onSubmit={submit} noValidate>
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} autoFocus />
        <button type="submit" className="btn btn--primary btn--lg auth__submit" disabled={forgot.isPending}>
          {forgot.isPending ? 'Enviando…' : 'Enviar link'}
        </button>
      </form>
    </AuthLayout>
  );
}

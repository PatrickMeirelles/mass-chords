import { Link } from 'react-router';
import { useRobots } from '../lib/robots';

/** Temporary target for "Entrar"/"Criar conta" until spec 0002 milestone 3. */
export function AuthPlaceholderPage({ title }: { title: string }) {
  useRobots(false);
  return (
    <div className="auth-placeholder">
      <h1>{title}</h1>
      <p className="muted">As contas chegam na próxima etapa. Por enquanto o app abre direto.</p>
      <Link to="/missas" className="btn btn--primary">
        Abrir o app
      </Link>
      <Link to="/" className="btn btn--ghost">
        Voltar
      </Link>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { confirmProblem, displayNameSchema, passwordProblem } from '../../../shared/auth';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { useMe } from '../../lib/me';
import { useOnline } from '../../lib/online';
import { rememberedUser } from '../../lib/session';
import { showToast } from '../../lib/toast';
import { errorMessage } from '../../routes/LoginPage';
import { formatBytes } from '../library/logic';
import { useChangePassword, useLogout, useUpdateName } from './api';
import { Field, PasswordField } from './AuthLayout';

function NameDialog({ open, current, onClose }: { open: boolean; current: string; onClose: () => void }) {
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const update = useUpdateName();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Nome inválido.');
    try {
      await update.mutateAsync(parsed.data);
      showToast('Nome atualizado');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog
      open={open}
      title="Seu nome"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="name-form" className="btn btn--primary" disabled={update.isPending}>
            Salvar
          </button>
        </>
      }
    >
      <form id="name-form" onSubmit={submit} noValidate>
        <Field label="Nome" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} error={error} autoComplete="name" />
      </form>
    </Dialog>
  );
}

function PasswordDialog({ open, email, onClose }: { open: boolean; email: string; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const change = useChangePassword();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!current) return setError('Informe a senha atual.');
    const problem = passwordProblem(next, email) ?? confirmProblem(next, confirm);
    if (problem) return setError(problem);
    try {
      await change.mutateAsync({ currentPassword: current, newPassword: next });
      showToast('Senha alterada. Os outros aparelhos vão pedir login de novo.');
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Dialog
      open={open}
      title="Trocar senha"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="password-form" className="btn btn--primary" disabled={change.isPending}>
            Trocar senha
          </button>
        </>
      }
    >
      <form id="password-form" className="auth__form" onSubmit={submit} noValidate>
        <PasswordField label="Senha atual" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <PasswordField label="Nova senha" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        <PasswordField label="Confirme a nova senha" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

export function AccountSettings({ beforeLogout }: { beforeLogout?: React.ReactNode }) {
  const me = useMe();
  const online = useOnline();
  const logout = useLogout();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'name' | 'password' | 'logout-all' | null>(null);
  const name = me.data?.displayName ?? rememberedUser()?.displayName ?? '';
  const usage = me.data ? Math.min(1, me.data.usage.bytes / me.data.quota.bytes) : 0;

  const out = async (everywhere: boolean) => {
    await logout.mutateAsync(everywhere);
    navigate('/entrar', { replace: true });
  };

  return (
    <>
      <h2 className="group-title">Conta</h2>
      <div className="card settings-group">
        <div className="settings-row settings-row--item">
          <span className="account">
            <span className="account__avatar" aria-hidden>
              {name.trim().charAt(0).toUpperCase() || <Icon name="user" size={18} />}
            </span>
            <span className="settings-row__main">
              <strong>{name || '—'}</strong>
              <span className="muted">{me.data?.email ?? (online ? 'Carregando…' : 'Offline')}</span>
            </span>
          </span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog('name')} disabled={!me.data || !online}>
            Editar
          </button>
        </div>
        {me.data && (
          <div className="settings-row">
            <span className="muted">Espaço das suas cifras</span>
            <strong>
              {formatBytes(me.data.usage.bytes)} de {formatBytes(me.data.quota.bytes)} · {me.data.usage.sheets}{' '}
              {me.data.usage.sheets === 1 ? 'cifra' : 'cifras'}
            </strong>
            <span className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(usage * 100)} aria-label="Espaço usado">
              <span style={{ width: `${Math.max(usage * 100, usage > 0 ? 2 : 0)}%` }} />
            </span>
          </div>
        )}
        <div className="settings-row settings-row--item">
          <span className="muted">Senha</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog('password')} disabled={!me.data || !online}>
            Trocar senha
          </button>
        </div>
        {beforeLogout}
        <div className="settings-row settings-actions">
          <button type="button" className="btn btn--ghost btn--ghost-danger" onClick={() => out(false)} disabled={logout.isPending}>
            <Icon name="logout" size={18} /> Sair
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog('logout-all')} disabled={!online || logout.isPending}>
            Sair de todos os aparelhos
          </button>
        </div>
      </div>

      {me.data && (
        <>
          <NameDialog key={`n-${dialog === 'name'}`} open={dialog === 'name'} current={me.data.displayName} onClose={() => setDialog(null)} />
          <PasswordDialog key={`p-${dialog === 'password'}`} open={dialog === 'password'} email={me.data.email} onClose={() => setDialog(null)} />
        </>
      )}
      <Dialog
        open={dialog === 'logout-all'}
        title="Sair de todos os aparelhos?"
        onClose={() => setDialog(null)}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDialog(null)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" onClick={() => out(true)} disabled={logout.isPending}>
              Sair de todos
            </button>
          </>
        }
      >
        <p>Você vai precisar entrar de novo em cada celular, tablet ou computador. As Missas baixadas para offline neste aparelho serão apagadas.</p>
      </Dialog>
    </>
  );
}

import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../../components/Icon';
import { useRobots } from '../../lib/robots';
import '../landing/landing.css';

const ART = {
  // Login: a harp wrapped in roses, on the right (the saint herself stays on the landing).
  harp: { src: '/landing/harp.svg', mini: '/landing/harp-mini.svg', className: 'auth__art' },
  // Sign-up: her crown of roses and lilies over an organ, on the left.
  crown: { src: '/landing/crown.svg', mini: '/landing/crown-mini.svg', className: 'auth__art auth__art--left' },
} as const;

/** Shared frame for /entrar and /cadastro: a fine-line drawing, quiet, and one card. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  art = 'harp',
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  art?: keyof typeof ART;
}) {
  useRobots(false);
  return (
    <div className="landing auth">
      <div className={`landing__art ${ART[art].className}`} aria-hidden>
        <img src={ART[art].src} alt="" />
      </div>
      <header className="landing__top">
        <Link to="/" className="landing__brand" aria-label="Cecília — página inicial">
          <span className="landing__logo" aria-hidden>
            <Icon name="masses" size={16} />
          </span>
          Cecília
        </Link>
      </header>
      <main className="auth__main">
        <div className="auth__card">
          {/* Phones: a simpler, bolder version of the drawing sits in the card instead of behind it. */}
          <img className="auth__card-art" src={ART[art].mini} alt="" aria-hidden />
          <h1 className="auth__title">{title}</h1>
          <p className="auth__subtitle">{subtitle}</p>
          {children}
        </div>
        <p className="auth__footer">{footer}</p>
      </main>
    </div>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: ReactNode;
}

export function Field({ label, error, hint, id, ...input }: FieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const errId = `${fieldId}-err`;
  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      <input id={fieldId} className="input" aria-invalid={!!error} aria-describedby={error ? errId : undefined} {...input} />
      {error ? (
        <p id={errId} className="field__error" role="alert">
          {error}
        </p>
      ) : (
        hint
      )}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, 'type'>) {
  const [visible, setVisible] = useState(false);
  const auto = useId();
  const fieldId = props.id ?? auto;
  const errId = `${fieldId}-err`;
  const { label, error, hint, ...input } = props;
  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      <div className="password">
        <input
          {...input}
          id={fieldId}
          className="input"
          type={visible ? 'text' : 'password'}
          aria-invalid={!!error}
          aria-describedby={error ? errId : undefined}
        />
        <button
          type="button"
          className="password__toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Esconder senha' : 'Mostrar senha'}
          aria-pressed={visible}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={20} />
        </button>
      </div>
      {error ? (
        <p id={errId} className="field__error" role="alert">
          {error}
        </p>
      ) : (
        hint
      )}
    </div>
  );
}

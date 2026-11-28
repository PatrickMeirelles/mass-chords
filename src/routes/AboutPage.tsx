import { Link } from 'react-router';
import { ABOUT } from '../../shared/about';
import { APP_NAME } from '../../shared/app';
import { pixPayload } from '../../shared/pix';
import { Icon } from '../components/Icon';
import { Toaster } from '../components/Toaster';
import { PixQr } from '../features/about/PixQr';
import { useRobots } from '../lib/robots';
import { useAutoUpdate } from '../offline/register';
import { rememberedUser } from '../lib/session';
import { showToast } from '../lib/toast';
import '../features/landing/landing.css';

declare const __APP_VERSION__: string | undefined;
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(done);
  } catch {
    showToast('Não foi possível copiar. Selecione o texto e copie.', 'error');
  }
}

/** "Conheça o Cecília" (spec 0002, §6). Public, but not indexed. */
export function AboutPage() {
  useRobots(false);
  useAutoUpdate();
  const signedIn = !!rememberedUser();
  const payload = pixPayload({ key: ABOUT.pix.key, name: ABOUT.pix.receiverName, city: ABOUT.pix.city, description: ABOUT.pix.description });
  const back = signedIn ? { to: '/ajustes', label: 'Voltar aos ajustes' } : { to: '/', label: 'Página inicial' };

  return (
    <div className="landing about">
      <header className="landing__top about__top">
        <Link to={back.to} className="about__back">
          <Icon name="back" size={18} /> {back.label}
        </Link>
      </header>

      <main className="about__main">
        <section className="about__hero">
          <img className="about__art" src="/landing/harp-mini.svg" alt="" aria-hidden />
          <h1 className="about__title">Conheça o Cecília</h1>
          <p className="about__lead">
            Suas cifras e o repertório de cada Missa num só lugar, no celular ou no tablet — também sem internet, para quando a igreja
            não tem sinal.
          </p>
          <p className="about__note">
            <Icon name="lock" size={16} /> Seus PDFs são só seus: ninguém mais vê, nem nós os compartilhamos.
          </p>
        </section>

        <section className="about__card">
          <h2>Por que Cecília</h2>
          <p>
            Santa Cecília é a padroeira da música sacra. Diz a tradição que, enquanto os instrumentos tocavam, ela cantava a Deus em seu
            coração. É a ela que confiamos cada Missa tocada com este app.
          </p>
          <Link to="/#santa-cecilia" className="about__more">
            Leia mais sobre ela <Icon name="next" size={16} />
          </Link>
        </section>

        <section className="about__card">
          <h2>Quem fez</h2>
          <div className="about__author">
            <span className="account__avatar" aria-hidden>
              {ABOUT.author.charAt(0)}
            </span>
            <span>
              <strong>Feito por {ABOUT.author}</strong>
              <span className="muted">{ABOUT.role}</span>
            </span>
          </div>
          <div className="about__story">
            <p className="about__intro">{ABOUT.intro}</p>
            {ABOUT.story.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <p className="about__prayer">{ABOUT.prayer}</p>
          </div>
          <ul className="about__links">
            {ABOUT.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} {...(l.url.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="btn btn--ghost btn--sm">
                  <Icon name={l.icon} size={16} /> {l.label}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="about__card about__support">
          <h2>
            <Icon name="heart" size={18} /> Apoie, se quiser
          </h2>
          <p>
            O Cecília é gratuito e vai continuar sendo. Se ele te ajuda e você quiser contribuir com os custos e o tempo, qualquer valor é
            bem-vindo — e se não puder, tudo bem: reze por nós. 🙏
          </p>
          <div className="pix">
            <PixQr payload={payload} />
            <div className="pix__info">
              <span className="muted">Chave Pix</span>
              <code className="pix__key">{ABOUT.pix.key}</code>
              <button type="button" className="btn btn--primary" onClick={() => copy(ABOUT.pix.key, 'Chave Pix copiada')}>
                <Icon name="copy" size={18} /> Copiar chave Pix
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => copy(payload, 'Pix copia e cola copiado')}>
                Copiar Pix copia e cola
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing__footer">
        <span>
          {APP_NAME} · versão {APP_VERSION}
        </span>
        <Link to="/" className="muted">
          Página inicial
        </Link>
      </footer>
      <Toaster />
    </div>
  );
}

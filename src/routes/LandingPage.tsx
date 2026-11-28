import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { ABOUT } from '../../shared/about';
import { APP_NAME } from '../../shared/app';
import { Icon, type IconName } from '../components/Icon';
import { makeFloaters, parallaxOffset, prefersReducedMotion, type Floater } from '../features/landing/motion';
import { useReveal } from '../features/landing/useReveal';
import { useRobots } from '../lib/robots';
import { useAutoUpdate } from '../offline/register';
import '../features/landing/landing.css';

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'library',
    title: 'Sua pasta de cifras, no bolso',
    text: 'Envie seus PDFs uma vez. Busque pelo nome, mesmo sem acento, e organize por tempo litúrgico e momento da Missa.',
  },
  {
    icon: 'masses',
    title: 'A Missa, parte por parte',
    text: 'Da Entrada ao Canto Final: escolha as músicas de cada momento, anote o tom e um lembrete — “capo 2, só o refrão”.',
  },
  {
    icon: 'play',
    title: 'Modo Missa',
    text: 'Tela cheia, um toque para a próxima música e a tela não apaga enquanto você toca. Modo escuro para a igreja à meia-luz.',
  },
  {
    icon: 'offline',
    title: 'Sem sinal? Sem problema',
    text: 'Baixe a Missa antes de sair de casa e toque tudo sem internet, mesmo no fundo da igreja.',
  },
];

/** "Como nasceu": the author's story, one fine-line drawing per chapter (same order as ABOUT.story). */
const STORY_ART = [
  { src: '/landing/guitar.svg', alt: 'Desenho de um violão' },
  { src: '/landing/laptop-rosary.svg', alt: 'Desenho de um notebook com um terço' },
  { src: '/landing/phone-lily.svg', alt: 'Desenho de um celular com partitura e um lírio' },
];

function FloaterEl({ f }: { f: Floater }) {
  const style = {
    left: `${f.left}%`,
    width: f.size,
    height: f.size,
    animationDuration: `${f.duration}s`,
    animationDelay: `${f.delay}s`,
    '--drift': `${f.drift}px`,
  } as CSSProperties;
  if (f.kind === 'petal') return <span className="floater floater--petal" style={style} />;
  return (
    <svg className="floater floater--note" style={style} viewBox="0 0 24 24" aria-hidden>
      {f.kind === 'note' ? (
        <path d="M10 17V3c1 2.5 6 3.5 6 8M10 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
      ) : (
        <path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
      )}
    </svg>
  );
}

export function LandingPage() {
  useRobots(true);
  useAutoUpdate();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  // Client-side links to a section ("/#santa-cecilia") need an explicit scroll.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, []);
  const floaters = useMemo(() => makeFloaters(), []);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    document.title = `${APP_NAME}`;
    const reduced = prefersReducedMotion();
    if (reduced) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setOffset(parallaxOffset(window.scrollY, false)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div className="landing" ref={root}>
      <div className="landing__art" aria-hidden style={{ transform: `translate3d(0, ${offset}px, 0)` }}>
        <img src="/landing/cecilia.svg" alt="" />
      </div>
      <div className="landing__floaters" aria-hidden>
        {floaters.map((f, i) => (
          <FloaterEl key={i} f={f} />
        ))}
      </div>

      <header className="landing__top">
        <span className="landing__brand">
          <span className="landing__logo" aria-hidden>
            <Icon name="masses" size={16} />
          </span>
          Cecília
        </span>
        <Link to="/entrar" className="btn btn--ghost btn--sm">
          Entrar
        </Link>
      </header>

      <main>
        <section className="hero">
          <p className="hero__eyebrow">Em homenagem a Santa Cecília</p>
          <h1 className="hero__title">Cecília</h1>
          <p className="hero__subtitle">
            Suas cifras da Missa organizadas, no bolso e sem depender de sinal.
          </p>
          <div className="hero__actions">
            <Link to="/cadastro" className="btn btn--primary btn--lg">
              Criar conta grátis
            </Link>
            <Link to="/entrar" className="btn btn--ghost btn--lg">
              Já tenho conta
            </Link>
          </div>
          <a href="#como-ajuda" className="hero__scroll" aria-label="Saiba mais">
            <Icon name="down" size={22} />
          </a>
        </section>

        <section id="como-ajuda" className="landing-section">
          <h2 className="landing-section__title" data-reveal>
            Como o Cecília ajuda
          </h2>
          <p className="landing-section__lead" data-reveal>
            Chega de pasta pesada, folha fora de ordem e página virando com o vento. Tudo o que você precisa para tocar
            na Missa, num só lugar.
          </p>
          <div className="feature-grid">
            {FEATURES.map((f, i) => (
              <article key={f.title} className="feature" data-reveal style={{ transitionDelay: `${i * 90}ms` }}>
                <span className="feature__icon">
                  <Icon name={f.icon} size={22} />
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-section--saint" id="santa-cecilia">
          <div className="saint" data-reveal>
            <p className="saint__quote">“Enquanto os instrumentos tocavam, ela cantava a Deus em seu coração.”</p>
            <h2 className="landing-section__title">Quem foi Santa Cecília</h2>
            <p>
              Jovem romana do século III, Cecília entregou a vida por amor a Cristo e foi martirizada por sua fé. A
              tradição conta que, no dia do seu casamento, em meio à música da festa, ela cantava a Deus em silêncio,
              no coração. Por isso a Igreja a venera como padroeira da música e dos músicos. Sua festa é celebrada em{' '}
              <strong>22 de novembro</strong>.
            </p>
            <p>Este app leva o nome dela para lembrar o porquê de tudo: servir à liturgia e ajudar o povo a rezar cantando.</p>
          </div>
        </section>

        <section className="landing-section story" id="como-nasceu">
          <p className="hero__eyebrow story__eyebrow" data-reveal>
            Quem fez
          </p>
          <h2 className="landing-section__title story__title" data-reveal>
            Como o Cecília nasceu
          </h2>
          <div className="story__author" data-reveal>
            <span className="story__avatar" aria-hidden>
              {ABOUT.author.charAt(0)}
            </span>
            <span>
              <strong>{ABOUT.intro}</strong>
              <span>{ABOUT.role}</span>
            </span>
          </div>
          <div className="story__chapters">
            {STORY_ART.map((art, i) => (
              <div key={art.src} className={`story__chapter${i % 2 ? ' story__chapter--flip' : ''}`} data-reveal>
                <img className="story__art" src={art.src} alt={art.alt} loading="lazy" width={240} height={240} />
                <p>{ABOUT.story[i]}</p>
              </div>
            ))}
          </div>
          <div className="story__closing" data-reveal>
            {ABOUT.story.slice(STORY_ART.length).map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <p className="story__prayer">{ABOUT.prayer}</p>
            <p className="story__signature">
              — {ABOUT.author} · <Link to="/sobre">Conheça o Cecília</Link>
            </p>
          </div>
        </section>

        <section className="landing-section">
          <div className="privacy" data-reveal>
            <span className="feature__icon">
              <Icon name="lock" size={22} />
            </span>
            <div>
              <h2 className="landing-section__title landing-section__title--sm">Suas cifras são só suas</h2>
              <p>
                Os PDFs que você envia ficam guardados de forma privada, visíveis só para você. Nada é publicado nem
                compartilhado — respeitando os direitos de quem compôs e editou cada música.
              </p>
            </div>
          </div>
        </section>

        <section className="landing-cta" data-reveal>
          <h2 className="hero__title hero__title--sm">Pronto para a próxima Missa?</h2>
          <p>Crie sua conta, envie suas cifras e monte a Missa de domingo em poucos minutos.</p>
          <Link to="/cadastro" className="btn btn--primary btn--lg">
            Começar agora
          </Link>
        </section>
      </main>

      <footer className="landing__footer">
        <span>
          {APP_NAME} · {new Date().getFullYear()}
        </span>
        <Link to="/sobre">Conheça o Cecília</Link>
        <span className="muted">Santa Cecília, rogai por nós.</span>
      </footer>
    </div>
  );
}

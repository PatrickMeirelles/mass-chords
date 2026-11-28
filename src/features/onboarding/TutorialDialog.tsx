import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { Icon, type IconName } from '../../components/Icon';
import { closeTutorial, useTutorialOpen } from './tutorial';

interface Step {
  icon: IconName;
  title: string;
  body: ReactNode;
}

const STEPS: Step[] = [
  {
    icon: 'masses',
    title: 'Boas-vindas ao Cecília',
    body: (
      <>
        <p>Aqui suas cifras da Missa ficam organizadas e no bolso, sem depender de sinal.</p>
        <p>O uso tem três passos: guardar as cifras, montar a Missa e tocar direto do celular. Vamos ver rapidinho?</p>
      </>
    ),
  },
  {
    icon: 'library',
    title: '1. Guarde suas cifras',
    body: (
      <>
        <p>
          Na <strong>Biblioteca</strong>, toque em <strong>Enviar PDF</strong> e escolha o arquivo de cada música. Dê um
          título e marque tags como <em>Entrada</em>, <em>Comunhão</em> ou <em>Advento</em> para achar depois.
        </p>
        <p className="muted">Seus PDFs ficam só na sua conta: ninguém mais vê.</p>
      </>
    ),
  },
  {
    icon: 'list',
    title: '2. Monte a Missa',
    body: (
      <>
        <p>
          Em <strong>Missas</strong>, toque em <strong>Nova Missa</strong> e informe o nome e a data. Ela já vem dividida
          nas partes, da Entrada ao Final.
        </p>
        <p>
          Em cada parte, toque em <strong>Adicionar cifra</strong> e escolha da sua biblioteca. Anote o tom e
          observações, oculte as partes que não vai usar. Tudo é salvo sozinho.
        </p>
      </>
    ),
  },
  {
    icon: 'download',
    title: '3. Baixe antes de sair',
    body: (
      <p>
        Na Missa montada, toque em <strong>Baixar para offline</strong>. Assim as cifras abrem mesmo sem internet na
        igreja.
      </p>
    ),
  },
  {
    icon: 'play',
    title: '4. Na hora da Missa',
    body: (
      <>
        <p>
          Toque em <strong>Tocar</strong>: as cifras aparecem em tela cheia, parte por parte. Passe para a próxima nos
          botões ou deslizando o dedo; a tela não apaga.
        </p>
        <p>
          No <strong>Índice</strong> você pula para qualquer parte, e o modo escuro ajuda em igreja com pouca luz.
        </p>
      </>
    ),
  },
];

export function TutorialDialog() {
  const open = useTutorialOpen();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const last = step === STEPS.length - 1;
  const current = STEPS[step]!;
  const finish = () => {
    closeTutorial();
    navigate('/biblioteca');
  };

  return (
    <Dialog
      open={open}
      title="Como usar o Cecília"
      onClose={closeTutorial}
      footer={
        <>
          {step === 0 ? (
            <button type="button" className="btn btn--ghost" onClick={closeTutorial}>
              Pular
            </button>
          ) : (
            <button type="button" className="btn btn--ghost" onClick={() => setStep((s) => s - 1)}>
              Voltar
            </button>
          )}
          {last ? (
            <button type="button" className="btn btn--primary" onClick={finish}>
              Começar pela Biblioteca
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => setStep((s) => s + 1)}>
              Próximo
            </button>
          )}
        </>
      }
    >
      <div className="tutorial" key={step}>
        <div className="tutorial__icon" aria-hidden>
          <Icon name={current.icon} size={28} />
        </div>
        <h3 className="tutorial__title">{current.title}</h3>
        <div className="tutorial__body">{current.body}</div>
        <div className="tutorial__dots" aria-label={`Passo ${step + 1} de ${STEPS.length}`} role="img">
          {STEPS.map((s, i) => (
            <span key={s.title} className={i === step ? 'active' : undefined} />
          ))}
        </div>
      </div>
    </Dialog>
  );
}

import { useState } from 'react';
import { Link } from 'react-router';
import { formatMassDate, splitByDate, toIsoDate } from '../../shared/dates';
import type { MassSummary } from '../../shared/masses';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { PageHeader } from '../components/PageHeader';
import { useMasses } from '../features/masses/api';
import { NewMassDialog } from '../features/masses/NewMassDialog';
import { OfflineBadge } from '../features/masses/OfflineBadge';
import { useOnline } from '../lib/online';
import { statusOf, useOfflineEntries, type OfflineEntry } from '../offline/hooks';

function MassCard({ mass, past, offline, online }: { mass: MassSummary; past?: boolean; offline?: Map<string, OfflineEntry>; online: boolean }) {
  const d = new Date(`${mass.date}T12:00:00`);
  return (
    <li>
      <Link to={`/missas/${mass.id}`} className={`card mass-card${past ? ' mass-card--past' : ''}`}>
        <span className="date-tile" aria-hidden>
          <span className="date-tile__month">{d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
          <span className="date-tile__day">{d.getDate()}</span>
        </span>
        <span className="mass-card__text">
          <span className="mass-card__name">
            {mass.name} <OfflineBadge status={statusOf(offline, mass.id, online ? mass.version : undefined)} />
          </span>
          <span className="mass-card__meta">
            {formatMassDate(mass.date, { weekday: 'long', day: 'numeric', month: 'long' })} ·{' '}
            <span className="nowrap">
              {mass.itemCount} {mass.itemCount === 1 ? 'cifra' : 'cifras'}
            </span>
          </span>
        </span>
        <Icon name="back" size={18} className="mass-card__chevron" />
      </Link>
    </li>
  );
}

export function MassesPage() {
  const masses = useMasses();
  const offline = useOfflineEntries();
  const online = useOnline();
  const [creating, setCreating] = useState(false);
  const { upcoming, past } = splitByDate(masses.data?.masses ?? [], toIsoDate(new Date()));

  const newButton = (
    <button type="button" className="btn btn--primary" onClick={() => setCreating(true)} disabled={!online}>
      <Icon name="plus" size={18} />
      Nova Missa
    </button>
  );

  return (
    <section>
      <PageHeader title="Missas" subtitle={masses.data ? `${upcoming.length} ${upcoming.length === 1 ? 'próxima' : 'próximas'}` : ' '} action={newButton} />

      {masses.isPending ? (
        <ul className="list" aria-busy="true">
          {[0, 1].map((i) => (
            <li key={i} className="card skeleton" />
          ))}
        </ul>
      ) : masses.isError ? (
        <EmptyState icon="alert" title="Não foi possível carregar as Missas">
          <button type="button" className="btn btn--ghost" onClick={() => masses.refetch()}>
            Tentar de novo
          </button>
        </EmptyState>
      ) : upcoming.length === 0 && past.length === 0 ? (
        <EmptyState icon="calendar" title="Nenhuma Missa ainda">
          <p>Crie a primeira Missa e monte o repertório por seção.</p>
          {newButton}
        </EmptyState>
      ) : (
        <>
          <h2 className="group-title">Próximas</h2>
          {upcoming.length ? (
            <ul className="list">
              {upcoming.map((m) => (
                <MassCard key={m.id} mass={m} offline={offline.data} online={online} />
              ))}
            </ul>
          ) : (
            <p className="muted group-empty">Nenhuma Missa marcada. Toque em “Nova Missa”.</p>
          )}
          {past.length > 0 && (
            <>
              <h2 className="group-title">Anteriores</h2>
              <ul className="list">
                {past.map((m) => (
                  <MassCard key={m.id} mass={m} past offline={offline.data} online={online} />
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <NewMassDialog open={creating} onClose={() => setCreating(false)} />
    </section>
  );
}

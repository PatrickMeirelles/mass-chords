import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function MassesPage() {
  return (
    <section>
      <PageHeader title="Missas" />
      <EmptyState icon="masses" title="Em breve">
        <p>Aqui você vai montar o repertório de cada Missa.</p>
      </EmptyState>
    </section>
  );
}

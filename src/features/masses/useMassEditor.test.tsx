// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MassDoc, PutMassInput } from '../../../shared/masses';
import { SaveConflict } from './autosave';
import { SaveStatusPill } from './SaveStatusPill';
import { useMassEditor } from './useMassEditor';

const doc: MassDoc = {
  id: 'm1',
  name: 'Advento',
  date: '2026-11-29',
  version: 1,
  createdAt: '',
  updatedAt: '',
  sections: [{ id: 's1', kind: 'entrance', hidden: false, items: [] }],
};

type Save = (id: string, body: PutMassInput) => Promise<MassDoc>;

function Harness({ save }: { save: Save }) {
  const { mass, update, status, conflict, retry } = useMassEditor(doc, save as never);
  return (
    <>
      <input aria-label="Nome" value={mass.name} onChange={(e) => update((m) => ({ ...m, name: e.target.value }))} />
      <SaveStatusPill status={status} onRetry={retry} />
      {conflict && <p>conflito</p>}
    </>
  );
}

function renderEditor(save: Save) {
  const qc = new QueryClient();
  render(
    <QueryClientProvider client={qc}>
      <Harness save={save} />
    </QueryClientProvider>,
  );
  return qc;
}

const type = (value: string) => fireEvent.change(screen.getByLabelText('Nome'), { target: { value } });
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('Mass editor autosave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows Salvando… then Salvo, sending the version it last saw', async () => {
    const save = vi.fn<Save>(async (_id, body) => ({ ...doc, name: body.name, version: body.baseVersion + 1 }));
    renderEditor(save);
    expect(screen.getByRole('status').textContent).toBe('Salvo');

    type('Advento I');
    expect(screen.getByRole('status').textContent).toBe('Salvando…');
    await advance(799);
    expect(save).not.toHaveBeenCalled();
    await advance(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![1]).toMatchObject({ baseVersion: 1, name: 'Advento I' });
    expect(screen.getByRole('status').textContent).toBe('Salvo');

    type('Advento II');
    await advance(800);
    expect(save.mock.calls[1]![1]).toMatchObject({ baseVersion: 2, name: 'Advento II' });
  });

  it('shows Erro ao salvar and retries on tap', async () => {
    const save = vi
      .fn<Save>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async (_id, body) => ({ ...doc, version: body.baseVersion + 1 }));
    renderEditor(save);
    type('X');
    await advance(800);
    const retry = screen.getByRole('button', { name: /Erro ao salvar/ });

    fireEvent.click(retry);
    await advance(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status').textContent).toBe('Salvo');
  });

  it('on conflict loads the server version and warns', async () => {
    const latest: MassDoc = { ...doc, name: 'Do outro celular', version: 4 };
    const save = vi.fn<Save>().mockRejectedValueOnce(new SaveConflict(latest)).mockImplementation(async (_id, body) => ({ ...latest, version: body.baseVersion + 1 }));
    renderEditor(save);
    type('Meu nome');
    await advance(800);

    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Do outro celular');
    expect(screen.getByText('conflito')).toBeTruthy();

    type('Depois do conflito');
    await advance(800);
    expect(save.mock.calls[1]![1]).toMatchObject({ baseVersion: 4, name: 'Depois do conflito' });
  });
});

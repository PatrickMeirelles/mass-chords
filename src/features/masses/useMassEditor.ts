import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { massDocSchema, type MassDoc } from '../../../shared/masses';
import { toEditable, toPutBody, type EditableMass } from '../../../shared/setlist';
import { createAutosaver, type SaveStatus } from './autosave';
import { massKeys, putMass } from './api';

/**
 * Local editing state for one Mass with debounced autosave and conflict handling.
 * `save` is injectable for tests.
 */
export function useMassEditor(doc: MassDoc, save: typeof putMass = putMass) {
  const qc = useQueryClient();
  const [mass, setMass] = useState<EditableMass>(() => toEditable(doc));
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [conflict, setConflict] = useState(false);
  const version = useRef(doc.version);
  const current = useRef(mass);
  const replace = (next: EditableMass) => {
    current.current = next;
    setMass(next);
  };

  const [saver] = useState(() =>
    createAutosaver<EditableMass>({
      save: async (value) => {
        const saved = await save(doc.id, toPutBody(value, version.current));
        version.current = saved.version;
        qc.setQueryData(massKeys.doc(doc.id), saved);
        void qc.invalidateQueries({ queryKey: massKeys.list, exact: true });
      },
      onStatus: setStatus,
      onConflict: (latest) => {
        const parsed = massDocSchema.safeParse(latest);
        if (!parsed.success) return;
        version.current = parsed.data.version;
        qc.setQueryData(massKeys.doc(doc.id), parsed.data);
        replace(toEditable(parsed.data));
        setConflict(true);
      },
    }),
  );

  // Save what is pending when the tab is hidden or the editor unmounts.
  // (No stop() here: StrictMode runs this cleanup once on mount in development.)
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void saver.flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      void saver.flush();
    };
  }, [saver]);

  const update = useCallback(
    (fn: (m: EditableMass) => EditableMass) => {
      const next = fn(current.current);
      if (next === current.current) return;
      setConflict(false);
      replace(next);
      saver.change(next);
    },
    [saver],
  );

  return { mass, update, status, conflict, dismissConflict: () => setConflict(false), retry: () => void saver.flush(), flush: () => saver.flush() };
}

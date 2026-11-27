import { useId, useRef, useState } from 'react';
import { titleFromFileName } from '../../../shared/sheets';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { ApiRequestError } from '../../lib/api';
import { showToast } from '../../lib/toast';
import { useUploadSheet } from './api';
import { formatBytes, validatePdfFile } from './logic';
import { TagInput } from './TagInput';
import { useKnownTags } from './useKnownTags';

export function UploadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const upload = useUploadSheet();
  const known = useKnownTags();

  const reset = () => {
    setFile(null);
    setTitle('');
    setTags([]);
    setError(null);
    upload.reset();
  };
  const close = () => {
    if (upload.isPending) return;
    reset();
    onClose();
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    const problem = validatePdfFile(f);
    setError(problem);
    if (problem) return;
    setFile(f);
    if (!title.trim()) setTitle(titleFromFileName(f.name));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Escolha um arquivo PDF.');
    if (!title.trim()) return setError('Informe um título.');
    try {
      const sheet = await upload.mutateAsync({ file, title, tags });
      showToast(`“${sheet.title}” adicionada à biblioteca`);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Não foi possível enviar. Tente de novo.');
    }
  };

  return (
    <Dialog
      open={open}
      title="Enviar PDF"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={close} disabled={upload.isPending}>
            Cancelar
          </button>
          <button type="submit" form="upload-form" className="btn btn--primary" disabled={upload.isPending || !file}>
            {upload.isPending ? <span className="spinner" aria-hidden /> : <Icon name="upload" size={18} />}
            {upload.isPending ? 'Enviando…' : 'Enviar'}
          </button>
        </>
      }
    >
      <form id="upload-form" className="form" onSubmit={submit}>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className={`dropzone${file ? ' dropzone--filled' : ''}`}
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files[0]);
          }}
        >
          <span className="dropzone__icon">
            <Icon name={file ? 'file' : 'upload'} size={24} />
          </span>
          {file ? (
            <span>
              <strong>{file.name}</strong>
              <span className="muted"> · {formatBytes(file.size)} · toque para trocar</span>
            </span>
          ) : (
            <span>
              <strong>Escolher PDF</strong>
              <span className="muted"> · até 10 MB</span>
            </span>
          )}
        </button>

        <div className="field">
          <label htmlFor={titleId}>Título</label>
          <input id={titleId} className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="ex.: Glória a Deus nas alturas" />
        </div>

        <TagInput value={tags} onChange={setTags} known={known} />

        {error && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={16} /> {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

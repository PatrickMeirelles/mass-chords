import { sheetFileUrl, type Sheet } from '../../../shared/sheets';
import { Icon } from '../../components/Icon';
import { formatBytes } from './logic';

interface SheetCardProps {
  sheet: Sheet;
  onEdit: (sheet: Sheet) => void;
  onDelete: (sheet: Sheet) => void;
  onTagClick: (tag: string) => void;
}

export function SheetCard({ sheet, onEdit, onDelete, onTagClick }: SheetCardProps) {
  return (
    <li className="card sheet-card">
      <a className="sheet-card__main" href={sheetFileUrl(sheet)} target="_blank" rel="noopener" aria-label={`Visualizar ${sheet.title}`}>
        <span className="sheet-card__thumb">
          <Icon name="file" size={22} />
        </span>
        <span className="sheet-card__text">
          <span className="sheet-card__title">{sheet.title}</span>
          <span className="sheet-card__meta">PDF · {formatBytes(sheet.sizeBytes)}</span>
        </span>
      </a>
      {sheet.tags.length > 0 && (
        <div className="chips sheet-card__tags">
          {sheet.tags.map((tag) => (
            <button key={tag} type="button" className="chip chip--small" onClick={() => onTagClick(tag)}>
              {tag}
            </button>
          ))}
        </div>
      )}
      <div className="sheet-card__actions">
        <a className="icon-btn" href={sheetFileUrl(sheet)} target="_blank" rel="noopener" title="Visualizar" aria-label={`Visualizar ${sheet.title}`}>
          <Icon name="eye" />
        </a>
        <button type="button" className="icon-btn" onClick={() => onEdit(sheet)} title="Renomear e editar tags" aria-label={`Editar ${sheet.title}`}>
          <Icon name="edit" />
        </button>
        <button type="button" className="icon-btn icon-btn--danger" onClick={() => onDelete(sheet)} title="Excluir" aria-label={`Excluir ${sheet.title}`}>
          <Icon name="trash" />
        </button>
      </div>
    </li>
  );
}

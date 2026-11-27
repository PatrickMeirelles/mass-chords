import type { MassSection } from '../../../shared/masses';
import { MAX_ITEMS_PER_SECTION, MAX_KEY_LENGTH, MAX_NOTES_LENGTH } from '../../../shared/masses';
import { sectionLabel } from '../../../shared/sections';
import type { Direction } from '../../../shared/setlist';
import { Icon } from '../../components/Icon';

interface SectionCardProps {
  section: MassSection;
  isFirst: boolean;
  isLast: boolean;
  disabled?: boolean;
  onMove: (dir: Direction) => void;
  onToggleHidden: (hidden: boolean) => void;
  onAdd: () => void;
  onMoveItem: (itemId: string, dir: Direction) => void;
  onRemoveItem: (itemId: string) => void;
  onUpdateItem: (itemId: string, patch: { key?: string | null; notes?: string | null }) => void;
}

export function SectionCard(props: SectionCardProps) {
  const { section, isFirst, isLast, disabled } = props;
  const label = sectionLabel(section.kind);
  const full = section.items.length >= MAX_ITEMS_PER_SECTION;

  return (
    <li className={`card section${section.hidden ? ' section--hidden' : ''}`} aria-label={label}>
      <header className="section__header">
        <div className="section__title">
          <h2>{label}</h2>
          <span className="section__count">
            {section.hidden ? 'Oculta nesta Missa' : section.items.length === 0 ? 'Vazia' : `${section.items.length} ${section.items.length === 1 ? 'cifra' : 'cifras'}`}
          </span>
        </div>
        <div className="section__tools">
          <label className="switch" title="Mostrar nesta Missa">
            <input type="checkbox" checked={!section.hidden} disabled={disabled} onChange={(e) => props.onToggleHidden(!e.target.checked)} aria-label={`Mostrar ${label} nesta Missa`} />
            <span className="switch__track" aria-hidden />
          </label>
          <button type="button" className="icon-btn" disabled={disabled || isFirst} onClick={() => props.onMove(-1)} aria-label={`Subir ${label}`}>
            <Icon name="up" />
          </button>
          <button type="button" className="icon-btn" disabled={disabled || isLast} onClick={() => props.onMove(1)} aria-label={`Descer ${label}`}>
            <Icon name="down" />
          </button>
        </div>
      </header>

      {!section.hidden && (
        <>
          {section.items.length > 0 && (
            <ol className="items">
              {section.items.map((item, idx) => (
                <li key={item.id} className="item">
                  <div className="item__head">
                    <span className="item__index">{idx + 1}</span>
                    <span className="item__title">{item.title}</span>
                    <div className="item__tools">
                      <button type="button" className="icon-btn icon-btn--sm" disabled={disabled || idx === 0} onClick={() => props.onMoveItem(item.id, -1)} aria-label={`Subir ${item.title}`}>
                        <Icon name="up" size={18} />
                      </button>
                      <button type="button" className="icon-btn icon-btn--sm" disabled={disabled || idx === section.items.length - 1} onClick={() => props.onMoveItem(item.id, 1)} aria-label={`Descer ${item.title}`}>
                        <Icon name="down" size={18} />
                      </button>
                      <button type="button" className="icon-btn icon-btn--sm icon-btn--danger" disabled={disabled} onClick={() => props.onRemoveItem(item.id)} aria-label={`Remover ${item.title}`}>
                        <Icon name="close" size={18} />
                      </button>
                    </div>
                  </div>
                  <div className="item__fields">
                    <label className="mini-field mini-field--key">
                      <span>Tom</span>
                      <input
                        className="input input--sm"
                        value={item.key ?? ''}
                        maxLength={MAX_KEY_LENGTH}
                        disabled={disabled}
                        placeholder="—"
                        autoCapitalize="characters"
                        onChange={(e) => props.onUpdateItem(item.id, { key: e.target.value })}
                      />
                    </label>
                    <label className="mini-field mini-field--notes">
                      <span>Notas</span>
                      <input
                        className="input input--sm"
                        value={item.notes ?? ''}
                        maxLength={MAX_NOTES_LENGTH}
                        disabled={disabled}
                        placeholder="ex.: capo 2, só refrão"
                        onChange={(e) => props.onUpdateItem(item.id, { notes: e.target.value })}
                      />
                    </label>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <button type="button" className="add-btn" onClick={props.onAdd} disabled={disabled || full}>
            <Icon name="plus" size={18} />
            {full ? `Limite de ${MAX_ITEMS_PER_SECTION} cifras` : 'Adicionar cifra'}
          </button>
        </>
      )}
    </li>
  );
}

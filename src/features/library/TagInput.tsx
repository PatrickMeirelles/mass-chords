import { useId, useState } from 'react';
import { MAX_TAGS, normalizeTag } from '../../../shared/tags';
import { Icon } from '../../components/Icon';
import { splitTagInput, suggestTags } from './logic';

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  known: readonly string[];
}

export function TagInput({ value, onChange, known }: TagInputProps) {
  const [text, setText] = useState('');
  const inputId = useId();
  const full = value.length >= MAX_TAGS;

  const add = (tags: string[]) => {
    const next = [...value];
    for (const t of tags.map(normalizeTag)) if (t && !next.includes(t) && next.length < MAX_TAGS) next.push(t);
    onChange(next);
  };

  const suggestions = full ? [] : suggestTags(text, value, known);

  return (
    <div className="field">
      <label htmlFor={inputId}>Tags</label>
      <div className="tag-input">
        {value.map((tag) => (
          <span key={tag} className="chip chip--selected">
            {tag}
            <button type="button" className="chip__remove" aria-label={`Remover ${tag}`} onClick={() => onChange(value.filter((t) => t !== tag))}>
              <Icon name="close" size={14} />
            </button>
          </span>
        ))}
        <input
          id={inputId}
          className="tag-input__text"
          value={text}
          disabled={full}
          placeholder={value.length ? '' : 'ex.: comunhão, natal'}
          enterKeyHint="done"
          onChange={(e) => {
            const { tags, rest } = splitTagInput(e.target.value);
            if (tags.length) add(tags);
            setText(rest);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (text.trim()) add([text]);
              setText('');
            } else if (e.key === 'Backspace' && !text && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (text.trim()) add([text]);
            setText('');
          }}
        />
      </div>
      {suggestions.length > 0 && (
        <div className="chips chips--suggestions" aria-label="Sugestões">
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              className="chip"
              onMouseDown={(e) => e.preventDefault() /* keep focus in the input */}
              onClick={() => {
                add([tag]);
                setText('');
              }}
            >
              <Icon name="plus" size={14} />
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

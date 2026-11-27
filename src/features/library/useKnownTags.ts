import { useMemo } from 'react';
import { TAG_SUGGESTIONS } from '../../../shared/tags';
import { useTags } from './api';

/** Tags already used in the library (most used first), then the default suggestions. */
export function useKnownTags(): string[] {
  const tags = useTags();
  return useMemo(() => [...(tags.data?.tags.map((t) => t.tag) ?? []), ...TAG_SUGGESTIONS], [tags.data]);
}

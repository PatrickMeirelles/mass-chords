import { useEffect } from 'react';

/** Per-route robots meta: only the landing is indexable (spec 0002, §2). */
export function setRobots(index: boolean, doc: Document = document) {
  let meta = doc.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!meta) {
    meta = doc.createElement('meta');
    meta.name = 'robots';
    doc.head.appendChild(meta);
  }
  meta.content = index ? 'index, follow' : 'noindex, nofollow';
}

export function useRobots(index: boolean) {
  useEffect(() => {
    setRobots(index);
    return () => setRobots(false);
  }, [index]);
}

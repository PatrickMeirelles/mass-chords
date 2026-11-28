// Runs before every Function and page navigation (see public/_routes.json):
// www and mass-chords.pages.dev answer with a 301 to musicascecilia.com.br.
import { canonicalRedirect } from '../server/canonical';
import type { Env } from '../server/env';

export const onRequest: PagesFunction<Env> = (context) => canonicalRedirect(context.request.url) ?? context.next();

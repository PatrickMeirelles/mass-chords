import { z } from 'zod';
import { MAX_TAG_LENGTH, MAX_TAGS, normalizeTag, normalizeTags } from './tags';

export const MAX_TITLE_LENGTH = 120;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;

export const titleSchema = z
  .string()
  .transform((s) => s.normalize('NFC').replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1, 'Informe um título.').max(MAX_TITLE_LENGTH, `Máximo de ${MAX_TITLE_LENGTH} caracteres.`));

export const tagsSchema = z
  .array(z.string())
  .transform(normalizeTags)
  .pipe(
    z
      .array(z.string().max(MAX_TAG_LENGTH, `Tag com mais de ${MAX_TAG_LENGTH} caracteres.`))
      .max(MAX_TAGS, `Máximo de ${MAX_TAGS} tags.`),
  );

export const sheetSchema = z.object({
  id: z.string(),
  title: z.string(),
  tags: z.array(z.string()),
  fileVersion: z.number().int(),
  sizeBytes: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Sheet = z.infer<typeof sheetSchema>;

export const sheetListSchema = z.object({ sheets: z.array(sheetSchema) });

export const sheetPatchSchema = z
  .object({ title: titleSchema.optional(), tags: tagsSchema.optional() })
  .strict()
  .refine((v) => v.title !== undefined || v.tags !== undefined, 'Nada para alterar.');
export type SheetPatch = z.input<typeof sheetPatchSchema>;

export const tagCountSchema = z.object({ tag: z.string(), count: z.number().int() });
export const tagListSchema = z.object({ tags: z.array(tagCountSchema) });
export type TagCount = z.infer<typeof tagCountSchema>;

export const massRefSchema = z.object({ id: z.string(), name: z.string(), date: z.string() });
export type MassRef = z.infer<typeof massRefSchema>;

/** Body of `409 SHEET_IN_USE`. */
export const sheetInUseSchema = z.object({
  error: z.object({ code: z.literal('SHEET_IN_USE'), message: z.string() }),
  masses: z.array(massRefSchema),
});

export function sheetFileUrl(sheet: Pick<Sheet, 'id' | 'fileVersion'>): string {
  return `/api/sheets/${encodeURIComponent(sheet.id)}/file?v=${sheet.fileVersion}`;
}

/** "Glória_a_Deus-v2.pdf" → "Glória a Deus v2" */
export function titleFromFileName(name: string): string {
  // macOS file names are NFD (decomposed accents); store NFC.
  return name
    .normalize('NFC')
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TITLE_LENGTH);
}

export { normalizeTag };

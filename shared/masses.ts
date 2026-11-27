import { z } from 'zod';
import { SECTION_KINDS } from './sections';

export const MAX_MASS_NAME_LENGTH = 120;
export const MAX_KEY_LENGTH = 8;
export const MAX_NOTES_LENGTH = 280;
export const MAX_ITEMS_PER_SECTION = 20;
export const MAX_ITEMS_PER_MASS = 100;

const collapse = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

export const massNameSchema = z
  .string()
  .transform(collapse)
  .pipe(z.string().min(1, 'Informe o nome da Missa.').max(MAX_MASS_NAME_LENGTH, `Máximo de ${MAX_MASS_NAME_LENGTH} caracteres.`));

/** Calendar date YYYY-MM-DD that actually exists. */
export const massDateSchema = z.string().refine((s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}, 'Data inválida.');

/** Optional short text: trimmed, empty → null. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .nullish()
    .transform((s) => (s == null ? null : s.trim() || null))
    .pipe(z.string().max(max, message).nullable());

export const itemKeySchema = optionalText(MAX_KEY_LENGTH, `Tom com no máximo ${MAX_KEY_LENGTH} caracteres.`);
export const itemNotesSchema = optionalText(MAX_NOTES_LENGTH, `Notas com no máximo ${MAX_NOTES_LENGTH} caracteres.`);

const idSchema = z.string().uuid('Id inválido.');

export const sectionKindSchema = z.enum(SECTION_KINDS, { message: 'Seção desconhecida.' });

// ---------- Responses ----------

export const massSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  date: z.string(),
  version: z.number().int(),
  updatedAt: z.string(),
  itemCount: z.number().int(),
});
export type MassSummary = z.infer<typeof massSummarySchema>;
export const massListSchema = z.object({ masses: z.array(massSummarySchema) });

export const massItemSchema = z.object({
  id: z.string(),
  sheetId: z.string(),
  title: z.string(),
  fileVersion: z.number().int(),
  key: z.string().nullable(),
  notes: z.string().nullable(),
});
export type MassItem = z.infer<typeof massItemSchema>;

export const massSectionSchema = z.object({
  id: z.string(),
  kind: sectionKindSchema,
  hidden: z.boolean(),
  items: z.array(massItemSchema),
});
export type MassSection = z.infer<typeof massSectionSchema>;

export const massDocSchema = z.object({
  id: z.string(),
  name: z.string(),
  date: z.string(),
  version: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
  sections: z.array(massSectionSchema),
});
export type MassDoc = z.infer<typeof massDocSchema>;

/** Body of `409 VERSION_CONFLICT`. */
export const versionConflictSchema = z.object({
  error: z.object({ code: z.literal('VERSION_CONFLICT'), message: z.string() }),
  mass: massDocSchema,
});

// ---------- Requests ----------

export const createMassSchema = z.object({ name: massNameSchema, date: massDateSchema }).strict();
export type CreateMassInput = z.input<typeof createMassSchema>;

export const duplicateMassSchema = z.object({ name: massNameSchema.optional(), date: massDateSchema.optional() }).strict();

export const putItemSchema = z.object({
  id: idSchema.optional(),
  sheetId: z.string().min(1),
  key: itemKeySchema.optional(),
  notes: itemNotesSchema.optional(),
});

export const putSectionSchema = z.object({
  id: idSchema.optional(),
  kind: sectionKindSchema,
  hidden: z.boolean(),
  items: z.array(putItemSchema).max(MAX_ITEMS_PER_SECTION, `Máximo de ${MAX_ITEMS_PER_SECTION} cifras por seção.`),
});

export const putMassSchema = z
  .object({
    baseVersion: z.number().int().min(1),
    name: massNameSchema,
    date: massDateSchema,
    sections: z.array(putSectionSchema).max(SECTION_KINDS.length),
  })
  .strict()
  .superRefine((body, ctx) => {
    const kinds = new Set<string>();
    const ids = new Set<string>();
    let items = 0;
    for (const section of body.sections) {
      if (kinds.has(section.kind)) ctx.addIssue({ code: 'custom', message: 'Seção repetida.' });
      kinds.add(section.kind);
      for (const id of [section.id, ...section.items.map((i) => i.id)]) {
        if (!id) continue;
        if (ids.has(id)) ctx.addIssue({ code: 'custom', message: 'Id repetido.' });
        ids.add(id);
      }
      items += section.items.length;
    }
    if (items > MAX_ITEMS_PER_MASS) ctx.addIssue({ code: 'custom', message: `Máximo de ${MAX_ITEMS_PER_MASS} cifras por Missa.` });
  });
export type PutMassInput = z.input<typeof putMassSchema>;
export type PutMassBody = z.output<typeof putMassSchema>;

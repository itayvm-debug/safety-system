/** Server side of the worker information summary: validation shared by the briefing route and its own route. */
import type { BriefingLanguage } from '@/types';
import { BRIEFING_LANGUAGE_LABELS } from '@/types';
import { freshUploadPath } from '@/lib/compliance/files';
import { MAX_OCCUPATIONS, parseOccupations } from './catalog';

export const NO_OCCUPATIONS_MESSAGE = `יש לסמן לפחות עבודה אחת שהעובד מבצע (עד ${MAX_OCCUPATIONS}).`;

export type SummaryInput = { ok: true; occupations: string[]; file_url: string } | { ok: false; error: string };

export function parseSummaryInput(value: unknown, companyId: string): SummaryInput {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const occupations = parseOccupations(v.occupations);
  if (!occupations) return { ok: false, error: NO_OCCUPATIONS_MESSAGE };
  const file_url = freshUploadPath(v.file_url, companyId);
  if (!file_url) return { ok: false, error: 'קובץ תמצית המידע חסר — נסה שוב.' };
  return { ok: true, occupations, file_url };
}

export function isBriefingLanguage(v: unknown): v is BriefingLanguage {
  return typeof v === 'string' && Object.hasOwn(BRIEFING_LANGUAGE_LABELS, v);
}

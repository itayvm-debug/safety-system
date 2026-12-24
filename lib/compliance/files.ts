/**
 * New compliance records (site checks, foreign-worker trainings) always come with a file uploaded
 * in the same action: the path must be a fresh upload receipt issued to this company.
 */
import { isUploadIssuedFor } from '@/lib/storage/file-paths';
import { normalizeStoragePath } from '@/lib/storage/authorize';

export function freshUploadPath(value: unknown, companyId: string): string | null {
  if (typeof value !== 'string' || !value) return null;
  const path = normalizeStoragePath(value);
  if (!path || !isUploadIssuedFor(path, companyId)) return null;
  return path;
}

/** Photos added to a site check: fresh uploads of this company, images only. null = not valid. */
export function freshPhotoPaths(value: unknown, companyId: string, max: number): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > max) return null;
  const paths = value.map((v) => freshUploadPath(v, companyId));
  return paths.every((p): p is string => !!p && /\.(jpe?g|png|webp)$/i.test(p)) ? paths as string[] : null;
}

export const FILE_REQUIRED_MESSAGE = 'יש להעלות קובץ (המסמך החתום, אישור או צילום).';

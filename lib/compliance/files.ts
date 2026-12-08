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

export const FILE_REQUIRED_MESSAGE = 'יש להעלות קובץ (המסמך החתום, אישור או צילום).';

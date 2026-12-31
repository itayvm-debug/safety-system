/**
 * A clear name for a downloaded file (owner request 2026-12-08): until now a download was saved
 * under the storage name ("1700000000000-0a1b2c3d….pdf"). Now:
 *   worker files  → "<full name> - <ID / passport> - <document> - <date>.pdf"
 *   vehicles      → "<vehicle number> <type> - <document> - <date>.pdf"
 *   equipment     → "<description> <license / identifier> - <document> - <date>.pdf"
 * The date is when it was done (briefing, height ban, appointment) or the expiry ("תוקף …").
 *
 * The lookup runs after authorizeStorageObjectAccess allowed the path, and is still scoped to the
 * active company. Any failure falls back to a generic Hebrew name — never blocks the download.
 */
import { machinesTitle } from '@/lib/lifting-machine-appointments/form';
import type { createServiceClient } from '@/lib/supabase/server';
import { documentTypeLabel, type DocumentType } from '@/types';
import { siteCheckType } from '@/lib/compliance/site-checks';
import { POLICE_PERMIT_LABEL } from '@/lib/compliance/police-permit';

type Db = ReturnType<typeof createServiceClient>;
type Row = Record<string, unknown>;

/** dd.mm.yyyy — slashes are not allowed in file names. */
export function formatNameDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
}

/** Characters Windows / macOS / Android refuse in a file name, control characters, extra spaces. */
export function sanitizeFileNamePart(part: string): string {
  return part
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, '');
}

export function fileExtension(path: string): string {
  const m = path.toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return m ? m[1] : 'pdf';
}

/** Joins the non-empty parts with " - ", keeps it under 150 characters, adds the extension. */
export function buildDownloadName(parts: Array<string | null | undefined>, path: string): string {
  const clean = parts.map((p) => (p ? sanitizeFileNamePart(p) : '')).filter(Boolean);
  let base = clean.join(' - ') || 'SafeDoc - מסמך';
  if (base.length > 150) base = base.slice(0, 150).trim();
  return `${base}.${fileExtension(path)}`;
}

const expiryPart = (d: unknown) => { const f = formatNameDate(d); return f ? `תוקף ${f}` : null; };

function workerParts(w: Row | null | undefined): string[] {
  if (!w) return [];
  const id = (w.id_number || w.national_id || w.passport_number) as string | null | undefined;
  return [String(w.full_name ?? ''), id ? String(id) : ''];
}

function licenseLabel(type: unknown, fallback: string): string {
  if (type === 'driver') return 'רישיון נהיגה';
  return typeof type === 'string' && /[֐-׿]/.test(type) ? type : fallback;
}

const WORKER = 'full_name, id_number, national_id, passport_number, is_foreign_worker';

async function one(q: PromiseLike<{ data: unknown }>): Promise<Row | null> {
  const { data } = await q;
  return (data as Row | null) ?? null;
}

/** First row where any of `columns` equals the path (one .eq query each — the path never goes into a filter string). */
async function oneByAnyColumn(columns: string[], query: (column: string) => PromiseLike<{ data: unknown }>): Promise<Row | null> {
  const rows = await Promise.all(columns.map((c) => one(query(c))));
  return rows.find(Boolean) ?? null;
}

/** The parts of the name for an authorized path, by the table that references it. */
async function nameParts(db: Db, companyId: string, path: string, entityType: string): Promise<Array<string | null>> {
  switch (entityType) {
    case 'workers': {
      const w = await one(db.from('workers').select(WORKER).eq('company_id', companyId).eq('photo_url', path).limit(1).maybeSingle());
      return [...workerParts(w), 'תמונה'];
    }
    case 'documents': {
      const d = await one(db.from('documents').select(`doc_type, expiry_date, workers(${WORKER})`).eq('company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      const w = d?.workers as Row | undefined;
      return [...workerParts(w), d ? documentTypeLabel(d.doc_type as DocumentType, !!w?.is_foreign_worker) : null, expiryPart(d?.expiry_date)];
    }
    case 'safety_briefings': {
      const b = await oneByAnyColumn(['file_url', 'signature_url'], (c) => db.from('safety_briefings').select(`briefed_at, workers!inner(${WORKER}, company_id)`).eq('workers.company_id', companyId).eq(c, path).limit(1).maybeSingle());
      return [...workerParts(b?.workers as Row), 'תדריך בטיחות', formatNameDate(b?.briefed_at)];
    }
    case 'height_restrictions': {
      const h = await oneByAnyColumn(['file_url', 'signature_url'], (c) => db.from('height_restrictions').select(`issued_at, workers!inner(${WORKER}, company_id)`).eq('workers.company_id', companyId).eq(c, path).limit(1).maybeSingle());
      return [...workerParts(h?.workers as Row), 'איסור עבודה בגובה', formatNameDate(h?.issued_at)];
    }
    case 'professional_licenses': {
      const l = await one(db.from('professional_licenses').select(`license_type, expiry_date, workers!inner(${WORKER}, company_id)`).eq('workers.company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      return [...workerParts(l?.workers as Row), licenseLabel(l?.license_type, 'רישיון מקצועי'), expiryPart(l?.expiry_date)];
    }
    case 'manager_licenses': {
      const l = await one(db.from('manager_licenses').select(`license_type, expiry_date, workers!inner(${WORKER}, company_id)`).eq('workers.company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      return [...workerParts(l?.workers as Row), licenseLabel(l?.license_type, 'רישיון'), expiryPart(l?.expiry_date)];
    }
    case 'lifting_machine_appointments': {
      const a = await oneByAnyColumn(['pdf_url', 'operator_signature_url', 'appointer_signature_url'], (c) => db.from('lifting_machine_appointments').select(`appointment_date, machine_name, machines, workers(${WORKER})`).eq('company_id', companyId).eq(c, path).limit(1).maybeSingle());
      return [...workerParts(a?.workers as Row), 'מינוי מפעיל מכונת הרמה', machinesTitle((a?.machine_name as string | null) ?? null, a?.machines), formatNameDate(a?.appointment_date)];
    }
    case 'vehicles':
    case 'vehicle_licenses':
    case 'vehicle_insurances': {
      if (entityType === 'vehicles') {
        const v = await one(db.from('vehicles').select('vehicle_number, vehicle_type').eq('company_id', companyId).eq('image_url', path).limit(1).maybeSingle());
        return [vehicleName(v), 'תמונה'];
      }
      const table = entityType;
      const r = await one(db.from(table).select(`${table === 'vehicle_insurances' ? 'insurance_type, ' : ''}expiry_date, vehicles(vehicle_number, vehicle_type)`).eq('company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      return [vehicleName(r?.vehicles as Row), table === 'vehicle_licenses' ? 'רישיון רכב' : String(r?.insurance_type ?? 'ביטוח'), expiryPart(r?.expiry_date)];
    }
    case 'heavy_equipment': {
      const e = await oneByAnyColumn(['image_url', 'license_file_url', 'inspection_file_url', 'police_permit_file_url'], (c) => db.from('heavy_equipment').select('description, license_number, machine_identifier, image_url, license_file_url, inspection_file_url, police_permit_file_url, license_expiry, inspection_expiry, police_permit_expiry').eq('company_id', companyId).eq(c, path).limit(1).maybeSingle());
      if (!e) return [];
      if (e.police_permit_file_url === path) return [equipmentName(e), POLICE_PERMIT_LABEL, expiryPart(e.police_permit_expiry)];
      if (e.license_file_url === path) return [equipmentName(e), 'רישיון', expiryPart(e.license_expiry)];
      if (e.inspection_file_url === path) return [equipmentName(e), 'תסקיר', expiryPart(e.inspection_expiry)];
      return [equipmentName(e), 'תמונה'];
    }
    case 'heavy_equipment_insurances': {
      const r = await one(db.from('heavy_equipment_insurances').select('insurance_type, expiry_date, heavy_equipment(description, license_number, machine_identifier)').eq('company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      return [equipmentName(r?.heavy_equipment as Row), String(r?.insurance_type ?? 'ביטוח'), expiryPart(r?.expiry_date)];
    }
    case 'lifting_equipment': {
      const e = await oneByAnyColumn(['image_url', 'inspection_file_url'], (c) => db.from('lifting_equipment').select('description, image_url, inspection_file_url, inspection_expiry').eq('company_id', companyId).eq(c, path).limit(1).maybeSingle());
      if (!e) return [];
      return e.inspection_file_url === path ? [equipmentName(e), 'תסקיר', expiryPart(e.inspection_expiry)] : [equipmentName(e), 'תמונה'];
    }
    case 'briefing_instructors': {
      const i = await oneByAnyColumn(['declaration_pdf_url', 'signature_url'], (c) => db.from('briefing_instructors').select('full_name, id_number, signed_at').eq('company_id', companyId).eq(c, path).limit(1).maybeSingle());
      return [i?.full_name as string | null, i?.id_number as string | null, 'הצהרת בעל מקצוע מתאים', formatNameDate(i?.signed_at)];
    }
    case 'foreign_worker_trainings': {
      const t = await one(db.from('foreign_worker_trainings').select(`training_date, workers!inner(${WORKER}, company_id)`).eq('company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      return [...workerParts(t?.workers as Row), 'הדרכה נוספת לעובד זר', formatNameDate(t?.training_date)];
    }
    case 'occupational_health_exams': {
      const e = await one(db.from('occupational_health_exams').select(`exam_date, workers!inner(${WORKER}, company_id)`).eq('company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      return [...workerParts(e?.workers as Row), 'בדיקת רופא תעסוקתי', formatNameDate(e?.exam_date)];
    }
    case 'worker_info_summaries': {
      const s = await one(db.from('worker_info_summaries').select(`given_at, workers!inner(${WORKER}, company_id)`).eq('company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      return [...workerParts(s?.workers as Row), 'תמצית מידע לעובד', formatNameDate(s?.given_at)];
    }
    case 'site_checks': {
      const c = await one(db.from('site_checks').select('check_type, performed_at, result, fixes_id, sites!inner(name, company_id), site_items(name)').eq('company_id', companyId).eq('file_url', path).limit(1).maybeSingle());
      const site = c?.sites as Row | undefined;
      return [site?.name as string | null, (c?.site_items as Row | null)?.name as string | null, siteCheckType(String(c?.check_type ?? ''))?.label ?? 'מסמך אתר', c?.result === 'defect' ? 'לא תקין' : c?.fixes_id ? 'תיקון ליקוי' : null, formatNameDate(c?.performed_at)];
    }
    case 'site_check_certificates': {
      const c = await one(db.from('site_checks').select('signer_name, signer_license').eq('company_id', companyId).eq('license_file_url', path).limit(1).maybeSingle());
      return [c?.signer_name as string | null, 'תעודה', c?.signer_license as string | null];
    }
    case 'site_check_photos': {
      const c = await one(db.from('site_checks').select('check_type, performed_at, sites!inner(name, company_id), site_items(name)').eq('company_id', companyId).contains('photo_urls', [path]).limit(1).maybeSingle());
      return [(c?.sites as Row | undefined)?.name as string | null, (c?.site_items as Row | null)?.name as string | null, siteCheckType(String(c?.check_type ?? ''))?.label ?? 'בדיקת אתר', 'תמונה', formatNameDate(c?.performed_at)];
    }
    default:
      return [];
  }
}

function vehicleName(v: Row | null | undefined): string | null {
  if (!v) return null;
  return [v.vehicle_number, v.vehicle_type].filter((x) => typeof x === 'string' && x).join(' ') || null;
}

function equipmentName(e: Row | null | undefined): string | null {
  if (!e) return null;
  return [e.description, e.license_number || e.machine_identifier].filter((x) => typeof x === 'string' && x).join(' ') || null;
}

export async function resolveDownloadName(db: Db, companyId: string, path: string, entityType: string): Promise<string> {
  try {
    return buildDownloadName(await nameParts(db, companyId, path, entityType), path);
  } catch (e) {
    console.error('[download-name] lookup failed:', entityType, e instanceof Error ? e.message : e);
    return buildDownloadName([], path);
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { dateField, optionalText } from '@/lib/validation/fields';
import {
  canHaveDefect, checkExpiry, DEFAULT_FIX_ROLE, fixSignedInApp, latestSiteCheck, MAX_CHECK_PHOTOS, siteCheckType, takesCertificate, validAnswers,
} from '@/lib/compliance/site-checks';
import { freshPhotoPaths, freshUploadPath, FILE_REQUIRED_MESSAGE } from '@/lib/compliance/files';
import { normalizeStoragePath } from '@/lib/storage/authorize';
import type { SiteCheck, SiteCheckDefect } from '@/types';

type Params = { params: Promise<{ id: string }> };

const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Records a site document / check. The expiry is computed here from the type's interval.
 * result 'defect' = checked and not in order (what was found is required). While a defect is open, the
 * next "ok" record must be its repair (fixes_id + fix_note), so the defect and its removal both stay on record.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;
  const { id: siteId } = await params;

  const jsonIn = await readJsonObject(request, ['check_type', 'performed_at', 'file_url', 'notes', 'item_id', 'method', 'signer_name', 'signer_license', 'result', 'defect_note', 'fix_note', 'fixes_id', 'license_file_url']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const type = siteCheckType(body.check_type ?? '');
  if (!type) return NextResponse.json({ error: 'סוג המסמך לא תקין' }, { status: 400 });
  const performed = dateField(body.performed_at, 'תאריך', { required: true, notFuture: true, notBefore: '2000-01-01' });
  if (!performed.ok) return NextResponse.json({ error: performed.error }, { status: 400 });
  const notes = optionalText(body.notes, 'הערות', 1000);
  if (!notes.ok) return NextResponse.json({ error: notes.error }, { status: 400 });
  const file = freshUploadPath(body.file_url, companyId);
  if (!file) return NextResponse.json({ error: FILE_REQUIRED_MESSAGE }, { status: 400 });

  // Signed in the app: the role comes from the check type, the name and licence from the form.
  const signed = body.method === 'signed';
  const fixesId = body.fixes_id || null;
  // A repair of an uploaded report (a controller's visit, for example): signed, with no checklist
  const repairOnly = signed && !type.sign && !!fixesId && fixSignedInApp(type);
  if (signed && !type.sign && !repairOnly) return refuse(fixesId ? 'אחרי התיקון נדרש דוח חדש של הבודק — העלה אותו.' : 'לבדיקה הזו יש להעלות מסמך.');
  if (signed && type.sign && !validAnswers(type, body.answers)) return refuse('יש לסמן תוצאה בכל סעיף.');

  // What was found: a note for every line marked "not in order", or one note for an uploaded report
  if (body.result && body.result !== 'ok' && body.result !== 'defect') return refuse('תוצאת הבדיקה לא תקינה');
  const defects: SiteCheckDefect[] = [];
  if (signed && type.sign) {
    const lineNotes: unknown[] = Array.isArray(body.defect_notes) ? body.defect_notes : [];
    for (const [i, answer] of (body.answers as string[]).entries()) {
      if (answer !== 'bad') continue;
      const note = optionalText(lineNotes[i], 'פירוט הליקוי', 500);
      if (!note.ok) return refuse(note.error);
      if (!note.value) return refuse('כתוב מה לא תקין בכל סעיף שסומן "לא תקין".');
      defects.push({ line: type.sign.checklist[i], note: note.value });
    }
    if ((body.result === 'defect') !== (defects.length > 0)) return refuse('תוצאת הבדיקה לא תואמת לסעיפים שסומנו.');
  } else if (body.result === 'defect') {
    if (repairOnly || !canHaveDefect(type)) return refuse('אי אפשר לרשום ליקוי במסמך הזה.');
    const note = optionalText(body.defect_note, 'פירוט הליקוי', 1000);
    if (!note.ok) return refuse(note.error);
    if (!note.value) return refuse('כתוב מה לא תקין.');
    defects.push({ line: null, note: note.value });
  }
  const isDefect = defects.length > 0;
  const fixNote = optionalText(body.fix_note, 'מה תוקן', 1000);
  if (!fixNote.ok) return refuse(fixNote.error);
  if (fixesId && (isDefect || !fixNote.value)) return refuse(isDefect ? 'נמצא עוד ליקוי — שמור אותו כבדיקה לא תקינה.' : 'כתוב מה תוקן.');
  const photos = freshPhotoPaths(body.photo_urls, companyId, MAX_CHECK_PHOTOS);
  if (!photos) return refuse(`אפשר לצרף עד ${MAX_CHECK_PHOTOS} תמונות (JPG, PNG או WEBP). נסה להעלות אותן שוב.`);
  const signerName = optionalText(body.signer_name, 'שם הבודק', 120);
  if (!signerName.ok) return NextResponse.json({ error: signerName.error }, { status: 400 });
  const signerLicense = optionalText(body.signer_license, 'מספר רישיון', 60);
  if (!signerLicense.ok) return NextResponse.json({ error: signerLicense.error }, { status: 400 });
  if (signed && !signerName.value) return NextResponse.json({ error: 'יש למלא שם בודק' }, { status: 400 });
  if (signed && type.sign?.license && !signerLicense.value) return NextResponse.json({ error: 'יש למלא מספר רישיון או תעודה' }, { status: 400 });

  const supabase = createServiceClient();
  const { data: site } = await supabase
    .from('sites').select('id').eq('id', siteId).eq('company_id', companyId).maybeSingle();
  if (!site) return NextResponse.json({ error: 'האתר לא נמצא' }, { status: 404 });

  // The signer's certificate: a new upload, or one already saved on a check of this company
  let certificate: string | null = null;
  if (body.license_file_url) {
    if (!takesCertificate(type)) return refuse('בבדיקה הזו אין צורך בתעודה.');
    certificate = freshUploadPath(body.license_file_url, companyId);
    if (!certificate) {
      const saved = normalizeStoragePath(body.license_file_url);
      const { data: known } = saved
        ? await supabase.from('site_checks').select('id').eq('company_id', companyId).eq('license_file_url', saved).limit(1).maybeSingle()
        : { data: null };
      if (!known) return refuse('התעודה לא נמצאה. העלה אותה שוב.');
      certificate = saved;
    }
  }

  // A check of a board / scaffold / excavation belongs to one item of this site, of the matching kind.
  let itemId: string | null = null;
  if (type.itemKind) {
    const { data: item } = body.item_id
      ? await supabase.from('site_items').select('id, kind, is_active').eq('id', body.item_id).eq('site_id', siteId).eq('company_id', companyId).maybeSingle()
      : { data: null };
    if (!item || (item as { kind: string }).kind !== type.itemKind) {
      return NextResponse.json({ error: 'לא נמצא הפריט באתר — רענן את הדף ונסה שוב.' }, { status: 400 });
    }
    itemId = (item as { id: string }).id;
  }

  const recent = supabase.from('site_checks').select('id, check_type, item_id, performed_at, created_at, result')
    .eq('company_id', companyId).eq('site_id', siteId).eq('check_type', type.code);
  const { data: rows, error: readError } = await (itemId ? recent.eq('item_id', itemId) : recent.is('item_id', null))
    .order('performed_at', { ascending: false }).order('created_at', { ascending: false }).limit(20);
  if (readError) return serverErrorResponse(readError, '/api/sites/[id]/checks');
  const latest = latestSiteCheck((rows ?? []) as unknown as SiteCheck[], type.code, itemId);
  const open = latest?.result === 'defect' ? latest : null;
  if (fixesId && open?.id !== fixesId) return refuse('הליקוי הזה כבר טופל או שהתעדכן — רענן את הדף.', 409);
  if (open && !isDefect && !fixesId) return refuse('יש ליקוי פתוח. רשום את התיקון שלו דרך "תקן וחתום באפליקציה".', 409);
  if (latest && (isDefect || fixesId) && performed.value! < latest.performed_at) {
    return refuse(fixesId ? 'תאריך התיקון מוקדם מתאריך הליקוי.' : 'כבר שמורה בדיקה מאוחרת יותר — בדוק את התאריך.');
  }

  const { data, error: dbError } = await supabase
    .from('site_checks')
    .insert({
      company_id: companyId,
      site_id: siteId,
      check_type: type.code,
      item_id: itemId,
      method: signed ? 'signed' : 'document',
      signer_name: signed ? signerName.value : null,
      signer_role: signed ? type.sign?.role ?? DEFAULT_FIX_ROLE : null,
      signer_license: signed ? signerLicense.value : null,
      performed_at: performed.value,
      expiry_date: checkExpiry(type, performed.value!, repairOnly ? open : null),
      file_url: file,
      notes: notes.value,
      result: isDefect ? 'defect' : 'ok',
      defects: isDefect ? defects : null,
      fix_note: fixesId ? fixNote.value : null,
      fixes_id: fixesId,
      photo_urls: photos,
      license_file_url: certificate,
      created_by: context.userId,
    })
    .select()
    .single();
  // Two people recorded the same repair at once (unique index on fixes_id)
  if (dbError?.code === '23505') return refuse('התיקון כבר נרשם — רענן את הדף.', 409);
  if (dbError) return serverErrorResponse(dbError, '/api/sites/[id]/checks');
  return NextResponse.json(data);
}

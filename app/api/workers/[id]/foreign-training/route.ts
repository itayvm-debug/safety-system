import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { dateField, optionalText } from '@/lib/validation/fields';
import { freshUploadPath, FILE_REQUIRED_MESSAGE } from '@/lib/compliance/files';
import { FT_MIN_HOURS } from '@/lib/compliance/foreign-training';

type Params = { params: Promise<{ id: string }> };

async function loadForeignWorker(supabase: ReturnType<typeof createServiceClient>, id: string, companyId: string) {
  const { data } = await supabase
    .from('workers').select('id, is_foreign_worker').eq('id', id).eq('company_id', companyId).maybeSingle();
  return data as { id: string; is_foreign_worker: boolean } | null;
}

/** First entry to Israel + citizenship (the 3א deadline and the training-register appendix). */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const jsonIn = await readJsonObject(request, ['first_entry_date', 'citizenship']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const patch: Record<string, string | null> = {};
  if ('first_entry_date' in body) {
    const d = dateField(body.first_entry_date, 'תאריך כניסה ראשונה לישראל', { notFuture: true, notBefore: '1980-01-01' });
    if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400 });
    patch.first_entry_date = d.value;
  }
  if ('citizenship' in body) {
    const c = optionalText(body.citizenship, 'אזרחות', 60);
    if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
    if (c.value && c.value.length < 2) return NextResponse.json({ error: 'אזרחות קצרה מדי' }, { status: 400 });
    patch.citizenship = c.value;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: 'לא שונה אף פרט — אין מה לשמור.' }, { status: 400 });

  const supabase = createServiceClient();
  const worker = await loadForeignWorker(supabase, id, context.companyId);
  if (!worker) return NextResponse.json({ error: 'העובד לא נמצא' }, { status: 404 });
  if (!worker.is_foreign_worker) return NextResponse.json({ error: 'השדות האלה מיועדים לעובד זר בלבד' }, { status: 400 });

  const { data, error: dbError } = await supabase
    .from('workers')
    .update(patch)
    .eq('id', id)
    .eq('company_id', context.companyId)
    .select('id, first_entry_date, citizenship')
    .maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/workers/[id]/foreign-training');
  return NextResponse.json(data);
}

/** Records the 8-hour training (תקנה 3א): date, recognized institution, hours, language, certificate. */
export async function POST(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const jsonIn = await readJsonObject(request, ['training_date', 'institution', 'language', 'file_url']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const date = dateField(body.training_date, 'תאריך ההדרכה', { required: true, notFuture: true, notBefore: '2024-01-01' });
  if (!date.ok) return NextResponse.json({ error: date.error }, { status: 400 });
  const institution = optionalText(body.institution, 'המוסד המדריך', 200);
  if (!institution.ok) return NextResponse.json({ error: institution.error }, { status: 400 });
  if (!institution.value || institution.value.length < 2) return NextResponse.json({ error: 'יש למלא את שם המוסד המוכר שהעביר את ההדרכה' }, { status: 400 });
  const language = optionalText(body.language, 'שפת ההדרכה', 60);
  if (!language.ok) return NextResponse.json({ error: language.error }, { status: 400 });
  const hours = typeof body.hours === 'number' ? body.hours : Number(body.hours);
  if (!Number.isFinite(hours) || hours < FT_MIN_HOURS || hours > 80) {
    return NextResponse.json({ error: `ההדרכה חייבת להיות ${FT_MIN_HOURS} שעות לפחות` }, { status: 400 });
  }
  const file = freshUploadPath(body.file_url, context.companyId);
  if (!file) return NextResponse.json({ error: FILE_REQUIRED_MESSAGE }, { status: 400 });

  const supabase = createServiceClient();
  const worker = await loadForeignWorker(supabase, id, context.companyId);
  if (!worker) return NextResponse.json({ error: 'העובד לא נמצא' }, { status: 404 });
  if (!worker.is_foreign_worker) return NextResponse.json({ error: 'ההדרכה הנוספת נדרשת מעובד זר בלבד' }, { status: 400 });

  const { data, error: dbError } = await supabase
    .from('foreign_worker_trainings')
    .insert({
      company_id: context.companyId,
      worker_id: id,
      training_date: date.value,
      institution: institution.value,
      hours,
      language: language.value,
      file_url: file,
      created_by: context.userId,
    })
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/workers/[id]/foreign-training');
  return NextResponse.json(data);
}

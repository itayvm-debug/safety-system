import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { dateField, optionalText } from '@/lib/validation/fields';
import { freshUploadPath, FILE_REQUIRED_MESSAGE } from '@/lib/compliance/files';
import { birthYearError } from '@/lib/compliance/occupational-health';

type Params = { params: Promise<{ id: string }> };

async function loadWorker(supabase: ReturnType<typeof createServiceClient>, id: string, companyId: string) {
  const { data } = await supabase.from('workers').select('id').eq('id', id).eq('company_id', companyId).maybeSingle();
  return data as { id: string } | null;
}

/** Birth year, profession and the manual noise-exposure mark — what decides the occupational exam. */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const jsonIn = await readJsonObject(request, ['profession']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const patch: Record<string, string | number | boolean | null> = {};
  if ('birth_year' in body) {
    const err = birthYearError(body.birth_year);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    patch.birth_year = body.birth_year === null || body.birth_year === '' ? null : Number(body.birth_year);
  }
  if ('profession' in body) {
    const p = optionalText(body.profession, 'מקצוע', 60);
    if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 });
    if (p.value && p.value.length < 2) return NextResponse.json({ error: 'מקצוע קצר מדי' }, { status: 400 });
    patch.profession = p.value;
  }
  if ('noise_exposed' in body) {
    const v = body.noise_exposed;
    if (v !== null && v !== true && v !== false) return NextResponse.json({ error: 'ערך לא תקין לחשיפה לרעש' }, { status: 400 });
    patch.noise_exposed = v;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: 'לא שונה אף פרט — אין מה לשמור.' }, { status: 400 });

  const supabase = createServiceClient();
  if (!(await loadWorker(supabase, id, context.companyId))) return NextResponse.json({ error: 'העובד לא נמצא' }, { status: 404 });

  const { data, error: dbError } = await supabase
    .from('workers')
    .update(patch)
    .eq('id', id)
    .eq('company_id', context.companyId)
    .select('id, birth_year, profession, noise_exposed')
    .maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/workers/[id]/occupational-health');
  return NextResponse.json(data);
}

/** Records an occupational physician exam: date + the fitness certificate. Validity (a year) is computed in code. */
export async function POST(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const jsonIn = await readJsonObject(request, ['exam_date', 'notes', 'file_url']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const date = dateField(body.exam_date, 'תאריך הבדיקה', { required: true, notFuture: true, notBefore: '2015-01-01' });
  if (!date.ok) return NextResponse.json({ error: date.error }, { status: 400 });
  const notes = optionalText(body.notes, 'הערות', 500);
  if (!notes.ok) return NextResponse.json({ error: notes.error }, { status: 400 });
  const file = freshUploadPath(body.file_url, context.companyId);
  if (!file) return NextResponse.json({ error: FILE_REQUIRED_MESSAGE }, { status: 400 });

  const supabase = createServiceClient();
  if (!(await loadWorker(supabase, id, context.companyId))) return NextResponse.json({ error: 'העובד לא נמצא' }, { status: 404 });

  const { data, error: dbError } = await supabase
    .from('occupational_health_exams')
    .insert({
      company_id: context.companyId,
      worker_id: id,
      exam_date: date.value,
      file_url: file,
      notes: notes.value,
      created_by: context.userId,
    })
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/workers/[id]/occupational-health');
  return NextResponse.json(data);
}

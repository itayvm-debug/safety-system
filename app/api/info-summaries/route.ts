import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { dateField } from '@/lib/validation/fields';
import { NO_INSTRUCTOR_MESSAGE, isInstructorQualified } from '@/lib/briefings/instructors';
import { isBriefingLanguage, parseSummaryInput } from '@/lib/briefings/info-summary/server';

/** A summary given on its own: signed in the app (instructor required) or an uploaded signed document. */
export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;
  const jsonIn = await readJsonObject(request, ['worker_id', 'mode', 'language', 'instructor_id', 'file_url', 'given_at']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  if (typeof body.worker_id !== 'string' || !body.worker_id) return NextResponse.json({ error: 'לא נבחר עובד — רענן את הדף ונסה שוב.' }, { status: 400 });
  if (body.mode !== 'system' && body.mode !== 'external') return NextResponse.json({ error: 'סוג התמצית לא תקין — רענן את הדף ונסה שוב.' }, { status: 400 });
  if (!isBriefingLanguage(body.language)) return NextResponse.json({ error: 'יש לבחור שפה' }, { status: 400 });
  const given = dateField(body.given_at, 'תאריך המסירה', { required: true, notFuture: true, notBefore: '2000-01-01' });
  if (!given.ok) return NextResponse.json({ error: given.error }, { status: 400 });
  const summary = parseSummaryInput(body, companyId);
  if (!summary.ok) return NextResponse.json({ error: summary.error }, { status: 400 });

  const supabase = createServiceClient();
  const { data: worker } = await supabase
    .from('workers').select('id').eq('id', body.worker_id).eq('company_id', companyId).maybeSingle();
  if (!worker) return NextResponse.json({ error: 'עובד לא נמצא' }, { status: 404 });

  let instructor: { id: string; full_name: string } | null = null;
  if (typeof body.instructor_id === 'string' && body.instructor_id) {
    const { data: found } = await supabase
      .from('briefing_instructors')
      .select('id, full_name, is_active, signed_at, declaration_pdf_url, signature_url')
      .eq('id', body.instructor_id).eq('company_id', companyId).maybeSingle();
    if (!isInstructorQualified(found)) return NextResponse.json({ error: NO_INSTRUCTOR_MESSAGE }, { status: 400 });
    instructor = found as unknown as { id: string; full_name: string };
  } else if (body.mode === 'system') {
    return NextResponse.json({ error: NO_INSTRUCTOR_MESSAGE }, { status: 400 });
  }

  const { data, error: dbError } = await supabase
    .from('worker_info_summaries')
    .insert({
      company_id: companyId,
      worker_id: body.worker_id,
      mode: body.mode,
      occupations: summary.occupations,
      language: body.language,
      instructor_id: instructor?.id ?? null,
      conducted_by: instructor?.full_name ?? null,
      file_url: summary.file_url,
      given_at: given.value,
      created_by: context.userId,
    })
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/info-summaries');
  return NextResponse.json(data);
}

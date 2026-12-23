import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { validateFileFields, cleanupAfterChange } from '@/lib/storage/file-paths';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { briefingExpiryDate } from '@/lib/briefings/expiry';
import { NO_INSTRUCTOR_MESSAGE, briefingRequiresInstructor, isInstructorQualified } from '@/lib/briefings/instructors';
import type { BriefingInstructor } from '@/types';
import { isBriefingLanguage, parseSummaryInput } from '@/lib/briefings/info-summary/server';

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request, ['conducted_by', 'instructor_id']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { worker_id, mode, language, conducted_by, signature_url, file_url, briefed_at } = body;

  if (!worker_id || !mode || !briefed_at) {
    return NextResponse.json({ error: 'חסרים פרטי התדריך (עובד, סוג או תאריך) — רענן את הדף ונסה שוב.' }, { status: 400 });
  }

  const validModes = ['system', 'external'];
  if (!validModes.includes(mode)) {
    return NextResponse.json({ error: 'סוג התדריך לא תקין — רענן את הדף ונסה שוב.' }, { status: 400 });
  }

  // Briefing is valid for one year (calendar date, Feb 29 → Feb 28 of the next year)
  const expiresAt = briefingExpiryDate(briefed_at);
  if (!expiresAt) {
    return NextResponse.json({ error: 'תאריך התדריך לא תקין — בחר תאריך מלוח השנה.' }, { status: 400 });
  }

  const supabase = createServiceClient();

  // Verify worker belongs to this company
  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'עובד לא נמצא' }, { status: 404 });

  // 2026-12-08 — תקנה 3(א3), תיקון 2026: a briefing from 16.10.2026 is given only by a declared
  // instructor (owner decision: blocked otherwise). The name comes from the instructor record,
  // never from the client.
  const instructorId: unknown = body.instructor_id;
  let instructor: Pick<BriefingInstructor, 'id' | 'full_name' | 'is_active' | 'signed_at' | 'declaration_pdf_url' | 'signature_url'> | null = null;
  if (instructorId !== undefined && instructorId !== null && instructorId !== '') {
    if (typeof instructorId !== 'string') return NextResponse.json({ error: NO_INSTRUCTOR_MESSAGE }, { status: 400 });
    const { data: found } = await supabase
      .from('briefing_instructors')
      .select('id, full_name, is_active, signed_at, declaration_pdf_url, signature_url')
      .eq('id', instructorId)
      .eq('company_id', companyId)
      .maybeSingle();
    if (!isInstructorQualified(found)) return NextResponse.json({ error: NO_INSTRUCTOR_MESSAGE }, { status: 400 });
    instructor = found;
  } else if (mode === 'system' || briefingRequiresInstructor(briefed_at)) {
    return NextResponse.json({ error: NO_INSTRUCTOR_MESSAGE }, { status: 400 });
  }

  // P1·1 — the client may only attach files issued to / owned by this company
  const fileCheck = await validateFileFields(supabase, companyId, { signature_url, file_url });
  if (!fileCheck.ok) return fileCheck.error;

  // תמצית מידע לעובד signed together with the briefing (one signature, two documents)
  const withSummary = body.info_summary !== undefined && body.info_summary !== null;
  const summary = withSummary ? parseSummaryInput(body.info_summary, companyId) : null;
  if (summary && !summary.ok) return NextResponse.json({ error: summary.error }, { status: 400 });
  if (summary && !isBriefingLanguage(language)) return NextResponse.json({ error: 'יש לבחור שפה' }, { status: 400 });

  const { data, error: dbError } = await supabase
    .from('safety_briefings')
    .insert({
      worker_id,
      mode,
      language: language ?? null,
      instructor_id: instructor?.id ?? null,
      conducted_by: instructor?.full_name ?? (conducted_by?.trim() || null),
      signature_url: fileCheck.values.signature_url ?? null,
      file_url: fileCheck.values.file_url ?? null,
      briefed_at,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (dbError) return serverErrorResponse(dbError, '/api/safety-briefings');
  if (!summary?.ok) return NextResponse.json(data);

  const { data: savedSummary, error: summaryError } = await supabase
    .from('worker_info_summaries')
    .insert({
      company_id: companyId,
      worker_id,
      briefing_id: data.id,
      mode,
      occupations: summary.occupations,
      language,
      instructor_id: instructor?.id ?? null,
      conducted_by: instructor?.full_name ?? null,
      file_url: summary.file_url,
      given_at: briefed_at,
      created_by: context.userId,
    })
    .select()
    .single();
  if (summaryError) {
    // Both or neither: the worker signed once for the two documents.
    const { error: undoError } = await supabase.from('safety_briefings').delete().eq('id', data.id);
    if (undoError) console.error('[safety-briefings] a briefing was kept without its summary:', data.id, undoError.message);
    return serverErrorResponse(summaryError, '/api/safety-briefings');
  }
  return NextResponse.json({ ...data, info_summary: savedSummary });
}

export async function DELETE(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const { briefing_id } = jsonIn.body;
  if (!briefing_id) return NextResponse.json({ error: 'לא צוין איזה תדריך — רענן את הדף ונסה שוב.' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify the briefing's worker belongs to this company
  const { data: briefing } = await supabase
    .from('safety_briefings')
    .select('worker_id, file_url, signature_url')
    .eq('id', briefing_id)
    .single();

  if (!briefing) return NextResponse.json({ error: 'תדריך לא נמצא' }, { status: 404 });

  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', briefing.worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'תדריך לא נמצא' }, { status: 404 });

  const { error: dbError } = await supabase.from('safety_briefings').delete().eq('id', briefing_id);
  if (dbError) return serverErrorResponse(dbError, '/api/safety-briefings');

  // P1·6 — retention gate: the file is kept until a retention policy is decided (AUTO_REMOVE_ON)
  await cleanupAfterChange('record_deleted', supabase, [briefing.file_url, briefing.signature_url]);
  return NextResponse.json({ success: true });
}

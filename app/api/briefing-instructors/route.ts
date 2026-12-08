import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { validateInstructorInput } from '@/lib/briefings/instructors';

const TEXT_FIELDS = ['full_name', 'id_number', 'role', 'experience', 'training', 'other_qualifications', 'phone', 'email', 'other_topics'];

/**
 * The company's instructors (בעלי מקצוע מתאימים), signed or not, plus the workplace details printed
 * in the First-Schedule declaration (name, address, ח"פ).
 */
export async function GET() {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;

  const supabase = createServiceClient();
  const [instructorsRes, companyRes] = await Promise.all([
    supabase.from('briefing_instructors').select('*').eq('company_id', context.companyId).order('full_name'),
    supabase.from('companies').select('name, address, registration').eq('id', context.companyId).maybeSingle(),
  ]);
  if (instructorsRes.error) return serverErrorResponse(instructorsRes.error, '/api/briefing-instructors');
  return NextResponse.json({
    instructors: instructorsRes.data ?? [],
    company: companyRes.data ?? { name: '', address: null, registration: null },
  });
}

/** New instructor — the declaration details; it is signed separately (…/[id]/declaration). */
export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;

  const jsonIn = await readJsonObject(request, TEXT_FIELDS);
  if (!jsonIn.ok) return jsonIn.error;
  const input = validateInstructorInput(jsonIn.body);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('briefing_instructors')
    .insert({ ...input.values, company_id: context.companyId, created_by: context.userId })
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/briefing-instructors');
  return NextResponse.json(data);
}

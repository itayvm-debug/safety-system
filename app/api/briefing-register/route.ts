import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { serverErrorResponse } from '@/lib/http/api-errors';
import {
  registerIdNumber, validateRegisterRange,
  type RegisterBriefing, type RegisterData, type RegisterForeignTraining, type RegisterInstructor,
} from '@/lib/briefings/register';

const PAGE = 1000;
const WORKER_COLS = 'full_name, is_foreign_worker, national_id, passport_number, id_number, citizenship, first_entry_date, company_id';

type WorkerRow = {
  full_name: string; is_foreign_worker: boolean | null; national_id: string | null; passport_number: string | null;
  id_number: string | null; citizenship: string | null; first_entry_date: string | null;
};

/** Every page of a range query (PostgREST returns at most 1000 rows per request). */
async function allPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += PAGE) {
    const { data, error } = await page(i, i + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

/**
 * פנקס הדרכה (reg. 6): every safety briefing and every 3א foreign-worker training of the company
 * in [from, to], plus the declared instructors (their signed declarations are appended to the PDF).
 * Archived / inactive workers are included — the register is a history.
 */
export async function GET(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;

  const range = validateRegisterRange(request.nextUrl.searchParams.get('from'), request.nextUrl.searchParams.get('to'));
  if (!range.ok) return NextResponse.json({ error: range.error }, { status: 400 });
  const { from, to } = range;
  const companyId = context.companyId;
  const supabase = createServiceClient();

  try {
    const [briefingRows, trainingRows, instructorsRes, companyRes] = await Promise.all([
      allPages((a, b) => supabase
        .from('safety_briefings')
        .select(`id, briefed_at, mode, language, conducted_by, instructor_id, workers!inner(${WORKER_COLS}), instructor:briefing_instructors(full_name, id_number)`)
        .eq('workers.company_id', companyId)
        .gte('briefed_at', from).lte('briefed_at', to)
        .order('briefed_at').order('id')
        .range(a, b)),
      allPages((a, b) => supabase
        .from('foreign_worker_trainings')
        .select(`id, training_date, institution, hours, language, worker:workers!foreign_worker_trainings_worker_id_fkey(${WORKER_COLS})`)
        .eq('company_id', companyId)
        .gte('training_date', from).lte('training_date', to)
        .order('training_date').order('id')
        .range(a, b)),
      supabase.from('briefing_instructors')
        .select('id, full_name, id_number, role, declaration_pdf_url, signed_at')
        .eq('company_id', companyId).not('signed_at', 'is', null).order('full_name'),
      supabase.from('companies').select('name, registration, address').eq('id', companyId).maybeSingle(),
    ]);
    if (instructorsRes.error) throw instructorsRes.error;
    if (companyRes.error) throw companyRes.error;

    const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

    const briefings: RegisterBriefing[] = (briefingRows as Array<Record<string, unknown>>).map((r) => {
      const w = one(r.workers as WorkerRow | WorkerRow[]);
      const ins = one(r.instructor as { full_name: string; id_number: string } | null);
      return {
        briefed_at: r.briefed_at as string,
        mode: r.mode as RegisterBriefing['mode'],
        language: (r.language as RegisterBriefing['language']) ?? null,
        conducted_by: (r.conducted_by as string | null) ?? null,
        worker_name: w?.full_name ?? '—',
        worker_id_number: w ? registerIdNumber(w) : '—',
        instructor_name: ins?.full_name ?? null,
        instructor_id_number: ins?.id_number ?? null,
      };
    });

    const foreignTrainings: RegisterForeignTraining[] = (trainingRows as Array<Record<string, unknown>>).map((r) => {
      const w = one(r.worker as WorkerRow | WorkerRow[]);
      return {
        training_date: r.training_date as string,
        worker_name: w?.full_name ?? '—',
        passport: w ? registerIdNumber({ ...w, is_foreign_worker: true }) : '—',
        citizenship: w?.citizenship ?? null,
        first_entry_date: w?.first_entry_date ?? null,
        institution: r.institution as string,
        hours: Number(r.hours),
        language: (r.language as string | null) ?? null,
      };
    });

    // Only instructors who appear in the register (their declaration is the proof the briefing was lawful).
    const used = new Set((briefingRows as Array<{ instructor_id: string | null }>).map((r) => r.instructor_id).filter(Boolean));
    const instructors: RegisterInstructor[] = (instructorsRes.data ?? [])
      .filter((i) => used.has(i.id))
      .map((i) => ({ id: i.id, full_name: i.full_name, id_number: i.id_number, role: i.role, declaration_pdf_url: i.declaration_pdf_url }));

    const body: RegisterData = {
      company: companyRes.data ?? { name: '', registration: null, address: null },
      from, to, briefings, foreignTrainings, instructors,
    };
    return NextResponse.json(body);
  } catch (e) {
    return serverErrorResponse(e, '/api/briefing-register');
  }
}

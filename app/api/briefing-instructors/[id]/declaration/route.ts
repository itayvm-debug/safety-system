import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { isUploadIssuedFor } from '@/lib/storage/file-paths';
import { normalizeStoragePath } from '@/lib/storage/authorize';

type Params = { params: Promise<{ id: string }> };

/**
 * Records the signed First-Schedule declaration (owner decision 2026-12-08: digital only).
 * Both files must be fresh uploads issued to this company in this signing: the PDF the browser
 * generated (briefings/*.pdf) and the instructor's signature (signatures/*.png). Signing happens once.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;
  const { id } = await params;

  const jsonIn = await readJsonObject(request, ['declaration_pdf_url', 'signature_url']);
  if (!jsonIn.ok) return jsonIn.error;
  const pdf = normalizeStoragePath(String(jsonIn.body.declaration_pdf_url ?? ''));
  const sig = normalizeStoragePath(String(jsonIn.body.signature_url ?? ''));

  if (!pdf || !pdf.startsWith('briefings/') || !pdf.endsWith('.pdf') || !isUploadIssuedFor(pdf, companyId)) {
    return NextResponse.json({ error: 'קובץ ההצהרה אינו תקין — חתום שוב.' }, { status: 400 });
  }
  if (!sig || !sig.startsWith('signatures/') || !sig.endsWith('.png') || !isUploadIssuedFor(sig, companyId)) {
    return NextResponse.json({ error: 'החתימה אינה תקינה — חתום שוב.' }, { status: 400 });
  }

  const supabase = createServiceClient();
  const { data: existing } = await supabase
    .from('briefing_instructors')
    .select('id, signed_at')
    .eq('id', id)
    .eq('company_id', companyId)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: 'המדריך לא נמצא' }, { status: 404 });
  if (existing.signed_at) return NextResponse.json({ error: 'ההצהרה כבר נחתמה.' }, { status: 409 });

  const now = new Date().toISOString();
  const { data, error: dbError } = await supabase
    .from('briefing_instructors')
    .update({ declaration_pdf_url: pdf, signature_url: sig, signed_at: now, updated_at: now })
    .eq('id', id)
    .eq('company_id', companyId)
    .is('signed_at', null)
    .select()
    .maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/briefing-instructors/[id]/declaration');
  if (!data) return NextResponse.json({ error: 'ההצהרה כבר נחתמה.' }, { status: 409 });
  return NextResponse.json(data);
}

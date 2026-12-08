import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { cleanupAfterChange } from '@/lib/storage/file-paths';

type Params = { params: Promise<{ id: string }> };

/** Removes a training record entered by mistake. The certificate file is kept (retention gate). */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('foreign_worker_trainings')
    .delete()
    .eq('id', id)
    .eq('company_id', context.companyId)
    .select('file_url')
    .maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/foreign-worker-trainings/[id]');
  if (!data) return NextResponse.json({ error: 'הרשומה לא נמצאה' }, { status: 404 });
  await cleanupAfterChange('record_deleted', supabase, [(data as { file_url: string | null }).file_url]);
  return NextResponse.json({ ok: true });
}

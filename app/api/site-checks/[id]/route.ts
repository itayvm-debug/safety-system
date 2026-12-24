import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { cleanupAfterChange } from '@/lib/storage/file-paths';

type Params = { params: Promise<{ id: string }> };

/** Removes a site record entered by mistake; a defect whose repair was recorded stays (its history).
 * The file itself is kept (retention gate). */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const supabase = createServiceClient();
  const { data: repair, error: readError } = await supabase
    .from('site_checks').select('id').eq('fixes_id', id).eq('company_id', context.companyId).limit(1).maybeSingle();
  if (readError) return serverErrorResponse(readError, '/api/site-checks/[id]');
  if (repair) return NextResponse.json({ error: 'לליקוי הזה נרשם תיקון, ולכן התיעוד נשמר ולא נמחק.' }, { status: 409 });
  const { data, error: dbError } = await supabase
    .from('site_checks')
    .delete()
    .eq('id', id)
    .eq('company_id', context.companyId)
    .select('file_url, photo_urls, license_file_url')
    .maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/site-checks/[id]');
  if (!data) return NextResponse.json({ error: 'הרשומה לא נמצאה' }, { status: 404 });
  await cleanupAfterChange('record_deleted', supabase, [(data as { file_url: string | null }).file_url, (data as { license_file_url?: string | null }).license_file_url, ...((data as { photo_urls?: string[] | null }).photo_urls ?? [])]);
  return NextResponse.json({ ok: true });
}

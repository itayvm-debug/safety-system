import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient }          from '@/lib/supabase/server';
import { getCurrentCompanyContext }      from '@/lib/auth/company-context';
import { rateLimitSignedUrlDb }          from '@/lib/rate-limit/db';
import { authorizeStorageObjectAccess, normalizeStoragePath }  from '@/lib/storage/authorize';
import { resolveDownloadName }        from '@/lib/storage/download-name';

export async function GET(request: NextRequest) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;

  const rl = await rateLimitSignedUrlDb(context.userId);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'יותר מדי בקשות. נסה שנית בעוד מספר שניות.' },
      {
        status: 429,
        headers: {
          'Retry-After':           String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
          'X-RateLimit-Remaining': '0',
        },
      }
    );
  }

  const path = request.nextUrl.searchParams.get('path');
  if (!path) return NextResponse.json({ error: 'לא צוין איזה קובץ — רענן את הדף ונסה שוב.' }, { status: 400 });

  const supabase = createServiceClient();

  const authResult = await authorizeStorageObjectAccess({
    companyId: context.companyId,
    path,
    supabase,
  });

  if (!authResult.allowed) {
    console.warn('[signed-url] authorization failed', {
      userId:    context.userId,
      companyId: context.companyId,
      path,
      reason:    authResult.reason,
    });
    return NextResponse.json({ error: 'אין גישה לקובץ זה' }, { status: 403 });
  }

  // Download: a clear name ("<full name> - <ID> - <document> - <date>.pdf", 2026-12-08) instead of
  // the storage name. The browser saves under `filename`; Supabase also gets it for Content-Disposition.
  const download = request.nextUrl.searchParams.get('download') === '1';
  const filename = download
    ? await resolveDownloadName(supabase, context.companyId, normalizeStoragePath(path) ?? path, authResult.entityType)
    : undefined;
  const { data, error: urlError } = await supabase.storage
    .from('worker-files')
    .createSignedUrl(path, 3600, filename ? { download: filename } : undefined);

  if (urlError || !data) return NextResponse.json({ error: 'לא ניתן ליצור קישור' }, { status: 500 });
  return NextResponse.json(filename ? { url: data.signedUrl, filename } : { url: data.signedUrl });
}

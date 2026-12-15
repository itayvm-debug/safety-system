import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { rateLimitUploadDb } from '@/lib/rate-limit/db';
import { authorizeStorageObjectAccess, normalizeStoragePath } from '@/lib/storage/authorize';
import { issueUploadPath, isUploadIssuedFor, isStoragePathReferenced } from '@/lib/storage/file-paths';
import { storeThumbnail, wantsThumbnail } from '@/lib/images/thumbnail';
import { serverErrorResponse } from '@/lib/http/api-errors';
import {
  MIME_TO_EXT, UPLOAD_MESSAGES, contentMatchesType, extensionMismatchMessage, resolveExtension, unsupportedTypeMessage,
} from '@/lib/uploads/file-check';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  console.log('[upload] request received');

  const { context, error } = await requireCompanyAdminRole();
  if (error) {
    console.log('[upload] auth failed');
    return error;
  }
  console.log('[upload] auth ok, role:', context.platformRole, 'user:', context.username, 'company:', context.companyId);

  const rl = await rateLimitUploadDb(context.userId);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'יותר מדי העלאות. נסה שנית בעוד מספר דקות.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
    console.log('[upload] formData parsed ok');
  } catch (err) {
    console.error('[upload] formData parse error:', err);
    return NextResponse.json({ error: UPLOAD_MESSAGES.brokenForm }, { status: 400 });
  }

  const file = formData.get('file') as File | null;
  const folderRaw = (formData.get('folder') as string) || 'documents';

  const ALLOWED_FOLDERS = [
    'documents', 'photos', 'briefings', 'signatures',
    'appointments', 'heavy-equipment', 'lifting-equipment', 'vehicles',
  ];
  if (!ALLOWED_FOLDERS.includes(folderRaw)) {
    return NextResponse.json({ error: 'יעד ההעלאה לא תקין — רענן את הדף ונסה שוב.' }, { status: 400 });
  }
  const folder = folderRaw;

  if (!file || typeof file === 'string') {
    return NextResponse.json({ error: UPLOAD_MESSAGES.noFile }, { status: 400 });
  }

  console.log('[upload] folder:', folder, 'name:', file.name, 'size:', file.size, 'type:', file.type);

  // Vercel refuses bodies over 4.5MB before this runs; the client shrinks photos and checks too.
  if (file.size > 4.5 * 1024 * 1024) {
    return NextResponse.json({ error: UPLOAD_MESSAGES.tooLarge }, { status: 400 });
  }

  if (!Object.hasOwn(MIME_TO_EXT, file.type)) {
    console.log('[upload] invalid mime type:', file.type);
    return NextResponse.json({ error: unsupportedTypeMessage(file.type, file.name) }, { status: 400 });
  }

  const ext = resolveExtension(file.name, file.type);
  if (!ext) {
    const rawExt = (file.name.split('.').pop() ?? '').toLowerCase();
    console.log('[upload] ext/mime mismatch:', rawExt, file.type);
    return NextResponse.json({ error: extensionMismatchMessage(rawExt, file.type) }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!contentMatchesType(bytes, file.type)) {
    console.log('[upload] content does not match type:', file.type);
    return NextResponse.json({ error: UPLOAD_MESSAGES.wrongContent }, { status: 400 });
  }

  // The name embeds a company-bound receipt, verified when the path is attached to a record (P1·1)
  const fileName = issueUploadPath(context.companyId, folder, ext);
  console.log('[upload] uploading to storage path:', fileName);

  const supabase = createServiceClient();

  const { error: uploadError } = await supabase.storage
    .from('worker-files')
    .upload(fileName, bytes, { upsert: false, contentType: file.type });

  if (uploadError) {
    console.error('[upload] supabase storage error:', uploadError.message, uploadError);
    return serverErrorResponse(uploadError, '/api/upload');
  }

  console.log('[upload] success, path:', fileName);

  // Small copy for lists (lib/images/thumbnail.ts). A failure only means lists show the original.
  if (wantsThumbnail(folder, file.type)) {
    try {
      const thumbBytes = await storeThumbnail(supabase, fileName, Buffer.from(bytes));
      console.log('[upload] thumbnail stored:', thumbBytes, 'bytes');
    } catch (e) {
      console.warn('[upload] thumbnail failed (lists will use the original):', e instanceof Error ? e.message : e);
    }
  }

  return NextResponse.json({ path: fileName });
}

export async function DELETE(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;

  const rawPath = request.nextUrl.searchParams.get('path');
  if (!rawPath) return NextResponse.json({ error: 'לא צוין איזה קובץ — רענן את הדף ונסה שוב.' }, { status: 400 });

  const path = normalizeStoragePath(rawPath);
  if (!path) return NextResponse.json({ error: 'אין גישה לקובץ זה' }, { status: 403 });

  const supabase = createServiceClient();

  // B-04 — this endpoint only discards a just-uploaded file that was never attached:
  // it must be an upload receipt issued to the active company AND referenced by no row.
  // A file referenced by a record must be removed through that record (which also
  // cleans storage). Fails safe: a lookup error counts as "referenced".
  const referencedMsg = 'הקובץ משויך לרשומה ולכן לא ניתן למחוק אותו כאן. יש למחוק אותו דרך הרשומה.';

  if (!isUploadIssuedFor(path, context.companyId)) {
    // Not provably ours. Say "attached" only for a file of this company's own records,
    // so another company's paths stay indistinguishable (no existence oracle).
    const owned = await authorizeStorageObjectAccess({ companyId: context.companyId, path, supabase });
    if (owned.allowed) return NextResponse.json({ error: referencedMsg }, { status: 409 });
    return NextResponse.json({ error: 'אין גישה לקובץ זה' }, { status: 403 });
  }

  if (await isStoragePathReferenced(supabase, path)) {
    return NextResponse.json({ error: referencedMsg }, { status: 409 });
  }

  const { error: storageError } = await supabase.storage.from('worker-files').remove([path]);
  if (storageError) return serverErrorResponse(storageError, '/api/upload');
  return NextResponse.json({ ok: true });
}

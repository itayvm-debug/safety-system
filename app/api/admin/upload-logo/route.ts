import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/api';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { UPLOAD_MESSAGES, contentMatchesType, extensionMismatchMessage, resolveExtension } from '@/lib/uploads/file-check';

export const runtime = 'nodejs';

// SVG intentionally excluded: uploaded SVGs are served on the same origin with
// Content-Type: image/svg+xml, which allows embedded scripts to execute as XSS.
const MIME_TO_EXT: Record<string, string[]> = {
  'image/png':  ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
};

export async function POST(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'הקובץ לא התקבל בשלמותו — ייתכן שהחיבור נקטע. נסה להעלות שוב.' }, { status: 400 });
  }

  const file = formData.get('file') as File | null;
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'לא צורף קובץ — בחר קובץ ונסה שוב.' }, { status: 400 });

  if (file.size > 2 * 1024 * 1024) {
    return NextResponse.json({ error: 'קובץ הלוגו גדול מ-2MB. הקטן את התמונה ונסה שוב.' }, { status: 400 });
  }

  if (!Object.hasOwn(MIME_TO_EXT, file.type)) {
    return NextResponse.json({ error: 'הלוגו חייב להיות תמונה מסוג PNG, JPG או WEBP.' }, { status: 400 });
  }

  const rawExt = resolveExtension(file.name, file.type);
  if (!rawExt) {
    return NextResponse.json({ error: extensionMismatchMessage((file.name.split('.').pop() ?? '').toLowerCase(), file.type) }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!contentMatchesType(bytes, file.type)) {
    return NextResponse.json({ error: UPLOAD_MESSAGES.wrongContent }, { status: 400 });
  }

  const fileName = `company-logos/${Date.now()}-${randomBytes(8).toString('hex')}.${rawExt}`;
  const supabase = createServiceClient();

  const { error: uploadError } = await supabase.storage
    .from('worker-files')
    .upload(fileName, bytes, { upsert: false, contentType: file.type });

  if (uploadError) {
    return serverErrorResponse(uploadError, '/api/admin/upload-logo');
  }

  return NextResponse.json({ path: fileName });
}

export async function DELETE(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const path = request.nextUrl.searchParams.get('path');
  if (!path) return NextResponse.json({ error: 'לא צוין איזה קובץ — רענן את הדף ונסה שוב.' }, { status: 400 });

  // Restrict to the company-logos/ prefix to prevent arbitrary storage deletion.
  if (!path.startsWith('company-logos/')) {
    return NextResponse.json({ error: 'מסלול לא מורשה לניקוי' }, { status: 403 });
  }

  const supabase = createServiceClient();
  const { error: storageError } = await supabase.storage.from('worker-files').remove([path]);
  if (storageError) return serverErrorResponse(storageError, '/api/admin/upload-logo');
  return NextResponse.json({ ok: true });
}

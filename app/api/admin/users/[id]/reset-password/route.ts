import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/api';
import { createServiceClient } from '@/lib/supabase/server';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { authAdminErrorMessage } from '@/lib/http/user-messages';

function generatePassword(): string {
  // אותיות + מספרים ללא תווים מבלבלים (0/O, 1/l/I)
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let pwd = '';
  for (let i = 0; i < 12; i++) {
    pwd += chars[Math.floor(Math.random() * chars.length)];
  }
  return pwd;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const supplied = body && typeof body === 'object' ? (body as { password?: unknown }).password : undefined;
  if (supplied != null && typeof supplied !== 'string') {
    return NextResponse.json({ error: 'ערך לא תקין בשדה password' }, { status: 400 });
  }

  const newPassword: string = (supplied as string | undefined)?.trim() || generatePassword();

  if (newPassword.length < 8) {
    return NextResponse.json({ error: 'הסיסמה חייבת להכיל לפחות 8 תווים' }, { status: 400 });
  }

  const supabase = createServiceClient();

  // וידוא שהמשתמש קיים בפרופילים
  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', id)
    .single();

  if (!profile) {
    return NextResponse.json({ error: 'משתמש לא נמצא' }, { status: 404 });
  }

  // עדכון סיסמה ישירות ב-Supabase Auth — ללא שמירה בטבלה
  const { error: authError } = await supabase.auth.admin.updateUserById(id, {
    password: newPassword,
  });

  if (authError) {
    const known = authAdminErrorMessage(authError);
    if (known) return NextResponse.json({ error: known }, { status: 400 });
    return serverErrorResponse(authError, '/api/admin/users/[id]/reset-password');
  }

  // הסיסמה מוחזרת פעם אחת בלבד — לא נשמרת בשום מקום
  return NextResponse.json({ password: newPassword });
}

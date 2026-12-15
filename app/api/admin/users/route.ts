import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/api';
import { createServiceClient } from '@/lib/supabase/server';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { authAdminErrorMessage } from '@/lib/http/user-messages';

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('profiles')
    .select('id, full_name, username, email, report_email, role, job_title, is_active, created_at')
    .order('created_at', { ascending: true });

  if (dbError) return serverErrorResponse(dbError, '/api/admin/users');
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const jsonIn = await readJsonObject(request, ['company_id', 'email', 'full_name', 'job_title', 'username']);
    if (!jsonIn.ok) return jsonIn.error;
    const body = jsonIn.body;
    const { full_name, username, email, password, role, job_title, company_id } = body;

    if (!full_name?.trim() || !username?.trim() || !password || !role) {
      return NextResponse.json({ error: 'שדות חובה חסרים: שם מלא, שם משתמש, סיסמה, הרשאה' }, { status: 400 });
    }

    if (!['admin', 'user'].includes(role)) {
      return NextResponse.json({ error: 'ההרשאה שנבחרה לא תקינה — בחר מנהל או משתמש.' }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json({ error: 'הסיסמה חייבת להכיל לפחות 8 תווים' }, { status: 400 });
    }

    if (!company_id?.trim()) {
      return NextResponse.json({ error: 'יש לבחור חברה' }, { status: 400 });
    }

    const normalizedUsername = username.toLowerCase().trim();
    const userEmail = email?.trim() || `${normalizedUsername}@safedoc.local`;

    const supabase = createServiceClient();

    // Validate company_id server-side — never trust it from the client directly
    const { data: company } = await supabase
      .from('companies')
      .select('id')
      .eq('id', company_id)
      .eq('is_active', true)
      .maybeSingle();

    if (!company) {
      return NextResponse.json({ error: 'חברה לא נמצאה' }, { status: 400 });
    }

    // יצירת auth user — email_confirm=true מדלג על אישור מייל
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: userEmail,
      password,
      email_confirm: true,
    });

    if (authError) {
      // Known Supabase Auth errors → Hebrew; anything else is logged and answered in Hebrew
      const known = authAdminErrorMessage(authError);
      if (known) return NextResponse.json({ error: known }, { status: known === 'כתובת המייל כבר בשימוש' ? 409 : 400 });
      return serverErrorResponse(authError, '/api/admin/users', { status: 400, message: 'יצירת המשתמש נכשלה. בדוק את הפרטים ונסה שוב.' });
    }

    // יצירת profile — אם נכשל, מחק את ה-auth user
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: authData.user.id,
        full_name: full_name.trim(),
        username: normalizedUsername,
        email: userEmail,
        role,
        job_title: job_title?.trim() || null,
        is_active: true,
      })
      .select()
      .single();

    if (profileError) {
      await supabase.auth.admin.deleteUser(authData.user.id);
      if (profileError.message.includes('unique') || profileError.message.includes('duplicate')) {
        return NextResponse.json({ error: 'שם המשתמש כבר קיים במערכת' }, { status: 409 });
      }
      return serverErrorResponse(profileError, '/api/admin/users');
    }

    // Create company membership — map platform role to company role
    const companyRole = role === 'admin' ? 'admin' : 'member';
    const { error: memberError } = await supabase
      .from('company_members')
      .insert({
        company_id: company.id,
        user_id: authData.user.id,
        role: companyRole,
        is_active: true,
      });

    if (memberError) {
      // Compensating cleanup: remove profile + auth user so the operation is atomic
      await supabase.from('profiles').delete().eq('id', authData.user.id);
      await supabase.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json({ error: 'שגיאה ביצירת חברות בחברה' }, { status: 500 });
    }

    return NextResponse.json(profile, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'אירעה תקלה בשרת והפעולה לא בוצעה. נסה שוב בעוד רגע.' }, { status: 500 });
  }
}

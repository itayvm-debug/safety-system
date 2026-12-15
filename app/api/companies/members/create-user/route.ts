import { NextRequest, NextResponse } from 'next/server';
import { getCurrentCompanyContext } from '@/lib/auth/company-context';
import { createServiceClient } from '@/lib/supabase/server';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { authAdminErrorMessage } from '@/lib/http/user-messages';

export async function POST(request: NextRequest) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;

  if (context.platformRole !== 'admin') {
    return NextResponse.json({ error: 'פעולה זו מחייבת הרשאת מנהל פלטפורמה' }, { status: 403 });
  }

  try {
    const jsonIn = await readJsonObject(request, ['email', 'full_name', 'job_title', 'username']);
    if (!jsonIn.ok) return jsonIn.error;
    const body = jsonIn.body;
    const { full_name, username, email, password, job_title, companyRole } = body;

    if (!full_name?.trim() || !username?.trim() || !password) {
      return NextResponse.json({ error: 'שדות חובה חסרים: שם מלא, שם משתמש, סיסמה' }, { status: 400 });
    }

    if (!['owner', 'admin', 'member'].includes(companyRole ?? 'member')) {
      return NextResponse.json({ error: 'יש לבחור הרשאה: בעלים, מנהל או משתמש' }, { status: 400 });
    }

    // Only an owner can create another owner
    if (companyRole === 'owner' && context.companyRole !== 'owner') {
      return NextResponse.json({ error: 'רק בעלים יכול ליצור בעלים אחר' }, { status: 403 });
    }

    if (password.length < 8) {
      return NextResponse.json({ error: 'הסיסמה חייבת להכיל לפחות 8 תווים' }, { status: 400 });
    }

    const normalizedUsername = username.toLowerCase().trim();
    const userEmail = email?.trim() || `${normalizedUsername}@safedoc.local`;
    const resolvedCompanyRole = companyRole ?? 'member';

    const supabase = createServiceClient();

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: userEmail,
      password,
      email_confirm: true,
    });

    if (authError) {
      // Known Supabase Auth errors → Hebrew; anything else is logged and answered in Hebrew
      const known = authAdminErrorMessage(authError);
      if (known) return NextResponse.json({ error: known }, { status: known === 'כתובת המייל כבר בשימוש' ? 409 : 400 });
      return serverErrorResponse(authError, '/api/companies/members/create-user', { status: 400, message: 'יצירת המשתמש נכשלה. בדוק את הפרטים ונסה שוב.' });
    }

    // profiles.role is always 'user' — only platform admins can set 'admin'
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .insert({
        id: authData.user.id,
        full_name: full_name.trim(),
        username: normalizedUsername,
        email: userEmail,
        role: 'user',
        job_title: job_title?.trim() || null,
        is_active: true,
      })
      .select('id, full_name, username, email, role')
      .single();

    if (profileError) {
      await supabase.auth.admin.deleteUser(authData.user.id);
      if (profileError.message.includes('unique') || profileError.message.includes('duplicate')) {
        return NextResponse.json({ error: 'שם המשתמש כבר קיים במערכת' }, { status: 409 });
      }
      return serverErrorResponse(profileError, '/api/companies/members/create-user');
    }

    // company_id comes from trusted auth context — never from request body
    const { data: membership, error: memberError } = await supabase
      .from('company_members')
      .insert({
        company_id: context.companyId,
        user_id: authData.user.id,
        role: resolvedCompanyRole,
        is_active: true,
      })
      .select('id, company_id, user_id, role, is_active, joined_at')
      .single();

    if (memberError) {
      await supabase.from('profiles').delete().eq('id', authData.user.id);
      await supabase.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json({ error: 'שגיאה ביצירת חברות בחברה' }, { status: 500 });
    }

    return NextResponse.json({ ...membership, profile }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'אירעה תקלה בשרת והפעולה לא בוצעה. נסה שוב בעוד רגע.' }, { status: 500 });
  }
}

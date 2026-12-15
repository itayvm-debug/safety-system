import { NextRequest, NextResponse } from 'next/server';
import { requireCompanyAdminRole, getCurrentCompanyContext } from '@/lib/auth/company-context';
import { createServiceClient } from '@/lib/supabase/server';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';

export async function GET() {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;

  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('company_members')
    .select('id, company_id, user_id, role, is_active, joined_at, profile:user_id(full_name, email, username, role)')
    .eq('company_id', context.companyId)
    .order('joined_at', { ascending: true });

  if (dbError) return serverErrorResponse(dbError, '/api/companies/members');
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;

  if (context.platformRole !== 'admin') {
    return NextResponse.json({ error: 'פעולה זו מחייבת הרשאת מנהל פלטפורמה' }, { status: 403 });
  }

  try {
    const jsonIn = await readJsonObject(request, ['email']);
    if (!jsonIn.ok) return jsonIn.error;
    const body = jsonIn.body;
    const { email, role } = body;

    if (!email?.trim()) {
      return NextResponse.json({ error: 'יש להזין כתובת מייל' }, { status: 400 });
    }

    if (!['admin', 'member'].includes(role)) {
      return NextResponse.json({ error: 'יש לבחור הרשאה: מנהל או משתמש' }, { status: 400 });
    }

    const supabase = createServiceClient();

    // Find user by email
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email.trim().toLowerCase())
      .eq('is_active', true)
      .maybeSingle();

    if (!profile) {
      return NextResponse.json({ error: 'משתמש עם מייל זה לא נמצא' }, { status: 404 });
    }

    // Prevent adding self (company admin adding themselves redundantly)
    if (profile.id === context.userId) {
      return NextResponse.json({ error: 'לא ניתן להוסיף את עצמך' }, { status: 409 });
    }

    // Check for existing membership
    const { data: existing } = await supabase
      .from('company_members')
      .select('id, is_active')
      .eq('company_id', context.companyId)
      .eq('user_id', profile.id)
      .maybeSingle();

    if (existing?.is_active) {
      return NextResponse.json({ error: 'המשתמש כבר חבר פעיל בחברה' }, { status: 409 });
    }

    let memberData;

    if (existing) {
      const { data, error: updateError } = await supabase
        .from('company_members')
        .update({ role, is_active: true })
        .eq('id', existing.id)
        .select()
        .single();
      if (updateError) return serverErrorResponse(updateError, '/api/companies/members');
      memberData = data;
    } else {
      const { data, error: insertError } = await supabase
        .from('company_members')
        .insert({ company_id: context.companyId, user_id: profile.id, role, is_active: true })
        .select()
        .single();
      if (insertError) return serverErrorResponse(insertError, '/api/companies/members');
      memberData = data;
    }

    return NextResponse.json(memberData, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'אירעה תקלה בשרת והפעולה לא בוצעה. נסה שוב בעוד רגע.' }, { status: 500 });
  }
}

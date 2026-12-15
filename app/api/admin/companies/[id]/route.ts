import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/api';
import { createServiceClient } from '@/lib/supabase/server';
import { optionalPhone } from '@/lib/validation/fields';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const supabase = createServiceClient();

  const [companyRes, memberCountRes] = await Promise.all([
    supabase
      .from('companies')
      .select('id, name, name_en, slug, registration, address, phone, contact_email, safety_email, settings, is_active, created_at, updated_at')
      .eq('id', id)
      .single(),
    supabase
      .from('company_members')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', id)
      .eq('is_active', true),
  ]);

  if (companyRes.error || !companyRes.data) {
    return NextResponse.json({ error: 'חברה לא נמצאה' }, { status: 404 });
  }

  return NextResponse.json({
    ...companyRes.data,
    memberCount: memberCountRes.count ?? 0,
  });
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;

  try {
    const jsonIn = await readJsonObject(request);
    if (!jsonIn.ok) return jsonIn.error;
    const body = jsonIn.body;
    const allowed = ['name', 'name_en', 'slug', 'registration', 'address', 'phone', 'contact_email', 'safety_email', 'is_active', 'logo_url'];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) updates[key] = body[key];
    }

    // settings is JSONB — deep-merge to preserve existing keys rather than replace
    const incomingSettings = (
      'settings' in body && body.settings !== null && typeof body.settings === 'object'
    ) ? (body.settings as Record<string, unknown>) : null;

    if (Object.keys(updates).length === 0 && !incomingSettings) {
      return NextResponse.json({ error: 'לא שונה אף פרט — אין מה לשמור.' }, { status: 400 });
    }

    if ('slug' in updates) {
      const slug = String(updates.slug).trim().toLowerCase().replace(/\s+/g, '-');
      if (!/^[a-z0-9-]+$/.test(slug)) {
        return NextResponse.json({ error: 'המזהה הקצר של החברה יכול להכיל רק אותיות קטנות באנגלית, ספרות ומקפים' }, { status: 400 });
      }
      updates.slug = slug;
    }

    if ('name' in updates && !String(updates.name ?? '').trim()) {
      return NextResponse.json({ error: 'שם החברה לא יכול להיות ריק' }, { status: 400 });
    }

    const supabase = createServiceClient();

    if ('phone' in updates) {
      // An unchanged legacy value passes (code review 2026-11-19)
      const { data: cur } = await supabase.from('companies').select('phone').eq('id', id).maybeSingle();
      const phone = optionalPhone(updates.phone, (cur as { phone: string | null } | null)?.phone ?? null);
      if (!phone.ok) return NextResponse.json({ error: phone.error }, { status: 400 });
      updates.phone = phone.value;
    }

    if (incomingSettings) {
      const { data: current } = await supabase
        .from('companies')
        .select('settings')
        .eq('id', id)
        .single();
      const cur = ((current?.settings ?? {}) as Record<string, unknown>);
      const merged: Record<string, unknown> = { ...cur, ...incomingSettings };
      // features is the only nested sub-object; merge one level deep
      if ('features' in incomingSettings && cur.features && typeof cur.features === 'object') {
        merged.features = { ...(cur.features as Record<string, unknown>), ...(incomingSettings.features as Record<string, unknown>) };
      }
      updates.settings = merged;
    }

    const { data: company, error: patchError } = await supabase
      .from('companies')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (patchError) {
      if (patchError.message.includes('unique') || patchError.message.includes('duplicate')) {
        return NextResponse.json({ error: 'המזהה הקצר הזה כבר בשימוש אצל חברה אחרת — בחר מזהה אחר' }, { status: 409 });
      }
      if (patchError.code === 'PGRST116') {
        return NextResponse.json({ error: 'חברה לא נמצאה' }, { status: 404 });
      }
      return serverErrorResponse(patchError, '/api/admin/companies/[id]');
    }

    return NextResponse.json(company);
  } catch {
    return NextResponse.json({ error: 'אירעה תקלה בשרת והפעולה לא בוצעה. נסה שוב בעוד רגע.' }, { status: 500 });
  }
}

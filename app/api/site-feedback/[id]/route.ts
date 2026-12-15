import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth/api';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error: authError } = await requireAdmin();
  if (authError) return authError;

  const { id } = await params;
  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const allowed = ['is_handled', 'is_starred', 'handled_at'] as const;
  const updates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (key in body) updates[key] = body[key] ?? null;
  }

  // כשמסמנים כטופל — מעדכנים גם את הזמן
  if ('is_handled' in body) {
    updates.handled_at = body.is_handled ? new Date().toISOString() : null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'לא שונה אף פרט — אין מה לשמור.' }, { status: 400 });
  }

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('site_feedback')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return serverErrorResponse(error, '/api/site-feedback/[id]');
  return NextResponse.json(data);
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error: authError } = await requireAdmin();
  if (authError) return authError;

  const { id } = await params;
  const supabase = createServiceClient();
  const { error } = await supabase.from('site_feedback').delete().eq('id', id);
  if (error) return serverErrorResponse(error, '/api/site-feedback/[id]');
  return NextResponse.json({ success: true });
}

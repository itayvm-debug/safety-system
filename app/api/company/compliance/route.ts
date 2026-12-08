import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { optionalText } from '@/lib/validation/fields';
import { loadCompanyCompliance } from '@/lib/compliance/annotate';
import { auditLog } from '@/lib/audit/log';

/** The company's compliance settings: temporary exemption from the 3א foreign-worker training. */
export async function GET() {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  return NextResponse.json(await loadCompanyCompliance(createServiceClient(), context.companyId));
}

/**
 * Turn the exemption on (with a reason — shown on every foreign worker's card) or off.
 * Logged to the audit trail: an exemption hides defects from "דורש טיפול".
 */
export async function PATCH(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const jsonIn = await readJsonObject(request, ['foreign_training_exempt_reason']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  if (typeof body.foreign_training_exempt !== 'boolean') {
    return NextResponse.json({ error: 'ערך לא תקין בשדה הפטור' }, { status: 400 });
  }
  const reason = optionalText(body.foreign_training_exempt_reason, 'סיבת הפטור', 500);
  if (!reason.ok) return NextResponse.json({ error: reason.error }, { status: 400 });
  const exempt = body.foreign_training_exempt;
  if (exempt && (!reason.value || reason.value.length < 5)) {
    return NextResponse.json({ error: 'יש לכתוב את סיבת הפטור (למשל: אין מוסד הדרכה מוכר באזור)' }, { status: 400 });
  }

  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('companies')
    .update({ foreign_training_exempt: exempt, foreign_training_exempt_reason: exempt ? reason.value : null })
    .eq('id', context.companyId)
    .select('foreign_training_exempt, foreign_training_exempt_reason')
    .maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/company/compliance');
  if (!data) return NextResponse.json({ error: 'החברה לא נמצאה' }, { status: 404 });

  await auditLog({
    user_id: context.userId,
    user_email: null,
    action: 'company.compliance_update',
    entity_type: 'company',
    entity_id: context.companyId,
    metadata: { foreign_training_exempt: exempt },
  });
  return NextResponse.json(data);
}

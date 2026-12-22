/**
 * POST /api/equipment-move — moves a record between heavy equipment and vehicles (owner request 2026-12-22).
 * All writes happen in one DB transaction (public.move_equipment). The source is archived, not deleted.
 * When the other list already has an active record with the same number, answers 409 + `existing`,
 * and the client may repeat the request with `merge_into`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { optionalText } from '@/lib/validation/fields';
import { validateEquipmentKindWrite } from '@/lib/compliance/equipment-kinds';
import { sameEquipmentNumber } from '@/lib/equipment/number';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body as Record<string, unknown>;

  const { source_id: sourceId, direction, merge_into: mergeInto } = body;
  if (direction !== 'to_vehicle' && direction !== 'to_heavy') return bad('לא ברור לאן להעביר — רענן את הדף ונסה שוב.');
  if (typeof sourceId !== 'string' || !UUID.test(sourceId)) return bad('הכלי לא נמצא', 404);
  if (mergeInto != null && (typeof mergeInto !== 'string' || !UUID.test(mergeInto))) return bad('הכרטיס למיזוג לא נמצא', 404);
  const toVehicle = direction === 'to_vehicle';

  const name = optionalText(body.name, toVehicle ? 'סוג רכב' : 'תיאור הכלי', 200);
  const number = optionalText(body.number, toVehicle ? 'מספר רכב' : 'מספר רישוי', 50);
  if (!name.ok) return bad(name.error);
  if (!number.ok) return bad(number.error);
  const kind = validateEquipmentKindWrite(body);
  if (!kind.ok) return bad(kind.error);
  if (!mergeInto) {
    if (!name.value) return bad(toVehicle ? 'סוג רכב נדרש' : 'תיאור הכלי נדרש');
    if (!number.value && toVehicle) return bad('מספר רכב נדרש');
  }

  const supabase = createServiceClient();

  if (!mergeInto && number.value) {
    const table = toVehicle ? 'vehicles' : 'heavy_equipment';
    const { data: rows, error: listError } = await supabase
      .from(table)
      .select(toVehicle ? 'id, vehicle_number, vehicle_type, is_archived, moved_to_id' : 'id, license_number, description, is_archived, moved_to_id')
      .eq('company_id', companyId);
    if (listError) return serverErrorResponse(listError, '/api/equipment-move');
    type Row = { id: string; vehicle_number?: string; vehicle_type?: string; license_number?: string | null; description?: string; is_archived: boolean; moved_to_id: string | null };
    const same = ((rows ?? []) as unknown as Row[]).filter((r) =>
      r.moved_to_id !== sourceId && sameEquipmentNumber(r.vehicle_number ?? r.license_number, number.value));
    const hit = same.find((r) => !r.is_archived) ?? same[0];
    if (hit) {
      const label = toVehicle ? 'רכב' : 'כלי צמ"ה';
      if (hit.is_archived) return bad(`כבר יש ${label} עם המספר הזה בארכיון. שחזר אותו משם, ואז אפשר יהיה למזג.`, 409);
      return NextResponse.json({
        error: `כבר קיים ${label} עם המספר הזה.`,
        existing: { id: hit.id, name: hit.description ?? hit.vehicle_type ?? '', number: hit.vehicle_number ?? hit.license_number ?? '' },
      }, { status: 409 });
    }
  }

  const { data, error: dbError } = await supabase.rpc('move_equipment', {
    p_company_id: companyId, p_source_id: sourceId, p_direction: direction,
    p_name: name.value, p_number: number.value, p_kind: kind.kind ?? null,
    p_merge_into: mergeInto ?? null, p_by: context.username ?? null,
  });
  if (dbError) {
    if (dbError.code === 'P0002') return bad('הכלי לא נמצא — אולי כבר הועבר. רענן את הדף.', 404);
    if (dbError.code === '23505') return bad('המספר הזה כבר רשום אצל כלי אחר — בדוק את המספר.', 409);
    return serverErrorResponse(dbError, '/api/equipment-move');
  }
  return NextResponse.json({ id: data, url: `${toVehicle ? '/vehicles' : '/heavy-equipment'}/${data}` });
}

import { isDrivingLicense, licenseTypeLabel } from '@/lib/workers/driving-license';
import {
  WorkerWithDocuments,
  Vehicle,
  HeavyEquipment,
  LiftingEquipment,
  Site,
  DocumentType,
  Document,
  REQUIRED_DOCUMENT_TYPES_FOR_FOREIGN,
  REQUIRED_DOCUMENT_TYPES_FOR_ISRAELI,
  documentTypeLabel,
} from '@/types';
import {
  getDocumentStatus,
  getWorkerRequiredDocStatus,
  getBriefingStatus,
  getLatestCompletedSafetyBriefing,
  briefingLacksInstructor,
  BRIEFING_NO_INSTRUCTOR_PROBLEM,
  getHeightCombinedStatus,
  getActiveManagerVehicles,
  getForemanRegistryStatus,
  getEquipmentInspectionStatus,
  getPolicePermitStatus,
  getHeavyMandatoryInsuranceStatus,
  STATUS_SEVERITY,
} from '@/lib/documents/status';
import { getForeignTrainingState, foreignTrainingProblem } from '@/lib/compliance/foreign-training';
import { getOccupationalHealthState, occupationalHealthProblem } from '@/lib/compliance/occupational-health';
import { SHABAK_PERMIT, getShabakPermitStatus, shabakPermitProblem } from '@/lib/compliance/shabak-permit';
import { getInfoSummaryState, infoSummaryProblem } from '@/lib/compliance/info-summary';
import { FOREMAN_REGISTRY_TYPE } from '@/lib/compliance/foreman';
import { inspectionClass, inspectionRequired } from '@/lib/compliance/inspection-classes';
import { siteCheckLabel, siteCheckStates } from '@/lib/compliance/site-checks';
import { formatDateIL } from '@/lib/utils/date';
import { intervalLabel } from '@/lib/compliance/interval-label';
import { POLICE_PERMIT_LABEL } from '@/lib/compliance/police-permit';

export type IssueStatus = 'expired' | 'expiring_soon' | 'missing';

export interface Issue {
  id: string;
  entityType: 'worker' | 'vehicle' | 'heavy_equipment' | 'lifting_equipment' | 'subcontractor' | 'site';
  entityId: string;
  entityName: string;
  isManager: boolean;
  status: IssueStatus;
  problem: string;
  subcontractorId?: string | null;
  subcontractorName?: string | null;
  managerId?: string | null;
  managerName?: string | null;
  href: string;
}

function toIssue(status: string): IssueStatus | null {
  if (status === 'expired' || status === 'expiring_soon' || status === 'missing') return status as IssueStatus;
  return null;
}

export function buildWorkerIssues(worker: WorkerWithDocuments): Issue[] {
  const issues: Issue[] = [];
  const base = {
    entityType: 'worker' as const,
    entityId: worker.id,
    entityName: worker.full_name,
    // מנהל עבודה פנימי בלבד — לא עובד של קבלן משנה שסומן בטעות
    isManager: worker.is_responsible_site_manager && !worker.subcontractor_id,
    subcontractorId: worker.subcontractor_id,
    subcontractorName: worker.subcontractor?.name ?? null,
    managerId: null as string | null,
    managerName: null as string | null,
    href: `/workers/${worker.id}`,
  };

  const requiredTypes = worker.is_foreign_worker
    ? REQUIRED_DOCUMENT_TYPES_FOR_FOREIGN
    : REQUIRED_DOCUMENT_TYPES_FOR_ISRAELI;

  const docMap = new Map<DocumentType, Document>(
    worker.documents
      .filter((d) => d.doc_type !== 'optional_license')
      .map((d) => [d.doc_type as DocumentType, d])
  );

  for (const docType of requiredTypes) {
    if (docType === 'height_permit') continue;
    // אותה פונקציה בדיוק כמו getWorkerStatus — כולל נעילת אשרה לעובד זר
    const s = toIssue(getWorkerRequiredDocStatus(worker.is_foreign_worker, docType, docMap.get(docType)));
    if (s) issues.push({ ...base, id: `worker-${worker.id}-${docType}`, status: s, problem: documentTypeLabel(docType, worker.is_foreign_worker) });
  }

  // אישור שב"כ — אותה פונקציה כמו getWorkerStatus
  const shabakDoc = docMap.get(SHABAK_PERMIT);
  const shs = toIssue(getShabakPermitStatus(shabakDoc));
  if (shs) issues.push({ ...base, id: `worker-${worker.id}-${SHABAK_PERMIT}`, status: shs, problem: shabakPermitProblem(shabakDoc) });

  // אישור עבודה בגובה — משתמש בפונקציה המשותפת מ-status.ts (אותה לוגיקה כמו getWorkerStatus)
  const heightPermitDoc = docMap.get('height_permit');
  const hs = toIssue(getHeightCombinedStatus(heightPermitDoc, worker.height_restrictions ?? []));
  if (hs) issues.push({ ...base, id: `worker-${worker.id}-height`, status: hs, problem: 'אישור עבודה בגובה' });

  // תדריך בטיחות
  const latestBriefing = getLatestCompletedSafetyBriefing(worker.safety_briefings);
  const bs = toIssue(getBriefingStatus(latestBriefing));
  if (bs) issues.push({ ...base, id: `worker-${worker.id}-briefing`, status: bs, problem: 'תדריך בטיחות' });
  if (briefingLacksInstructor(latestBriefing)) {
    issues.push({ ...base, id: `worker-${worker.id}-briefing-instructor`, status: 'expiring_soon', problem: BRIEFING_NO_INSTRUCTOR_PROBLEM });
  }

  // תמצית מידע לעובד — אותה פונקציה כמו getWorkerStatus
  const summary = getInfoSummaryState(worker);
  const sums = toIssue(summary.status);
  if (sums) issues.push({ ...base, id: `worker-${worker.id}-info-summary`, status: sums, problem: infoSummaryProblem(summary, worker.profession) });

  // מינוי מפעיל מכונת הרמה
  if (worker.is_crane_operator && (worker.lifting_machine_appointments ?? []).length === 0) {
    issues.push({ ...base, id: `worker-${worker.id}-crane`, status: 'missing', problem: 'מינוי מפעיל מכונת הרמה' });
  }

  // הדרכה נוספת לעובד זר (תקנה 3א) — אותה פונקציה כמו getWorkerStatus
  const ft = getForeignTrainingState(worker);
  const fts = toIssue(ft.status);
  if (fts) issues.push({ ...base, id: `worker-${worker.id}-foreign-training`, status: fts, problem: foreignTrainingProblem(ft, formatDateIL) });

  // בדיקת רופא תעסוקתי — אותה פונקציה כמו getWorkerStatus
  const oh = getOccupationalHealthState(worker);
  const ohs = toIssue(oh.status);
  if (ohs) issues.push({ ...base, id: `worker-${worker.id}-occupational-health`, status: ohs, problem: occupationalHealthProblem(oh, formatDateIL) });

  // רישיונות מקצועיים
  for (const lic of worker.professional_licenses ?? []) {
    const ls = toIssue(getDocumentStatus(lic.file_url, lic.expiry_date, true, !!lic.expiry_date));
    if (ls) issues.push({ ...base, id: `worker-${worker.id}-proflicense-${lic.id}`, status: ls, problem: `רישיון מקצועי: ${licenseTypeLabel(lic.license_type)}` });
  }

  // מנהל עבודה: רישיונות ורכב (כולל קבלני משנה — הבדיקה היא על is_responsible_site_manager)
  if (worker.is_responsible_site_manager) {
    const regs = toIssue(getForemanRegistryStatus(worker));
    if (regs) issues.push({ ...base, id: `worker-${worker.id}-foreman-registry`, status: regs, problem: FOREMAN_REGISTRY_TYPE });
    for (const lic of worker.manager_licenses ?? []) {
      if (isDrivingLicense(lic.license_type)) continue; // נספר רק מ-professional_licenses
      if (lic.license_type === FOREMAN_REGISTRY_TYPE) continue;
      const ls = toIssue(getDocumentStatus(lic.file_url, lic.expiry_date, true, !!lic.expiry_date));
      if (ls) issues.push({ ...base, id: `worker-${worker.id}-manlicense-${lic.id}`, status: ls, problem: lic.license_type });
    }
    // כל הרכבים הפעילים שאינם בארכיון (P1·5) — אותו כלל כמו getWorkerStatus
    for (const vehicle of getActiveManagerVehicles(worker)) {
      const vLic = (vehicle.vehicle_licenses ?? [])[0] ?? null;
      const vls = toIssue(getDocumentStatus(vLic?.file_url ?? null, vLic?.expiry_date ?? null, true, true));
      if (vls) issues.push({ ...base, id: `worker-${worker.id}-vehlicense-${vehicle.id}`, status: vls, problem: `רישיון רכב (${vehicle.vehicle_number})` });

      const mIns = (vehicle.vehicle_insurances ?? []).find((i) => i.insurance_type === 'ביטוח חובה');
      const ins = toIssue(getDocumentStatus(mIns?.file_url ?? null, mIns?.expiry_date ?? null, true, true));
      if (ins) issues.push({ ...base, id: `worker-${worker.id}-vehins-${vehicle.id}`, status: ins, problem: `ביטוח חובה רכב (${vehicle.vehicle_number})` });
    }
  }

  return issues;
}

export function buildVehicleIssues(vehicle: Vehicle): Issue[] {
  const issues: Issue[] = [];
  const base = {
    entityType: 'vehicle' as const,
    entityId: vehicle.id,
    entityName: `${vehicle.vehicle_type} ${vehicle.vehicle_number}`,
    isManager: false,
    managerId: vehicle.assigned_manager_id,
    managerName: vehicle.assigned_manager?.full_name ?? null,
    // subcontractorId/Name מועשר בbuildAllIssues דרך המנהל
    subcontractorId: null as string | null,
    subcontractorName: null as string | null,
    href: `/vehicles/${vehicle.id}`,
  };

  const lic = (vehicle.vehicle_licenses ?? [])[0] ?? null;
  const ls = toIssue(getDocumentStatus(lic?.file_url ?? null, lic?.expiry_date ?? null, true, true));
  if (ls) issues.push({ ...base, id: `vehicle-${vehicle.id}-license`, status: ls, problem: 'רישיון רכב' });

  const mIns = (vehicle.vehicle_insurances ?? []).find((i) => i.insurance_type === 'ביטוח חובה');
  const ins = toIssue(getDocumentStatus(mIns?.file_url ?? null, mIns?.expiry_date ?? null, true, true));
  if (ins) issues.push({ ...base, id: `vehicle-${vehicle.id}-ins`, status: ins, problem: 'ביטוח חובה' });

  return issues;
}

export function buildHeavyEquipmentIssues(eq: HeavyEquipment): Issue[] {
  const issues: Issue[] = [];
  const base = {
    entityType: 'heavy_equipment' as const,
    entityId: eq.id,
    entityName: eq.description,
    isManager: false,
    subcontractorId: eq.subcontractor_id,
    subcontractorName: eq.subcontractor?.name ?? null,
    href: `/heavy-equipment/${eq.id}`,
  };

  const ls = toIssue(getDocumentStatus(eq.license_file_url, eq.license_expiry, true, true));
  if (ls) issues.push({ ...base, id: `heavy-${eq.id}-license`, status: ls, problem: 'רישיון' });

  const ins = toIssue(getHeavyMandatoryInsuranceStatus(eq));
  if (ins) issues.push({ ...base, id: `heavy-${eq.id}-ins`, status: ins, problem: 'ביטוח חובה' });

  if (inspectionRequired(eq.inspection_class)) {
    const is = toIssue(getEquipmentInspectionStatus(eq));
    if (is) issues.push({ ...base, id: `heavy-${eq.id}-inspection`, status: is, problem: inspectionProblem(eq.inspection_class) });
  }

  const ps = toIssue(getPolicePermitStatus(eq));
  if (ps) issues.push({ ...base, id: `heavy-${eq.id}-police-permit`, status: ps, problem: POLICE_PERMIT_LABEL });

  return issues;
}

function inspectionProblem(code: string | null | undefined): string {
  const cls = inspectionClass(code);
  return cls?.months ? `בדיקה תקופתית — בודק מוסמך (${intervalLabel(cls.months)})` : 'בדיקה תקופתית';
}

export function buildLiftingEquipmentIssues(eq: LiftingEquipment): Issue[] {
  const issues: Issue[] = [];
  const base = {
    entityType: 'lifting_equipment' as const,
    entityId: eq.id,
    entityName: eq.description,
    isManager: false,
    subcontractorId: eq.subcontractor_id,
    subcontractorName: eq.subcontractor?.name ?? null,
    href: `/lifting-equipment/${eq.id}`,
  };

  const is = toIssue(getEquipmentInspectionStatus(eq));
  if (is) issues.push({ ...base, id: `lifting-${eq.id}-inspection`, status: is, problem: inspectionProblem(eq.inspection_class) });

  return issues;
}

/** חובות אתר (lib/compliance/site-checks.ts). אתר לא פעיל לא נספר. */
export function buildSiteIssues(site: Site): Issue[] {
  if (site.is_active === false) return [];
  const base = {
    entityType: 'site' as const,
    entityId: site.id,
    entityName: site.name,
    isManager: false,
    subcontractorId: null,
    subcontractorName: null,
    managerId: site.manager_id,
    managerName: site.manager?.full_name ?? null,
    href: `/sites/${site.id}`,
  };
  const issues: Issue[] = [];
  for (const state of siteCheckStates(site, getDocumentStatus)) {
    const s = toIssue(state.status);
    const id = `site-${site.id}-${state.type.code}${state.item ? `-${state.item.id}` : ''}`;
    if (s) issues.push({ ...base, id, status: s, problem: siteCheckLabel(state) });
  }
  return issues;
}

export function buildAllIssues(
  workers: WorkerWithDocuments[],
  vehicles: Vehicle[],
  heavyEquipment: HeavyEquipment[],
  liftingEquipment: LiftingEquipment[],
  sites: Site[],
): Issue[] {
  // מיפוי מנהל → קבלן משנה: מאפשר פילטור רכבים דרך המנהל המשויך
  const managerSubMap = new Map<string, { id: string; name: string }>();
  for (const w of workers) {
    if (w.subcontractor_id && w.subcontractor?.name) {
      managerSubMap.set(w.id, { id: w.subcontractor_id, name: w.subcontractor.name });
    }
  }

  const vehicleIssues = vehicles.flatMap((v) => {
    const base = buildVehicleIssues(v);
    if (!v.assigned_manager_id || base.length === 0) return base;
    const managerSub = managerSubMap.get(v.assigned_manager_id);
    if (!managerSub) return base;
    // העשרה: שיוך לקבלן דרך המנהל — מאפשר פילטור עקיף
    return base.map((i) => ({ ...i, subcontractorId: managerSub.id, subcontractorName: managerSub.name }));
  });

  return [
    ...workers.flatMap(buildWorkerIssues),
    ...vehicleIssues,
    ...heavyEquipment.flatMap(buildHeavyEquipmentIssues),
    ...liftingEquipment.flatMap(buildLiftingEquipmentIssues),
    ...sites.flatMap(buildSiteIssues),
  ];
}

export type EntityCounts = { urgent: number; expiring: number };

export function countByEntity(issues: Issue[], entityType: Issue['entityType'], managerOnly = false): EntityCounts {
  const worstByEntity = new Map<string, IssueStatus>();
  for (const issue of issues) {
    if (issue.entityType !== entityType) continue;
    if (managerOnly && !issue.isManager) continue;
    const cur = worstByEntity.get(issue.entityId);
    if (!cur || STATUS_SEVERITY[issue.status] > STATUS_SEVERITY[cur]) {
      worstByEntity.set(issue.entityId, issue.status);
    }
  }
  let urgent = 0, expiring = 0;
  for (const s of worstByEntity.values()) {
    if (s === 'expired' || s === 'missing') urgent++;
    else if (s === 'expiring_soon') expiring++;
  }
  return { urgent, expiring };
}

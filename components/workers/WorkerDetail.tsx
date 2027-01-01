'use client';

import { useState, useRef, useEffect, useCallback, ReactNode } from 'react';
import { getPhotoUrl } from '@/lib/storage/photo-url-client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  WorkerWithDocuments,
  Document,
  DocumentType,
  HeightRestriction,
  SafetyBriefing,
  ProfessionalLicense,
  ManagerLicense,
  Vehicle,
  Subcontractor,
  ALL_DOCUMENT_TYPES,
  documentTypeLabel,
} from '@/types';
import { getWorkerIdentifierLabel, getWorkerIdentifierValue } from '@/lib/workers/identifier';
import { getDocumentStatus, getWorkerStatus, isWorkVisaLocked } from '@/lib/documents/status';
import { SHABAK_PERMIT, getShabakPermitStatus } from '@/lib/compliance/shabak-permit';
import { buildWorkerIssues, Issue } from '@/lib/documents/issues';
import StatusBadge from '@/components/StatusBadge';
import InfoSummaryCard from '@/components/workers/InfoSummaryCard';
import SafetyBriefingCard from '@/components/workers/SafetyBriefingCard';
import HeightBanCard from '@/components/workers/HeightBanCard';
import LiftingMachineAppointmentCard from '@/components/workers/LiftingMachineAppointmentCard';
import ProfessionalLicensesCard from '@/components/workers/ProfessionalLicensesCard';
import ManagerDocumentsCard from '@/components/workers/ManagerDocumentsCard';
import WorkerVehicleCard from '@/components/workers/WorkerVehicleCard';
import ToggleSwitch from '@/components/ToggleSwitch';
import EntityNotesButton from '@/components/EntityNotesButton';
import FileUploadZone from '@/components/FileUploadZone';
import { format, parseISO } from 'date-fns';
import { he } from 'date-fns/locale';
import { saveSnapshot } from '@/lib/offline/cache';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { uploadFile as uploadToStorage, UploadError } from '@/lib/uploads/client-upload';
import { toUserMessage } from '@/lib/http/user-messages';
import DownloadFileButton from '@/components/DownloadFileButton';
import ForeignTrainingCard from '@/components/workers/ForeignTrainingCard';
import OccupationalHealthCard, { type OccupationalFields } from '@/components/workers/OccupationalHealthCard';
import { cameraErrorMessage } from '@/lib/camera/camera-error';
import { heightPermitMaxExpiry } from '@/lib/compliance/height-permit';
import type { ForeignWorkerTraining, OccupationalHealthExam, WorkerInfoSummary } from '@/types';
import { openStoredFile } from '@/lib/storage/file-viewer';

interface WorkerDetailProps {
  worker: WorkerWithDocuments;
  canManage?: boolean;
  companyLogo?: string | null;
}

// ─── Section accordion ─────────────────────────────────────────
function Section({
  title,
  children,
  defaultOpen = false,
  issueCount = 0,
  hint,
  headerAction,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  issueCount?: number;
  hint?: string;
  headerAction?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      {/* div[role=button] avoids the HTML constraint that <button> cannot nest <button> */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o); } }}
        className="w-full flex items-center justify-between px-5 py-4 text-right hover:bg-gray-50 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-gray-900">{title}</span>
          {issueCount > 0 && (
            <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-medium">
              {issueCount}
            </span>
          )}
          {hint && <span className="text-xs text-gray-400 font-normal">{hint}</span>}
        </div>
        <div className="flex items-center gap-3">
          {headerAction && (
            <div onClick={(e) => e.stopPropagation()}>{headerAction}</div>
          )}
          <svg
            className={`w-5 h-5 text-gray-400 transition-transform flex-shrink-0 ${open ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>
      {open && (
        <div className="px-5 pb-5 pt-2 border-t border-gray-100">{children}</div>
      )}
    </div>
  );
}

// ─── כרטיס סיכום בעיות ────────────────────────────────────────
function WorkerSummaryBanner({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) return null;
  const urgent = issues.filter((i) => i.status !== 'expiring_soon');
  const expiring = issues.filter((i) => i.status === 'expiring_soon');
  const hasUrgent = urgent.length > 0;

  const bg    = hasUrgent ? 'bg-red-50 border-red-200'       : 'bg-yellow-50 border-yellow-200';
  const title = hasUrgent ? 'text-red-700'                   : 'text-yellow-700';
  const label = hasUrgent ? 'דורש טיפול מיידי'               : 'דורש מעקב';

  return (
    <div className={`${bg} border rounded-xl p-4`}>
      <p className={`text-sm font-semibold ${title} mb-2`}>{label}</p>
      <ul className="space-y-1.5">
        {urgent.map((i) => (
          <li key={i.id} className="flex items-center gap-2 text-sm">
            <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
            <span className="text-red-700">{i.problem}</span>
          </li>
        ))}
        {expiring.map((i) => (
          <li key={i.id} className="flex items-center gap-2 text-sm">
            <span className="w-2 h-2 rounded-full bg-yellow-400 flex-shrink-0" />
            <span className="text-yellow-700">{i.problem} — עומד לפוג</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function WorkerDetail({ worker, canManage = true, companyLogo = null }: WorkerDetailProps) {
  const router = useRouter();
  const onlineStatus = useOnlineStatus();
  const isOnline = onlineStatus !== 'offline';
  const [archivingWorker, setArchivingWorker] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [togglingActive, setTogglingActive] = useState(false);
  const [togglingCraneOp, setTogglingCraneOp] = useState(false);
  const [togglingManager, setTogglingManager] = useState(false);
  const [isCraneOperator, setIsCraneOperator] = useState(!!worker.is_crane_operator);
  const [isResponsibleManager, setIsResponsibleManager] = useState(!!worker.is_responsible_site_manager);
  const [localManagerId, setLocalManagerId] = useState<string | null>(worker.responsible_manager_id ?? null);
  const [localAppointments, setLocalAppointments] = useState(worker.lifting_machine_appointments ?? []);
  const [localDocs, setLocalDocs] = useState<Document[]>(worker.documents);
  const [localHeightRestrictions, setLocalHeightRestrictions] = useState<HeightRestriction[]>(worker.height_restrictions ?? []);
  const [localBriefings, setLocalBriefings] = useState<SafetyBriefing[]>(worker.safety_briefings ?? []);
  // רישיונות מקצועיים / רישיונות מנהל / רכב מנהל — מוחזקים כאן (ולא בכרטיסים) כדי שסטטוס הכותרת יחושב מהנתונים העדכניים
  const [localProfessionalLicenses, setLocalProfessionalLicenses] = useState<ProfessionalLicense[]>(worker.professional_licenses ?? []);
  const [localManagerLicenses, setLocalManagerLicenses] = useState<ManagerLicense[]>(worker.manager_licenses ?? []);
  const [localVehicles, setLocalVehicles] = useState<Vehicle[]>(worker.vehicles ?? []);
  const [localTrainings, setLocalTrainings] = useState<ForeignWorkerTraining[]>(worker.foreign_worker_trainings ?? []);
  const [localExams, setLocalExams] = useState<OccupationalHealthExam[]>(worker.occupational_health_exams ?? []);
  const [localSummaries, setLocalSummaries] = useState<WorkerInfoSummary[]>(worker.worker_info_summaries ?? []);
  const [localOccupational, setLocalOccupational] = useState<OccupationalFields>({
    birth_year: worker.birth_year ?? null,
    profession: worker.profession ?? null,
    noise_exposed: worker.noise_exposed ?? null,
  });
  const [localEntry, setLocalEntry] = useState({
    first_entry_date: worker.first_entry_date ?? null,
    citizenship: worker.citizenship ?? null,
  });

  // Save full per-worker snapshot so it's available offline
  useEffect(() => {
    saveSnapshot('worker_' + worker.id, worker);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worker.id]);

  const docMap = new Map<string, Document>(
    localDocs
      .filter((d) => d.doc_type !== 'optional_license')
      .map((d) => [d.doc_type, d])
  );

  // חישוב בעיות לפי state מקומי נוכחי
  const workerWithLocalData = {
    ...worker,
    documents: localDocs,
    lifting_machine_appointments: localAppointments,
    height_restrictions: localHeightRestrictions,
    safety_briefings: localBriefings,
    professional_licenses: localProfessionalLicenses,
    manager_licenses: localManagerLicenses,
    vehicles: localVehicles,
    foreign_worker_trainings: localTrainings,
    occupational_health_exams: localExams,
    worker_info_summaries: localSummaries,
    ...localOccupational,
    first_entry_date: localEntry.first_entry_date,
    citizenship: localEntry.citizenship,
    is_crane_operator: isCraneOperator,
    is_responsible_site_manager: isResponsibleManager,
  } as WorkerWithDocuments;

  // overall status derived from local state so badge updates immediately after uploads/changes
  const overallStatus = getWorkerStatus(workerWithLocalData);
  const workerIssues = buildWorkerIssues(workerWithLocalData);

  const docIssues = workerIssues.filter(
    (i) => !i.id.match(/-(height|briefing|info-summary|crane|proflicense|manlicense|vehlicense|vehins|foreign-training|foreman-registry|occupational-health)/)
  );
  const foreignTrainingIssues = workerIssues.filter((i) => i.id.endsWith('-foreign-training'));
  const occupationalIssues = workerIssues.filter((i) => i.id.endsWith('-occupational-health'));
  const briefingIssues = workerIssues.filter((i) => i.id.includes('-briefing') || i.id.endsWith('-info-summary'));
  const heightIssues = workerIssues.filter((i) => i.id.includes('-height'));
  const licenseIssues = workerIssues.filter((i) => i.id.includes('-proflicense'));
  const craneIssues = workerIssues.filter((i) => i.id.includes('-crane'));
  const managerIssues = workerIssues.filter((i) =>
    i.id.match(/-(manlicense|vehlicense|vehins|foreman-registry)/)
  );

  function handleDocUpdated(newDoc: Document) {
    setLocalDocs((prev) => {
      const idx = prev.findIndex((d) => d.doc_type === newDoc.doc_type && d.doc_type !== 'optional_license');
      if (idx >= 0) { const next = [...prev]; next[idx] = newDoc; return next; }
      return [...prev, newDoc];
    });
  }

  function handleDocDeleted(docType: string) {
    setLocalDocs((prev) => prev.filter((d) => d.doc_type !== docType));
  }

  async function handleArchiveWorker() {
    if (!confirm(`להעביר את ${worker.full_name} לארכיון?`)) return;
    setArchivingWorker(true);
    setArchiveError('');
    const res = await fetch(`/api/workers/${worker.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_archived: true }),
    });
    if (res.ok) {
      router.push('/workers');
      router.refresh();
    } else {
      const body = await res.json().catch(() => ({}));
      setArchiveError(body?.error || 'שגיאה בארכיון');
      setArchivingWorker(false);
    }
  }

  async function handleToggleActive() {
    setTogglingActive(true);
    setArchiveError('');
    try {
      const res = await fetch(`/api/workers/${worker.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !worker.is_active }),
      });
      if (res.ok) router.refresh();
      else setArchiveError('עדכון סטטוס העובד לא נשמר — נסה שוב בעוד רגע.');
    } finally {
      setTogglingActive(false);
    }
  }

  async function handleToggleCraneOperator() {
    setTogglingCraneOp(true);
    try {
      const res = await fetch(`/api/workers/${worker.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_crane_operator: !isCraneOperator }),
      });
      if (res.ok) setIsCraneOperator((prev) => !prev);
    } finally {
      setTogglingCraneOp(false);
    }
  }

  async function handleToggleResponsibleManager() {
    setTogglingManager(true);
    try {
      const res = await fetch(`/api/workers/${worker.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_responsible_site_manager: !isResponsibleManager }),
      });
      if (res.ok) setIsResponsibleManager((prev) => !prev);
    } finally {
      setTogglingManager(false);
    }
  }

  return (
    <div className="space-y-3 pb-10">
      {/* כרטיס פרטים כלליים */}
      <div className={`bg-white rounded-xl border p-6 ${!worker.is_active ? 'border-gray-300 opacity-80' : 'border-gray-200'}`}>
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-4">
            <PhotoUploader worker={worker} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-gray-900">{worker.full_name}</h1>
                {!worker.is_active && (
                  <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full border border-gray-200">לא פעיל</span>
                )}
              </div>
              <p className="text-sm text-gray-500">
                {getWorkerIdentifierLabel(worker)}: {getWorkerIdentifierValue(worker)}
              </p>
              {worker.employee_number
                ? <p className="text-sm font-medium text-gray-700">מספר עובד: {worker.employee_number}</p>
                : canManage && (
                  <Link href={`/workers/${worker.id}/edit`} className="text-sm text-orange-500 hover:text-orange-600">
                    + הוסף מספר עובד
                  </Link>
                )}
              <p className="text-sm text-gray-500">{worker.is_foreign_worker ? 'עובד זר' : 'ישראלי'}</p>
              {worker.phone && <p className="text-sm text-gray-500" dir="ltr">{worker.phone}</p>}
              {worker.project_name && <p className="text-sm text-gray-400">פרויקט: {worker.project_name}</p>}
              <p className="text-xs text-gray-300 mt-1">
                עודכן: {format(parseISO(worker.updated_at), 'dd/MM/yyyy', { locale: he })}
              </p>
            </div>
          </div>
          <StatusBadge status={overallStatus} />
        </div>

        {worker.notes && (
          <div className="bg-gray-50 rounded-lg p-3 mt-2">
            <p className="text-sm text-gray-600">{worker.notes}</p>
          </div>
        )}

        <div className="mt-4 space-y-2">
          <SubcontractorDisplay
            worker={worker}
            managerWorkerId={localManagerId}
            isOnline={isOnline}
            onChanged={() => router.refresh()}
          />
          {!isResponsibleManager && (
            <ManagerSelector
              worker={worker}
              isOnline={isOnline}
              onChanged={(newManagerId) => {
                setLocalManagerId(newManagerId);
                router.refresh();
              }}
            />
          )}
        </div>
      </div>

      {/* באנר סיכום בעיות */}
      <WorkerSummaryBanner issues={workerIssues} />

      {/* מסמכים — height_permit מופיע בסקשן "עבודה בגובה" בנפרד */}
      <Section
        title="מסמכים"
        defaultOpen={docIssues.length > 0}
        issueCount={docIssues.length}
      >
        <div className="space-y-3">
          {ALL_DOCUMENT_TYPES.map((docType) => {
            if (docType === 'height_permit') return null;
            if (docType === 'work_visa' && !worker.is_foreign_worker) return null;
            const doc = docMap.get(docType);
            if (docType === SHABAK_PERMIT && !worker.is_foreign_worker && !doc) return null;

            return (
              <DocumentCard
                key={docType}
                workerId={worker.id}
                docType={docType}
                document={doc}
                isOnline={isOnline}
                isForeignWorker={worker.is_foreign_worker}
                onFileUploaded={handleDocUpdated}
                onDeleted={handleDocDeleted}
              />
            );
          })}
        </div>
      </Section>

      {/* תדריך בטיחות */}
      <Section
        title="תדריך בטיחות ותמצית מידע"
        defaultOpen={briefingIssues.length > 0}
        issueCount={briefingIssues.length}
      >
        <SafetyBriefingCard
          worker={workerWithLocalData}
          briefings={localBriefings}
          onBriefingsChange={setLocalBriefings}
          onSummarySaved={(s) => setLocalSummaries((prev) => [s, ...prev])}
        />
        <InfoSummaryCard worker={workerWithLocalData} summaries={localSummaries} onChange={setLocalSummaries} />
      </Section>

      {/* הדרכה נוספת לעובד זר (תקנה 3א) */}
      {worker.is_foreign_worker && (
        <Section
          title="הדרכה נוספת לעובד זר"
          defaultOpen={foreignTrainingIssues.length > 0}
          issueCount={foreignTrainingIssues.length}
        >
          <ForeignTrainingCard
            worker={workerWithLocalData}
            trainings={localTrainings}
            onTrainingsChange={setLocalTrainings}
            firstEntryDate={localEntry.first_entry_date}
            citizenship={localEntry.citizenship}
            onEntryChange={setLocalEntry}
          />
        </Section>
      )}

      {/* רופא תעסוקתי — מעל 50 וחשוף לרעש (מדיניות חברה) */}
      <Section
        title="רופא תעסוקתי"
        defaultOpen={occupationalIssues.length > 0}
        issueCount={occupationalIssues.length}
      >
        <OccupationalHealthCard
          worker={workerWithLocalData}
          fields={localOccupational}
          onFieldsChange={setLocalOccupational}
          exams={localExams}
          onExamsChange={setLocalExams}
        />
      </Section>

      {/* עבודה בגובה — אישור + איסור באותו סקשן */}
      <Section
        title="עבודה בגובה"
        defaultOpen={heightIssues.length > 0}
        issueCount={heightIssues.length}
        hint="יש להגדיר אישור עבודה בגובה (או להגדיר איסור במידת הצורך)"
      >
        <div className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-gray-700 mb-2">אישור עבודה בגובה</h2>
            <DocumentCard
              workerId={worker.id}
              docType="height_permit"
              document={docMap.get('height_permit')}
              isOnline={isOnline}
              onFileUploaded={handleDocUpdated}
              onDeleted={handleDocDeleted}
            />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-700 mb-2">איסור עבודה בגובה</h2>
            <HeightBanCard
              worker={worker}
              restrictions={localHeightRestrictions}
              onRestrictionAdded={(r) => setLocalHeightRestrictions((prev) => [r, ...prev])}
              onRestrictionDeleted={(id) => setLocalHeightRestrictions((prev) => prev.filter((r) => r.id !== id))}
            />
          </div>
        </div>
      </Section>

      {/* רישיונות מקצועיים */}
      <Section
        title="רישיונות מקצועיים"
        defaultOpen={licenseIssues.length > 0}
        issueCount={licenseIssues.length}
      >
        <ProfessionalLicensesCard
          workerId={worker.id}
          licenses={localProfessionalLicenses}
          onLicensesChange={setLocalProfessionalLicenses}
        />
      </Section>

      {/* מפעיל מכונת הרמה */}
      <Section
        title="מפעיל מכונת הרמה"
        defaultOpen={isCraneOperator && craneIssues.length > 0}
        issueCount={isCraneOperator ? craneIssues.length : 0}
        headerAction={
          <div className="flex items-center gap-2">
            <ToggleSwitch
              checked={isCraneOperator}
              onChange={handleToggleCraneOperator}
              disabled={togglingCraneOp || !isOnline}
            />
            <span className="text-sm text-gray-600">
              {togglingCraneOp ? '...' : isCraneOperator ? 'כן' : 'לא'}
            </span>
          </div>
        }
      >
        {isCraneOperator ? (
          <LiftingMachineAppointmentCard
            worker={worker}
            companyLogo={companyLogo}
            appointments={localAppointments}
            onAppointmentAdded={(appt) => setLocalAppointments((prev) => [appt, ...prev])}
            onAppointmentDeleted={(id) => setLocalAppointments((prev) => prev.filter((a) => a.id !== id))}
          />
        ) : (
          <p className="text-sm text-gray-400">העובד אינו מוגדר כמפעיל מכונת הרמה.</p>
        )}
      </Section>

      {/* מנהל עבודה */}
      <Section
        title="מנהל עבודה"
        defaultOpen={isResponsibleManager && managerIssues.length > 0}
        issueCount={isResponsibleManager ? managerIssues.length : 0}
        headerAction={
          <div className="flex items-center gap-2">
            <ToggleSwitch
              checked={isResponsibleManager}
              onChange={handleToggleResponsibleManager}
              disabled={togglingManager || !isOnline}
            />
            <span className="text-sm text-gray-600">
              {togglingManager ? '...' : isResponsibleManager ? 'כן' : 'לא'}
            </span>
          </div>
        }
      >
        {isResponsibleManager ? (
          <div className="space-y-4">
            <ManagerDocumentsCard
              workerId={worker.id}
              licenses={localManagerLicenses}
              onLicensesChange={setLocalManagerLicenses}
            />
            <div>
              <div className="flex items-center gap-2 mb-2">
                <h2 className="text-sm font-semibold text-gray-700">רכב עבודה</h2>
                <span className="text-xs text-gray-400">נדרש רק אם מנהל העבודה נוהג ברכב חברה</span>
              </div>
              <WorkerVehicleCard
                workerId={worker.id}
                vehicles={localVehicles}
                onVehiclesChange={setLocalVehicles}
              />
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-400">העובד אינו מוגדר כמנהל עבודה אחראי.</p>
        )}
      </Section>

      {/* פעולות — גלוי רק למנהלים */}
      {canManage && <Section title="פעולות" defaultOpen={false}>
        {!isOnline ? (
          <p className="text-sm text-yellow-700 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2.5">
            עריכה, מחיקה ושינוי סטטוס אינם זמינים במצב לא מקוון.
          </p>
        ) : (
        <>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href={`/workers/${worker.id}/edit`}
            className="px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
          >
            עריכת פרטים
          </Link>
          <div className="flex items-center gap-2 px-1">
            <ToggleSwitch
              checked={!!worker.is_active}
              onChange={handleToggleActive}
              disabled={togglingActive}
            />
            <span className="text-sm text-gray-600">
              {togglingActive ? '...' : worker.is_active ? 'סמן כלא פעיל' : 'סמן כפעיל'}
            </span>
          </div>
          <EntityNotesButton entityType="worker" entityId={worker.id} />
          <button
            onClick={handleArchiveWorker}
            disabled={archivingWorker}
            className="px-4 py-2 text-sm border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            {archivingWorker ? 'מעביר לארכיון...' : 'העבר לארכיון'}
          </button>
        </div>
        {archiveError && (
          <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-2">{archiveError}</p>
        )}
        </>
        )}
      </Section>}
    </div>
  );
}

// ─── תצוגת קבלן משנה (עם נעילה לפי מנהל עבודה) ──────────────
function SubcontractorDisplay({
  worker,
  managerWorkerId,
  isOnline,
  onChanged,
}: {
  worker: WorkerWithDocuments;
  managerWorkerId: string | null;
  isOnline: boolean;
  onChanged: () => void;
}) {
  const [managerSub, setManagerSub] = useState<{ id: string; name: string } | null | undefined>(undefined);
  const [managerName, setManagerName] = useState('');

  useEffect(() => {
    if (!managerWorkerId) return;
    fetch(`/api/workers/${managerWorkerId}`)
      .then((r) => r.json())
      .then((data) => {
        setManagerName(data.full_name ?? '');
        setManagerSub(data.subcontractor ?? null);
      })
      .catch(() => setManagerSub(null));
  }, [managerWorkerId]);

  const effectiveManagerSub = managerWorkerId ? managerSub : null;
  const effectiveManagerName = managerWorkerId ? managerName : '';

  if (managerWorkerId && managerSub === undefined) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500 whitespace-nowrap">קבלן משנה:</span>
        <span className="text-sm text-gray-400">טוען...</span>
      </div>
    );
  }

  if (effectiveManagerSub) {
    return (
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm text-gray-500 whitespace-nowrap">קבלן משנה:</span>
        <span className="text-sm font-medium text-blue-700">{effectiveManagerSub.name}</span>
        <span className="text-xs bg-blue-50 text-blue-500 border border-blue-100 px-1.5 py-0.5 rounded whitespace-nowrap">
          דרך מנהל העבודה {effectiveManagerName}
        </span>
      </div>
    );
  }

  return <SubcontractorSelector worker={worker} isOnline={isOnline} onChanged={onChanged} />;
}

// ─── בחירת קבלן משנה (עריכה חופשית) ─────────────────────────
function SubcontractorSelector({
  worker,
  isOnline,
  onChanged,
}: {
  worker: WorkerWithDocuments;
  isOnline: boolean;
  onChanged: () => void;
}) {
  const [subcontractors, setSubcontractors] = useState<Pick<Subcontractor, 'id' | 'name'>[]>([]);
  const [selectedId, setSelectedId] = useState<string>(worker.subcontractor_id ?? '');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);

  async function loadList() {
    if (loaded) return;
    try {
      const res = await fetch('/api/subcontractors');
      const data = await res.json();
      if (res.ok) setSubcontractors(data);
    } finally {
      setLoaded(true);
    }
  }

  async function handleChange(newId: string) {
    setSelectedId(newId);
    setSaving(true);
    try {
      await fetch(`/api/workers/${worker.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subcontractor_id: newId || null }),
      });
      onChanged();
    } finally {
      setSaving(false);
      setOpen(false);
    }
  }

  const currentName =
    worker.subcontractor?.name ??
    subcontractors.find((s) => s.id === selectedId)?.name ??
    null;

  if (!isOnline) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500 whitespace-nowrap">קבלן משנה:</span>
        <span className="text-sm text-gray-700">{currentName ?? '—'}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-gray-500 whitespace-nowrap">קבלן משנה:</span>
      {open ? (
        <select
          autoFocus
          value={selectedId}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={() => setOpen(false)}
          className="flex-1 border border-orange-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <option value="">— ללא קבלן משנה —</option>
          {subcontractors.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      ) : (
        <button
          onClick={() => { setOpen(true); loadList(); }}
          aria-label={`קבלן משנה: ${currentName ?? 'לא משויך'} — לחץ לשינוי`}
          className="text-sm text-gray-700 hover:text-orange-600 hover:underline"
        >
          {saving ? 'שומר...' : currentName ?? 'לחץ לשיוך'}
        </button>
      )}
    </div>
  );
}

// ─── שיוך מנהל עבודה ──────────────────────────────────────────
function ManagerSelector({
  worker,
  isOnline,
  onChanged,
}: {
  worker: WorkerWithDocuments;
  isOnline: boolean;
  onChanged: (newManagerId: string | null) => void;
}) {
  const [managers, setManagers] = useState<{ id: string; full_name: string; subcontractor_id: string | null }[]>([]);
  const [selectedId, setSelectedId] = useState<string>(worker.responsible_manager_id ?? '');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (worker.responsible_manager_id) loadList();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadList() {
    if (loaded) return;
    try {
      const res = await fetch('/api/workers?managers=true');
      const data = await res.json();
      if (res.ok) setManagers(data);
    } finally {
      setLoaded(true);
    }
  }

  async function handleChange(newId: string) {
    setSelectedId(newId);
    setSaving(true);
    try {
      await fetch(`/api/workers/${worker.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responsible_manager_id: newId || null }),
      });

      if (newId) {
        const selectedManager = managers.find((m) => m.id === newId);
        if (selectedManager?.subcontractor_id) {
          await fetch(`/api/workers/${worker.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subcontractor_id: null }),
          });
        }
      }

      onChanged(newId || null);
    } finally {
      setSaving(false);
      setOpen(false);
    }
  }

  const currentName =
    managers.find((m) => m.id === selectedId)?.full_name ?? null;

  if (!isOnline) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500 whitespace-nowrap">מנהל עבודה:</span>
        <span className="text-sm text-gray-700">{currentName ?? (worker.responsible_manager_id ? 'טוען...' : '—')}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-gray-500 whitespace-nowrap">מנהל עבודה:</span>
      {open ? (
        <select
          autoFocus
          value={selectedId}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={() => setOpen(false)}
          className="flex-1 border border-blue-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <option value="">— ללא מנהל עבודה —</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>{m.full_name}</option>
          ))}
        </select>
      ) : (
        <button
          onClick={() => { setOpen(true); loadList(); }}
          aria-label={`מנהל עבודה: ${currentName ?? 'לא משויך'} — לחץ לשינוי`}
          className="text-sm text-gray-700 hover:text-blue-600 hover:underline"
        >
          {saving ? 'שומר...' : currentName ?? (worker.responsible_manager_id && !loaded ? 'טוען...' : 'לחץ לשיוך')}
        </button>
      )}
    </div>
  );
}

// ─── תמונת עובד ───────────────────────────────────────────────
function PhotoUploader({ worker }: { worker: WorkerWithDocuments }) {
  const router = useRouter();
  const onlineStatus = useOnlineStatus();
  const isOnline = onlineStatus !== 'offline';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [uploading, setUploading] = useState(false);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [fileUploadError, setFileUploadError] = useState('');
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  // Rear camera first: the site manager photographs the worker (owner, 2026-11-19: "only selfie")
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');

  useEffect(() => {
    if (!worker.photo_url) return;
    let cancelled = false;
    void getPhotoUrl(worker.photo_url).then((url) => { if (!cancelled && url) setPhotoSrc(url); });
    return () => { cancelled = true; };
  }, [worker.photo_url]);

  const drawOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    canvas.width = video.clientWidth;
    canvas.height = video.clientHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const rx = Math.min(canvas.width, canvas.height) * 0.34;
    const ry = rx * 1.28;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'white';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('מקם את פני העובד במסגרת', cx, cy + ry + 28);
  }, []);

  async function startStream(mode: 'user' | 'environment') {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 960 } },
    });
    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.onloadedmetadata = () => {
        videoRef.current?.play();
        requestAnimationFrame(function loop() {
          if (!streamRef.current) return;
          drawOverlay();
          requestAnimationFrame(loop);
        });
      };
    }
  }

  async function openCamera() {
    setCameraError('');
    setCapturedBlob(null);
    setCapturedPreview(null);
    setCameraOpen(true);
    try {
      await startStream(facingMode);
    } catch (err) {
      console.error('[camera] getUserMedia failed:', err);
      setCameraError(cameraErrorMessage(err));
    }
  }

  async function flipCamera() {
    if (capturedPreview) return;
    const newMode = facingMode === 'user' ? 'environment' : 'user';
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setFacingMode(newMode);
    setCameraError('');
    try {
      await startStream(newMode);
    } catch {
      setCameraError('לא ניתן להחליף מצלמה.');
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
    setCapturedBlob(null);
    setCapturedPreview(null);
    setCameraError('');
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video) return;
    const size = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 640;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 640, 640);
    canvas.toBlob((blob) => {
      if (!blob) return;
      setCapturedBlob(blob);
      setCapturedPreview(canvas.toDataURL('image/jpeg', 0.92));
    }, 'image/jpeg', 0.92);
  }

  async function uploadCapturedPhoto() {
    if (!capturedBlob) return;
    setUploading(true);
    try {
      const path = await uploadToStorage(capturedBlob, 'photos', `selfie_${Date.now()}.jpg`);
      await savePhoto(path);
      closeCamera();
      router.refresh();
    } catch (e) { setCameraError(e instanceof UploadError ? e.message : toUserMessage(e, 'שגיאה בהעלאה — נסה שנית.')); } finally { setUploading(false); }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFileUploadError('');
    try {
      const path = await uploadToStorage(file, 'photos');
      await savePhoto(path);
      router.refresh();
    } catch (e) { setFileUploadError(e instanceof UploadError ? e.message : toUserMessage(e, 'שגיאה בהעלאה — נסה שנית.')); } finally { setUploading(false); }
  }

  /** Attaches the uploaded photo to the worker. Until 2026-12-15 a failed save was ignored silently. */
  async function savePhoto(path: string) {
    const res = await fetch(`/api/workers/${worker.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo_url: path }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new UploadError(toUserMessage(data.error, 'התמונה הועלתה אך לא נשמרה בכרטיס העובד — נסה שוב.'), res.status);
    }
  }

  return (
    <>
      <div className="relative w-16 h-16 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
        {photoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoSrc} alt={worker.full_name} className="w-16 h-16 rounded-full object-cover cursor-pointer" onClick={() => setLightboxOpen(true)} />
        ) : (
          <span className="text-2xl font-bold text-orange-700">{worker.full_name.charAt(0)}</span>
        )}
        {isOnline && (<>
        <button type="button" onClick={openCamera} disabled={uploading}
          className="absolute -bottom-1 -left-1 w-6 h-6 bg-white border border-gray-200 rounded-full flex items-center justify-center shadow-sm hover:bg-gray-50 disabled:opacity-50" title="צלם תמונה">
          {uploading ? <span className="w-3 h-3 border border-orange-500 border-t-transparent rounded-full animate-spin" /> :
            <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>}
        </button>
        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}
          className="absolute -top-1 -left-1 w-5 h-5 bg-gray-100 border border-gray-200 rounded-full flex items-center justify-center shadow-sm hover:bg-gray-200 disabled:opacity-50" title="העלה מהגלריה">
          <svg className="w-2.5 h-2.5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
        </button>
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFileChange} />
        {fileUploadError && (
          <div role="alert" className="absolute top-full mt-1 right-0 z-10 bg-red-50 border border-red-200 rounded-lg px-2 py-1 text-xs text-red-600 whitespace-nowrap shadow-sm">
            {fileUploadError}
          </div>
        )}
        </>)}
      </div>

      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 bg-black">
            <button onClick={closeCamera} className="text-white text-sm px-3 py-1.5 rounded-lg border border-white/30 hover:bg-white/10">ביטול</button>
            <span className="text-white font-medium text-sm">צילום עובד</span>
            <div className="w-16" />
          </div>
          <div className="flex-1 relative overflow-hidden">
            {capturedPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={capturedPreview} alt="תצוגה מקדימה" className="absolute inset-0 w-full h-full object-contain" />
            ) : (
              <>
                <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full object-cover" style={{ transform: facingMode === 'user' ? 'scaleX(-1)' : 'none' }} />
                <canvas ref={overlayCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
              </>
            )}
          </div>
          {cameraError && <div className="px-4 py-2 bg-red-900/80 text-red-200 text-sm text-center">{cameraError}</div>}
          <div className="flex items-center justify-center gap-6 px-4 py-6 bg-black">
            {capturedPreview ? (
              <>
                <button onClick={() => { setCapturedBlob(null); setCapturedPreview(null); }} className="px-5 py-2.5 rounded-full border border-white/40 text-white text-sm hover:bg-white/10">צלם מחדש</button>
                <button onClick={uploadCapturedPhoto} disabled={uploading} className="px-7 py-2.5 rounded-full bg-orange-500 text-white font-medium text-sm hover:bg-orange-600 disabled:opacity-50">{uploading ? 'שומר...' : 'שמור תמונה'}</button>
              </>
            ) : (
              <>
                {/* כפתור החלפת מצלמה */}
                <button onClick={flipCamera}
                  className="w-20 flex flex-col items-center gap-1 text-white text-[11px] leading-tight hover:opacity-80"
                  aria-label={facingMode === 'user' ? 'עבור למצלמה אחורית' : 'עבור למצלמה קדמית (סלפי)'}>
                  <span className="w-10 h-10 rounded-full border border-white/40 flex items-center justify-center">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  </span>
                  {facingMode === 'user' ? 'מצלמה אחורית' : 'סלפי'}
                </button>
                {/* כפתור צילום */}
                <button onClick={capturePhoto} className="w-16 h-16 rounded-full bg-white border-4 border-orange-400 hover:bg-orange-50 transition-colors shadow-lg" aria-label="צלם" />
                {/* placeholder לסימטריה */}
                <div className="w-20 h-10" />
              </>
            )}
          </div>
        </div>
      )}

      {lightboxOpen && photoSrc && (
        <div className="fixed inset-0 z-50 bg-black bg-opacity-80 flex items-center justify-center p-4" onClick={() => setLightboxOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoSrc} alt={worker.full_name} className="max-w-full max-h-full rounded-xl shadow-2xl object-contain" onClick={(e) => e.stopPropagation()} />
          <button className="absolute top-4 left-4 text-white bg-black bg-opacity-50 rounded-full w-10 h-10 flex items-center justify-center hover:bg-opacity-70" onClick={() => setLightboxOpen(false)}>✕</button>
        </div>
      )}
    </>
  );
}

// ─── כרטיס מסמך — תאריך נשמר אוטומטית ב-blur ─────────────────
function DocumentCard({
  workerId,
  docType,
  document,
  isOnline,
  isForeignWorker,
  onFileUploaded,
  onDeleted,
}: {
  workerId: string;
  docType: DocumentType;
  document: Document | undefined;
  isOnline: boolean;
  isForeignWorker?: boolean;
  onFileUploaded: (doc: Document) => void;
  onDeleted: (docType: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [togglingRequired, setTogglingRequired] = useState(false);
  const [error, setError] = useState('');

  const [localExpiry, setLocalExpiry] = useState(document?.expiry_date ?? '');
  const [savingDate, setSavingDate] = useState(false);
  const [dateSaved, setDateSaved] = useState(false);
  const [dateError, setDateError] = useState('');

  // sync when document.expiry_date changes after a save
  useEffect(() => {
    setLocalExpiry(document?.expiry_date ?? '');
  }, [document?.expiry_date]);

  const hasUnsavedDate = localExpiry !== (document?.expiry_date ?? '');

  const isRequired = document?.is_required !== false;
  const statusFileUrl = document?.file_url ?? null;
  const statusExpiry = docType === 'id_document' ? null : localExpiry || null;
  const isShabak = docType === SHABAK_PERMIT;
  const status = isShabak
    ? getShabakPermitStatus(document && { ...document, expiry_date: statusExpiry })
    : getDocumentStatus(statusFileUrl, statusExpiry, isRequired, docType !== 'id_document');

  const hasFile = !!document?.file_url;
  const showExpiry = docType !== 'id_document';

  async function saveExpiry() {
    setSavingDate(true);
    setDateError('');
    setDateSaved(false);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker_id: workerId,
          doc_type: docType,
          file_url: document?.file_url ?? null,
          expiry_date: localExpiry || null,
          is_required: isRequired,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setDateError(toUserMessage(data.error, 'השמירה לא בוצעה — נסה שוב בעוד רגע.')); return; }
      onFileUploaded(data);
      setDateSaved(true);
      setTimeout(() => setDateSaved(false), 2500);
    } catch {
      setDateError('השמירה לא בוצעה — נסה שוב בעוד רגע.');
    } finally {
      setSavingDate(false);
    }
  }

  async function handleFileUploaded(path: string) {
    setError('');
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker_id: workerId,
          doc_type: docType,
          file_url: path,
          expiry_date: localExpiry || null,
          is_required: isRequired,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(toUserMessage(data.error, 'השמירה לא בוצעה — נסה שוב בעוד רגע.')); return; }
      onFileUploaded(data);
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); }
  }

  async function handleDeleteDocument() {
    if (!document?.id) return;
    if (!confirm('למחוק את המסמך? הקובץ יימחק לצמיתות.')) return;
    setDeleting(true); setError('');
    try {
      const res = await fetch('/api/documents', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doc_id: document.id }),
      });
      if (!res.ok) { setError('המחיקה לא בוצעה — נסה שוב בעוד רגע.'); return; }
      onDeleted(docType);
    } catch (e) { setError(toUserMessage(e, 'המחיקה לא בוצעה — נסה שוב בעוד רגע.')); } finally { setDeleting(false); }
  }

  async function handleToggleRequired() {
    setTogglingRequired(true); setError('');
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker_id: workerId,
          doc_type: docType,
          file_url: document?.file_url ?? null,
          expiry_date: document?.expiry_date ?? null,
          is_required: !isRequired,
        }),
      });
      const toggleData = await res.json();
      if (!res.ok) { setError(toUserMessage(toggleData.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); return; }
      onFileUploaded(toggleData);
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); } finally { setTogglingRequired(false); }
  }

  function handleViewDocument() {
    if (document?.file_url) openStoredFile(document.file_url);
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 transition-colors">
      {/* כותרת + סטטוס */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="font-medium text-gray-900">
            {documentTypeLabel(docType, !!isForeignWorker)}
          </h2>
          {document?.updated_at && (
            <span className="text-xs text-gray-300">
              עודכן: {format(parseISO(document.updated_at), 'dd/MM/yy', { locale: he })}
            </span>
          )}
        </div>
        <StatusBadge status={status} size="sm" />
      </div>

      {/* תאריך תוקף */}
      {showExpiry && isRequired && (
        <div className="mb-3">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-500 whitespace-nowrap">תוקף:</label>
            <input
              type="date" aria-label={`תוקף ${documentTypeLabel(docType, !!isForeignWorker)}`}
              value={localExpiry}
              onChange={(e) => setLocalExpiry(e.target.value)}
              max={docType === 'height_permit' ? heightPermitMaxExpiry() : undefined}
              readOnly={!isOnline}
              className={`flex-1 px-2 py-1 border rounded-lg text-sm focus:outline-none ${
                hasUnsavedDate
                  ? 'border-orange-300 focus:ring-2 focus:ring-orange-400'
                  : isOnline
                  ? 'border-gray-200 focus:ring-2 focus:ring-orange-400'
                  : 'border-gray-200 bg-gray-50 text-gray-500 cursor-default'
              }`}
              dir="ltr"
            />
            {isOnline && hasUnsavedDate && (
              <button
                onClick={saveExpiry}
                disabled={savingDate}
                className="shrink-0 text-xs px-3 py-1.5 bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:opacity-50 transition-colors"
              >
                {savingDate ? 'שומר...' : 'שמור'}
              </button>
            )}
            {dateSaved && !hasUnsavedDate && (
              <span className="text-xs text-green-600 whitespace-nowrap shrink-0">✓ נשמר</span>
            )}
          </div>
          {docType === 'height_permit' && (
            <p className="text-xs text-gray-400 mt-1">תוקף אישור עבודה בגובה — עד שנתיים.</p>
          )}
          {isShabak && (
            <p className="text-xs text-gray-400 mt-1">
              {!document ? 'רק אם נדרש לעובד אישור. אחרי שמירת תאריך או קובץ המערכת תתריע לפני שהתוקף עובר.'
                : !hasFile ? 'חסר קובץ סרוק של האישור.' : ''}
            </p>
          )}
          {dateError && <p role="alert" className="text-xs text-red-500 mt-1">{dateError}</p>}
        </div>
      )}

      {error && <p role="alert" className="text-xs text-red-600 mb-2">{error}</p>}

      {/* העלאת קובץ */}
      <div className="space-y-2">
        {isOnline && (
          <FileUploadZone
            ariaLabel={documentTypeLabel(docType, !!isForeignWorker)}
            folder="documents"
            onUploaded={handleFileUploaded}
            currentFileName={hasFile ? 'קובץ קיים' : undefined}
          />
        )}
        {!isOnline && !hasFile && <span className="text-sm text-gray-400">לא הועלה קובץ</span>}

        <div className="flex items-center gap-2 flex-wrap">
          {hasFile && isOnline && (
            <button
              onClick={handleViewDocument}
              className="flex items-center gap-1.5 text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              צפה
            </button>
          )}
          {hasFile && isOnline && document?.file_url && <DownloadFileButton path={document.file_url} className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50" />}
          {hasFile && !isOnline && (
            <span className="text-sm text-gray-400">הצגת קבצים דורשת חיבור לאינטרנט</span>
          )}
          {isOnline && hasFile && (
            <button onClick={handleDeleteDocument} disabled={deleting}
              className="flex items-center gap-1 text-sm text-red-400 hover:text-red-600 disabled:opacity-50">
              {deleting ? <span className="w-3 h-3 border border-red-400 border-t-transparent rounded-full animate-spin" /> :
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>}
              {deleting ? 'מוחק...' : 'מחק'}
            </button>
          )}
          {isOnline && docType !== 'id_document' && !(isShabak && !document) && !isWorkVisaLocked(docType, !!isForeignWorker) && (
            <button
              onClick={handleToggleRequired}
              disabled={togglingRequired}
              className={`text-xs px-2 py-1 rounded-full border transition-colors disabled:opacity-50 mr-auto ${
                !isRequired
                  ? 'bg-gray-100 text-gray-500 border-gray-200'
                  : 'bg-white text-gray-400 border-gray-200 hover:border-gray-300'
              }`}
            >
              {togglingRequired ? '...' : isRequired ? 'סמן כ"לא נדרש"' : '✓ לא נדרש'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

'use client';

import { ViewPhotoLink } from '@/components/documents/ViewablePhoto';
import { useState, useRef, useEffect } from 'react';
import { getPhotoUrl } from '@/lib/storage/photo-url-client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { HeavyEquipment, HeavyEquipmentInsurance } from '@/types';
import { getDocumentStatus, getHeavyEquipmentStatus, getEquipmentInspectionStatus, getPolicePermitStatus } from '@/lib/documents/status';
import InspectionClassSelect from '@/components/compliance/InspectionClassSelect';
import { inspectionRequired } from '@/lib/compliance/inspection-classes';
import { equipmentKind, policePermitApplies } from '@/lib/compliance/equipment-kinds';
import { POLICE_PERMIT_LABEL } from '@/lib/compliance/police-permit';
import { formatDateSafe } from '@/lib/utils/date';
import MoveEquipmentButton from '@/components/equipment/MoveEquipmentButton';
import StatusBadge from '@/components/StatusBadge';
import ToggleSwitch from '@/components/ToggleSwitch';
import { format, parseISO } from 'date-fns';
import { he } from 'date-fns/locale';
import CameraCapture from '@/components/CameraCapture';
import EntityNotesButton from '@/components/EntityNotesButton';
import FileUploadZone from '@/components/FileUploadZone';
import { uploadFile as uploadToStorage, UploadError } from '@/lib/uploads/client-upload';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import DownloadFileButton from '@/components/DownloadFileButton';
import { openStoredFile } from '@/lib/storage/file-viewer';

interface Props { equipment: HeavyEquipment; }

type FileField = 'license_file_url' | 'inspection_file_url' | 'police_permit_file_url';
type ExpiryField = 'license_expiry' | 'inspection_expiry' | 'police_permit_expiry';

interface FileSection {
  label: string;
  fileField: FileField;
  expiryField: ExpiryField;
  required: boolean;
}

const SECTIONS: FileSection[] = [
  { label: 'רישיון / רישוי', fileField: 'license_file_url', expiryField: 'license_expiry', required: true },
  { label: 'תסקיר', fileField: 'inspection_file_url', expiryField: 'inspection_expiry', required: false },
  // חובה חוץ ממשאית; "לא נדרש" לפי police_permit_required — הסטטוס רק מ-getPolicePermitStatus
  { label: POLICE_PERMIT_LABEL, fileField: 'police_permit_file_url', expiryField: 'police_permit_expiry', required: true },
];

const INSURANCE_TYPES = ['ביטוח חובה', 'ביטוח מקיף', 'ביטוח צד ג'] as const;

export default function HeavyEquipmentDetail({ equipment }: Props) {
  const router = useRouter();
  const [eq, setEq] = useState<HeavyEquipment>(equipment);
  const [insurances, setInsurances] = useState<HeavyEquipmentInsurance[]>(equipment.heavy_equipment_insurances ?? []);
  const [pendingExpiry, setPendingExpiry] = useState<Partial<Record<ExpiryField, string>>>({});
  const [savingExpiry, setSavingExpiry] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [toggleError, setToggleError] = useState('');
  const [togglingPermit, setTogglingPermit] = useState(false);
  const [permitError, setPermitError] = useState('');
  const [togglingInsurance, setTogglingInsurance] = useState(false);
  const [insuranceError, setInsuranceError] = useState('');

  const overallStatus = getHeavyEquipmentStatus({ ...eq, heavy_equipment_insurances: insurances });
  const hasPending = Object.keys(pendingExpiry).length > 0;

  function handleExpiryChange(field: ExpiryField, value: string) {
    const saved = eq[field] ?? '';
    setPendingExpiry((prev) => {
      const next = { ...prev };
      if (value === saved) delete next[field];
      else next[field] = value;
      return next;
    });
  }

  async function handleSaveExpiry() {
    setSavingExpiry(true);
    setSaveError('');
    try {
      const res = await fetch(`/api/heavy-equipment/${eq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingExpiry),
      });
      const data = await res.json();
      if (res.ok) {
        setEq(data);
        setInsurances(data.heavy_equipment_insurances ?? []);
        setPendingExpiry({});
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        setSaveError(toUserMessage(data.error, 'השמירה לא בוצעה — נסה שוב בעוד רגע.'));
      }
    } catch { setSaveError(connectionErrorMessage()); }
    finally { setSavingExpiry(false); }
  }

  async function handleToggleActive() {
    setTogglingActive(true);
    setToggleError('');
    try {
      const res = await fetch(`/api/heavy-equipment/${eq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !eq.is_active }),
      });
      const data = await res.json();
      if (res.ok) {
        setEq(data);
        setInsurances(data.heavy_equipment_insurances ?? []);
      } else {
        setToggleError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.'));
      }
    } catch { setToggleError(connectionErrorMessage()); }
    finally { setTogglingActive(false); }
  }

  // "לא נדרש" לאישור התנועה — לא מוחק קובץ/תאריך; הסטטוס של הכלי מתעדכן מיד מהתשובה
  async function handleTogglePermitRequired() {
    setTogglingPermit(true);
    setPermitError('');
    try {
      const res = await fetch(`/api/heavy-equipment/${eq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ police_permit_required: eq.police_permit_required === false }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEq(data);
        setInsurances(data.heavy_equipment_insurances ?? []);
        router.refresh();
      } else {
        setPermitError(toUserMessage(data.error, 'השינוי לא נשמר — נסה שוב בעוד רגע.'));
      }
    } catch { setPermitError(connectionErrorMessage()); }
    finally { setTogglingPermit(false); }
  }

  // "לא נדרש" לביטוח חובה (מכוסה בביטוח האתר/החברה) — לא מוחק קובץ/תאריך
  async function handleToggleInsuranceRequired() {
    setTogglingInsurance(true);
    setInsuranceError('');
    try {
      const res = await fetch(`/api/heavy-equipment/${eq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mandatory_insurance_required: eq.mandatory_insurance_required === false }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setEq(data);
        setInsurances(data.heavy_equipment_insurances ?? []);
        router.refresh();
      } else {
        setInsuranceError(toUserMessage(data.error, 'השינוי לא נשמר — נסה שוב בעוד רגע.'));
      }
    } catch { setInsuranceError(connectionErrorMessage()); }
    finally { setTogglingInsurance(false); }
  }

  async function handleDelete() {
    if (!confirm(`להעביר את "${eq.description}" לארכיון?`)) return;
    setDeleting(true);
    setArchiveError('');
    try {
      const res = await fetch(`/api/heavy-equipment/${eq.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_archived: true }),
      });
      if (res.ok) { router.push('/heavy-equipment'); router.refresh(); }
      else { const d = await res.json().catch(() => ({})); setArchiveError(toUserMessage(d.error, 'ההעברה לארכיון לא בוצעה — נסה שוב בעוד רגע.')); }
    } catch { setArchiveError(connectionErrorMessage()); }
    finally { setDeleting(false); }
  }

  function updateInsurance(updated: HeavyEquipmentInsurance) {
    setInsurances((prev) => prev.map((i) => i.id === updated.id ? updated : i));
  }

  function addInsurance(ins: HeavyEquipmentInsurance) {
    setInsurances((prev) => {
      const exists = prev.some((i) => i.id === ins.id || i.insurance_type === ins.insurance_type);
      if (exists) return prev.map((i) => (i.id === ins.id || i.insurance_type === ins.insurance_type) ? ins : i);
      return [...prev, ins];
    });
  }

  function deleteInsurance(id: string) {
    setInsurances((prev) => prev.filter((i) => i.id !== id));
  }

  return (
    <div className="space-y-6 pb-24">
      {/* כרטיס ראשי */}
      <div className={`bg-white rounded-xl border p-6 ${!eq.is_active ? 'border-gray-300 opacity-80' : 'border-gray-200'}`}>
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-start gap-4">
            <EquipmentImageUploader equipmentId={eq.id} imageUrl={eq.image_url} onUploaded={(url) => setEq((prev) => ({ ...prev, image_url: url }))} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-gray-900">{eq.description}</h1>
                {!eq.is_active && <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">לא פעיל</span>}
              </div>
              {equipmentKind(eq.equipment_kind) && <p className="text-sm text-gray-500 mt-1">סוג: {equipmentKind(eq.equipment_kind)!.label}</p>}
              {eq.license_number && <p className="text-sm text-gray-500 mt-1">רישיון: {eq.license_number}</p>}
              {eq.subcontractor?.name && <p className="text-sm text-gray-500">קבלן: {eq.subcontractor.name}</p>}
              {eq.project_name && <p className="text-sm text-gray-400">פרויקט: {eq.project_name}</p>}
              <p className="text-xs text-gray-300 mt-1">עודכן: {format(parseISO(eq.updated_at), 'dd/MM/yyyy', { locale: he })}</p>
            </div>
          </div>
          <StatusBadge status={overallStatus} />
        </div>

        <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-100">
          <Link
            href={`/heavy-equipment/${eq.id}/edit`}
            className="px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
          >
            עריכת פרטים
          </Link>
          <div className="flex items-center gap-2 px-1">
            <ToggleSwitch
              checked={eq.is_active}
              onChange={handleToggleActive}
              disabled={togglingActive}
            />
            <span className="text-sm text-gray-600">
              {togglingActive ? '...' : eq.is_active ? 'סמן כלא פעיל' : 'סמן כפעיל'}
            </span>
          </div>
          <EntityNotesButton entityType="heavy_equipment" entityId={eq.id} />
          <MoveEquipmentButton
            sourceId={eq.id}
            direction="to_vehicle"
            defaultName={eq.description}
            defaultNumber={eq.license_number ?? ''}
          />
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="px-4 py-2 text-sm border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            {deleting ? 'מעביר לארכיון...' : 'העבר לארכיון'}
          </button>
        </div>
        {(archiveError || toggleError) && (
          <p className="text-xs text-red-600 mt-2">{archiveError || toggleError}</p>
        )}
      </div>

      {/* מסמכים: רישיון + תסקיר */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-3">מסמכים</h2>
        <div className="space-y-3">
          <InspectionClassSelect<HeavyEquipment>
            apiPath="heavy-equipment"
            equipmentId={eq.id}
            value={eq.inspection_class}
            allowNone
            onSaved={(row) => { setEq(row); setInsurances(row.heavy_equipment_insurances ?? []); router.refresh(); }}
          />
          {SECTIONS.filter((section) => section.fileField !== 'police_permit_file_url' || policePermitApplies(eq.equipment_kind)).map((section) => {
            const fileUrl = eq[section.fileField] ?? null;
            const expiry = pendingExpiry[section.expiryField] ?? eq[section.expiryField] ?? '';
            const isPending = section.expiryField in pendingExpiry;
            // תסקיר: חובה כשסוג הכלי מחייב בודק מוסמך — אותו כלל כמו getHeavyEquipmentStatus
            const isInspection = section.fileField === 'inspection_file_url';
            const isPermit = section.fileField === 'police_permit_file_url';
            const required = isInspection
              ? inspectionRequired(eq.inspection_class)
              : isPermit ? eq.police_permit_required !== false : section.required;
            const status = isPermit
              ? getPolicePermitStatus({ ...eq, police_permit_file_url: fileUrl, police_permit_expiry: expiry || null })
              : isInspection && required
                ? getEquipmentInspectionStatus({ inspection_file_url: fileUrl, inspection_expiry: expiry || null, inspection_class: eq.inspection_class })
                : getDocumentStatus(fileUrl, expiry || null, required, true);

            return (
              <EquipmentFileCard
                key={section.fileField}
                equipmentId={eq.id}
                label={section.label}
                fileField={section.fileField}
                fileUrl={fileUrl}
                expiry={expiry}
                isPending={isPending}
                required={required}
                status={status}
                onExpiryChange={(v) => handleExpiryChange(section.expiryField, v)}
                onFileUploaded={(newUrl) => {
                  setEq((prev) => ({ ...prev, [section.fileField]: newUrl }));
                  router.refresh();
                }}
                onFileDeleted={() => {
                  // השרת מוחק רק את הקובץ — התאריך נשאר (תאריך בלי קובץ = "חסר")
                  setEq((prev) => ({ ...prev, [section.fileField]: null }));
                  router.refresh();
                }}
                notRequired={isPermit ? {
                  isRequired: required,
                  toggling: togglingPermit,
                  error: permitError,
                  onToggle: handleTogglePermitRequired,
                } : undefined}
              />
            );
          })}
        </div>
      </div>

      {/* ביטוחים */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <h2 className="text-base font-semibold text-gray-900 mb-3">ביטוחים</h2>
        <div className="space-y-2">
          {INSURANCE_TYPES.map((type) => {
            const existing = insurances.find((i) => i.insurance_type === type);
            const isMandatory = type === 'ביטוח חובה';
            const isRequired = isMandatory && eq.mandatory_insurance_required !== false;
            const notRequired: NotRequiredToggle | undefined = isMandatory ? {
              isRequired, toggling: togglingInsurance, error: insuranceError, onToggle: handleToggleInsuranceRequired,
            } : undefined;
            return existing ? (
              <InsuranceRow
                key={existing.id}
                insurance={existing}
                required={isRequired}
                notRequired={notRequired}
                onUpdated={updateInsurance}
                onDeleted={deleteInsurance}
              />
            ) : (
              <EmptyInsuranceRow
                key={type}
                heavyEquipmentId={eq.id}
                insuranceType={type}
                required={isRequired}
                notRequired={notRequired}
                onAdded={addInsurance}
              />
            );
          })}
        </div>
      </div>

      {/* שמירת תאריכים (רישיון / תסקיר) */}
      {(hasPending || saveSuccess || saveError) && (
        <div className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-gray-200 shadow-lg px-4 py-3">
          <div className="max-w-2xl mx-auto flex items-center gap-3">
            {saveSuccess
              ? <p className="text-sm text-green-600 font-medium">✓ נשמר בהצלחה</p>
              : saveError
                ? <p role="alert" className="text-sm text-red-600">{saveError}</p>
                : <p className="text-sm text-gray-500">{Object.keys(pendingExpiry).length} שינויים ממתינים</p>
            }
            {hasPending && (
              <div className="flex gap-2 mr-auto">
                <button onClick={() => { setPendingExpiry({}); setSaveError(''); }} className="px-4 py-2 border border-gray-300 text-sm rounded-lg hover:bg-gray-50 text-gray-600">ביטול</button>
                <button onClick={handleSaveExpiry} disabled={savingExpiry} className="px-6 py-2 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 disabled:opacity-50">
                  {savingExpiry ? 'שומר...' : 'שמור שינויים'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** מסמך שאפשר לסמן לו "לא נדרש" (אישור תנועה, ביטוח חובה) — כמו במסמכי עובד */
interface NotRequiredToggle { isRequired: boolean; toggling: boolean; error: string; onToggle: () => void }

function NotRequiredButton({ isRequired, toggling, onToggle }: NotRequiredToggle) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={toggling}
      aria-pressed={!isRequired}
      className={`text-xs px-2 py-1 rounded-full border transition-colors disabled:opacity-50 mr-auto ${
        !isRequired
          ? 'bg-gray-100 text-gray-500 border-gray-200'
          : 'bg-white text-gray-400 border-gray-200 hover:border-gray-300'
      }`}
    >
      {toggling ? '...' : isRequired ? 'סמן כ"לא נדרש"' : '✓ לא נדרש'}
    </button>
  );
}

// ─── שורת ביטוח קיים ──────────────────────────────────────────────
function InsuranceRow({
  insurance, required, notRequired, onUpdated, onDeleted,
}: {
  insurance: HeavyEquipmentInsurance;
  required: boolean;
  notRequired?: NotRequiredToggle;
  onUpdated: (updated: HeavyEquipmentInsurance) => void;
  onDeleted: (id: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [editingExpiry, setEditingExpiry] = useState(false);
  const [newExpiry, setNewExpiry] = useState(insurance.expiry_date ?? '');
  const [savingExpiry, setSavingExpiry] = useState(false);

  const status = getDocumentStatus(insurance.file_url, insurance.expiry_date, required, true);

  async function handleFileUploaded(path: string) {
    setError('');
    try {
      const res = await fetch(`/api/heavy-equipment-insurances/${insurance.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_url: path }),
      });
      const data = await res.json();
      if (res.ok) onUpdated(data); else setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.'));
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); }
  }

  function handleView() {
    if (insurance.file_url) openStoredFile(insurance.file_url);
  }

  async function handleSaveExpiry() {
    setSavingExpiry(true); setError('');
    try {
      const res = await fetch(`/api/heavy-equipment-insurances/${insurance.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiry_date: newExpiry || null }),
      });
      const data = await res.json();
      if (res.ok) { onUpdated(data); setEditingExpiry(false); }
      else setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.'));
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); } finally { setSavingExpiry(false); }
  }

  async function handleDelete() {
    if (!confirm(`למחוק את "${insurance.insurance_type}"?`)) return;
    setDeleting(true); setError('');
    try {
      const res = await fetch(`/api/heavy-equipment-insurances/${insurance.id}`, { method: 'DELETE' });
      if (res.ok) onDeleted(insurance.id);
      else { const d = await res.json(); setError(toUserMessage(d.error, 'המחיקה לא בוצעה — נסה שוב בעוד רגע.')); }
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); } finally { setDeleting(false); }
  }

  return (
    <div className="bg-gray-50 rounded-xl border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-gray-900 text-sm">{insurance.insurance_type}</span>
          {!required && !notRequired && <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">אופציונלי</span>}
          {insurance.expiry_date && formatDateSafe(insurance.expiry_date) && !editingExpiry && (
            <span className="text-xs text-gray-400">תוקף: {formatDateSafe(insurance.expiry_date)}</span>
          )}
        </div>
        <StatusBadge status={status} size="sm" />
      </div>

      {editingExpiry ? (
        <div className="flex items-center gap-2 mb-2">
          <input
            type="date" aria-label="תאריך תוקף חדש"
            value={newExpiry}
            onChange={(e) => setNewExpiry(e.target.value)}
            className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            dir="ltr"
            autoFocus
          />
          <button onClick={handleSaveExpiry} disabled={savingExpiry}
            className="text-xs px-3 py-1.5 bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:opacity-50">
            {savingExpiry ? '...' : 'שמור'}
          </button>
          <button onClick={() => { setEditingExpiry(false); setNewExpiry(insurance.expiry_date ?? ''); }}
            className="text-xs px-2 py-1.5 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50">
            ביטול
          </button>
        </div>
      ) : (
        <button
          onClick={() => setEditingExpiry(true)}
          className="text-xs text-gray-400 hover:text-orange-500 mb-2 block transition-colors"
        >
          {insurance.expiry_date ? `תאריך תוקף: ${formatDateSafe(insurance.expiry_date)} (עריכה)` : '+ הגדר תאריך תוקף'}
        </button>
      )}

      {(error || notRequired?.error) && <p role="alert" className="text-xs text-red-600 mb-1">{error || notRequired?.error}</p>}
      <div className="space-y-2">
        <FileUploadZone
          ariaLabel={insurance.insurance_type}
          folder="heavy-equipment"
          onUploaded={handleFileUploaded}
          currentFileName={insurance.file_url ? 'קובץ קיים' : undefined}
        />
        <div className="flex items-center gap-2">
          {insurance.file_url && (
            <button onClick={handleView} className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50">
              צפה
            </button>
          )}
          {insurance.file_url && <DownloadFileButton path={insurance.file_url} className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50" />}
          <button onClick={handleDelete} disabled={deleting}
            className="text-sm text-red-400 hover:text-red-600 disabled:opacity-50">
            {deleting ? 'מוחק...' : 'הסר'}
          </button>
          {notRequired && <NotRequiredButton {...notRequired} />}
        </div>
      </div>
    </div>
  );
}

// ─── שורת ביטוח ריק (עדיין לא נוצר) ────────────────────────────────
function EmptyInsuranceRow({
  heavyEquipmentId, insuranceType, required, notRequired, onAdded,
}: {
  heavyEquipmentId: string;
  insuranceType: string;
  required: boolean;
  notRequired?: NotRequiredToggle;
  onAdded: (ins: HeavyEquipmentInsurance) => void;
}) {
  const [open, setOpen] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const status = getDocumentStatus(null, null, required, true);

  async function handleCreate() {
    setSaving(true); setError('');
    try {
      const res = await fetch('/api/heavy-equipment-insurances', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heavy_equipment_id: heavyEquipmentId, insurance_type: insuranceType, expiry_date: expiryDate || null }),
      });
      const data = await res.json();
      if (!res.ok) { setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); return; }
      onAdded(data); setOpen(false);
    } catch { setError(connectionErrorMessage()); } finally { setSaving(false); }
  }

  return (
    <div className="bg-gray-50 rounded-xl border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="font-medium text-gray-900 text-sm">{insuranceType}</span>
          {!required && !notRequired && <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">אופציונלי</span>}
        </div>
        <StatusBadge status={status} size="sm" />
      </div>
      {!open ? (
        <>
          {notRequired?.error && <p role="alert" className="text-xs text-red-600 mb-1">{notRequired.error}</p>}
          <div className="flex items-center gap-2">
            <button onClick={() => setOpen(true)} className="text-sm text-orange-500 hover:text-orange-600">
              + הוסף
            </button>
            {notRequired && <NotRequiredButton {...notRequired} />}
          </div>
        </>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500 whitespace-nowrap">תאריך תוקף:</label>
            <input type="date" aria-label="תאריך תוקף הביטוח" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} dir="ltr"
              className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
          </div>
          {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button onClick={() => setOpen(false)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">ביטול</button>
            <button onClick={handleCreate} disabled={saving}
              className="px-5 py-1.5 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 disabled:opacity-50">
              {saving ? 'שומר...' : 'הוסף'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── תמונת ציוד ───────────────────────────────────────────────────
function EquipmentImageUploader({
  equipmentId,
  imageUrl,
  onUploaded,
}: {
  equipmentId: string;
  imageUrl: string | null;
  onUploaded: (url: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (!imageUrl) return;
    let cancelled = false;
    void getPhotoUrl(imageUrl).then((url) => { if (!cancelled && url) setImgSrc(url); });
    return () => { cancelled = true; };
  }, [imageUrl]);

  async function uploadBlob(file: File | Blob, filename?: string) {
    setUploading(true);
    setUploadError('');
    try {
      let ud: { path: string };
      try { ud = { path: await uploadToStorage(file, 'heavy-equipment', filename) }; }
      catch (e) { setUploadError(e instanceof UploadError ? e.message : 'שגיאה בהעלאה — נסה שנית.'); return; }

      const res = await fetch(`/api/heavy-equipment/${equipmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: ud.path }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onUploaded(ud.path);
        setImgSrc(null);
        fetch(`/api/signed-url?path=${encodeURIComponent(ud.path)}`)
          .then((r) => r.json())
          .then((d) => { if (d.url) setImgSrc(d.url); })
          .catch(() => {}); // the photo is saved; it shows after a refresh
      } else { setUploadError(toUserMessage(data.error, 'התמונה הועלתה אך לא נשמרה בכלי — נסה שוב.')); }
    } catch (e) {
      setUploadError(toUserMessage(e, 'שמירת התמונה נכשלה — נסה שוב.'));
    } finally { setUploading(false); }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    await uploadBlob(file, file.name);
  }

  async function handleCapture(blob: Blob) {
    setCameraOpen(false);
    await uploadBlob(blob, `equipment_${Date.now()}.jpg`);
  }

  return (
    <>
      <div className="flex-shrink-0">
        <div className="relative w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center">
        {imgSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imgSrc}
            alt="תמונת ציוד"
            className="w-14 h-14 rounded-xl object-cover cursor-pointer"
            onClick={() => setLightboxOpen(true)}
          />
        ) : (
          <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        )}
        {/* כפתור מצלמה */}
        <button
          type="button"
          onClick={() => setCameraOpen(true)}
          disabled={uploading}
          className="absolute -bottom-1 -left-1 w-6 h-6 bg-white border border-gray-200 rounded-full flex items-center justify-center shadow-sm hover:bg-gray-50 disabled:opacity-50"
          title="צלם תמונה"
        >
          {uploading ? (
            <span className="w-3 h-3 border border-orange-500 border-t-transparent rounded-full animate-spin" />
          ) : (
            <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          )}
        </button>
        {/* כפתור גלריה */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="absolute -top-1 -left-1 w-5 h-5 bg-gray-100 border border-gray-200 rounded-full flex items-center justify-center shadow-sm hover:bg-gray-200 disabled:opacity-50"
          title="העלה מהגלריה"
        >
          <svg className="w-2.5 h-2.5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
        </button>
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleUpload} />
        </div>
        <ViewPhotoLink path={imageUrl} title="תמונת ציוד" />
        {uploadError && <p role="alert" className="text-xs text-red-600 mt-1 text-center">{uploadError}</p>}
      </div>

      {cameraOpen && (
        <CameraCapture
          title="צילום ציוד"
          shape="object"
          onCapture={handleCapture}
          onClose={() => setCameraOpen(false)}
        />
      )}

      {lightboxOpen && imgSrc && (
        <div
          className="fixed inset-0 z-50 bg-black bg-opacity-80 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imgSrc}
            alt="תמונת ציוד"
            className="max-w-full max-h-full rounded-xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            className="absolute top-4 left-4 text-white bg-black bg-opacity-50 rounded-full w-10 h-10 flex items-center justify-center hover:bg-opacity-70"
            onClick={() => setLightboxOpen(false)}
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
}

// ─── כרטיס קובץ ציוד (רישיון / תסקיר) ────────────────────────────
function EquipmentFileCard({
  equipmentId,
  label,
  fileField,
  fileUrl,
  expiry,
  isPending,
  required,
  status,
  onExpiryChange,
  onFileUploaded,
  onFileDeleted,
  notRequired,
}: {
  equipmentId: string;
  label: string;
  fileField: FileField;
  fileUrl: string | null;
  expiry: string;
  isPending: boolean;
  required: boolean;
  status: import('@/types').DocumentStatus;
  onExpiryChange: (v: string) => void;
  onFileUploaded: (url: string) => void;
  onFileDeleted: () => void;
  notRequired?: NotRequiredToggle;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  // FileUploadZone remembers the last uploaded name; remount it after a delete so a deleted
  // file is not shown as present (found in the live check, 2026-12-20)
  const [zoneKey, setZoneKey] = useState(0);

  async function handleFileUploaded(path: string) {
    setError('');
    try {
      const res = await fetch(`/api/heavy-equipment/${equipmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [fileField]: path }),
      });
      if (res.ok) onFileUploaded(path);
      else { const d = await res.json().catch(() => ({})); setError(toUserMessage(d.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); }
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); }
  }

  async function handleDelete() {
    if (!confirm('למחוק את הקובץ?')) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(`/api/heavy-equipment/${equipmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [fileField]: null }),
      });
      if (res.ok) { setZoneKey((k) => k + 1); onFileDeleted(); }
      else { const d = await res.json().catch(() => ({})); setError(toUserMessage(d.error, 'המחיקה לא בוצעה — נסה שוב בעוד רגע.')); }
    } catch { setError(connectionErrorMessage()); }
    finally { setDeleting(false); }
  }

  function handleView() {
    if (fileUrl) openStoredFile(fileUrl);
  }

  return (
    <div className={`bg-white rounded-xl border p-4 ${isPending ? 'border-orange-300' : 'border-gray-200'}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className="font-medium text-gray-900">{label}</h3>
          {!required && !notRequired && <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">אופציונלי</span>}
        </div>
        <StatusBadge status={status} size="sm" />
      </div>

      <div className="flex items-center gap-2 mb-3">
        <label className="text-sm text-gray-500 whitespace-nowrap">{notRequired ? 'תאריך תפוגה:' : 'תוקף:'}</label>
        <input
          type="date" aria-label={`תוקף ${label}`} value={expiry} onChange={(e) => onExpiryChange(e.target.value)}
          className={`flex-1 px-2 py-1 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 ${isPending ? 'border-orange-300' : 'border-gray-200'}`}
          dir="ltr"
        />
      </div>

      {(error || notRequired?.error) && <p role="alert" className="text-xs text-red-600 mb-2">{error || notRequired?.error}</p>}

      <div className="space-y-2">
        <FileUploadZone
          key={zoneKey}
          ariaLabel={label}
          folder="heavy-equipment"
          onUploaded={handleFileUploaded}
          currentFileName={fileUrl ? 'קובץ קיים' : undefined}
        />
        {(fileUrl || notRequired) && (
          <div className="flex flex-wrap items-center gap-2">
            {fileUrl && (
              <>
                <button onClick={handleView} className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50">
                  צפה
                </button>
                <DownloadFileButton path={fileUrl} className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50" />
                <button onClick={handleDelete} disabled={deleting} className="text-sm text-red-400 hover:text-red-600 disabled:opacity-50">
                  {deleting ? 'מוחק...' : 'מחק'}
                </button>
              </>
            )}
            {notRequired && <NotRequiredButton {...notRequired} />}
          </div>
        )}
      </div>
    </div>
  );
}

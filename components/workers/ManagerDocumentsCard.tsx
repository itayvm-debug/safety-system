'use client';

import { useState } from 'react';
import FileUploadZone from '@/components/FileUploadZone';
import { ManagerLicense } from '@/types';
import { getDocumentStatus } from '@/lib/documents/status';
import StatusBadge from '@/components/StatusBadge';
import { formatDateSafe } from '@/lib/utils/date';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import DownloadFileButton from '@/components/DownloadFileButton';
import { FOREMAN_REGISTRY_TYPE, FOREMAN_REGISTRY_YEARS } from '@/lib/compliance/foreman';

interface Props {
  workerId: string;
  /** רישיונות מנהל — state מוחזק ב-WorkerDetail כדי שסטטוס העובד בכותרת יתעדכן */
  licenses: ManagerLicense[];
  onLicensesChange: (update: (prev: ManagerLicense[]) => ManagerLicense[]) => void;
}

const DRIVING_LICENSE_TYPE = 'רישיון נהיגה';

export default function ManagerDocumentsCard({ workerId, licenses, onLicensesChange: setLicenses }: Props) {

  const drivingLicenses = licenses.filter((l) => l.license_type === DRIVING_LICENSE_TYPE);
  const registry = licenses.filter((l) => l.license_type === FOREMAN_REGISTRY_TYPE);

  function updateLicense(updated: ManagerLicense) {
    setLicenses((prev) => prev.map((l) => l.id === updated.id ? updated : l));
  }
  function deleteLicense(id: string) {
    setLicenses((prev) => prev.filter((l) => l.id !== id));
  }
  function addLicense(item: ManagerLicense) {
    setLicenses((prev) => [item, ...prev]);
  }

  return (
    <div className="space-y-5">

      {/* רישום במרשם מנהלי עבודה — חובה, תוקף 5 שנים (תקנות 3, 3א) */}
      <div>
        <h2 className="text-sm font-semibold text-gray-700 mb-1">{FOREMAN_REGISTRY_TYPE}</h2>
        <p className="text-xs text-gray-400 mb-2">חובה. הרישום בתוקף {FOREMAN_REGISTRY_YEARS} שנים — יש להזין את תאריך התוקף שבתעודה.</p>
        <div className="space-y-2">
          {registry.map((lic) => (
            <ManagerFileRow
              key={lic.id}
              id={lic.id}
              label={FOREMAN_REGISTRY_TYPE}
              fileUrl={lic.file_url}
              expiryDate={lic.expiry_date}
              apiPath="manager-licenses"
              required={true}
              requiresExpiry={true}
              onDeleted={deleteLicense}
              onUpdated={(item) => updateLicense(item as ManagerLicense)}
            />
          ))}
          {registry.length === 0 && (
            <AddSingleLicenseButton
              workerId={workerId}
              licenseType={FOREMAN_REGISTRY_TYPE}
              expiryRequired={true}
              onAdded={addLicense}
            />
          )}
        </div>
      </div>

      {/* רישיון נהיגה */}
      <div>
        <h2 className="text-sm font-semibold text-gray-700 mb-2">רישיון נהיגה</h2>
        <div className="space-y-2">
          {drivingLicenses.map((lic) => (
            <ManagerFileRow
              key={lic.id}
              id={lic.id}
              label="רישיון נהיגה"
              fileUrl={lic.file_url}
              expiryDate={lic.expiry_date}
              apiPath="manager-licenses"
              required={true}
              onDeleted={deleteLicense}
              onUpdated={(item) => updateLicense(item as ManagerLicense)}
            />
          ))}
          {drivingLicenses.length === 0 && (
            <AddSingleLicenseButton
              workerId={workerId}
              licenseType={DRIVING_LICENSE_TYPE}
              onAdded={addLicense}
            />
          )}
        </div>
      </div>

    </div>
  );
}

// ── הוספת רישיון נהיגה (כפתור) ──────────────────────────────────
function AddSingleLicenseButton({
  workerId, licenseType, onAdded, expiryRequired = false,
}: {
  workerId: string; licenseType: string; onAdded: (l: ManagerLicense) => void; expiryRequired?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSave() {
    if (expiryRequired && !expiryDate) { setError('יש להזין תאריך תוקף'); return; }
    setSaving(true); setError('');
    try {
      const res = await fetch('/api/manager-licenses', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worker_id: workerId, license_type: licenseType, expiry_date: expiryDate || null }),
      });
      const data = await res.json();
      if (!res.ok) { setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); return; }
      onAdded(data); setOpen(false);
    } catch { setError(connectionErrorMessage()); } finally { setSaving(false); }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className="w-full border border-dashed border-gray-300 rounded-xl py-2 text-sm text-gray-400 hover:border-orange-400 hover:text-orange-500 transition-colors">
        + הוסף {licenseType}
      </button>
    );
  }

  return (
    <div className="bg-white border border-orange-200 rounded-xl p-3 space-y-2">
      <div className="flex items-center gap-2">
        <label className="text-xs text-gray-500 whitespace-nowrap">תאריך תוקף:</label>
        <input type="date" aria-label="תאריך תוקף הרישיון" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)}
          className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" dir="ltr" />
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button onClick={() => setOpen(false)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">ביטול</button>
        <button onClick={handleSave} disabled={saving}
          className="px-5 py-1.5 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {saving ? 'שומר...' : 'הוסף'}
        </button>
      </div>
    </div>
  );
}

// ── שורת מסמך כללית (קובץ + תוקף) ──────────────────────────────
function ManagerFileRow({
  id, label, fileUrl, expiryDate, apiPath, required, requiresExpiry, onDeleted, onUpdated,
}: {
  id: string; label: string; fileUrl: string | null; expiryDate: string | null;
  apiPath: string; required: boolean; requiresExpiry?: boolean;
  onDeleted: (id: string) => void;
  onUpdated: (item: ManagerLicense) => void;
}) {
  const [opening, setOpening] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // אותו כלל כמו המנוע (getWorkerStatus / buildWorkerIssues): תאריך תוקף חובה רק אם הוזן
  const status = getDocumentStatus(fileUrl, expiryDate, required, requiresExpiry ?? !!expiryDate);

  async function handleFileUploaded(path: string) {
    setError('');
    try {
      const res = await fetch(`/api/${apiPath}/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_url: path }),
      });
      const data = await res.json();
      if (res.ok) onUpdated(data); else setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.'));
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); }
  }

  async function handleView() {
    if (!fileUrl) return;
    setOpening(true);
    try {
      const res = await fetch(`/api/signed-url?path=${encodeURIComponent(fileUrl)}`);
      const d = await res.json();
      if (d.url) window.open(d.url, '_blank');
    } finally { setOpening(false); }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/${apiPath}/${id}`, { method: 'DELETE' });
      if (res.ok) onDeleted(id); else setError('המחיקה לא בוצעה — נסה שוב בעוד רגע.');
    } finally { setDeleting(false); }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-gray-900 text-sm">{label}</span>
          {!required && <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">אופציונלי</span>}
          {expiryDate && formatDateSafe(expiryDate) && (
            <span className="text-xs text-gray-400">תוקף: {formatDateSafe(expiryDate)}</span>
          )}
        </div>
        <StatusBadge status={status} size="sm" />
      </div>
      {error && <p role="alert" className="text-xs text-red-600 mb-1">{error}</p>}
      <div className="space-y-2">
        <FileUploadZone
          ariaLabel={label}
          folder="documents"
          onUploaded={handleFileUploaded}
          currentFileName={fileUrl ? 'קובץ קיים' : undefined}
        />
        <div className="flex items-center gap-2">
          {fileUrl && (
            <button onClick={handleView} disabled={opening} className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50">
              {opening ? 'פותח...' : 'צפה'}
            </button>
          )}
          {fileUrl && <DownloadFileButton path={fileUrl} className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50" />}
          {confirmDelete ? (
            <span className="flex items-center gap-2">
              <span className="text-xs text-gray-600">למחוק?</span>
              <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="text-xs text-gray-500 hover:text-gray-700">ביטול</button>
              <button onClick={handleDelete} disabled={deleting} className="text-sm text-red-600 font-medium hover:text-red-800 disabled:opacity-50">
                {deleting ? '...' : 'מחק'}
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirmDelete(true)} disabled={deleting} className="text-sm text-red-400 hover:text-red-600 disabled:opacity-50">
              מחק
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

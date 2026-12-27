'use client';

import { useState } from 'react';
import { ProfessionalLicense } from '@/types';
import { getProfessionalLicenseStatus } from '@/lib/documents/status';
import StatusBadge from '@/components/StatusBadge';
import FileUploadZone from '@/components/FileUploadZone';
import { formatDateSafe } from '@/lib/utils/date';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import DownloadFileButton from '@/components/DownloadFileButton';
import { openStoredFile } from '@/lib/storage/file-viewer';
import { DRIVING_LICENSE_CLASSES, isDrivingLicense, licenseTypeLabel } from '@/lib/workers/driving-license';

/** היתרים — לא רישיון נהיגה, אפשר לרשום כמה */
const PERMITS = ['היתר מלגזה', 'היתר מכונה ניידת', 'היתר צמ"ה', 'מפעיל במת הרמה'];

const PROFESSIONAL_LICENSES = [
  'חשמלאי עוזר', 'חשמלאי מעשי', 'חשמלאי מוסמך', 'חשמלאי ראשי', 'מהנדס חשמל',
  'מנהל עבודה', 'עוזר בטיחות', 'ממונה בטיחות',
  'מנופאי', 'אתת', 'רתך', 'מפעיל עגורן', 'עובד גז', 'מפעיל ציוד מכני',
];

interface Props {
  workerId: string;
  /** רשימת הרישיונות — state מוחזק ב-WorkerDetail כדי שסטטוס העובד בכותרת יתעדכן */
  licenses: ProfessionalLicense[];
  onLicensesChange: (update: (prev: ProfessionalLicense[]) => ProfessionalLicense[]) => void;
}

export default function ProfessionalLicensesCard({ workerId, licenses, onLicensesChange: setLicenses }: Props) {
  const [adding, setAdding] = useState(false);

  return (
    <div className="space-y-3">
      {licenses.map((lic) => (
        <LicenseRow
          key={lic.id}
          license={lic}
          onDeleted={(id) => setLicenses((prev) => prev.filter((l) => l.id !== id))}
          onUpdated={(upd) => setLicenses((prev) => prev.map((l) => l.id === upd.id ? upd : l))}
        />
      ))}
      {adding ? (
        <AddLicenseForm
          workerId={workerId}
          hasDrivingLicense={licenses.some((l) => isDrivingLicense(l.license_type))}
          onAdded={(lic) => { setLicenses((prev) => [lic, ...prev]); setAdding(false); }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="w-full border border-dashed border-gray-300 rounded-xl py-3 text-sm text-gray-400 hover:border-orange-400 hover:text-orange-500 transition-colors"
        >
          + הוסף רישיון מקצועי
        </button>
      )}
    </div>
  );
}

function LicenseRow({
  license,
  onDeleted,
  onUpdated,
}: {
  license: ProfessionalLicense;
  onDeleted: (id: string) => void;
  onUpdated: (lic: ProfessionalLicense) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);

  // אותו כלל כמו המנוע: קובץ חובה; תאריך תוקף חובה רק אם הוזן
  const status = getProfessionalLicenseStatus(license);

  function handleView() {
    if (license.file_url) openStoredFile(license.file_url);
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/professional-licenses/${license.id}`, { method: 'DELETE' });
      if (res.ok) onDeleted(license.id);
      else setError('המחיקה לא בוצעה — נסה שוב בעוד רגע.');
    } finally { setDeleting(false); }
  }

  async function handleFileUploaded(path: string) {
    setUploading(true); setError('');
    try {
      const res = await fetch(`/api/professional-licenses/${license.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_url: path }),
      });
      const data = await res.json();
      // קובץ חדש במקום קודם = חידוש: מבקשים גם את התוקף החדש
      if (res.ok) { onUpdated(data); if (license.file_url) setEditing(true); }
      else setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.'));
    } catch (e) { setError(toUserMessage(e, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); } finally { setUploading(false); }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-2 gap-3">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <h2 className="font-medium text-gray-900 truncate">{licenseTypeLabel(license.license_type)}</h2>
          {license.license_number && (
            <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded shrink-0" dir="ltr">{license.license_number}</span>
          )}
          {license.expiry_date && formatDateSafe(license.expiry_date) && (
            <span className="text-xs text-gray-400 shrink-0">תוקף: {formatDateSafe(license.expiry_date)}</span>
          )}
        </div>
        <StatusBadge status={status} size="sm" />
      </div>
      {license.notes && <p className="text-xs text-gray-400 mb-2">{license.notes}</p>}
      {error && <p role="alert" className="text-xs text-red-600 mb-2">{error}</p>}
      {editing && <EditLicenseForm license={license} onSaved={(l) => { onUpdated(l); setEditing(false); }} onCancel={() => setEditing(false)} />}
      <div className="space-y-2">
        <FileUploadZone
          ariaLabel={`רישיון ${licenseTypeLabel(license.license_type)}`}
          folder="documents"
          onUploaded={(path) => handleFileUploaded(path)}
          currentFileName={license.file_url ? 'קובץ קיים' : undefined}
          disabled={uploading}
        />
        <div className="flex items-center gap-2 flex-wrap">
          {license.file_url ? (
            <button onClick={handleView} className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50">
              צפה במסמך
            </button>
          ) : (
            <span className="text-sm text-amber-600 font-medium">⚠ חסר מסמך</span>
          )}
          {license.file_url && <DownloadFileButton path={license.file_url} className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50" />}
          {!editing && (
            <button onClick={() => setEditing(true)} className="text-sm text-gray-500 hover:text-gray-700">עדכן פרטים</button>
          )}
          {confirmDelete ? (
            <span className="flex items-center gap-2">
              <span className="text-xs text-gray-600">למחוק?</span>
              <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="text-xs text-gray-500 hover:text-gray-700">ביטול</button>
              <button onClick={handleDelete} disabled={deleting} className="text-sm text-red-600 font-medium hover:text-red-800 disabled:opacity-50">
                {deleting ? 'מוחק...' : 'מחק'}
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

/** עדכון תוקף (וברישיון נהיגה גם דרגה) — חידוש רישיון בלי לרשום אותו פעם שנייה. */
function EditLicenseForm({ license, onSaved, onCancel }: {
  license: ProfessionalLicense; onSaved: (lic: ProfessionalLicense) => void; onCancel: () => void;
}) {
  const [expiryDate, setExpiryDate] = useState(license.expiry_date ?? '');
  const [type, setType] = useState(licenseTypeLabel(license.license_type));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const classes = DRIVING_LICENSE_CLASSES.includes(licenseTypeLabel(license.license_type)) ? DRIVING_LICENSE_CLASSES : [license.license_type, ...DRIVING_LICENSE_CLASSES];

  async function save() {
    if (!expiryDate) { setError('יש להזין תאריך תוקף'); return; }
    setSaving(true); setError('');
    try {
      const res = await fetch(`/api/professional-licenses/${license.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiry_date: expiryDate, ...(type !== license.license_type ? { license_type: type } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) { setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); return; }
      onSaved(data);
    } catch { setError(connectionErrorMessage()); } finally { setSaving(false); }
  }

  const field = 'mt-1 block w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400';
  return (
    <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 mb-2 space-y-2">
      {isDrivingLicense(license.license_type) && (
        <label className="block text-xs text-gray-500">דרגת הרישיון
          <select value={type} onChange={(e) => setType(e.target.value)} className={field}>
            {classes.map((c) => <option key={c} value={c}>{c === 'רישיון נהיגה' ? 'רישיון נהיגה (בלי דרגה)' : c}</option>)}
          </select>
        </label>
      )}
      <label className="block text-xs text-gray-500">תוקף חדש
        <input type="date" aria-label="תוקף חדש" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={field} dir="ltr" />
      </label>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button onClick={onCancel} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">ביטול</button>
        <button onClick={save} disabled={saving} className="px-5 py-1.5 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {saving ? 'שומר...' : 'שמור'}
        </button>
      </div>
    </div>
  );
}

function LicenseTypeSelect({
  value,
  onChange,
  hasDrivingLicense,
}: {
  value: string;
  hasDrivingLicense: boolean;
  onChange: (v: string) => void;
}) {
  const isCustom = value !== '' && ![...DRIVING_LICENSE_CLASSES, ...PERMITS, ...PROFESSIONAL_LICENSES].includes(value);
  const [custom, setCustom] = useState(isCustom ? value : '');
  const [mode, setMode] = useState<'select' | 'custom'>(isCustom ? 'custom' : 'select');

  function handleSelect(e: React.ChangeEvent<HTMLSelectElement>) {
    const v = e.target.value;
    if (v === '__other__') { setMode('custom'); onChange(custom); }
    else { setMode('select'); onChange(v); }
  }

  function handleCustom(e: React.ChangeEvent<HTMLInputElement>) {
    setCustom(e.target.value);
    onChange(e.target.value);
  }

  if (mode === 'custom') {
    return (
      <div className="flex gap-1">
        <input
          autoFocus
          type="text"
          value={custom}
          onChange={handleCustom}
          placeholder="הקלד סוג רישיון..."
          className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
        <button
          type="button"
          onClick={() => { setMode('select'); onChange(''); }}
          className="px-2 text-xs text-gray-400 hover:text-gray-600 border border-gray-200 rounded-lg"
        >
          ↩
        </button>
      </div>
    );
  }

  return (
    <select
      value={value}
      onChange={handleSelect}
      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 bg-white"
    >
      <option value="">-- בחר סוג רישיון --</option>
      {!hasDrivingLicense && (
        <optgroup label="רישיון נהיגה">
          {DRIVING_LICENSE_CLASSES.map((l) => <option key={l} value={l}>{l}</option>)}
        </optgroup>
      )}
      <optgroup label="היתרים">
        {PERMITS.map((l) => <option key={l} value={l}>{l}</option>)}
      </optgroup>
      <optgroup label="הסמכות מקצועיות">
        {PROFESSIONAL_LICENSES.map((l) => <option key={l} value={l}>{l}</option>)}
      </optgroup>
      <option value="__other__">אחר (הקלד ידנית)</option>
    </select>
  );
}

function AddLicenseForm({
  workerId,
  hasDrivingLicense,
  onAdded,
  onCancel,
}: {
  workerId: string;
  hasDrivingLicense: boolean;
  onAdded: (lic: ProfessionalLicense) => void;
  onCancel: () => void;
}) {
  const [licenseType, setLicenseType] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSave() {
    if (!licenseType.trim()) { setError('יש לבחור סוג רישיון'); return; }
    if (!expiryDate) { setError('תאריך תוקף חובה לרישיון מקצועי'); return; }
    setSaving(true); setError('');
    try {
      const res = await fetch('/api/professional-licenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worker_id: workerId,
          license_type: licenseType.trim(),
          license_number: licenseNumber.trim() || null,
          expiry_date: expiryDate || null,
          file_url: fileUrl || null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(toUserMessage(data.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); return; }
      onAdded(data);
    } catch { setError(connectionErrorMessage()); } finally { setSaving(false); }
  }

  return (
    <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-3">
      <p className="text-xs font-medium text-orange-700">הוספת רישיון מקצועי</p>

      <div>
        <label className="text-xs text-gray-500 mb-1 block">סוג הרישיון <span className="text-red-500">*</span></label>
        <LicenseTypeSelect value={licenseType} onChange={setLicenseType} hasDrivingLicense={hasDrivingLicense} />
        {hasDrivingLicense && <p className="mt-1 text-xs text-gray-500">רישיון נהיגה כבר רשום. לחידוש: &quot;עדכן פרטים&quot; ברישיון הקיים.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-gray-500 mb-1 block">מספר רישיון</label>
          <input aria-label="מספר רישיון"
            type="text"
            value={licenseNumber}
            onChange={(e) => setLicenseNumber(e.target.value)}
            placeholder="אופציונלי"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            dir="ltr"
          />
        </div>
        <div>
          <label className="text-xs text-gray-500 mb-1 block">תאריך תוקף <span className="text-red-500">*</span></label>
          <input
            type="date" aria-label="תאריך תוקף הרישיון"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            dir="ltr"
          />
        </div>
      </div>

      <div>
        <label className="text-xs text-gray-500 mb-1 block">הערות</label>
        <input aria-label="הערות"
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="אופציונלי"
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </div>

      <FileUploadZone
        folder="documents"
        label="מסמך רישיון"
        onUploaded={(path) => setFileUrl(path)}
      />

      {error && <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>}

      <div className="flex gap-2">
        <button onClick={onCancel} className="px-4 py-2 text-sm border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50">
          ביטול
        </button>
        <button
          onClick={handleSave}
          disabled={!licenseType.trim() || !expiryDate || saving}
          className="px-6 py-2 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? 'שומר...' : 'הוסף רישיון'}
        </button>
      </div>
    </div>
  );
}

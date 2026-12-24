'use client';

/**
 * תמצית מידע לעובד (תקנה 7): סטטוס, המסמך האחרון, ומסירה בלי תדריך כללי חדש (חתימה במערכת או העלאת מסמך).
 * עם תדריך כללי חדש התמצית נחתמת יחד איתו — SafetyBriefingCard.
 */
import { useState } from 'react';
import { BRIEFING_LANGUAGE_LABELS, type BriefingLanguage, type WorkerInfoSummary, type WorkerWithDocuments } from '@/types';
import StatusBadge from '@/components/StatusBadge';
import DownloadFileButton from '@/components/DownloadFileButton';
import FileUploadZone from '@/components/FileUploadZone';
import SignaturePad from '@/components/documents/SignaturePad';
import InstructorSelect, { type SelectedInstructor } from '@/components/briefings/InstructorSelect';
import OccupationPicker from '@/components/briefings/OccupationPicker';
import InfoSummaryView, { SummaryAcknowledgment } from '@/components/briefings/InfoSummaryView';
import { getInfoSummaryState, INFO_SUMMARY_LABEL, infoSummaryProblem, suggestedOccupations } from '@/lib/compliance/info-summary';
import { occupationLabels } from '@/lib/briefings/info-summary/catalog';
import { recordInfoSummary, saveSignedInfoSummary } from '@/lib/briefings/info-summary/document';
import { openStoredFile } from '@/lib/storage/file-viewer';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import { formatDateIL } from '@/lib/utils/date';
import { todayIsrael } from '@/lib/validation/fields';

interface Props {
  worker: WorkerWithDocuments;
  summaries: WorkerInfoSummary[];
  onChange: (update: (prev: WorkerInfoSummary[]) => WorkerInfoSummary[]) => void;
}

type Mode = null | 'choose' | 'system' | 'external';

export default function InfoSummaryCard({ worker, summaries, onChange }: Props) {
  const [mode, setMode] = useState<Mode>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const current = { profession: worker.profession, worker_info_summaries: summaries };
  const state = getInfoSummaryState(current);
  const s = state.summary;

  function saved(row: WorkerInfoSummary) { onChange((prev) => [row, ...prev]); setMode(null); }

  async function remove(id: string) {
    setDeleting(true); setError('');
    try {
      const res = await fetch(`/api/info-summaries/${id}`, { method: 'DELETE' });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setError(toUserMessage(d.error, 'המחיקה לא בוצעה — נסה שוב.')); return; }
      onChange((prev) => prev.filter((x) => x.id !== id));
      setConfirmDelete(false);
    } catch { setError(connectionErrorMessage()); } finally { setDeleting(false); }
  }

  return (
    <div className="mt-3 rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-medium text-gray-900">{INFO_SUMMARY_LABEL}</h2>
        <StatusBadge status={state.status} size="sm" />
      </div>
      {s ? (
        <div className="mb-3 space-y-0.5 text-sm text-gray-500">
          <p>נמסרה: {formatDateIL(s.given_at)}</p>
          {state.expiry && <p>תוקף עד: {formatDateIL(state.expiry)}</p>}
          <p>עבודות: {occupationLabels(s.occupations)}</p>
          <p>שפה: {BRIEFING_LANGUAGE_LABELS[s.language]}</p>
          {s.conducted_by && <p>מדריך: {s.conducted_by}</p>}
          {state.reason === 'profession_changed' && (
            <p className="text-red-700">{infoSummaryProblem(state, worker.profession)}. יש למסור תמצית חדשה.</p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => openStoredFile(s.file_url)} className="text-xs text-orange-500 hover:text-orange-600">צפה במסמך</button>
            <DownloadFileButton path={s.file_url} label="הורד מסמך" />
            {confirmDelete ? (
              <span className="flex items-center gap-2 text-xs">
                <span className="text-gray-600">למחוק את הרשומה?</span>
                <button type="button" onClick={() => setConfirmDelete(false)} disabled={deleting} className="text-gray-500">ביטול</button>
                <button type="button" onClick={() => void remove(s.id)} disabled={deleting} className="font-medium text-red-600">{deleting ? 'מוחק...' : 'מחק'}</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="text-xs text-red-400 hover:text-red-600">מחק רשומה</button>
            )}
          </div>
        </div>
      ) : (
        <p className="mb-3 text-sm text-gray-500">עוד לא נמסרה. בתדריך חדש מהמערכת היא נחתמת יחד עם התדריך.</p>
      )}
      {error && <p role="alert" className="mb-2 text-xs text-red-600">{error}</p>}

      {mode === null && (
        <button type="button" onClick={() => setMode('choose')}
          className="rounded-lg border border-orange-200 px-3 py-1.5 text-sm text-orange-500 hover:bg-orange-50">
          {s ? 'מסור תמצית חדשה' : 'מסור תמצית בלי תדריך'}
        </button>
      )}
      {mode === 'choose' && (
        <div className="space-y-2 border-t border-gray-100 pt-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode('system')} className="flex-1 rounded-xl border-2 border-orange-200 py-2.5 text-sm font-medium text-orange-600 hover:bg-orange-50">חתימה במערכת</button>
            <button type="button" onClick={() => setMode('external')} className="flex-1 rounded-xl border-2 border-gray-200 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50">העלאת מסמך חתום</button>
          </div>
          <button type="button" onClick={() => setMode(null)} className="text-xs text-gray-500">ביטול</button>
        </div>
      )}
      {mode === 'system' && <SignFlow worker={worker} initial={suggestedOccupations(current)} lastLanguage={s?.language ?? null} onClose={() => setMode(null)} onSaved={saved} />}
      {mode === 'external' && <UploadForm worker={worker} initial={suggestedOccupations(current)} onClose={() => setMode(null)} onSaved={saved} />}
    </div>
  );
}

function LanguagePicker({ value, onChange }: { value: BriefingLanguage | ''; onChange: (l: BriefingLanguage) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-gray-700">שפה שהעובד מבין</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.entries(BRIEFING_LANGUAGE_LABELS) as [BriefingLanguage, string][]).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
            className={`rounded-lg border py-2 text-sm font-medium ${value === key ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SignFlow({ worker, initial, lastLanguage, onClose, onSaved }: {
  worker: WorkerWithDocuments; initial: string[]; lastLanguage: BriefingLanguage | null;
  onClose: () => void; onSaved: (s: WorkerInfoSummary) => void;
}) {
  const [step, setStep] = useState<'details' | 'read' | 'sign'>('details');
  const [language, setLanguage] = useState<BriefingLanguage | ''>(lastLanguage ?? '');
  const [occupations, setOccupations] = useState(initial);
  const [instructor, setInstructor] = useState<SelectedInstructor | null>(null);
  const [signature, setSignature] = useState('');
  const [textReady, setTextReady] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  function next() {
    if (!language) { setError('יש לבחור שפה'); return; }
    if (occupations.length === 0) { setError('יש לסמן לפחות עבודה אחת'); return; }
    if (!instructor) { setError('יש לבחור מדריך'); return; }
    setError(''); setStep('read');
  }
  async function save() {
    setError(''); setStatus('שומר...');
    try {
      onSaved(await saveSignedInfoSummary({
        worker, language: language as BriefingLanguage, occupations, instructor: instructor!, signatureDataUrl: signature,
      }, setStatus));
    } catch (e) {
      setError(toUserMessage(e, 'שמירת תמצית המידע נכשלה — נסה שוב.'));
      setStatus('');
    }
  }

  return (
    <div className="space-y-4 border-t border-gray-100 pt-3">
      {step === 'details' && (
        <>
          <LanguagePicker value={language} onChange={setLanguage} />
          <OccupationPicker value={occupations} onChange={setOccupations} />
          <InstructorSelect id="is-instructor" value={instructor} onChange={setInstructor} />
          {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={next} className="rounded-lg bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600">המשך לתמצית ←</button>
            <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">ביטול</button>
          </div>
        </>
      )}
      {step === 'read' && language && (
        <InfoSummaryView language={language} occupations={occupations} onContinue={() => setStep('sign')} onBack={() => setStep('details')} />
      )}
      {step === 'sign' && language && (
        <>
          <SummaryAcknowledgment language={language} occupations={occupations} onReady={setTextReady} />
          <div>
            <p className="mb-1 text-sm font-medium text-gray-700">חתימת העובד</p>
            <SignaturePad onCapture={setSignature} />
          </div>
          {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => void save()} disabled={!signature || !textReady || !!status}
              className="rounded-lg bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50">{status || 'סיום ושמירה'}</button>
            <button type="button" onClick={() => { setSignature(''); setStep('read'); }} disabled={!!status} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">חזרה</button>
          </div>
        </>
      )}
    </div>
  );
}

function UploadForm({ worker, initial, onClose, onSaved }: {
  worker: WorkerWithDocuments; initial: string[]; onClose: () => void; onSaved: (s: WorkerInfoSummary) => void;
}) {
  const today = todayIsrael();
  const [date, setDate] = useState(today);
  const [language, setLanguage] = useState<BriefingLanguage | ''>('');
  const [occupations, setOccupations] = useState(initial);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!language) { setError('יש לבחור שפה'); return; }
    if (occupations.length === 0) { setError('יש לסמן לפחות עבודה אחת'); return; }
    if (!fileUrl) { setError('יש להעלות את המסמך החתום'); return; }
    setBusy(true); setError('');
    try {
      onSaved(await recordInfoSummary({
        worker_id: worker.id, mode: 'external', occupations, language, instructor_id: null, file_url: fileUrl, given_at: date,
      }));
    } catch (e) {
      setError(toUserMessage(e, 'שמירת תמצית המידע נכשלה — נסה שוב.'));
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3 border-t border-gray-100 pt-3">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-gray-700">תאריך המסירה</span>
        <input type="date" aria-label="תאריך המסירה" dir="ltr" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <span className="mt-1 block text-xs text-gray-500">התמצית בתוקף שנה מתאריך המסירה.</span>
      </label>
      <LanguagePicker value={language} onChange={setLanguage} />
      <OccupationPicker value={occupations} onChange={setOccupations} title="אילו עבודות כתובות במסמך?" />
      <FileUploadZone ariaLabel="מסמך תמצית מידע חתום" folder="documents" onUploaded={(p) => setFileUrl(p)} currentFileName={fileUrl ? 'קובץ הועלה' : undefined} />
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => void save()} disabled={busy} className="rounded-lg bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50">{busy ? 'שומר...' : 'שמור תמצית'}</button>
        <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">ביטול</button>
      </div>
    </div>
  );
}

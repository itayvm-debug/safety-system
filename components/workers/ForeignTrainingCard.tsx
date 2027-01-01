'use client';

import CountrySelect from './CountrySelect';
import { CITIZENSHIP_LABEL } from '@/lib/workers/country';
/**
 * הדרכה נוספת לעובד זר — תקנה 3א (הוראת שעה 16.10.2026–15.10.2028): 8 שעות לפחות, בשפתו, במוסד מוכר.
 * הסטטוס והמועד מחושבים במקור אחד (lib/compliance/foreign-training.ts), כמו בכותרת וב"דורש טיפול".
 */
import { useState } from 'react';
import type { ForeignWorkerTraining, WorkerWithDocuments } from '@/types';
import FileUploadZone from '@/components/FileUploadZone';
import StatusBadge from '@/components/StatusBadge';
import DownloadFileButton from '@/components/DownloadFileButton';
import { FT_MIN_HOURS, getForeignTrainingState } from '@/lib/compliance/foreign-training';
import { formatDateIL } from '@/lib/utils/date';
import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';

interface Props {
  worker: WorkerWithDocuments;
  trainings: ForeignWorkerTraining[];
  onTrainingsChange: (update: (prev: ForeignWorkerTraining[]) => ForeignWorkerTraining[]) => void;
  firstEntryDate: string | null;
  citizenship: string | null;
  onEntryChange: (v: { first_entry_date: string | null; citizenship: string | null }) => void;
}

async function send(url: string, method: string, body?: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; userMessage: string }> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, userMessage: connectionErrorMessage() };
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) return { ok: false, userMessage: toUserMessage(data.error as string | undefined, 'השמירה נכשלה — נסה שוב.') };
  return { ok: true, data };
}

export default function ForeignTrainingCard({ worker, trainings, onTrainingsChange, firstEntryDate, citizenship, onEntryChange }: Props) {
  const state = getForeignTrainingState({
    ...worker,
    first_entry_date: firstEntryDate,
    foreign_worker_trainings: trainings,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-gray-500 leading-relaxed">
          תקנה 3א (הוראת שעה עד 15.10.2028): 8 שעות לפחות, בשפת העובד, במוסד מוכר. אין להעסיק בבנייה
          אחרי חודש מהכניסה הראשונה לישראל בלי ההדרכה.
        </p>
        <StatusBadge status={state.status} size="sm" />
      </div>

      {state.reason === 'company_exempt' && (
        <p className="text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-700">
          החברה פטורה זמנית מהדרישה{worker.foreign_training_exempt_reason ? `: ${worker.foreign_training_exempt_reason}` : '.'}
          {' '}הנתונים נשמרים, ויחזרו להיבדק כשהפטור יוסר.
        </p>
      )}
      {state.reason === 'veteran' && (
        <p className="text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-700">
          פטור: עבד אצל המעביד לפני 16.10.2026, וב-14.7.2026 כבר חלפו 18 חודשים מכניסתו הראשונה.
        </p>
      )}
      {state.reason === 'pending' && state.deadline && (
        <p className={`text-sm rounded-lg px-3 py-2 border ${state.status === 'expiring_soon' ? 'bg-yellow-50 border-yellow-200 text-yellow-800' : 'bg-blue-50 border-blue-100 text-blue-800'}`}>
          נדרשת עד {formatDateIL(state.deadline)}.
        </p>
      )}
      {state.reason === 'overdue' && state.deadline && (
        <p className="text-sm bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2">
          המועד עבר ({formatDateIL(state.deadline)}). אין להעסיק את העובד בבנייה עד שיעבור את ההדרכה.
        </p>
      )}

      <EntryFields workerId={worker.id} firstEntryDate={firstEntryDate} citizenship={citizenship} onSaved={onEntryChange} />

      <div>
        <h2 className="text-sm font-semibold text-gray-700 mb-2">אישור ההדרכה</h2>
        {trainings.length > 0 ? (
          <div className="space-y-2">
            {trainings.map((t) => (
              <TrainingRow key={t.id} training={t} onDeleted={(id) => onTrainingsChange((prev) => prev.filter((x) => x.id !== id))} />
            ))}
          </div>
        ) : (
          <AddTraining workerId={worker.id} onAdded={(t) => onTrainingsChange((prev) => [t, ...prev])} />
        )}
      </div>
    </div>
  );
}

function EntryFields({ workerId, firstEntryDate, citizenship, onSaved }: {
  workerId: string; firstEntryDate: string | null; citizenship: string | null;
  onSaved: (v: { first_entry_date: string | null; citizenship: string | null }) => void;
}) {
  const [entry, setEntry] = useState(firstEntryDate ?? '');
  const [cit, setCit] = useState(citizenship ?? '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = entry !== (firstEntryDate ?? '') || cit !== (citizenship ?? '');

  async function save() {
    setSaving(true); setMsg(null);
    const r = await send(`/api/workers/${workerId}/foreign-training`, 'PATCH', { first_entry_date: entry || null, citizenship: cit || null });
    setSaving(false);
    if (!r.ok) { setMsg({ ok: false, text: r.userMessage }); return; }
    onSaved({ first_entry_date: (r.data.first_entry_date as string | null) ?? null, citizenship: (r.data.citizenship as string | null) ?? null });
    setMsg({ ok: true, text: 'נשמר' });
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">כניסה ראשונה לישראל</span>
        <input id="ft-entry" type="date" dir="ltr" value={entry} onChange={(e) => setEntry(e.target.value)}
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
      </label>
      <div>
        <label htmlFor="ft-citizenship" className="block text-xs text-gray-500 mb-1">{CITIZENSHIP_LABEL}</label>
        <CountrySelect id="ft-citizenship" value={cit} onChange={setCit}
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
      </div>
      <div className="sm:col-span-2 flex items-center gap-3">
        <button type="button" onClick={save} disabled={!dirty || saving}
          className="px-4 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-40">
          {saving ? 'שומר...' : 'שמור פרטים'}
        </button>
        {msg && <span className={`text-xs ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

function AddTraining({ workerId, onAdded }: { workerId: string; onAdded: (t: ForeignWorkerTraining) => void }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [institution, setInstitution] = useState('');
  const [hours, setHours] = useState(String(FT_MIN_HOURS));
  const [language, setLanguage] = useState('');
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (!fileUrl) { setError('יש להעלות את אישור ההדרכה מהמוסד.'); return; }
    setSaving(true);
    const r = await send(`/api/workers/${workerId}/foreign-training`, 'POST', {
      training_date: date, institution, hours: Number(hours), language: language || null, file_url: fileUrl,
    });
    setSaving(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onAdded(r.data as unknown as ForeignWorkerTraining);
    setOpen(false);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="w-full border border-dashed border-gray-300 rounded-xl py-2 text-sm text-gray-500 hover:border-orange-400 hover:text-orange-500">
        + הוסף אישור הדרכה
      </button>
    );
  }
  return (
    <div className="border border-orange-200 rounded-xl p-3 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-xs text-gray-500 mb-1">תאריך ההדרכה</span>
          <input id="ft-date" type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
        </label>
        <label className="block">
          <span className="block text-xs text-gray-500 mb-1">שעות</span>
          <input id="ft-hours" type="number" min={FT_MIN_HOURS} max={80} step={0.5} dir="ltr" value={hours} onChange={(e) => setHours(e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs text-gray-500 mb-1">המוסד המוכר שהעביר את ההדרכה</span>
          <input id="ft-institution" type="text" value={institution} onChange={(e) => setInstitution(e.target.value)} maxLength={200}
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs text-gray-500 mb-1">שפת ההדרכה</span>
          <input id="ft-language" type="text" value={language} onChange={(e) => setLanguage(e.target.value)} maxLength={60} placeholder="למשל: תאילנדית"
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
        </label>
      </div>
      <FileUploadZone folder="documents" ariaLabel="אישור ההדרכה הנוספת" onUploaded={(p) => setFileUrl(p)}
        currentFileName={fileUrl ? 'הקובץ הועלה' : undefined} />
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-600">ביטול</button>
        <button type="button" onClick={save} disabled={saving}
          className="px-5 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">
          {saving ? 'שומר...' : 'שמור'}
        </button>
      </div>
    </div>
  );
}

function TrainingRow({ training, onDeleted }: { training: ForeignWorkerTraining; onDeleted: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    setBusy(true);
    const r = await send(`/api/foreign-worker-trainings/${training.id}`, 'DELETE');
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onDeleted(training.id);
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-1">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-sm font-medium text-gray-900">{formatDateIL(training.training_date)} · {training.institution}</span>
        <StatusBadge status="valid" size="sm" />
      </div>
      <p className="text-xs text-gray-500">{training.hours} שעות{training.language ? ` · ${training.language}` : ''}</p>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <DownloadFileButton path={training.file_url} view="אישור הדרכה נוספת לעובד זר" className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50" />
        {confirm ? (
          <span className="flex items-center gap-2">
            <span className="text-xs text-gray-600">למחוק את הרשומה?</span>
            <button type="button" onClick={() => setConfirm(false)} className="text-xs text-gray-500">ביטול</button>
            <button type="button" onClick={remove} disabled={busy} className="text-sm text-red-600 font-medium">{busy ? '...' : 'מחק'}</button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="text-sm text-red-400 hover:text-red-600">מחק</button>
        )}
      </div>
    </div>
  );
}

'use client';

/**
 * בדיקת רופא תעסוקתי — עובד מעל גיל 50 וגם חשוף לרעש (מדיניות חברה 2026-12-15), אחת לשנה.
 * הסטטוס מחושב במקור אחד (lib/compliance/occupational-health.ts), כמו בכותרת וב"דורש טיפול".
 */
import { useState } from 'react';
import type { OccupationalHealthExam, WorkerWithDocuments } from '@/types';
import FileUploadZone from '@/components/FileUploadZone';
import StatusBadge from '@/components/StatusBadge';
import DownloadFileButton from '@/components/DownloadFileButton';
import {
  PROFESSIONS, OH_MIN_AGE_EXCLUSIVE, getOccupationalHealthState, occupationalExamExpiry, professionIsNoisy,
} from '@/lib/compliance/occupational-health';
import { formatDateIL } from '@/lib/utils/date';
import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';

export interface OccupationalFields {
  birth_year: number | null;
  profession: string | null;
  noise_exposed: boolean | null;
}

interface Props {
  worker: WorkerWithDocuments;
  fields: OccupationalFields;
  onFieldsChange: (v: OccupationalFields) => void;
  exams: OccupationalHealthExam[];
  onExamsChange: (update: (prev: OccupationalHealthExam[]) => OccupationalHealthExam[]) => void;
}

const OTHER = '__other__';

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

export default function OccupationalHealthCard({ worker, fields, onFieldsChange, exams, onExamsChange }: Props) {
  const state = getOccupationalHealthState({ ...fields, occupational_health_exams: exams });
  const sorted = exams.slice().sort((a, b) => b.exam_date.localeCompare(a.exam_date));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-gray-500 leading-relaxed">
          מדיניות החברה: עובד מעל גיל {OH_MIN_AGE_EXCLUSIVE} החשוף לרעש (למשל נגר, מסגר) — בדיקת רופא תעסוקתי אחת לשנה.
          תקנות הרעש מחייבות גם בדיקת שמיעה לפני עבודה ברעש מזיק ואחת לשנה.
        </p>
        <StatusBadge status={state.status} size="sm" />
      </div>

      {state.reason === 'no_exam' && (
        <p className="text-sm bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2">
          נדרשת בדיקת רופא תעסוקתי: העובד בן {state.age} וחשוף לרעש.
        </p>
      )}
      {(state.reason === 'expired' || state.reason === 'expiring') && state.expiry && (
        <p className={`text-sm rounded-lg px-3 py-2 border ${state.reason === 'expired' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-yellow-50 border-yellow-200 text-yellow-800'}`}>
          הבדיקה האחרונה בתוקף עד {formatDateIL(state.expiry)} — יש לקבוע בדיקה חוזרת.
        </p>
      )}
      {(state.reason === 'missing_both' || state.reason === 'missing_birth_year' || state.reason === 'missing_profession') && (
        <p className="text-sm bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-lg px-3 py-2">
          יש למלא שנת לידה ומקצוע כדי לקבוע אם נדרשת בדיקה.
        </p>
      )}
      {state.reason === 'age_under' && (
        <p className="text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-700">לא נדרשת: העובד בן {state.age}.</p>
      )}
      {state.reason === 'not_noise' && (
        <p className="text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-gray-700">לא נדרשת: העובד אינו חשוף לרעש.</p>
      )}

      <Fields workerId={worker.id} fields={fields} onSaved={onFieldsChange} />

      {(state.required || sorted.length > 0) && (
        <div>
          <h2 className="text-sm font-semibold text-gray-700 mb-2">בדיקות</h2>
          <div className="space-y-2">
            <AddExam workerId={worker.id} onAdded={(e) => onExamsChange((prev) => [e, ...prev])} />
            {sorted.map((e, i) => (
              <ExamRow key={e.id} exam={e} current={i === 0} onDeleted={(id) => onExamsChange((prev) => prev.filter((x) => x.id !== id))} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Fields({ workerId, fields, onSaved }: { workerId: string; fields: OccupationalFields; onSaved: (v: OccupationalFields) => void }) {
  const known = !fields.profession || PROFESSIONS.some((p) => p.value === fields.profession);
  const [year, setYear] = useState(fields.birth_year ? String(fields.birth_year) : '');
  const [choice, setChoice] = useState(known ? (fields.profession ?? '') : OTHER);
  const [other, setOther] = useState(known ? '' : (fields.profession ?? ''));
  const [noise, setNoise] = useState<boolean | null>(fields.noise_exposed);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const profession = choice === OTHER ? other.trim() : choice;
  const byProfession = professionIsNoisy(profession);
  const effectiveNoise = noise ?? byProfession;
  const dirty = year !== (fields.birth_year ? String(fields.birth_year) : '')
    || (profession || null) !== (fields.profession ?? null)
    || noise !== fields.noise_exposed;

  async function save() {
    setSaving(true); setMsg(null);
    const r = await send(`/api/workers/${workerId}/occupational-health`, 'PATCH', {
      birth_year: year ? Number(year) : null,
      profession: profession || null,
      noise_exposed: noise,
    });
    setSaving(false);
    if (!r.ok) { setMsg({ ok: false, text: r.userMessage }); return; }
    onSaved({
      birth_year: (r.data.birth_year as number | null) ?? null,
      profession: (r.data.profession as string | null) ?? null,
      noise_exposed: (r.data.noise_exposed as boolean | null) ?? null,
    });
    setMsg({ ok: true, text: 'נשמר' });
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">שנת לידה</span>
        <input type="number" inputMode="numeric" dir="ltr" value={year} onChange={(e) => setYear(e.target.value)} placeholder="1970"
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
      </label>
      <label className="block">
        <span className="block text-xs text-gray-500 mb-1">מקצוע</span>
        <select value={choice} onChange={(e) => { setChoice(e.target.value); setNoise(null); }}
          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400">
          <option value="">— בחר —</option>
          {PROFESSIONS.map((p) => <option key={p.value} value={p.value}>{p.value}{p.noisy ? ' (חשוף לרעש)' : ''}</option>)}
          <option value={OTHER}>אחר…</option>
        </select>
      </label>
      {choice === OTHER && (
        <label className="block sm:col-span-2">
          <span className="block text-xs text-gray-500 mb-1">מקצוע אחר</span>
          <input type="text" value={other} onChange={(e) => setOther(e.target.value)} maxLength={60}
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
        </label>
      )}
      <label className="sm:col-span-2 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={effectiveNoise === true} onChange={(e) => setNoise(e.target.checked)}
          className="w-4 h-4 accent-orange-500" />
        חשוף לרעש
        <span className="text-xs text-gray-400">{noise === null ? '(לפי המקצוע)' : '(סומן ידנית)'}</span>
        {noise !== null && (
          <button type="button" onClick={() => setNoise(null)} className="text-xs text-orange-500 hover:underline">חזור לפי המקצוע</button>
        )}
      </label>
      <div className="sm:col-span-2 flex items-center gap-3">
        <button type="button" onClick={save} disabled={!dirty || saving}
          className="px-4 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-40">
          {saving ? 'שומר...' : 'שמור פרטים'}
        </button>
        {msg && <span role={msg.ok ? undefined : 'alert'} className={`text-xs ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

function AddExam({ workerId, onAdded }: { workerId: string; onAdded: (e: OccupationalHealthExam) => void }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setError('');
    if (!fileUrl) { setError('יש להעלות את אישור הכשירות מהרופא התעסוקתי.'); return; }
    setSaving(true);
    const r = await send(`/api/workers/${workerId}/occupational-health`, 'POST', { exam_date: date, notes: notes || null, file_url: fileUrl });
    setSaving(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onAdded(r.data as unknown as OccupationalHealthExam);
    setOpen(false); setDate(''); setNotes(''); setFileUrl(null);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="w-full border border-dashed border-gray-300 rounded-xl py-2 text-sm text-gray-500 hover:border-orange-400 hover:text-orange-500">
        + הוסף בדיקת רופא תעסוקתי
      </button>
    );
  }
  return (
    <div className="border border-orange-200 rounded-xl p-3 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-xs text-gray-500 mb-1">תאריך הבדיקה</span>
          <input type="date" aria-label="תאריך הבדיקה" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
        </label>
        <label className="block">
          <span className="block text-xs text-gray-500 mb-1">הערות (רשות)</span>
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="למשל: כשיר, עם מגני שמיעה"
            className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
        </label>
      </div>
      {date && <p className="text-xs text-gray-500">בתוקף עד {formatDateIL(occupationalExamExpiry(date))}.</p>}
      <FileUploadZone folder="documents" ariaLabel="אישור כשירות מרופא תעסוקתי" onUploaded={(p) => setFileUrl(p)}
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

function ExamRow({ exam, current, onDeleted }: { exam: OccupationalHealthExam; current: boolean; onDeleted: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const expiry = occupationalExamExpiry(exam.exam_date);

  async function remove() {
    setBusy(true);
    const r = await send(`/api/occupational-health-exams/${exam.id}`, 'DELETE');
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onDeleted(exam.id);
  }

  return (
    <div className={`bg-white rounded-xl border p-3 space-y-1 ${current ? 'border-gray-200' : 'border-gray-100 opacity-70'}`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-sm font-medium text-gray-900">{formatDateIL(exam.exam_date)} · בתוקף עד {formatDateIL(expiry)}</span>
        {!current && <span className="text-xs text-gray-400">היסטוריה</span>}
      </div>
      {exam.notes && <p className="text-xs text-gray-500">{exam.notes}</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <DownloadFileButton path={exam.file_url} view="בדיקת רופא תעסוקתי" className="text-sm text-orange-500 hover:text-orange-600 disabled:opacity-50" />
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

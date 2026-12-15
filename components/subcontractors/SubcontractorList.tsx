'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Subcontractor } from '@/types';
import EntityNotesButton from '@/components/EntityNotesButton';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';

interface Props {
  initialSubcontractors: Subcontractor[];
  canManage?: boolean;
}

interface FormState {
  name: string;
  contact_name: string;
  phone: string;
  notes: string;
}

const emptyForm: FormState = { name: '', contact_name: '', phone: '', notes: '' };

export default function SubcontractorList({ initialSubcontractors, canManage = true }: Props) {
  const router = useRouter();
  const [list, setList] = useState<Subcontractor[]>(initialSubcontractors);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState<FormState>(emptyForm);
  const [addError, setAddError] = useState('');
  const [addLoading, setAddLoading] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>(emptyForm);
  const [editError, setEditError] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // Inline confirmation state (replaces window.confirm — B-UI-01)
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<Record<string, string>>({});
  const [archivingId, setArchivingId] = useState<string | null>(null);

  async function handleAdd() {
    if (!addForm.name.trim()) { setAddError('שם קבלן נדרש'); return; }
    setAddLoading(true);
    setAddError('');
    try {
      const res = await fetch('/api/subcontractors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(addForm),
      });
      const json = await res.json();
      if (!res.ok) { setAddError(toUserMessage(json.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); return; }
      setList((prev) => [...prev, json].sort((a, b) => a.name.localeCompare(b.name, 'he')));
      setAddForm(emptyForm);
      setShowAddForm(false);
      router.refresh();
    } catch {
      setAddError(connectionErrorMessage());
    } finally {
      setAddLoading(false);
    }
  }

  function startEdit(sub: Subcontractor) {
    setEditingId(sub.id);
    setEditForm({
      name: sub.name,
      contact_name: sub.contact_name ?? '',
      phone: sub.phone ?? '',
      notes: sub.notes ?? '',
    });
    setEditError('');
  }

  async function handleSaveEdit() {
    if (!editForm.name.trim()) { setEditError('שם קבלן נדרש'); return; }
    setEditLoading(true);
    setEditError('');
    try {
      const res = await fetch(`/api/subcontractors/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (!res.ok) { setEditError(toUserMessage(json.error, 'הפעולה לא בוצעה בגלל תקלה — נסה שוב בעוד רגע.')); return; }
      setList((prev) =>
        prev
          .map((s) => (s.id === editingId ? { ...json, responsible_worker: s.responsible_worker } : s))
          .sort((a, b) => a.name.localeCompare(b.name, 'he'))
      );
      setEditingId(null);
      router.refresh();
    } catch {
      setEditError(connectionErrorMessage());
    } finally {
      setEditLoading(false);
    }
  }

  // B-UI-01: no window.confirm — user clicks "ארכיון" → inline confirm row appears
  function requestArchive(id: string) {
    setConfirmArchiveId(id);
    setArchiveError((prev) => ({ ...prev, [id]: '' }));
  }

  async function confirmArchive(id: string) {
    setArchivingId(id);
    setArchiveError((prev) => ({ ...prev, [id]: '' }));
    try {
      const res = await fetch(`/api/subcontractors/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_archived: true }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        // B-UI-02: inline error, not window.alert
        setArchiveError((prev) => ({ ...prev, [id]: toUserMessage(json.error, 'ההעברה לארכיון לא בוצעה — נסה שוב בעוד רגע.') }));
        return;
      }
      setList((prev) => prev.filter((s) => s.id !== id));
      setConfirmArchiveId(null);
      router.refresh();
    } catch {
      setArchiveError((prev) => ({ ...prev, [id]: connectionErrorMessage() }));
    } finally {
      setArchivingId(null);
    }
  }

  function handleResponsibleWorkerChanged(subId: string, worker: { id: string; full_name: string } | null) {
    setList((prev) =>
      prev.map((s) =>
        s.id === subId
          ? { ...s, responsible_worker_id: worker?.id ?? null, responsible_worker: worker }
          : s
      )
    );
  }

  return (
    <div className="space-y-4">
      {/* כותרת + כפתור הוספה */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{list.length} קבלנים</p>
        {!showAddForm && canManage && (
          <button
            onClick={() => setShowAddForm(true)}
            className="bg-orange-500 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-orange-600 transition-colors"
          >
            + קבלן משנה חדש
          </button>
        )}
      </div>

      {/* טופס הוספה */}
      {showAddForm && canManage && (
        <SubcontractorForm
          form={addForm}
          onChange={setAddForm}
          onSave={handleAdd}
          onCancel={() => { setShowAddForm(false); setAddForm(emptyForm); setAddError(''); }}
          error={addError}
          loading={addLoading}
          title="קבלן משנה חדש"
        />
      )}

      {/* רשימה */}
      {list.length === 0 && !showAddForm && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg">אין קבלני משנה עדיין</p>
          <p className="text-sm mt-1">לחץ על &quot;הוסף קבלן משנה&quot; כדי להתחיל</p>
        </div>
      )}

      {list.map((sub) =>
        editingId === sub.id ? (
          <SubcontractorForm
            key={sub.id}
            form={editForm}
            onChange={setEditForm}
            onSave={handleSaveEdit}
            onCancel={() => { setEditingId(null); setEditError(''); }}
            error={editError}
            loading={editLoading}
            title="עריכת קבלן משנה"
          />
        ) : (
          <div key={sub.id} className="bg-white rounded-xl border border-gray-200 p-5">
            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0">
                <h2 className="font-semibold text-gray-900 text-base">{sub.name}</h2>
                {sub.contact_name && (
                  <p className="text-sm text-gray-600 mt-0.5">איש קשר: {sub.contact_name}</p>
                )}
                {sub.phone && (
                  <p className="text-sm text-gray-500 mt-0.5" dir="ltr">{sub.phone}</p>
                )}
                {sub.notes && (
                  <p className="text-sm text-gray-400 mt-1">{sub.notes}</p>
                )}

                {/* עובד אחראי */}
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <ResponsibleWorkerSelector
                    sub={sub}
                    onChanged={(worker) => handleResponsibleWorkerChanged(sub.id, worker)}
                  />
                </div>

                {/* B-UI-01: inline confirmation instead of window.confirm */}
                {confirmArchiveId === sub.id && (
                  <div className="mt-3 pt-3 border-t border-orange-100 bg-orange-50 rounded-lg px-3 py-2">
                    <p className="text-sm text-gray-700 mb-2">
                      להעביר את &quot;{sub.name}&quot; לארכיון?
                    </p>
                    {archiveError[sub.id] && (
                      <p className="text-sm text-red-600 mb-2">{archiveError[sub.id]}</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={() => confirmArchive(sub.id)}
                        disabled={archivingId === sub.id}
                        className="px-3 py-1 text-xs bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50"
                      >
                        {archivingId === sub.id ? 'מעביר...' : 'העבר לארכיון'}
                      </button>
                      <button
                        onClick={() => { setConfirmArchiveId(null); setArchiveError((prev) => ({ ...prev, [sub.id]: '' })); }}
                        disabled={archivingId === sub.id}
                        className="px-3 py-1 text-xs border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
                      >
                        ביטול
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {canManage && (
              <div className="flex gap-2 shrink-0 mr-3 flex-wrap justify-end">
                <button
                  onClick={() => startEdit(sub)}
                  className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  עריכה
                </button>
                <EntityNotesButton entityType="subcontractor" entityId={sub.id} />
                <button
                  onClick={() => requestArchive(sub.id)}
                  disabled={archivingId === sub.id}
                  className="px-3 py-1.5 text-xs border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  {archivingId === sub.id ? 'מעביר...' : 'ארכיון'}
                </button>
              </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}

// ─── בחירת עובד אחראי ─────────────────────────────────────────
function ResponsibleWorkerSelector({
  sub,
  onChanged,
}: {
  sub: Subcontractor;
  onChanged: (worker: { id: string; full_name: string } | null) => void;
}) {
  const [workers, setWorkers] = useState<{ id: string; full_name: string }[]>([]);
  const [selectedId, setSelectedId] = useState<string>(sub.responsible_worker_id ?? '');
  const [saving, setSaving] = useState(false);
  const [workerError, setWorkerError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);

  async function loadWorkers() {
    if (loaded) return;
    try {
      const res = await fetch(`/api/workers?subcontractor_id=${sub.id}`);
      const data = await res.json();
      if (res.ok) setWorkers(data);
    } finally {
      setLoaded(true);
    }
  }

  // B-UI-03: revert optimistic state on failure; update only after confirmed success
  async function handleChange(newId: string) {
    const prevId = selectedId;
    setSelectedId(newId);
    setSaving(true);
    setWorkerError('');
    try {
      const res = await fetch(`/api/subcontractors/${sub.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responsible_worker_id: newId || null }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setSelectedId(prevId);
        setWorkerError(toUserMessage(json.error, 'השמירה לא בוצעה — נסה שוב בעוד רגע.'));
        return;
      }
      const chosen = workers.find((w) => w.id === newId) ?? null;
      onChanged(chosen);
      setOpen(false);
    } catch {
      setSelectedId(prevId);
      setWorkerError(connectionErrorMessage());
    } finally {
      setSaving(false);
    }
  }

  const currentName =
    sub.responsible_worker?.full_name ??
    workers.find((w) => w.id === selectedId)?.full_name ??
    null;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500 whitespace-nowrap">עובד אחראי:</span>
        {open ? (
          <select aria-label="עובד אחראי"
            autoFocus
            value={selectedId}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={() => { if (!saving) setOpen(false); }}
            className="flex-1 border border-green-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          >
            <option value="">— ללא עובד אחראי —</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>{w.full_name}</option>
            ))}
            {loaded && workers.length === 0 && (
              <option disabled value="">אין עובדים משויכים לקבלן זה</option>
            )}
          </select>
        ) : (
          <button
            onClick={() => { setOpen(true); loadWorkers(); }}
            aria-label={`איש קשר: ${currentName ?? 'לא משויך'} — לחץ לשינוי`}
            className={`text-sm hover:underline transition-colors ${
              currentName
                ? 'text-green-700 font-medium hover:text-green-800'
                : 'text-gray-400 hover:text-green-600'
            }`}
          >
            {saving ? 'שומר...' : currentName ?? 'לחץ לשיוך'}
          </button>
        )}
        {currentName && !open && (
          <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-medium">אחראי</span>
        )}
      </div>
      {workerError && (
        <p role="alert" className="text-xs text-red-600 mr-16">{workerError}</p>
      )}
    </div>
  );
}

function SubcontractorForm({
  form,
  onChange,
  onSave,
  onCancel,
  error,
  loading,
  title,
}: {
  form: FormState;
  onChange: (f: FormState) => void;
  onSave: () => void;
  onCancel: () => void;
  error: string;
  loading: boolean;
  title: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-orange-200 p-5 space-y-3">
      <h3 className="font-semibold text-gray-900">{title}</h3>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">שם קבלן *</label>
        <input aria-label="שם קבלן"
          type="text"
          value={form.name}
          onChange={(e) => onChange({ ...form, name: e.target.value })}
          placeholder="שם חברת הקבלן"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">איש קשר</label>
        <input aria-label="איש קשר"
          type="text"
          value={form.contact_name}
          onChange={(e) => onChange({ ...form, contact_name: e.target.value })}
          placeholder="שם איש הקשר"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">טלפון</label>
        <input aria-label="טלפון"
          type="tel"
          value={form.phone}
          onChange={(e) => onChange({ ...form, phone: e.target.value })}
          placeholder="050-0000000"
          dir="ltr"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">הערות</label>
        <textarea aria-label="הערות"
          value={form.notes}
          onChange={(e) => onChange({ ...form, notes: e.target.value })}
          placeholder="הערות נוספות..."
          rows={2}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none"
        />
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button
          onClick={onSave}
          disabled={loading}
          className="px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 transition-colors disabled:opacity-50"
        >
          {loading ? 'שומר...' : 'שמור'}
        </button>
        <button
          onClick={onCancel}
          disabled={loading}
          className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors"
        >
          ביטול
        </button>
      </div>
    </div>
  );
}

'use client';

/** "מה יש באתר": לוחות חשמל, חזיתות פיגום, חפירות — לכל אחד הבדיקות שלו (lib/compliance/site-checks.ts). */
import { useState } from 'react';
import type { SiteCheck, SiteItem } from '@/types';
import StatusBadge from '@/components/StatusBadge';
import {
  RECHECK_REASONS, SITE_ITEM_KINDS, siteItemKind, type RecheckReason, type SiteCheckState, type SiteItemKind,
} from '@/lib/compliance/site-checks';
import { STATUS_SEVERITY } from '@/lib/documents/status';
import { formatDateIL } from '@/lib/utils/date';
import type { DocumentStatus } from '@/types';
import { CheckCard, DefectBadge, type SiteWithCompany } from './SiteDetailClient';
import { send } from './site-api';

interface Props {
  site: SiteWithCompany;
  states: SiteCheckState[];
  canManage: boolean;
  onItemsChange: (update: (prev: SiteItem[]) => SiteItem[]) => void;
  onAdded: (c: SiteCheck) => void;
  onRemoved: (id: string) => void;
}

export default function SiteItemsSection({ site, states, canManage, onItemsChange, onAdded, onRemoved }: Props) {
  const [showInactive, setShowInactive] = useState(false);
  const items = site.site_items ?? [];
  const active = SITE_ITEM_KINDS.flatMap((k) => items.filter((i) => i.is_active && i.kind === k.code)
    .sort((a, b) => a.name.localeCompare(b.name, 'he')));
  const inactive = items.filter((i) => !i.is_active);
  const replace = (row: SiteItem) => onItemsChange((prev) => prev.map((i) => (i.id === row.id ? row : i)));
  const drop = (id: string) => onItemsChange((prev) => prev.filter((i) => i.id !== id));

  return (
    <section aria-label="מה יש באתר" className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-gray-900">מה יש באתר</h2>
        <p className="text-sm text-gray-500">לכל לוח חשמל, חזית פיגום או חפירה יש בדיקות משלו. פריט שהסתיים או פורק: השבת אותו.</p>
      </div>
      {canManage && <AddItem siteId={site.id} onAdded={(row) => onItemsChange((prev) => [...prev, row])} />}
      {active.length === 0 && <p className="text-sm text-gray-500">עוד לא נוספו פריטים לאתר.</p>}
      {active.map((item) => (
        <ItemCard key={item.id} site={site} item={item} states={states.filter((s) => s.item?.id === item.id)}
          canManage={canManage} onChanged={replace} onDeleted={drop} onAdded={onAdded} onRemoved={onRemoved} />
      ))}
      {inactive.length > 0 && (
        <>
          <button type="button" onClick={() => setShowInactive((v) => !v)} className="text-sm text-gray-500 hover:text-gray-700">
            {showInactive ? 'הסתר פריטים לא פעילים' : `הצג פריטים לא פעילים (${inactive.length})`}
          </button>
          {showInactive && inactive.map((item) => (
            <ItemCard key={item.id} site={site} item={item} states={[]} canManage={canManage}
              onChanged={replace} onDeleted={drop} onAdded={onAdded} onRemoved={onRemoved} />
          ))}
        </>
      )}
    </section>
  );
}

function AddItem({ siteId, onAdded }: { siteId: string; onAdded: (i: SiteItem) => void }) {
  const [kind, setKind] = useState<SiteItemKind | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const info = kind ? siteItemKind(kind) : null;

  async function save() {
    setBusy(true); setError('');
    const r = await send(`/api/sites/${siteId}/items`, 'POST', { kind, name });
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onAdded(r.data as SiteItem); setKind(null); setName('');
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
      <p className="text-sm font-medium text-gray-700">הוספה לאתר</p>
      <div className="flex flex-wrap gap-2">
        {SITE_ITEM_KINDS.map((k) => (
          <button key={k.code} type="button" aria-pressed={kind === k.code} onClick={() => { setKind(kind === k.code ? null : k.code); setError(''); }}
            className={`rounded-lg border px-3 py-1.5 text-sm ${kind === k.code ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
            + {k.label}
          </button>
        ))}
      </div>
      {info && (
        <div className="space-y-2">
          <label className="block">
            <span className="block text-xs text-gray-500 mb-1">שם לזיהוי באתר</span>
            <input value={name} maxLength={120} placeholder={info.namePlaceholder} onChange={(e) => setName(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
          </label>
          {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
          <button type="button" onClick={() => void save()} disabled={busy || !name.trim()}
            className="px-5 py-1.5 bg-orange-500 text-white text-sm rounded-lg hover:bg-orange-600 disabled:opacity-50">{busy ? 'שומר...' : 'הוסף'}</button>
        </div>
      )}
    </div>
  );
}

function ItemCard({ site, item, states, canManage, onChanged, onDeleted, onAdded, onRemoved }: {
  site: SiteWithCompany; item: SiteItem; states: SiteCheckState[]; canManage: boolean;
  onChanged: (i: SiteItem) => void; onDeleted: (id: string) => void;
  onAdded: (c: SiteCheck) => void; onRemoved: (id: string) => void;
}) {
  const kind = siteItemKind(item.kind);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const worst = states.reduce<DocumentStatus>((w, s) => (STATUS_SEVERITY[s.status] > STATUS_SEVERITY[w] ? s.status : w), 'valid');
  const awaiting = states.some((s) => s.recheck);
  const hasChecks = (site.site_checks ?? []).some((c) => c.item_id === item.id);

  async function patch(body: Record<string, unknown>) {
    setBusy(true); setError('');
    const r = await send(`/api/site-items/${item.id}`, 'PATCH', body);
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    setReporting(false);
    onChanged(r.data as SiteItem);
  }
  async function remove() {
    setBusy(true); setError('');
    const r = await send(`/api/site-items/${item.id}`, 'DELETE');
    setBusy(false);
    if (!r.ok) { setError(r.userMessage); return; }
    onDeleted(item.id);
  }

  return (
    <div className="rounded-xl border border-gray-300 bg-gray-50 p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-gray-900">{item.name}</h3>
          <p className="text-xs text-gray-500">{kind?.label}{item.is_active ? '' : ' · לא פעיל, לא נספר בליקויים'}</p>
        </div>
        {item.is_active && (states.some((s) => s.defect) ? <DefectBadge /> : <StatusBadge status={worst} size="sm" />)}
      </div>
      {awaiting && item.recheck_at && (
        <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">
          דווח ב-{formatDateIL(item.recheck_at)}: {RECHECK_REASONS[item.recheck_reason as RecheckReason] ?? 'אירוע'}. אין להשתמש לפני בדיקה חוזרת.
        </p>
      )}
      {states.some((s) => s.defect) && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">נמצא ליקוי. אין להשתמש עד שהוא יתוקן והתיקון יירשם.</p>}
      {states.map((st) => (
        <CheckCard key={st.type.code} site={site} state={st} canManage={canManage}
          history={(site.site_checks ?? []).filter((c) => c.check_type === st.type.code && c.item_id === item.id)}
          onAdded={onAdded} onRemoved={onRemoved} />
      ))}
      {canManage && (
        <div className="flex flex-wrap items-center gap-3">
          {item.is_active && !!kind?.events.length && (
            <button type="button" aria-expanded={reporting} onClick={() => setReporting((v) => !v)} className="text-sm text-red-700 hover:text-red-800">דיווח על אירוע</button>
          )}
          {awaiting && item.recheck_undo && (
            <button type="button" disabled={busy} onClick={() => void patch({ recheck_reason: null })} className="text-sm text-gray-500 hover:text-gray-700">דווח בטעות</button>
          )}
          <button type="button" disabled={busy} onClick={() => void patch({ is_active: !item.is_active })} className="text-sm text-gray-600 hover:text-gray-800 disabled:opacity-50">
            {item.is_active ? 'השבת' : 'הפעל'}
          </button>
          {!hasChecks && (confirmDelete ? (
            <span className="flex items-center gap-2 text-sm">
              <span className="text-gray-600">למחוק?</span>
              <button type="button" onClick={() => setConfirmDelete(false)} className="text-gray-500">ביטול</button>
              <button type="button" disabled={busy} onClick={() => void remove()} className="font-medium text-red-600">מחק</button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="text-sm text-red-400 hover:text-red-600">מחיקה</button>
          ))}
        </div>
      )}
      {reporting && kind && (
        <div className="space-y-2">
          <p className="text-sm text-gray-700">מה קרה? אחרי הדיווח תידרש בדיקה חוזרת.</p>
          <div className="flex flex-wrap gap-2">
            {kind.events.map((r) => (
              <button key={r} type="button" disabled={busy} onClick={() => void patch({ recheck_reason: r })}
                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">{RECHECK_REASONS[r]}</button>
            ))}
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

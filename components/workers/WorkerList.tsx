'use client';

import ViewablePhoto from '@/components/documents/ViewablePhoto';
import { useState, useMemo, useEffect, useRef } from 'react';
import { getPhotoUrl } from '@/lib/storage/photo-url-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { WorkerWithDocuments, DocumentStatus } from '@/types';
import { getWorkerIdentifierValue } from '@/lib/workers/identifier';
import { getWorkerStatus } from '@/lib/documents/status';
import { getEffectiveSubcontractor, EffectiveSubcontractor } from '@/lib/workers/subcontractor';
import StatusBadge from '@/components/StatusBadge';
import ToggleSwitch from '@/components/ToggleSwitch';
import { saveSnapshot, loadSnapshot } from '@/lib/offline/cache';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { isInView, inactiveToggleLabel, withActive } from '@/lib/lists/active-view';
import { exactEmployeeNumberFirst, isExactEmployeeNumber } from '@/lib/workers/employee-number';
import { matchesSearch } from '@/lib/search/match';
import { countryGroupKey, groupByCountry, type CountryGroupKey } from '@/lib/workers/country';
import { saveReturnPoint, takeReturnPoint } from '@/lib/lists/return-point';

type FilterType = 'all' | DocumentStatus;

interface ListView {
  search: string;
  filter: FilterType;
  showInactive: boolean;
  subcontractorFilter: string;
  managerFilter: string;
}

type SavedView = ListView & { collapsed?: CountryGroupKey[] };

const rowId = (workerId: string) => `worker-row-${workerId}`;

export default function WorkerList({ canManage = true }: { canManage?: boolean }) {
  const [workers, setWorkers] = useState<WorkerWithDocuments[]>([]);
  const [loading, setLoading] = useState(true);
  const onlineStatus = useOnlineStatus();
  const isOnline = onlineStatus !== 'offline';

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [showInactive, setShowInactive] = useState(false);
  const [subcontractorFilter, setSubcontractorFilter] = useState('');
  const [managerFilter, setManagerFilter] = useState('');

  // חזרה מכרטיס עובד: אותו סינון, אותו מקום, והעובד מסומן
  const [collapsed, setCollapsed] = useState<CountryGroupKey[]>([]);
  const view: ListView = { search, filter, showInactive, subcontractorFilter, managerFilter };
  const viewKey = JSON.stringify(view);
  const [returned, setReturned] = useState<{ id: string; viewKey: string } | null>(null);
  // Until the filters change, the worker stays listed even if he no longer matches them
  // (his document was just fixed while the list shows "לא תקין").
  const returnedId = returned && returned.viewKey === viewKey ? returned.id : null;
  const scrollTarget = useRef<{ id: string; top: number } | null>(null);

  function rememberPlace(id: string) {
    const top = document.getElementById(rowId(id))?.getBoundingClientRect().top ?? 0;
    saveReturnPoint<SavedView>('workers', { id, top, view: { ...view, collapsed } });
  }

  useEffect(() => {
    let active = true;
    async function load() {
      const back = takeReturnPoint<SavedView>('workers');
      if (back) {
        const { collapsed: closed, ...v } = back.view;
        setCollapsed(closed ?? []);
        setSearch(v.search); setFilter(v.filter); setShowInactive(v.showInactive);
        setSubcontractorFilter(v.subcontractorFilter); setManagerFilter(v.managerFilter);
        setReturned({ id: back.id, viewKey: JSON.stringify(v) });
        scrollTarget.current = { id: back.id, top: back.top };
      }

      // Show cached snapshot immediately while fetching
      const cached = loadSnapshot<WorkerWithDocuments[]>('workers');
      if (cached && active) { setWorkers(cached); setLoading(false); }

      if (!navigator.onLine) { if (active) setLoading(false); return; }

      try {
        // Use API route (service client) to bypass RLS on nested tables
        const res = await fetch('/api/workers');
        if (!res.ok) throw new Error('fetch failed');
        const data: WorkerWithDocuments[] = await res.json();
        if (active) {
          setWorkers(data); setLoading(false); saveSnapshot('workers', data);
        }
      } catch { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, []);

  // מפה של כל העובדים לפי ID — לחישוב ירושת קבלן
  const workersById = useMemo(() => {
    const m = new Map<string, WorkerWithDocuments>();
    workers.forEach((w) => m.set(w.id, w));
    return m;
  }, [workers]);

  // רשימת קבלני משנה ייחודיים — כולל ירושה ממנהל עבודה
  const subcontractors = useMemo(() => {
    const map = new Map<string, string>();
    workers.forEach((w) => {
      const eff = getEffectiveSubcontractor(w, workersById);
      if (eff) map.set(eff.id, eff.name);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [workers, workersById]);

  // רשימת מנהלי עבודה — כל העובדים שמוגדרים כמנהל
  const siteManagers = useMemo(() => {
    return workers
      .filter((w) => w.is_responsible_site_manager)
      .map((w) => ({ id: w.id, name: w.full_name }));
  }, [workers]);

  // נתוני מנהל/קבלן נבחר להצגת ה-header
  const selectedManagerWorker = useMemo(
    () => (managerFilter ? workers.find((w) => w.id === managerFilter) ?? null : null),
    [workers, managerFilter]
  );
  const selectedSubcontractor = useMemo(
    () => (subcontractorFilter ? subcontractors.find((s) => s.id === subcontractorFilter) ?? null : null),
    [subcontractors, subcontractorFilter]
  );

  const filtered = useMemo(() => {
    const found = workers.filter((w) => {
      if (w.id === returnedId) return true;
      if (!isInView(w.is_active, showInactive)) return false;
      const searchOk = matchesSearch(search, [w.full_name, w.national_id, w.passport_number, w.id_number, w.employee_number]);
      const status = getWorkerStatus(w);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'expired' ? (status === 'expired' || status === 'missing') : status === filter);
      // סינון קבלן: על בסיס קבלן אפקטיבי (ישיר או בירושה)
      const matchesSub = !subcontractorFilter || (() => {
        const eff = getEffectiveSubcontractor(w, workersById);
        return eff?.id === subcontractorFilter;
      })();
      // מנהל עבודה: הצג עובדים משויכים, אך לא את המנהל עצמו (הוא מוצג כ-header)
      const matchesManager = !managerFilter || (w.responsible_manager_id === managerFilter && w.id !== managerFilter);
      return searchOk && matchesFilter && matchesSub && matchesManager;
    });
    return exactEmployeeNumberFirst(found, search);
  }, [workers, workersById, search, filter, showInactive, subcontractorFilter, managerFilter, returnedId]);

  // Runs again when the fresh data replaces the saved list, unless the user already moved.
  useEffect(() => {
    const place = () => {
      const target = scrollTarget.current;
      const row = target && document.getElementById(rowId(target.id));
      if (!target || !row) return;
      const top = Math.min(Math.max(target.top, 80), Math.max(80, window.innerHeight - 120));
      window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: 'instant' });
    };
    place();
    const frame = requestAnimationFrame(place); // after the router's own scroll
    return () => cancelAnimationFrame(frame);
  }, [filtered]);

  useEffect(() => {
    const stop = () => { scrollTarget.current = null; };
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    return () => events.forEach((e) => window.removeEventListener(e, stop));
  }, []);

  // An exact employee number comes first in the whole list, so that result is not split into groups.
  const groups = useMemo(
    () => (filtered.some((w) => isExactEmployeeNumber(w, search)) ? null : groupByCountry(filtered)),
    [filtered, search]
  );
  const returnedWorker = returnedId ? workersById.get(returnedId) : undefined;
  const returnedGroup = returnedWorker ? countryGroupKey(returnedWorker) : null;
  const setGroupOpen = (key: CountryGroupKey, open: boolean) => {
    setReturned(null); // otherwise the group of the last viewed worker could not be closed
    setCollapsed((prev) => [...prev.filter((k) => k !== key), ...(open ? [] : [key])]);
  };

  const activeWorkers = workers.filter((w) => w.is_active);
  const inactiveCount = workers.length - activeWorkers.length;

  const counts = useMemo(() => {
    const base = workers.filter((w) => isInView(w.is_active, showInactive));
    const c = { all: base.length, expired: 0, missing: 0, expiring_soon: 0, valid: 0, not_required: 0 };
    base.forEach((w) => {
      const s = getWorkerStatus(w);
      if (s === 'expired' || s === 'missing') c.expired++;
      else if (s === 'expiring_soon') c.expiring_soon++;
      else c.valid++;
    });
    return c;
  }, [workers, showInactive]);

  const filterButtons: { label: string; value: FilterType; count: number; activeClass: string }[] = [
    { label: 'הכל', value: 'all', count: counts.all, activeClass: 'bg-gray-800 text-white border-gray-800' },
    { label: 'לא תקין', value: 'expired', count: counts.expired, activeClass: 'bg-red-600 text-white border-red-600' },
    { label: 'עומד לפוג', value: 'expiring_soon', count: counts.expiring_soon, activeClass: 'bg-yellow-500 text-white border-yellow-500' },
    { label: 'תקין', value: 'valid', count: counts.valid, activeClass: 'bg-green-600 text-white border-green-600' },
  ];

  // כמה עובדים פעילים משויכים לכל גורם (כולל ירושה בקבלן)
  const managerWorkerCount = managerFilter
    ? workers.filter((w) => w.responsible_manager_id === managerFilter && w.is_active !== false && w.id !== managerFilter).length
    : 0;
  const subWorkerCount = subcontractorFilter
    ? workers.filter((w) => {
        if (w.is_active === false) return false;
        const eff = getEffectiveSubcontractor(w, workersById);
        return eff?.id === subcontractorFilter;
      }).length
    : 0;

  const renderWorker = (worker: WorkerWithDocuments) => (
    <WorkerCard
      key={worker.id}
      worker={worker}
      justViewed={worker.id === returnedId}
      onOpen={() => rememberPlace(worker.id)}
      onActiveChange={(id, active) => setWorkers((prev) => {
        const next = withActive(prev, id, active);
        saveSnapshot('workers', next);
        return next;
      })}
      effectiveSub={getEffectiveSubcontractor(worker, workersById)}
    />
  );

  if (loading && workers.length === 0) return (
    <div className="space-y-3 animate-pulse">
      {[...Array(5)].map((_, i) => (
        <div key={i} className="h-16 bg-gray-100 rounded-xl" />
      ))}
    </div>
  );

  if (!isOnline && workers.length === 0) return (
    <div className="text-center py-16 text-gray-400 text-sm">אין נתונים שמורים להצגה במצב לא מקוון</div>
  );

  return (
    <div className="space-y-5">
      {/* כותרת */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">עובדים</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {activeWorkers.length} עובדים פעילים
            {inactiveCount > 0 && ` · ${inactiveCount} לא פעילים`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(inactiveCount > 0 || showInactive) && (
            <button
              onClick={() => setShowInactive((v) => !v)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                showInactive
                  ? 'bg-gray-200 text-gray-700 border-gray-300'
                  : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'
              }`}
            >
              {inactiveToggleLabel(showInactive, inactiveCount)}
            </button>
          )}
          {isOnline && canManage && (
            <Link
              href="/briefings/group"
              className="border border-orange-300 text-orange-700 text-sm font-medium px-3 py-2 rounded-lg hover:bg-orange-50 transition-colors whitespace-nowrap"
            >
              תדריך קבוצתי
            </Link>
          )}
          {isOnline && canManage && (
            <Link
              href="/workers/new"
              className="bg-orange-500 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-orange-600 transition-colors whitespace-nowrap"
            >
              + עובד חדש
            </Link>
          )}
        </div>
      </div>

      {/* חיפוש */}
      <div className="relative">
        <svg className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input aria-label="חיפוש עובד לפי שם, מספר עובד, תעודת זהות או דרכון"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="חיפוש לפי שם, מספר עובד, ת.ז. או דרכון..."
          className="w-full pr-10 pl-4 py-2.5 border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent shadow-sm"
        />
      </div>

      {/* פילטרי קבלן + מנהל */}
      {(subcontractors.length > 0 || siteManagers.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {subcontractors.length > 0 && (
            <select aria-label="סינון לפי קבלן משנה"
              value={subcontractorFilter}
              onChange={(e) => setSubcontractorFilter(e.target.value)}
              className={`text-sm border rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 transition-colors ${
                subcontractorFilter ? 'border-green-400 text-green-800 font-medium' : 'border-gray-200'
              }`}
            >
              <option value="">כל קבלני המשנה</option>
              {subcontractors.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}
          {siteManagers.length > 0 && (
            <select aria-label="סינון לפי מנהל עבודה"
              value={managerFilter}
              onChange={(e) => setManagerFilter(e.target.value)}
              className={`text-sm border rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 transition-colors ${
                managerFilter ? 'border-blue-400 text-blue-800 font-medium' : 'border-gray-200'
              }`}
            >
              <option value="">כל מנהלי העבודה</option>
              {siteManagers.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* פילטרים */}
      <div className="flex flex-wrap gap-2">
        {filterButtons.map((btn) => (
          <button
            key={btn.value}
            onClick={() => setFilter(btn.value === filter ? 'all' : btn.value)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${
              filter === btn.value
                ? btn.activeClass
                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
            }`}
          >
            {btn.label}
            <span className={`rounded-full px-1.5 py-0.5 text-xs font-bold ${filter === btn.value ? 'bg-white/20' : 'bg-gray-100'}`}>
              {btn.count}
            </span>
          </button>
        ))}
      </div>

      {/* Header — מנהל עבודה נבחר */}
      {selectedManagerWorker && (
        <ManagerFilterHeader
          manager={selectedManagerWorker}
          workerCount={managerWorkerCount}
          onClear={() => setManagerFilter('')}
          onOpen={() => rememberPlace(selectedManagerWorker.id)}
        />
      )}

      {/* Header — קבלן משנה נבחר */}
      {selectedSubcontractor && (
        <SubcontractorFilterHeader
          name={selectedSubcontractor.name}
          workerCount={subWorkerCount}
          onClear={() => setSubcontractorFilter('')}
        />
      )}

      {/* רשימה */}
      {filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <p className="text-base font-medium">
            {search || filter !== 'all' || managerFilter || subcontractorFilter
              ? 'לא נמצאו עובדים התואמים את החיפוש'
              : 'אין עובדים במערכת עדיין'}
          </p>
          {managerFilter && !selectedManagerWorker && (
            <p className="text-sm mt-1">לא שויכו עובדים למנהל עבודה זה</p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {groups === null ? filtered.map(renderWorker) : groups.map((g) => {
            // A search shows its results even in a closed group; so does returning from a worker's card.
            const open = !!search.trim() || g.key === returnedGroup || !collapsed.includes(g.key);
            return (
              <section key={g.key} aria-label={g.label} className="space-y-2 pb-3">
                <h2>
                  <button type="button" onClick={() => setGroupOpen(g.key, !open)} aria-expanded={open} disabled={!!search.trim()}
                    className="w-full flex items-center gap-2 px-1 py-2 text-right border-b border-gray-200">
                    <span className="font-bold text-gray-800">{g.label}</span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-bold text-gray-600">{g.workers.length}</span>
                    {!search.trim() && (
                      <svg className={`w-4 h-4 mr-auto text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    )}
                  </button>
                </h2>
                {open && g.workers.map(renderWorker)}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Header: מנהל עבודה נבחר ──────────────────────────────────
function ManagerFilterHeader({
  manager,
  workerCount,
  onClear,
  onOpen,
}: {
  manager: WorkerWithDocuments;
  workerCount: number;
  onClear: () => void;
  onOpen: () => void;
}) {
  const status = getWorkerStatus(manager);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!manager.photo_url) return;
    let cancelled = false;
    void getPhotoUrl(manager.photo_url, 'thumb').then((url) => { if (!cancelled && url) setPhotoSrc(url); });
    return () => { cancelled = true; };
  }, [manager.photo_url]);

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-200">
            מנהל עבודה
          </span>
          <span className="text-xs text-blue-500">{workerCount} עובדים משויכים</span>
        </div>
        <button
          onClick={onClear}
          className="text-xs text-blue-400 hover:text-blue-600 border border-blue-200 rounded-lg px-2 py-1 hover:bg-blue-100 transition-colors"
        >
          נקה סינון ✕
        </button>
      </div>
      <Link href={`/workers/${manager.id}`} onClick={onOpen} className="flex items-center gap-3 hover:opacity-80 transition-opacity">
        <div className="w-12 h-12 rounded-full bg-blue-200 flex items-center justify-center font-bold text-blue-800 text-lg overflow-hidden flex-shrink-0">
          {photoSrc && manager.photo_url ? (
            <ViewablePhoto src={photoSrc} path={manager.photo_url!} title={manager.full_name} className="w-12 h-12 object-cover" />
          ) : (
            manager.full_name.charAt(0)
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-blue-900 text-base">{manager.full_name}</p>
          <p className="text-sm text-blue-600">
            {manager.is_foreign_worker ? 'דרכון' : 'ת.ז.'} {getWorkerIdentifierValue(manager)}
            {manager.phone && <span dir="ltr"> · {manager.phone}</span>}
          </p>
        </div>
        <StatusBadge status={status} size="sm" />
      </Link>
      {workerCount > 0 && (
        <div className="mt-3 pt-3 border-t border-blue-200">
          <p className="text-xs text-blue-500 font-medium">עובדים כפופים:</p>
        </div>
      )}
    </div>
  );
}

// ─── Header: קבלן משנה נבחר ───────────────────────────────────
function SubcontractorFilterHeader({
  name,
  workerCount,
  onClear,
}: {
  name: string;
  workerCount: number;
  onClear: () => void;
}) {
  return (
    <div className="bg-green-50 border border-green-200 rounded-xl p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-green-200 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path strokeLinecap="round" strokeLinejoin="round" d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="font-bold text-green-900 text-base">{name}</p>
              <span className="text-xs font-semibold text-green-600 bg-green-100 px-2 py-0.5 rounded-full border border-green-200">
                קבלן משנה
              </span>
            </div>
            <p className="text-sm text-green-600">{workerCount} עובדים משויכים</p>
          </div>
        </div>
        <button
          onClick={onClear}
          className="text-xs text-green-400 hover:text-green-600 border border-green-200 rounded-lg px-2 py-1 hover:bg-green-100 transition-colors"
        >
          נקה סינון ✕
        </button>
      </div>
      {workerCount > 0 && (
        <div className="mt-3 pt-3 border-t border-green-200">
          <p className="text-xs text-green-500 font-medium">עובדי הקבלן:</p>
        </div>
      )}
    </div>
  );
}

function WorkerCard({
  worker,
  effectiveSub,
  justViewed,
  onOpen,
  onActiveChange,
}: {
  worker: WorkerWithDocuments;
  effectiveSub?: EffectiveSubcontractor | null;
  /** The worker whose card was just closed. */
  justViewed: boolean;
  onOpen: () => void;
  /** Saved on the server — the list moves the row and updates its counts at once. */
  onActiveChange: (id: string, active: boolean) => void;
}) {
  const router = useRouter();
  const [isActive, setIsActive] = useState(worker.is_active !== false);
  const [toggling, setToggling] = useState(false);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const status = getWorkerStatus(worker);
  const isInactive = !isActive;

  useEffect(() => {
    if (!worker.photo_url) return;
    let cancelled = false;
    void getPhotoUrl(worker.photo_url, 'thumb').then((url) => { if (!cancelled && url) setPhotoSrc(url); });
    return () => { cancelled = true; };
  }, [worker.photo_url]);

  const leftBorder: Record<string, string> = {
    valid: 'border-r-green-500',
    expiring_soon: 'border-r-yellow-500',
    expired: 'border-r-red-500',
    missing: 'border-r-red-500',
    not_required: 'border-r-gray-300',
  };

  async function handleToggle() {
    const next = !isActive;
    setToggling(true);
    setIsActive(next);
    try {
      const res = await fetch(`/api/workers/${worker.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: next }),
      });
      // Until 2026-12-01 the answer was not checked: a refused save still showed the new state.
      if (!res.ok) { setIsActive(!next); return; }
      onActiveChange(worker.id, next);
      router.refresh();
    } catch {
      setIsActive(!next);
    } finally {
      setToggling(false);
    }
  }

  return (
    <Link
      id={rowId(worker.id)}
      href={`/workers/${worker.id}`}
      onClick={onOpen}
      className={`flex items-center justify-between bg-white rounded-xl border border-gray-100 border-r-4 ${leftBorder[status]} px-4 py-3.5 hover:shadow-md transition-all ${isInactive ? 'opacity-50' : ''} ${justViewed ? 'ring-2 ring-orange-300' : ''}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-base flex-shrink-0 overflow-hidden ${isInactive ? 'bg-gray-100 text-gray-400' : 'bg-orange-100 text-orange-700'}`}>
          {photoSrc && worker.photo_url ? (
            <ViewablePhoto src={photoSrc} path={worker.photo_url!} title={worker.full_name} className="w-10 h-10 object-cover" />
          ) : (
            worker.full_name.charAt(0)
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-gray-900 truncate">{worker.full_name}</p>
            {isInactive && <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded shrink-0">לא פעיל</span>}
          </div>
          <p className="text-sm text-gray-400">
            {worker.employee_number && <span className="font-medium text-gray-600">מספר עובד {worker.employee_number} · </span>}
            {worker.is_foreign_worker ? 'דרכון' : 'ת.ז.'} {getWorkerIdentifierValue(worker)} · {worker.is_foreign_worker ? `עובד זר${worker.citizenship ? `, ${worker.citizenship}` : ''}` : 'ישראלי'}
            {effectiveSub && (
              <>
                {' · '}
                <span className={effectiveSub.source === 'via-manager' ? 'text-blue-400' : ''}>
                  {effectiveSub.name}
                </span>
                {effectiveSub.source === 'via-manager' && (
                  <span className="text-xs text-blue-300 mr-0.5"> (דרך {effectiveSub.managerName})</span>
                )}
              </>
            )}
            {worker.project_name && ` · ${worker.project_name}`}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0 mr-2">
        {!isInactive && <StatusBadge status={status} size="sm" />}
        <ToggleSwitch checked={isActive} onChange={handleToggle} disabled={toggling} />
        <svg className="w-4 h-4 text-gray-300 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </Link>
  );
}

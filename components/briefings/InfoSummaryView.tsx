'use client';

/** The information summary on screen, in the worker's language — the same model the signed PDF is drawn from. */
import { useCallback, useEffect, useState } from 'react';
import FullScreenReader from '@/components/documents/FullScreenReader';
import { BRIEFING_LANGUAGE_LABELS, type BriefingLanguage } from '@/types';
import { isRtlLanguage, loadSummaryModel, pictureUrl, SUMMARY_LOCALE, type SummaryModel } from '@/lib/briefings/info-summary/content';
import { toUserMessage } from '@/lib/http/user-messages';

function useSummaryModel(language: BriefingLanguage, occupations: readonly string[]) {
  const key = `${language}|${occupations.join(',')}`;
  const [loaded, setLoaded] = useState<{ key: string; model: SummaryModel | null; error: string } | null>(null);
  useEffect(() => {
    let alive = true;
    loadSummaryModel(language, occupations)
      .then((model) => { if (alive) setLoaded({ key, model, error: '' }); })
      .catch((e) => { if (alive) setLoaded({ key, model: null, error: toUserMessage(e, 'טעינת תמצית המידע נכשלה — נסה שוב.') }); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key covers language + occupations
  }, [key]);
  return loaded?.key === key ? loaded : null;
}

function Picture({ name, alt, className }: { name: string; alt: string; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- small static files, also cached by the service worker
  return <img src={pictureUrl(name)} alt={alt} loading="lazy" className={className} />;
}

function ScenePair({ scene, wrong, right }: { scene: string; wrong: string; right: string }) {
  return (
    <div className="mt-2 grid max-w-xl grid-cols-2 gap-2 text-center text-xs font-semibold">
      <div className="text-red-700"><Picture name={`${scene}-bad`} alt="" className="aspect-[8/5] w-full" />{wrong}</div>
      <div className="text-green-700"><Picture name={`${scene}-good`} alt="" className="aspect-[8/5] w-full" />{right}</div>
    </div>
  );
}

/** Downloads the summary with empty details, to print and sign on paper. */
function PrintButton({ language, occupations }: { language: BriefingLanguage; occupations: readonly string[] }) {
  const [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' });
  async function download() {
    setState({ busy: true, error: '' });
    try {
      const { generateBlankInfoSummaryPdf, loadCompanyName } = await import('@/lib/briefings/info-summary/document');
      const url = URL.createObjectURL(await generateBlankInfoSummaryPdf(language, occupations, await loadCompanyName()));
      const a = document.createElement('a');
      a.href = url;
      a.download = `תמצית מידע לעובד - ${BRIEFING_LANGUAGE_LABELS[language]}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState({ busy: false, error: '' });
    } catch (e) {
      console.error('[info-summary] blank PDF failed:', e);
      setState({ busy: false, error: toUserMessage(e, 'יצירת הקובץ להדפסה נכשלה — נסה שוב.') });
    }
  }
  return (
    <>
      <button type="button" onClick={download} disabled={state.busy}
        className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">
        {state.busy ? 'מכין קובץ...' : 'הורדה להדפסה'}
      </button>
      {state.error && <p role="alert" className="w-full text-sm text-red-600">{state.error}</p>}
    </>
  );
}

const CONTINUE_LABEL = 'קראתי והבנתי — המשך ←';

function SummaryBody({ m }: { m: SummaryModel }) {
  return (
    <>
      <header>
        <h3 className="text-lg font-bold">{m.ui.title}</h3>
        <p className="mt-1 text-gray-600">{m.ui.intro}</p>
        <p className="mt-1 font-medium">{m.ui.legend}</p>
      </header>
      {m.trades.map((t) => (
        <section key={t.code}>
          <div className="mb-3 flex items-center gap-3 rounded-lg bg-slate-800 p-2 text-white">
            <Picture name={`hero-${t.code}`} alt="" className="w-28 rounded" />
            <h4 className="text-base font-bold">{t.title}</h4>
          </div>
          <p className="mb-1 font-semibold">{m.ui.ppe}</p>
          <ul className="mb-3 flex flex-wrap gap-3">
            {t.ppe.map((p) => (
              <li key={p.key} className="w-16 text-center text-xs">
                <Picture name={`ppe-${p.key}`} alt="" className="mx-auto mb-1 w-11" />{p.label}
              </li>
            ))}
          </ul>
          <div className="mb-3 rounded-lg border border-amber-400 bg-amber-50 p-3">
            <p className="mb-1 font-semibold text-orange-800">{m.ui.before}</p>
            <ul className="space-y-1">{t.checks.map((c) => <li key={c} className="flex gap-2"><span aria-hidden>☐</span>{c}</li>)}</ul>
          </div>
          <ol className="space-y-3">
            {t.rows.map((r, i) => (
              <li key={r.hazard} className="rounded-lg border border-gray-200 p-3">
                <p className="font-semibold text-red-700">{i + 1}. {r.hazard}</p>
                <p className="mt-0.5 text-gray-800">{r.control}</p>
                <ScenePair scene={r.scene} wrong={m.ui.wrong} right={m.ui.right} />
              </li>
            ))}
          </ol>
        </section>
      ))}
      <section>
        <h4 className="mb-2 text-base font-bold text-orange-800">{m.ui.more}</h4>
        {m.topics.map((t) => (
          <div key={t.key} className="mb-3 rounded-lg border border-gray-200 p-3">
            <p className="font-semibold">{t.title}</p>
            <p className="text-red-700">{m.ui.danger} {t.risks}</p>
            <ul className="list-disc ps-5 text-gray-700">{t.do.map((l) => <li key={l}>{l}</li>)}</ul>
            <ul className="ps-1 text-red-700">{t.dont.map((l) => <li key={l}>✕ {l}</li>)}</ul>
            <ScenePair scene={t.scene} wrong={m.ui.wrong} right={m.ui.right} />
          </div>
        ))}
      </section>
      <section className="rounded-lg border border-red-600 bg-red-50 p-3">
        <p className="font-bold text-red-700">{m.ui.emergency_title}</p>
        <p>{m.ui.emergency}</p>
        <p className="mt-1 font-bold">{m.ui.ambulance} 101 · {m.ui.police} 100 · {m.ui.fire} 102</p>
      </section>
      {([[m.ui.duties_title, m.duties], [m.ui.rights_title, m.rights]] as const).map(([title, items]) => (
        <section key={title}>
          <p className="font-bold">{title}</p>
          <ul className="list-disc ps-5">{items.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      ))}
      <p className="font-bold text-red-700">{m.ui.stop}</p>
    </>
  );
}

export default function InfoSummaryView({ language, occupations, onContinue, onBack }: {
  language: BriefingLanguage;
  occupations: readonly string[];
  onContinue: () => void;
  onBack: () => void;
}) {
  const state = useSummaryModel(language, occupations);
  const m = state?.model;
  const [fullScreen, setFullScreen] = useState(false);
  const closeFullScreen = useCallback(() => setFullScreen(false), []);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-gray-700">תמצית מידע לעובד</p>
        {m && (
          <button type="button" onClick={() => setFullScreen(true)}
            className="rounded-lg border border-orange-300 px-3 py-2 text-sm font-medium text-orange-700 hover:bg-orange-50">
            ⤢ מסך מלא
          </button>
        )}
      </div>
      {!state && <p className="text-sm text-gray-500">טוען את תמצית המידע...</p>}
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {m && (
        <article dir={isRtlLanguage(language) ? 'rtl' : 'ltr'} lang={SUMMARY_LOCALE[language]} tabIndex={0} aria-label="תמצית מידע לעובד"
          className="space-y-4 overflow-auto rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-900"
          style={{ maxHeight: 'min(65vh, 600px)' }}>
          <SummaryBody m={m} />
        </article>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onContinue} disabled={!m}
          className="rounded-lg bg-orange-500 px-4 py-2 text-sm text-white hover:bg-orange-600 disabled:opacity-50">
          {CONTINUE_LABEL}
        </button>
        <button type="button" onClick={onBack} className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50">חזרה</button>
        {m && <PrintButton language={language} occupations={occupations} />}
      </div>
      {m && fullScreen && (
        <FullScreenReader title="תמצית מידע לעובד" continueLabel={CONTINUE_LABEL} onContinue={onContinue} onClose={closeFullScreen}>
          {/* Enlarged, not just wider: the text and the drawings are read from a distance on site */}
          <article dir={isRtlLanguage(language) ? 'rtl' : 'ltr'} lang={SUMMARY_LOCALE[language]}
            className="mx-auto max-w-3xl space-y-4 bg-white p-4 text-sm text-gray-900 [zoom:1.15] sm:[zoom:1.4]">
            <SummaryBody m={m} />
          </article>
        </FullScreenReader>
      )}
    </div>
  );
}

/** What the worker confirms about the summary, shown above the signature. */
export function SummaryAcknowledgment({ language, occupations, onReady }: {
  language: BriefingLanguage; occupations: readonly string[]; /** Signing is allowed only while the text is on screen */ onReady: (ready: boolean) => void;
}) {
  const state = useSummaryModel(language, occupations);
  const m = state?.model;
  const ready = !!m;
  useEffect(() => { onReady(ready); }, [ready, onReady]);
  if (state?.error) return <p role="alert" className="text-sm text-red-600">{state.error}</p>;
  if (!m) return <p className="text-sm text-gray-500">טוען את תמצית המידע...</p>;
  return (
    <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-800" dir={isRtlLanguage(language) ? 'rtl' : 'ltr'} lang={SUMMARY_LOCALE[language]}>
      {m.ui.ack} <span className="font-medium">({m.trades.map((t) => t.title).join(' · ')})</span>
    </p>
  );
}

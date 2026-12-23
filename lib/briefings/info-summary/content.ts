/** Builds the summary for a set of occupations in one language — the screen and the PDF use the same model. */
import type { BriefingLanguage } from '@/types';
import { OCCUPATIONS, TOPIC_LINES } from './catalog';

export interface SummaryUi {
  title: string; basis: string; intro: string; name: string; id: string; occupations: string; date: string;
  instructor: string; company: string; trade_risks: string; hazard: string; control: string; ppe: string;
  ppe_base: string; more: string; danger: string; dont: string; stop: string; ack_title: string; ack: string;
  signature: string; copy: string; page: string;
}
export interface SummaryContent {
  ui: SummaryUi;
  ppe: Record<string, string>;
  trades: Record<string, { t: string; r: string[][] }>;
}
export interface BriefingContent {
  topics: Array<{ key: string; title: string; risks: string; do: string[]; dont: string[] }>;
}
export interface SummaryModel {
  language: BriefingLanguage;
  ui: SummaryUi;
  trades: Array<{ code: string; title: string; rows: Array<[string, string]>; ppe: string }>;
  topics: Array<{ key: string; title: string; risks: string; do: string[]; dont: string[] }>;
}

export const SUMMARY_LOCALE: Record<BriefingLanguage, string> = {
  hebrew: 'he', arabic: 'ar', english: 'en', russian: 'ru', thai: 'th', sinhala: 'si', nepali: 'ne',
};
export const isRtlLanguage = (l: BriefingLanguage) => l === 'hebrew' || l === 'arabic';

export function buildSummaryModel(
  language: BriefingLanguage, content: SummaryContent, briefing: BriefingContent, occupations: readonly string[],
): SummaryModel {
  const chosen = OCCUPATIONS.filter((o) => occupations.includes(o.code));
  const topicKeys = [...new Set(chosen.flatMap((o) => o.topics))];
  return {
    language,
    ui: content.ui,
    trades: chosen.map((o) => {
      const t = content.trades[o.code];
      return { code: o.code, title: t.t, rows: t.r.map(([h, c]) => [h, c]), ppe: o.ppe.map((p) => content.ppe[p]).join(', ') };
    }),
    topics: topicKeys.map((key) => {
      const t = briefing.topics.find((x) => x.key === key)!;
      const pick = TOPIC_LINES[key];
      return { key, title: t.title, risks: t.risks, do: pick.do.map((i) => t.do[i]), dont: pick.dont.map((i) => t.dont[i]) };
    }),
  };
}

type Loader = () => Promise<{ default: unknown }>;
const SUMMARY: Record<BriefingLanguage, Loader> = {
  hebrew: () => import('./hebrew.json'), arabic: () => import('./arabic.json'), english: () => import('./english.json'),
  russian: () => import('./russian.json'), thai: () => import('./thai.json'), sinhala: () => import('./sinhala.json'),
  nepali: () => import('./nepali.json'),
};
const BRIEFING: Record<BriefingLanguage, Loader> = {
  hebrew: () => import('@/scripts/briefing-docs/content/hebrew.json'), arabic: () => import('@/scripts/briefing-docs/content/arabic.json'),
  english: () => import('@/scripts/briefing-docs/content/english.json'), russian: () => import('@/scripts/briefing-docs/content/russian.json'),
  thai: () => import('@/scripts/briefing-docs/content/thai.json'), sinhala: () => import('@/scripts/briefing-docs/content/sinhala.json'),
  nepali: () => import('@/scripts/briefing-docs/content/nepali.json'),
};

export async function loadSummaryModel(language: BriefingLanguage, occupations: readonly string[]): Promise<SummaryModel> {
  try {
    const [c, b] = await Promise.all([SUMMARY[language](), BRIEFING[language]()]);
    return buildSummaryModel(language, c.default as SummaryContent, b.default as BriefingContent, occupations);
  } catch (e) {
    console.error('[info-summary] content load failed:', e);
    throw new Error('טעינת תמצית המידע נכשלה — בדוק את החיבור ונסה שוב.');
  }
}

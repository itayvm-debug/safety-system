/**
 * אישור בדיקה שנחתם באפליקציה (לוח חשמל, פיגום, חפירה…) כמסמך PDF — בדפדפן בלבד.
 * המסמך נשמר כקובץ של הרשומה ב-site_checks, בדיוק כמו מסמך שהועלה.
 */
import type { Site, SiteItem } from '@/types';
import { CanvasDoc, canvasesToPdf } from '@/lib/documents/canvas-doc';
import { formatDateIL } from '@/lib/utils/date';
import { siteItemKind, type CheckAnswer, type SiteCheckType } from './site-checks';

export interface SignedCheck {
  company: string;
  site: Pick<Site, 'name' | 'address'>;
  item: Pick<SiteItem, 'name' | 'kind'> | null;
  type: SiteCheckType;
  date: string;
  answers: readonly CheckAnswer[];
  signerName: string;
  signerLicense: string | null;
  notes: string | null;
  signatureDataUrl: string;
}

export async function generateSiteCheckPdf(c: SignedCheck): Promise<Blob> {
  const doc = new CanvasDoc(true);
  const sign = c.type.sign!;
  doc.text(c.type.label, { size: 19, bold: true, gap: 2 });
  doc.text(c.type.regulation, { size: 9.5, color: '#4b5563', gap: 6 });
  doc.table([
    ...(c.company ? [['מבצע הבנייה', c.company]] : []),
    ['אתר', [c.site.name, c.site.address].filter(Boolean).join(', ')],
    ...(c.item ? [[siteItemKind(c.item.kind)?.label ?? 'פריט', c.item.name]] : []),
    ['תאריך הבדיקה', formatDateIL(c.date)],
    ['שם הבודק', c.signerName],
    ['תפקיד', sign.role],
    ...(sign.license ? [['מספר רישיון / תעודה', c.signerLicense ?? '']] : []),
  ], [0.3, 0.7]);
  doc.heading('מה נבדק', 13);
  doc.table(sign.checklist.map((line, i) => [line, c.answers[i] === 'na' ? 'לא רלוונטי' : 'תקין']), [0.78, 0.22], ['סעיף', 'תוצאה']);
  if (c.notes) { doc.heading('הערות', 12, 20); doc.text(c.notes); }
  doc.heading('אישור', 13, 140);
  doc.text('בדקתי את הסעיפים שלמעלה ומצאתי שהם תקינים. מותר להשתמש או להמשיך בעבודה.', { size: 11, gap: 8 });
  await doc.signature(c.signatureDataUrl, `חתימה: ${c.signerName}, ${sign.role}`);
  const now = new Date();
  doc.text(`נחתם במערכת SafeDoc ב-${formatDateIL(now)} בשעה ${now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' })}`, { size: 9, color: '#6b7280' });
  doc.numberPages('עמוד');
  return canvasesToPdf(doc.pages, c.type.label);
}

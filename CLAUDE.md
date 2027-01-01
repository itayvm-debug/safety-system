# CLAUDE.md

> **בתחילת כל סשן:** קרא את [HANDOFF.md](HANDOFF.md) (מצב עבודה, פעולה הבאה, חסמים) ואת [AGENTS.md](AGENTS.md) (Next.js 16 — לקרוא את התיעוד שב-`node_modules/next/dist/docs/` לפני כתיבת קוד).
> בסיום כל משימה: עדכן את HANDOFF.md.

## מטרת הפרויקט
SafeDoc — אפליקציית ווב מאובטחת לניהול מסמכי בטיחות של עובדים, מנהלי עבודה, רכבים, כלי צמ"ה וציוד הרמה באתרי בנייה. רב-חברתית (multi-tenant): כל חברה רואה רק את הנתונים שלה.

## שפת עבודה
- כל התקשורת עם המשתמש בעברית: הסברים, דוחות, טקסטים בממשק והודעות שגיאה.
- שמות משתנים, פונקציות, קבצים, טבלאות ועמודות באנגלית.
- תמיכה מלאה ב-RTL.
- **כל טקסט שהמשתמש רואה — כולל הודעות שגיאה — בעברית** (כלל קבוע, 2026-12-06). שגיאה גולמית (DB, Supabase Auth, "Failed to fetch") נרשמת ללוג בלבד:
  - בשרת: `serverErrorResponse(err, '<מקור>')` מ-`lib/http/api-errors.ts` — לעולם לא `{ error: err.message }`.
  - בדפדפן: `toUserMessage(errOrServerText, 'משפט בעברית')` מ-`lib/http/user-messages.ts` — לעולם לא `err.message` / `String(err)` ישירות.
  - הודעות קבועות: `ERROR_MESSAGES`, `LOGIN_MESSAGES`; שגיאות Supabase Auth: `authAdminErrorMessage`.
  - הבדיקה `lib/http/__tests__/user-messages.test.ts` סורקת את הקוד ונכשלת על חריגה. חריגים: ממשקי מכונה (cron עם Bearer, קודי AI שהמסך ממפה).

## מדיניות עבודה עצמאית (הוגדרה ע"י בעל הפרויקט, 2026-11-18)
המשתמש עובד מולך מממשק אחד (לשונית Code באפליקציית Claude). הוא מתאר בעיה בעברית; אתה מבצע את כל המחזור:
**קבלת בעיה → איסוף ראיות → אבחון → תיקון → בדיקות → commit ו-push → פריסה → אימות באתר → עדכון HANDOFF.md.**

מאושר מראש, במסגרת משימות SafeDoc, בלי לבקש אישור לכל פעולה:
- קריאה ועריכה של קוד והגדרות; הרצת פקודות, התקנת תלויות נחוצות, הרצת בדיקות.
- שימוש ב-MCP (Supabase, Vercel), ב-CLI (git, gh, npm/npx) ובדפדפן (Playwright).
- קריאת לוגים, הגדרות, סכמות ונתונים הנחוצים למשימה.
- ענפים, commit, push, PR ומיזוג; פריסה ל-Preview ול-Production ומעקב אחריה.
- SQL, מיגרציות ותיקוני נתונים/הרשאות גם בסביבה החיה — **רק** כשהם נחוצים ישירות למשימה, ההיקף נבדק (שאילתה מקדימה בקריאה בלבד), ויש דרך חזרה מוגדרת (סקריפט rollback או גיבוי נקודתי של השורות המושפעות).

מחוץ להרשאה — לעצור ולשאול:
- מחיקת מידע עסקי או היסטוריה ללא אפשרות שחזור; מחיקת פרויקט או חשבון.
- התחייבות כספית חדשה (שדרוג תוכנית וכו').
- חשיפת סודות (בפלט, ב-Git, בלוגים).
- שינוי מהותי בכלל עסקי שלא הוכרע (ראה "החלטות פתוחות" ב-HANDOFF.md).
- הזדהות אישית (OAuth/login) — לרכז בפנייה אחת קצרה.

מדיניות זו מחליפה הוראות קודמות כגון AUDIT ONLY / NO COMMIT / NO PUSH / NO DEPLOY, במסגרת העבודה המורשית.
כשכלי נכשל — לבדוק חלופה סבירה לפני שפונים למשתמש. לא לסיים ב"הקוד מוכן, תדחוף בעצמך".
**לא לטעון "תוקן באתר" כשאומת רק הקוד המקומי.** אימות באתר = הגרסה הפרוסה (commit) נבדקה + התנהגות נבדקה בכתובת החיה.

## סביבות וחיבורים (ללא סודות)
| מה | זיהוי |
|---|---|
| תיקייה | `C:\Users\itayv\OneDrive\שולחן העבודה\תוכנות\CLAUDE\safety` (גם שורש ה-Git) |
| GitHub | `itayvm-debug/safety-system`, ענף ראשי `main` |
| Vercel | פריסה אוטומטית מ-Git: push ל-`main` = Production, push לענף אחר = Preview (לאמת ב-MCP). כתובת חיה: `https://safety-system-henna.vercel.app` |
| Supabase | פרויקט `rwpahefpexizaicrrxoc` = **Production** (אין פרויקט בדיקות). Bucket פרטי `worker-files` |
| MCP | `.mcp.json`: `supabase` (מוגבל לפרויקט הזה), `vercel`. הזדהות OAuth דרך `/mcp` |
| GitHub CLI | `gh` 2.104 (winget, ב-PATH של המשתמש; נתיב מלא: `%LOCALAPPDATA%\Microsoft\WinGet\Packages\GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe\bin\gh.exe`) — מצב פריסת Vercel נראה גם ב-commit statuses של GitHub |

**`.env.local` מצביע ל-Production** (כולל service role וסיסמאות). אין להדפיס אותו. כל פקודה שטוענת אותו (`next dev`, `next build`, `npx playwright test`) עובדת מול הנתונים החיים.

## פקודות
| פעולה | פקודה | הערה |
|---|---|---|
| בדיקות יחידה | `npm test` (vitest) | לא נוגע ב-DB. אם worker קורס: `npx vitest run --pool=threads` |
| טיפוסים | `npx tsc --noEmit -p .` | אמור להיות נקי. שגיאות ב-`.next/*/validator.ts` = תיקיית build ישנה מקומית (לא קיימת ב-CI) |
| Lint | `npx eslint app lib components hooks middleware.ts` | קוד האפליקציה בלי שגיאות (אזהרות בלבד). שגיאות ידועות רק ב-`promo/` ובחלק מ-`tests/**/*.spec.ts` |
| CI | `.github/workflows/ci.yml` | בכל push: בדיקות, טיפוסים, lint, build — בלי סודות ובלי DB |
| בדיקת דפדפן מבודדת | `node tests/isolated/briefing-persistence.e2e.mjs --workdir <תיקייה מחוץ לפרויקט>` | מעתיק בלי `.env*`, Supabase מדומה בזיכרון, Chromium + Service Worker אמיתי |
| Playwright הקיים (`tests/**/*.spec.ts`) | **לא להריץ** | `playwright.config.ts` טוען `.env.local` = Production. רק אחרי שתוקם סביבת בדיקות |
| Build | `npm run build` | טוען `.env.local`. ל-build מבודד — להשתמש ברנר המבודד |
| פריסה | `git push origin main` → Vercel | לעקוב: `vercel ls safety-system --environment production --meta githubCommitSha=<sha>` (Vercel CLI מחובר). לאמת באתר. commit של תיעוד/SQL/בדיקות בלבד לא נפרס (`ignoreCommand` ב-`vercel.json`) |

## ארכיטקטורה — כללים שאסור לשבור
- **Auth:** שם משתמש + סיסמה (Supabase `signInWithPassword` בשרת) → cookie חתום `safedoc_session` (HMAC, 7 ימים, נאכף בשרת). מסלולי ההתחברות בטלפון (`phone-login`, `check-phone`) **הוסרו**. `authorized_phones` אינה מנגנון ההתחברות.
- **הקשר חברה:** כל קריאה/כתיבה עוברת `getCurrentCompanyContext()` / `requireCompanyAdminRole()` (בודקים DB: profile פעיל, membership פעיל, חברה פעילה) ומסננת `company_id`. לעולם לא לסמוך על companyId מהלקוח.
- **DB:** כל הגישה מהשרת עם `createServiceClient()` (service role). אין שימוש ב-client של הדפדפן מול טבלאות. אדמין פלטפורמה נבדק ב-DB (`requirePlatformAdmin`), לא מה-cookie.
- **הרשאות DB (2026-11-18):** ל-`anon`/`authenticated` אין הרשאות ב-`public`, וברירת המחדל לאובייקטים חדשים סגורה. טבלה/פונקציה חדשה — RLS פעיל, בלי GRANT ללקוח. `safedoc_health_check()` רצה כל יום (`/api/maintenance/daily`) ומתריעה במייל לאדמיני הפלטפורמה. מיגרציה שהקוד תלוי בה — להוסיף לה בדיקה ב-health check.
- **קבצים:** נתיבי העלאה חתומים (`issueUploadPath`), צירוף קובץ רק דרך `validateFileFields`. מחיקה אוטומטית מ-Storage רק לפי `AUTO_REMOVE_ON` ב-`lib/storage/file-paths.ts` (תמיד עם בדיקת הפניות). **לא למחוק היסטוריית תדריכים או מסמכים חתומים.**
- **מנוע סטטוס משותף:** `lib/documents/status.ts` + `lib/documents/issues.ts` + `lib/documents/issue-data.ts`. Dashboard, `/issues`, התראות, דפי ישויות וייצוא חייבים להשתמש בהם. לא לשכפל לוגיקת סטטוס.
- **Service Worker** (`public/sw.js`): שומר במטמון רק קבצים סטטיים ללא query. לעולם לא דפים/RSC/API. שינוי ב-SW = העלאת `CACHE_VERSION`.
- **מטמון לא-מקוון** (`lib/offline/cache.ts`): מפתחות גלובליים, מנוקים בכניסה/יציאה/החלפת חברה (`clearAllSnapshots`).
- **AI לחילוץ זהות:** כבוי אלא אם `AI_IDENTITY_EXTRACTION_ENABLED=true` (החלטה עסקית פתוחה).
- **Cron:** `lib/auth/cron.ts` — דורש `CRON_SECRET` (Bearer) מוגדר ב-Vercel. נתיב cron חדש — להוסיף גם ל-`PUBLIC` ב-`middleware.ts` (אחרת 401).
- **אימות דו-שלבי (TOTP):** `lib/auth/totp.ts`, `mfa-store.ts`, `mfa-policy.ts`, `login-response.ts`. **רשות לכולם** (החלטת בעלים 2026-11-18 — אין חובה, אין באנר, אין מועד; להחזרת חובה: `MFA_REQUIRED_ROLES` ב-`mfa-policy.ts`). מי שהפעיל — תמיד נדרש קוד. סוד מוצפן ב-`user_mfa_factors` עם `MFA_ENCRYPTION_KEY` (Vercel, Sensitive) — **אסור להחליף/למחוק את המפתח** (נועל את כל מי שהפעיל). session מונפק רק דרך `buildLoginResponse`. לא להפעיל אימות דו-שלבי על חשבון של המשתמש בבדיקות.
- **הגבלת קצב:** `lib/rate-limit/db.ts` (פונקציה `rate_limit_check` ב-DB). התחברות: 10/15 דק' לפי IP **ו**-10/15 דק' לפי חשבון. נכשל פתוח עם `console.error`.

## כללים עסקיים קיימים
- סטטוסים: valid / expiring_soon (≤14 יום) / expired / missing / not_required. סטטוס ישות = החמור ביותר.
- עובד זר: אשרת עבודה חובה תמיד (גם אם נשמרה בעבר "לא נדרש").
- אישור שב"כ (החלטת בעלים 2027-01-01): נבדק רק לעובד שנרשם לו אישור (`lib/compliance/shabak-permit.ts`); בתוקף בלי קובץ = צהוב, לא חוסם.
- תעודת זהות: קיום קובץ מספיק (ללא תוקף).
- עבודה בגובה: הטוב מבין אישור עבודה בגובה ואיסור עבודה בגובה.
- תדריך בטיחות: נקבע לפי התדריך האחרון שהושלם (`getLatestCompletedSafetyBriefing`), תוקף שנה קלנדרית (29.2 → 28.2).
- מדריך תדריך (תיקון 2026 לתקנות מסירת מידע והדרכת עובדים, תקנה 3(א3); החלטת בעלים 2026-12-08): תדריך מ-16.10.2026 (וכל תדריך במערכת) נשמר **רק** עם `instructor_id` של מדריך פעיל שחתם דיגיטלית על הצהרת "בעל מקצוע מתאים" (`briefing_instructors`, מסך `/instructors`). הצהרה חתומה לא נערכת ולא נמחקת. נושאי ההדרכה: `lib/briefings/instructor-topics.ts`.
- רישיון מקצועי: קובץ חובה; תוקף נבדק רק אם הוזן.
- רישיון נהיגה (החלטת בעלים 2026-12-27): אחד לכל עובד, רק ב-`professional_licenses` (`lib/workers/driving-license.ts`; נאכף בשרת וב-unique index). לא להחזיר אותו ל-`manager_licenses` / לכרטיס מנהל עבודה.
- הדרכה נוספת לעובד זר (תקנה 3א, הוראת שעה 16.10.2026–15.10.2028): 8 שעות במוסד מוכר, מועד לפי תאריך כניסה ראשונה (`lib/compliance/foreign-training.ts`). פטור זמני ברמת חברה (`companies.foreign_training_exempt` + סיבה — אילת, החלטת בעלים 2026-12-08); כל טוען עובדים בשרת חייב `annotateWorkers`/`withCompanyCompliance`.
- מנהל עבודה אחראי: רישום במרשם מנהלי עבודה חובה, תוקף עד 5 שנים (`lib/compliance/foreman.ts`).
- ציוד: תדירות בדיקת בודק מוסמך לפי `inspection_class` — 6/14/26 חודשים (`lib/compliance/inspection-classes.ts`); תוקף ארוך מהמותר נחסם ונחשב "חסר".
- מספר עובד (`workers.employee_number`): רשות, ייחודי בחברה, לא תלוי בדרכון; כל חיפוש עובדים כולל אותו (`lib/workers/employee-number.ts`).
- רשימת עובדים לפי ארץ (החלטת בעלים 2027-01-01): `lib/workers/country.ts`, ישראלים בקבוצה אחת וזרים לפי `citizenship` שבדרכון. לנוחות בלבד; לא לרשום ולא לנחש מוצא אתני.
- העברה/מיזוג בין צמ"ה לרכבים: רק דרך `move_equipment` (DB). `moved_to_id` = כרטיס שהוחלף, בארכיון; לא לשחזר ולא להציג אותו.
- ביטוח חובה: רק בכלי צמ"ה אפשר לסמן "לא נדרש" (`mandatory_insurance_required`, `lib/compliance/heavy-insurance.ts`; החלטת בעלים 2026-12-22). ברכבים תמיד חובה.
- אתרים: חובות ברמת האתר, ולכל פריט באתר (`site_items`: לוח חשמל, חזית פיגום, חפירה ועוד) בדיקות משלו (`lib/compliance/site-checks.ts`; החלטת בעלים 2026-12-23). תוקף ותפקיד החותם נקבעים בשרת; אירוע (גשם, הפסקה, שינוי, ליקוי) מחייב בדיקה חוזרת. טעינת בדיקות רק דרך `lib/compliance/site-loader.ts` (view `site_checks_latest`). אתר או פריט לא פעיל לא נספר; עם בדיקות שמורות — לא נמחק.
- ליקוי בבדיקת אתר (החלטת בעלים 2026-12-24): בדיקה נשמרת גם כ"לא תקין" (`result='defect'`, `defects`, עד 4 תמונות). עד רישום תיקון (`fixes_id` + `fix_note`) הסוג אדום, והשרת חוסם בדיקה תקינה רגילה — כך התיעוד מראה מתי נמצא ומתי הוסר. ליקוי שתוקן לא נמחק. בבדיקת בודק חיצוני (`recheckOn` בלי `sign`) רק דוח חדש סוגר. תעודת החותם (`license_file_url`, רשות, תמונה או PDF) בבדיקות של בעל רישיון (`takesCertificate`), נכנסת גם למסמך. המסמך: `lib/compliance/site-check-document.ts` (לוגו החברה, תוצאה, לפני/אחרי).
- תמצית מידע לעובד (תקנה 7; החלטת בעלים 2026-12-23): חובה לכל עובד, לפי העיסוקים שסומנו (`lib/briefings/info-summary/`), חסרה = ליקוי; תוקף שנה ממועד המסירה כמו התדריך, מחושב מ-`given_at` ולא נשמר (החלטת בעלים 2026-12-24). חתימת העובד בכל עמוד, ובעמוד האחרון טבלת כל הפרטים והחתימה. בתדריך מהמערכת נחתמת יחד איתו: חתימה אחת, שני מסמכים, שמירה אחת. מאויר: לכל סיכון זוג איורים (לא נכון / נכון) ב-`public/info-summary/`, נוצרים מ-`scripts/info-summary-art/` (`build.mjs` → `pack.py`; לא לערוך PNG ידנית, ואיור ששונה אחרי פריסה = העלאת `CACHE_VERSION`). גרסה ריקה להדפסה לכל העיסוקים והשפות: `node scripts/info-summary-art/print-all.mjs <תיקייה>`.
- רופא תעסוקתי (החלטת בעלים 2026-12-15): עובד מעל 50 (51+ לפי שנת לידה) וגם חשוף לרעש (מקצוע או סימון ידני) — בדיקה אחת לשנה (`lib/compliance/occupational-health.ts`); חסר שנת לידה/מקצוע = צהוב.
- תדריך בטיחות: 7 שפות (כולל סינהלית ונפאלית), נבנה מ-`scripts/briefing-docs/` (תוכן JSON → PowerPoint → PDF). לא לערוך את ה-PDF ידנית. A4: חתימת העובד בכל עמוד וטבלת פרטים בסוף, מיקומים ב-`lib/briefings/briefing-layout.json`. 19 פרקים זהים בכל השפות; הצהרה "פנים אל פנים" + שורת אישור מדריך (בלי חתימה). תדריך בשפה זרה נשמר עם העותק העברי מצורף (תקנה 7(ב), `lib/briefings/hebrew-copy.ts`, `public/briefing-copies/`).
- רשומות לא פעילות/בארכיון לא נספרות בליקויים ובייצוא.

## אבטחה ופרטיות
- המערכת מכילה מידע אישי רגיש (ת"ז, דרכונים, אשרות). כל קובץ = פרטי.
- אין לחשוף קבצים או נתונים ללא אימות והרשאה תקינים; אין להחליש הרשאה כדי שבדיקה תעבור.
- שמירה על הפרדת חברות. בדיקות הרסניות רק על חברת QA פנימית (`4f3d08b0-6317-40bf-8f69-1702c39f9f05`), לעולם לא על SafeDoc/Company A (`00000000-0000-0000-0000-000000000001`).
- לא לשים סיסמאות QA ב-URL, בלוגים או בהודעות.

## הנחיות הנדסיות
- לא להוסיף פיצ'רים שלא התבקשו; להעדיף פשטות, תחזוקתיות ואבטחה.
- לעבוד בשלבים קטנים; ולידציה בלקוח ובשרת.
- כל תיקון באג — עם בדיקת רגרסיה שנכשלת על הקוד הישן ועוברת אחרי התיקון.
- דפוס תקלה חוזר: `[id]/route.ts` שהועתק מ-route האוסף — לבדוק בכל מודול חדש.
- SQL מוצע נשמר ב-`supabase/proposed/<תאריך>-<נושא>/` עם בדיקה מקדימה, אימות ו-rollback.

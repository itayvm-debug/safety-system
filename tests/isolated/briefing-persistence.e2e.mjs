// Isolated browser regression: a completed safety briefing must survive leaving the
// worker card, re-entering it from the list and a full reload, and the list and the
// card must agree. Another invalid document must keep the worker invalid.
//
// Safe by construction:
//   * the app is built and run from a copy of the repository WITHOUT any .env* file
//     (the run aborts if one is found), so .env.local / production keys are never read;
//   * Supabase points to an in-memory mock on 127.0.0.1 (mock-supabase.mjs);
//   * the browser is a fresh Playwright Chromium profile with the real Service Worker.
//
// Usage (from the repository root):
//   node tests/isolated/briefing-persistence.e2e.mjs --workdir <empty or previous work dir>
//        [--skip-build] [--sw <path to an alternative public/sw.js>] [--keep] [--only appointment|place|permit] [--out <dir for the generated PDFs and screenshots>]
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, copyFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, basename } from 'node:path';
import { createMockSupabase } from './mock-supabase.mjs';

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const WORKDIR = resolve(arg('--workdir') ?? join(REPO, '..', 'safedoc-isolated-e2e'));
const SW_OVERRIDE = arg('--sw');
// Application source to build (default: this repository). Lets the same scenario run
// against an exported commit, e.g. `git archive <sha> | tar -x -C <dir>`.
const SOURCE = resolve(arg('--source') ?? REPO);
const OUT = arg('--out') && resolve(arg('--out'));
const ONLY = arg('--only'); // one scenario while working on it; the full run has no --only
const SKIP_BUILD = args.includes('--skip-build');
const MOCK_PORT = 54399;
const APP_PORT = 3999;
const BASE = `http://127.0.0.1:${APP_PORT}`;

const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) =>
    !/SUPABASE|SESSION_SECRET|CRON_SECRET|RESEND|ANTHROPIC|COOKIE_SECRET|REPORT_|NEXT_PUBLIC_APP_URL/.test(k))),
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'mock-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'mock-service-key',
  SESSION_SECRET: 'isolated-e2e-session-secret',
  NEXT_PUBLIC_APP_URL: BASE,
  NEXT_TELEMETRY_DISABLED: '1',
};

// ── 1. Prepare the isolated copy ─────────────────────────────────
function prepareWorkdir() {
  if (WORKDIR === REPO || WORKDIR.startsWith(REPO + '\\') || WORKDIR.startsWith(REPO + '/')) {
    throw new Error('workdir must be outside the repository');
  }
  mkdirSync(WORKDIR, { recursive: true });
  for (const name of readdirSync(WORKDIR)) {
    if (name !== 'node_modules') rmSync(join(WORKDIR, name), { recursive: true, force: true });
  }
  const skip = new Set(['node_modules', '.next', '.git', 'promo', 'test-results', 'playwright-report']);
  cpSync(SOURCE, WORKDIR, {
    recursive: true,
    filter: (src) => {
      const name = basename(src);
      if (src === SOURCE) return true;
      if (/^\.env/.test(name)) return false;
      return !skip.has(name);
    },
  });
  if (!existsSync(join(WORKDIR, 'node_modules'))) {
    symlinkSync(join(REPO, 'node_modules'), join(WORKDIR, 'node_modules'), 'junction');
  }
}

function assertNoEnvFiles() {
  const found = readdirSync(WORKDIR).filter((n) => /^\.env/.test(n));
  if (found.length) throw new Error(`refusing to run: ${found.join(', ')} present in ${WORKDIR}`);
}

function next(argsList, opts = {}) {
  const bin = join(WORKDIR, 'node_modules', 'next', 'dist', 'bin', 'next');
  return [process.execPath, [bin, ...argsList], { cwd: WORKDIR, env: ENV, ...opts }];
}

// ── 2. Data (all synthetic) ──────────────────────────────────────
const day = (offset) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
const C = '11111111-1111-4111-8111-111111111111';
const U = '22222222-2222-4222-8222-222222222222';
const W1 = '33333333-3333-4333-8333-333333333331';
const W2 = '33333333-3333-4333-8333-333333333332';
const W3 = '33333333-3333-4333-8333-333333333333';
const W4 = '33333333-3333-4333-8333-333333333334';
const S1 = '66666666-6666-4666-8666-666666666661';
const BOARD = '77777777-7777-4777-8777-777777777771';
const NAME3 = 'בדיקה תמצית-מידע';
const NAME4 = 'בדיקה מפעיל-כלים';
const NAME1 = 'בדיקה תדריך-בלבד';
const NAME2 = 'בדיקה אשרה-פגה';
const created = '2026-01-01T08:00:00.000Z';

const worker = (id, full_name, passport) => ({
  id, company_id: C, full_name, is_foreign_worker: true, passport_number: passport, national_id: null,
  phone: null, notes: null, project_name: null, photo_url: null, subcontractor_id: null,
  responsible_manager_id: null, is_crane_operator: false, is_responsible_site_manager: false,
  is_active: true, is_archived: false, birth_year: 1995, profession: 'פועל בניין', created_at: created, updated_at: created,
});
const doc = (worker_id, doc_type, expiry_date) => ({
  id: randomUUID(),
  worker_id, company_id: C, doc_type, file_url: `documents/1700000000000-${doc_type.padEnd(16, '0').slice(0, 16)}.pdf`,
  expiry_date, is_required: true, uploaded_at: created, updated_at: created, created_at: created,
});

const SEED = {
  profiles: [{ id: U, is_active: true, role: 'user', full_name: 'QA' }],
  company_members: [{ id: '44444444-4444-4444-8444-444444444444', user_id: U, company_id: C, role: 'admin', is_active: true }],
  companies: [{ id: C, name: 'Isolated QA', settings: {}, is_active: true, logo_url: '/company-logo.png' }],
  workers: [worker(W1, NAME1, 'P1000001'), worker(W2, NAME2, 'P1000002'), { ...worker(W3, NAME3, 'P1000003'), profession: 'מרצף' }, { ...worker(W4, NAME4, 'P1000004'), is_crane_operator: true }],
  heavy_equipment: [['שופל', 'CAT', '900001'], ['באגר', 'Volvo', '900002'], ['מלגזה טלסקופית', null, '900003']].map(([description, manufacturer, license_number], i) => ({
    id: `88888888-8888-4888-8888-88888888888${i}`, company_id: C, description, manufacturer, license_number, machine_identifier: null, safe_working_load: null, power_type: null,
    is_active: true, is_archived: false, moved_to_id: null, created_at: created, updated_at: created,
  })),
  lifting_machine_appointments: [],
  documents: [
    doc(W1, 'id_document', null), doc(W1, 'work_visa', day(300)), doc(W1, 'height_permit', day(300)),
    doc(W2, 'id_document', null), doc(W2, 'work_visa', day(-30)), doc(W2, 'height_permit', day(300)),
  ],
  safety_briefings: [],
  // 2026-12-23: the information summary is mandatory; W1/W2 have one, W3 gets it together with the briefing
  worker_info_summaries: [W1, W2].map((worker_id) => ({
    id: randomUUID(), company_id: C, worker_id, briefing_id: null, mode: 'external', occupations: ['labourer'], language: 'hebrew',
    instructor_id: null, conducted_by: null, file_url: 'documents/1700000000000-summary000000000.pdf', given_at: '2026-11-01', created_at: created,
  })),
  sites: [{ id: S1, company_id: C, name: 'אתר בדיקה', address: 'רחוב 1', manager_id: null, is_active: true, created_at: created, updated_at: created }],
  site_items: [{ id: BOARD, company_id: C, site_id: S1, kind: 'electrical_board', name: 'לוח חשמל ראשי', is_active: true, recheck_at: null, recheck_reason: null, reapprove_at: null, created_at: created }],
  site_checks: [],
  // 2026-12-08: a foreign worker also needs the 8-hour 3א training (the company here is not exempt);
  // both have it, so the card status depends on the briefing / visa only.
  foreign_worker_trainings: [W1, W2].map((worker_id) => ({
    id: randomUUID(), company_id: C, worker_id, training_date: '2026-11-01', institution: 'QA', hours: 8,
    language: null, file_url: 'documents/1700000000000-fwtraining000000.pdf', created_at: created, updated_at: created,
  })),
  // 2026-12-08: a briefing needs a declared instructor (תקנה 3(א3), תיקון 2026)
  briefing_instructors: [{
    id: '55555555-5555-4555-8555-555555555555', company_id: C, full_name: 'QA Instructor', id_number: '000000018',
    role: 'QA', experience: 'QA', training: 'QA', other_qualifications: null, phone: '0500000000', email: null,
    topics: ['general_site'], other_topics: null, declaration_pdf_url: 'briefings/1700000000000-decl.pdf',
    signature_url: 'signatures/1700000000000-sig.png', signed_at: created, is_active: true, created_at: created, updated_at: created,
  }],
};

function sessionCookie() {
  const b64 = (b) => Buffer.from(b).toString('base64url');
  const data = b64(JSON.stringify({ userId: U, email: 'qa@isolated.test', username: 'qa', role: 'user', loginAt: Date.now() }));
  const sig = createHmac('sha256', ENV.SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

// ── 3. Scenario ──────────────────────────────────────────────────
const LABELS = ['פג תוקף', 'עומד לפוג', 'חסר', 'תקין'];
const results = [];
const check = (ok, msg) => { results.push({ ok, msg }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); };

async function scenario(chromium, mock) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL: BASE, serviceWorkers: 'allow', viewport: { width: 390, height: 844 } });
  await context.addCookies([
    { name: 'safedoc_session', value: sessionCookie(), url: BASE },
    { name: 'safedoc_consented', value: '1.1|1.2', url: BASE },
  ]);
  const page = await context.newPage();

  const listStatus = async (name) => {
    const row = page.locator('a', { hasText: name }).first();
    await row.waitFor({ timeout: 20000 });
    const text = await row.innerText();
    return LABELS.find((l) => text.includes(l)) ?? `?(${text})`;
  };
  const card = async (name) => {
    await page.locator('h1', { hasText: name }).waitFor({ timeout: 20000 });
    const header = page.locator('div.rounded-xl', { has: page.locator('h1', { hasText: name }) }).first();
    const text = await header.innerText();
    const banner = page.locator('div.rounded-xl', { has: page.locator('p', { hasText: /דורש טיפול מיידי|דורש מעקב/ }) });
    const issues = (await banner.count()) ? await banner.first().locator('li').allInnerTexts() : [];
    return { status: LABELS.find((l) => text.includes(l)) ?? `?(${text})`, issues: issues.map((s) => s.trim()) };
  };
  const openFromList = async (name) => {
    await page.locator('a', { hasText: name }).first().click();
    try {
      await page.locator('h1', { hasText: name }).waitFor({ timeout: 10000 });
    } catch {
      // 2026-12-01: the first click sometimes got lost (the list re-renders when GET /api/workers
      // replaces the offline snapshot, or the Service Worker's controllerchange reload lands
      // just then). Click again once; a real failure still times out below.
      if (!/\/workers\/[^/]+$/.test(new URL(page.url()).pathname)) {
        // The first click may still be navigating: the row disappears under the second one
        await page.locator('a', { hasText: name }).first().click({ timeout: 5000 }).catch(() => {});
      }
      await page.locator('h1', { hasText: name }).waitFor({ timeout: 20000 });
    }
  };
  // The list first paints its offline snapshot, then replaces it with GET /api/workers.
  // Wait for that response so the check reads what the server returned.
  const backToList = async () => {
    const fresh = page.waitForResponse((r) => r.url().endsWith('/api/workers') && r.request().method() === 'GET');
    await page.locator('a', { hasText: 'רשימת עובדים' }).first().click();
    await page.waitForURL(/\/workers$/);
    check((await fresh).status() === 200, 'list reloaded its data from /api/workers');
    await page.waitForTimeout(300); // let React render the fetched list
  };
  const completeBriefing = async (workerId) => {
    await page.getByRole('button', { name: /בצע תדריך|עדכן תדריך/ }).click();
    await page.getByRole('button', { name: 'העלאת תדריך קיים' }).click();
    const upload = page.waitForResponse((r) => r.url().endsWith('/api/upload') && r.request().method() === 'POST');
    await page.locator('input[type=file]').last().setInputFiles({
      name: 'briefing.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
    });
    check((await upload).status() === 200, `${workerId === W1 ? 'W1' : 'W2'}: file upload answered 200`);
    await page.getByText('briefing.pdf').waitFor(); // the upload zone shows the uploaded file name
    const instructor = page.locator('#sb-ext-instructor');
    await instructor.waitFor({ timeout: 20000 });
    await instructor.selectOption({ index: 1 });
    const save = page.waitForResponse((r) => r.url().endsWith('/api/safety-briefings') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'שמור תדריך' }).click();
    const res = await save;
    const body = await res.json();
    return { status: res.status(), body };
  };

  // Install the Service Worker the way a returning user has it.
  await page.goto('/workers');
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 30000 });
  // PwaRegistration reloads the page itself on controllerchange; let that settle first.
  await page.waitForTimeout(1500);
  for (let attempt = 0; ; attempt++) {
    try { await page.goto('/workers'); break; } catch (e) { if (attempt) throw e; await page.waitForTimeout(1500); }
  }
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'Service Worker controls the page');
  if (ONLY === 'permit') { await shabakScenario(page, mock); await browser.close(); return; }
  if (ONLY === 'place') { await placeScenario(page, mock); await browser.close(); return; }
  if (ONLY === 'appointment') { await appointmentScenario(page, mock); await browser.close(); return; }

  for (const [id, name, expected, otherIssue] of [
    [W1, NAME1, 'תקין', null],
    [W2, NAME2, 'פג תוקף', 'אשרת עבודה'],
  ]) {
    const tag = id === W1 ? 'W1' : 'W2';
    const before = { list: await listStatus(name) };
    await openFromList(name);
    before.card = await card(name);
    check(before.card.issues.includes('תדריך בטיחות'), `${tag}: before — card lists the missing briefing`);
    check(before.list === before.card.status, `${tag}: before — list (${before.list}) and card (${before.card.status}) agree`);

    // 1. Save: server answer, stored record and stored file
    const saved = await completeBriefing(id);
    check(saved.status === 200, `${tag}: POST /api/safety-briefings answered ${saved.status}`);
    const row = mock.db.safety_briefings.find((b) => b.worker_id === id);
    check(!!row && row.expires_at === `${Number(row.briefed_at.slice(0, 4)) + 1}${row.briefed_at.slice(4)}`,
      `${tag}: briefing stored with expiry one year after ${row?.briefed_at}`);
    check(!!row?.file_url && mock.storage.has(`worker-files/${row.file_url}`), `${tag}: briefing file stored and referenced`);

    // 2. Screen state right after saving
    const now = await card(name);
    check(!now.issues.includes('תדריך בטיחות'), `${tag}: after save — briefing no longer listed as an issue`);
    check(now.status === expected, `${tag}: after save — card shows ${now.status}, expected ${expected}`);

    // 3. Leave, list, re-enter from the list (in-app navigation)
    await backToList();
    const listAfter = await listStatus(name);
    check(listAfter === expected, `${tag}: list after save shows ${listAfter}, expected ${expected}`);
    await openFromList(name);
    const reentered = await card(name);
    check(!reentered.issues.includes('תדריך בטיחות'), `${tag}: re-entered card does not list the briefing (issues: ${reentered.issues.join(', ') || 'none'})`);
    check(reentered.status === listAfter, `${tag}: re-entered card (${reentered.status}) agrees with the list (${listAfter})`);

    // 4. Full reload
    await page.reload();
    const reloaded = await card(name);
    check(!reloaded.issues.includes('תדריך בטיחות') && reloaded.status === expected,
      `${tag}: after full reload card shows ${reloaded.status} and no briefing issue`);

    // 5. Another invalid document keeps counting
    if (otherIssue) {
      check(reloaded.issues.includes(otherIssue), `${tag}: "${otherIssue}" is still listed as an issue`);
    }
    await backToList();
  }

  await drivingLicenseScenario(page);

  await summaryScenario(page, mock);
  await siteScenario(page, mock);
  await appointmentScenario(page, mock);
  await shabakScenario(page, mock);
  await placeScenario(page, mock);
  await browser.close();
}

/** The stored PDF bytes (the upload may be wrapped in multipart). */
function pdfOf(mock, path) {
  const body = mock.storage.get(`worker-files/${path}`);
  if (!Buffer.isBuffer(body)) return null;
  const from = body.indexOf('%PDF-'), to = body.lastIndexOf('%%EOF');
  return from < 0 || to < 0 ? null : body.subarray(from, to + 5);
}
function keep(name, data) { if (OUT && data) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, name), data); } }

async function drawSignature(page) {
  const canvas = page.locator('canvas[aria-label^="אזור חתימה"]').last();
  await canvas.scrollIntoViewIfNeeded();
  const b = await canvas.boundingBox();
  await page.mouse.move(b.x + 40, b.y + 90); await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(b.x + 40 + i * 9, b.y + 90 + Math.sin(i) * 35);
  await page.mouse.up();
}
// A full-page screenshot resizes the window for a moment, and a resize clears an inline signature pad.
const shot = async (page, name, fullPage = true) => { if (OUT) { mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage }); } };

/** One driving licence per worker: added once, renewed in place, not offered again. */
async function drivingLicenseScenario(page) {
  await page.goto(`/workers/${W3}`);
  await page.locator('h1', { hasText: NAME3 }).waitFor({ timeout: 20000 });
  const add = page.getByRole('button', { name: '+ הוסף רישיון מקצועי' });
  if (!(await add.isVisible())) await page.getByRole('button', { name: /רישיונות מקצועיים/ }).first().click();
  await add.click();
  const select = page.locator('select', { hasText: '-- בחר סוג רישיון --' });
  await select.selectOption('רישיון נהיגה B');
  await page.getByLabel('תאריך תוקף הרישיון').fill('2026-01-01');
  await page.getByRole('button', { name: 'הוסף רישיון', exact: true }).click();
  await page.locator('h2', { hasText: 'רישיון נהיגה B' }).waitFor({ timeout: 20000 });
  await page.getByRole('button', { name: 'עדכן פרטים' }).click();
  await page.getByLabel('תוקף חדש').fill('2036-01-01');
  await page.getByLabel('דרגת הרישיון').selectOption('רישיון נהיגה C');
  await page.getByRole('button', { name: 'שמור', exact: true }).click();
  await page.getByText('תוקף: 01/01/2036').waitFor({ timeout: 20000 });
  check(await page.locator('h2', { hasText: 'רישיון נהיגה' }).count() === 1, 'W3: the driving licence is renewed in place, still one');
  await add.click();
  check(await select.locator('option', { hasText: 'רישיון נהיגה' }).count() === 0, 'W3: a second driving licence is not offered');
  await shot(page, '0-driving-license');
}

/** Briefing + information summary: two documents from one signature; then a summary alone in every language. */
async function summaryScenario(page, mock) {
  await page.goto(`/workers/${W3}`);
  await page.locator('h1', { hasText: NAME3 }).waitFor({ timeout: 20000 });
  check((await page.locator('li', { hasText: 'תמצית מידע לעובד' }).count()) > 0, 'W3: missing summary is listed as an issue');
  await page.getByRole('button', { name: /בצע תדריך|עדכן תדריך/ }).click();
  await page.getByRole('button', { name: 'תדריך ותמצית מידע מהמערכת' }).click();
  await page.getByRole('button', { name: 'תאילנדית', exact: true }).click();
  check(await page.getByRole('button', { name: '✓ מרצף' }).count() === 1 || await page.locator('button[aria-pressed=true]', { hasText: '✓' }).count() === 1, 'W3: the profession is pre-selected as an occupation');
  await page.locator('fieldset button[aria-pressed=false]').nth(4).click();
  await page.locator('#sb-instructor').selectOption({ index: 1 });
  await shot(page, '1-details');
  await page.getByRole('button', { name: /^המשך/ }).click();
  await page.getByRole('button', { name: /המשך לתמצית המידע/ }).click();
  await page.locator('article[lang]').waitFor({ timeout: 20000 });
  const pictures = await page.locator('article[lang] img').evaluateAll(async (all) => {
    all.forEach((i) => { i.loading = 'eager'; });
    await Promise.all(all.map((i) => i.decode().catch(() => {})));
    return { all: all.length, loaded: all.filter((i) => i.naturalWidth > 0).length };
  });
  check(pictures.all > 20 && pictures.loaded === pictures.all, `W3: every picture of the summary is shown (${pictures.loaded}/${pictures.all})`);
  await shot(page, '2-summary');
  // Owner, 2026-12-28: the summary could not be opened large
  const small = await page.locator('article[lang] img').nth(8).boundingBox();
  await page.getByRole('button', { name: /מסך מלא/ }).click();
  const reader = page.getByRole('dialog', { name: 'תמצית מידע לעובד' });
  const box = await reader.boundingBox();
  const view = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  check(Math.abs(box.width - view.w) < 20 && Math.abs(box.height - view.h) < 2, 'W3: the summary opens on the full screen');
  const large = await reader.locator('article img').nth(8).boundingBox();
  check(large.width > small.width, `W3: drawings are larger on the full screen (${Math.round(small.width)} → ${Math.round(large.width)})`);
  check(await reader.locator('article').evaluate((a) => a.parentElement.scrollWidth <= a.parentElement.clientWidth), 'W3: no sideways scrolling on the full screen');
  await shot(page, '2b-summary-full');
  await page.setViewportSize({ width: 1280, height: 800 });
  check(await reader.locator('article').evaluate((a) => a.parentElement.scrollWidth <= a.parentElement.clientWidth), 'W3: no sideways scrolling on a computer');
  await shot(page, '2c-summary-full-computer');
  await page.setViewportSize({ width: view.w, height: view.h });
  await reader.getByRole('button', { name: /סגור/ }).click();
  check(await reader.count() === 0, 'W3: the full screen closes back to the briefing');
  const file = page.waitForEvent('download', { timeout: 60000 });
  await page.getByRole('button', { name: 'הורדה להדפסה' }).click();
  check((await file).suggestedFilename().endsWith('.pdf'), 'W3: the empty form for printing is downloaded');
  await page.getByRole('button', { name: /קראתי והבנתי/ }).click();
  await drawSignature(page);
  await shot(page, '3-sign', false);
  const posts = [];
  const onReq = (q) => { if (q.method() === 'POST' && /safety-briefings|info-summaries/.test(q.url())) posts.push(q.url()); };
  page.on('request', onReq);
  const res = page.waitForResponse((x) => x.url().endsWith('/api/safety-briefings') && x.request().method() === 'POST', { timeout: 90000 });
  await page.getByRole('button', { name: 'סיום תדריך ושמירה' }).click();
  check((await res).status() === 200, 'W3: briefing with summary answered 200');
  page.off('request', onReq);
  check(posts.length === 1, 'W3: one save for the two documents');
  const b = mock.db.safety_briefings.find((x) => x.worker_id === W3);
  const s = mock.db.worker_info_summaries.find((x) => x.worker_id === W3);
  check(!!b && s?.briefing_id === b.id && s.language === 'thai' && s.occupations.length === 2, 'W3: the summary is stored, linked to the briefing');
  for (const [name, path] of [['briefing-thai', b?.file_url], ['summary-thai', s?.file_url]]) {
    const pdf = pdfOf(mock, path);
    keep(`${name}.pdf`, pdf);
    check(!!pdf && pdf.length < 4_000_000, `W3: ${name}.pdf stored (${Math.round((pdf?.length ?? 0) / 1024)}KB)`);
  }
  await page.getByText('נמסרה:').waitFor({ timeout: 10000 });
  // Owner, 2026-12-24: valid for one year from delivery, shown on the card
  const [gy, gm, gd] = (s?.given_at ?? '').slice(0, 10).split('-');
  const until = `${gm === '02' && gd === '29' ? '28' : gd}.${gm}.${Number(gy) + 1}`;
  const shown = await page.getByText('תוקף עד:').allTextContents();
  check(shown.some((t) => t.includes(until) || t.includes(until.replace(/\b0/g, '')) || t.includes(until.replaceAll('.', '/'))), `W3: the card shows the summary's validity (${until}; ${shown.join(' | ')})`);
  check((await page.locator('li', { hasText: 'תמצית מידע לעובד' }).count()) === 0, 'W3: the issue is gone right after saving');

  for (const [code, label] of [['hebrew', 'עברית'], ['arabic', 'ערבית'], ['english', 'אנגלית'], ['russian', 'רוסית'], ['sinhala', 'סינהלית (סרי לנקה)'], ['nepali', 'נפאלית']]) {
    await page.getByRole('button', { name: 'מסור תמצית חדשה' }).click();
    await page.getByRole('button', { name: /חתימה במערכת/ }).click();
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.locator('#is-instructor').selectOption({ index: 1 });
    await page.getByRole('button', { name: /המשך לתמצית/ }).click();
    await page.getByRole('button', { name: /קראתי והבנתי/ }).click();
    await drawSignature(page);
    const r = page.waitForResponse((x) => x.url().endsWith('/api/info-summaries') && x.request().method() === 'POST', { timeout: 60000 });
    await page.getByRole('button', { name: 'סיום ושמירה' }).click();
    const row = await (await r).json();
    const pdf = pdfOf(mock, row.file_url);
    keep(`summary-${code}.pdf`, pdf);
    check(row.language === code && !!pdf && pdf.length < 4_000_000, `summary alone in ${code} (${Math.round((pdf?.length ?? 0) / 1024)}KB)`);
    await page.getByRole('button', { name: 'מסור תמצית חדשה' }).waitFor();
  }
}

/** Owner, 2026-12-31: one signing for several machines, on one tidy page. */
async function appointmentScenario(page, mock) {
  await page.goto(`/workers/${W4}`);
  await page.locator('h1', { hasText: NAME4 }).waitFor({ timeout: 20000 });
  const open = page.getByRole('button', { name: '+ מינוי חדש' });
  if (!await open.isVisible().catch(() => false)) await page.getByText('מינוי מפעיל מכונת הרמה').first().click();

  const fill = async (label, value) => page.getByLabel(label, { exact: true }).fill(value);
  const next = () => page.getByRole('button', { name: /^המשך/ }).click();
  const sign = async (machines, name) => {
    await open.click();
    for (const m of machines) await page.getByRole('checkbox', { name: m }).check();
    if (machines.length > 1) {
      await page.getByRole('button', { name: '+ הוסף כלי שלא ברשימה' }).click();
      const extra = page.getByRole('group', { name: `כלי ${machines.length + 1}` });
      await extra.getByLabel('שם המכונה *').fill('מנוף שכור');
      await extra.getByLabel('עומס עבודה בטוח').fill('5 טון');
      await extra.getByLabel('סוג הפעלה').selectOption('hydraulic');
    }
    await shot(page, `${name}-1-machines`);
    await next();
    await fill('שם האב', 'ישראל'); await fill('כתובת', 'רחוב הבדיקה 1, אילת');
    await next();
    await fill('שם הממנה *', 'חברה לדוגמה בע"מ'); await fill('תפקיד', 'מנהל חברה'); await fill('כתובת', 'רחוב הבדיקה 2, אילת'); await fill('מיקוד', '8800000'); await fill('טלפון', '08-6000000');
    await next();
    await drawSignature(page);
    await next();
    await drawSignature(page);
    await shot(page, `${name}-2-sign`, false);
    const r = page.waitForResponse((x) => x.url().endsWith('/api/lifting-machine-appointments') && x.request().method() === 'POST', { timeout: 60000 });
    await page.getByRole('button', { name: 'שמור והפק PDF' }).click();
    const res = await r;
    const row = await res.json();
    const pdf = pdfOf(mock, row.pdf_url);
    keep(`${name}.pdf`, pdf);
    check(res.status() === 201 && !!pdf, `${name}: saved together with its document`);
    const { PDFDocument } = createRequire(join(WORKDIR, 'package.json'))('pdf-lib');
    check((await PDFDocument.load(pdf)).getPageCount() === 1, `${name}: the document is one page`);
    return row;
  };
  const many = await sign(['שופל', 'באגר', 'מלגזה טלסקופית'], 'appointment-many');
  check(many.machines.length === 4 && mock.db.lifting_machine_appointments.length === 1, 'appointment: four machines in one record, one signing');
  check(await page.getByText('שופל, באגר, מלגזה טלסקופית, מנוף שכור').count() === 1, 'appointment: the card lists every machine');
  const one = await sign(['שופל'], 'appointment-one');
  check(one.machines.length === 1, 'appointment: a single machine still works');
}

/** Site items: weekly check signed in the app, a scaffold facade added, rain reported. */
// 2027-01-01: the Shin Bet permit is tracked once a date or a file is saved.
async function shabakScenario(page, mock) {
  const saved = () => mock.db.documents.find((d) => d.worker_id === W4 && d.doc_type === 'shabak_permit');
  const save = async (act) => {
    const r = page.waitForResponse((x) => x.url().endsWith('/api/documents') && x.request().method() === 'POST');
    await act();
    check((await r).status() === 200, 'permit: saved');
  };
  await page.goto(`/workers/${W4}`);
  const box = page.locator('div.rounded-xl', { has: page.getByRole('heading', { name: 'אישור שב"כ', exact: true }) }).last();
  await box.waitFor({ timeout: 20000 });
  check((await box.innerText()).includes('לא נדרש') && !saved(), 'permit: a worker without one has no issue');
  const date = page.getByLabel('תוקף אישור שב"כ');
  const banner = page.locator('li', { hasText: 'אישור שב"כ' });
  await date.fill(day(100));
  await save(() => box.getByRole('button', { name: 'שמור', exact: true }).click());
  await page.waitForTimeout(300);
  check(saved()?.expiry_date === day(100) && await banner.filter({ hasText: 'חסר קובץ סרוק' }).count() === 1, 'permit: a valid date without a file asks for the file');
  await save(() => box.locator('input[type=file]').first().setInputFiles({ name: 'permit.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') }));
  await page.waitForTimeout(300);
  check(!!saved().file_url && await banner.count() === 0, 'permit: date and file, nothing to fix');
  await date.fill(day(-3));
  await save(() => box.getByRole('button', { name: 'שמור', exact: true }).click());
  await page.waitForTimeout(300);
  check((await box.innerText()).includes('פג תוקף') && await banner.count() === 1, 'permit: a past date is expired');
  await shot(page, 'permit');
}

// 2027-01-01: leaving a worker card returns to the same place in the list, with the same filters.
async function placeScenario(page, mock) {
  const names = Array.from({ length: 40 }, (_, i) => `סדרה עובד-${String(i + 1).padStart(2, '0')}`);
  const ids = names.map(() => randomUUID());
  mock.db.workers.push(...names.map((n, i) => worker(ids[i], n, `P20000${String(i + 1).padStart(2, '0')}`)));
  const row = (i) => page.locator(`#worker-row-${ids[i]}`);
  const top = async (i) => (await row(i).boundingBox())?.y ?? -9999;
  const invalid = page.getByRole('button', { name: /^לא תקין/ });
  ids.forEach((id, i) => { mock.db.workers.find((w) => w.id === id).citizenship = ['תאילנד', 'ירדן', 'סודן', null][Math.floor(i / 10)]; });
  const open = async (i) => {
    await row(i).evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 400, behavior: 'instant' }));
    await page.waitForTimeout(200);
    const before = await top(i);
    await row(i).locator('p').first().click();
    await page.locator('h1', { hasText: names[i] }).waitFor({ timeout: 20000 });
    return before;
  };
  const back = async (how) => {
    const fresh = page.waitForResponse((r) => r.url().endsWith('/api/workers') && r.request().method() === 'GET');
    await how();
    await fresh;
    await page.waitForTimeout(700);
  };
  const link = () => page.locator('a', { hasText: 'רשימת עובדים' }).first().click();

  await page.goto('/workers');
  await row(0).waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  const heads = await page.locator('main section').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  check(heads.join('|') === 'ירדן|תאילנד|אפריקה|עובדים זרים בלי ארץ', `country: groups in order (${heads.join('|')})`);
  const jordan = page.getByRole('button', { name: /^ירדן/ });
  await jordan.click();
  check(await row(12).count() === 0 && await row(2).count() === 1, 'country: a closed group hides only its workers');
  let before = await open(30);
  await back(link);
  check(Math.abs(await top(30) - before) < 4, `place: the link returns to the same row (${before} -> ${await top(30)})`);
  await shot(page, 'place-returned');
  check(await row(12).count() === 0, 'country: the closed group stays closed after returning');
  await jordan.click();
  await page.goto(`/workers/${ids[35]}/edit`);
  await page.getByLabel('ארץ (לפי הדרכון)').selectOption('ירדן');
  await page.getByRole('button', { name: 'שמור שינויים' }).click();
  await page.waitForURL(new RegExp(`/workers/${ids[35]}$`));
  check(mock.db.workers.find((w) => w.id === ids[35]).citizenship === 'ירדן', 'country: saved from the edit form');
  await page.goto('/workers');
  await page.locator('section[aria-label="ירדן"]').locator(`#worker-row-${ids[35]}`).waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);

  before = await open(20);
  await back(() => page.goBack());
  check(Math.abs(await top(20) - before) < 4, `place: the browser's back button too (${before} -> ${await top(20)})`);

  await page.getByLabel(/^חיפוש עובד/).fill('סדרה');
  await invalid.click();
  before = await open(25);
  mock.db.workers.find((w) => w.id === ids[25]).is_active = false; // no longer matches the list's filters
  await back(link);
  check(await page.getByLabel(/^חיפוש עובד/).inputValue() === 'סדרה' && /bg-red-600/.test(await invalid.getAttribute('class')), 'place: search and filter are kept');
  check(Math.abs(await top(25) - before) < 4, `place: the worker stays listed after he stopped matching the filter (${before} -> ${await top(25)})`);
  await page.getByLabel(/^חיפוש עובד/).fill('סדרה עובד');
  check(await row(25).count() === 0, 'place: changing the search applies the filters to him again');
  await page.goto('/workers');
  await row(0).waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  check(await page.evaluate(() => window.scrollY) === 0 && await page.getByLabel(/^חיפוש עובד/).inputValue() === '', 'place: an ordinary visit opens at the top, unfiltered');
}

async function siteScenario(page, mock) {
  await page.goto(`/sites/${S1}`);
  await page.getByRole('heading', { name: 'לוח חשמל ראשי' }).waitFor({ timeout: 20000 });
  await shot(page, '4-site');
  const cardOf = (title) => page.locator('div', { has: page.getByRole('heading', { name: title, exact: true }) }).last().locator('xpath=ancestor-or-self::div[contains(@class,"rounded-xl")][1]');
  const sign = async (title, license) => {
    const c = cardOf(title);
    await c.getByRole('button', { name: 'חתום על בדיקה' }).click();
    for (const ok of await c.getByRole('button', { name: 'תקין', exact: true }).all()) await ok.click();
    await c.getByLabel('שם הבודק').fill('בודק לדוגמה');
    if (license) await c.getByLabel('מספר רישיון או תעודה').fill('12345');
    await drawSignature(page);
    const r = page.waitForResponse((x) => /\/checks$/.test(x.url()) && x.request().method() === 'POST', { timeout: 60000 });
    await c.getByRole('button', { name: 'אישור ושמירה' }).click();
    const res = await r;
    return { status: res.status(), row: await res.json() };
  };
  const weekly = await sign('בדיקת לוח שבועית — מנהל עבודה', false);
  check(weekly.status === 200 && weekly.row.item_id === BOARD && weekly.row.method === 'signed' && weekly.row.expiry_date > day(5), 'site: weekly board check signed, next due in a week');
  keep('site-check.pdf', pdfOf(mock, weekly.row.file_url));
  check(!!pdfOf(mock, weekly.row.file_url), 'site: the signed check is stored as a PDF');

  // Owner, 2026-12-28: the document opens inside the app, without downloading it first
  await cardOf('בדיקת לוח שבועית — מנהל עבודה').getByRole('button', { name: 'צפה', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: /בדיקת לוח שבועית/ });
  await viewer.locator('iframe').waitFor({ state: 'attached', timeout: 20000 });
  check((await viewer.locator('iframe').getAttribute('src')).startsWith('blob:'), 'site: the document opens in the app');
  await viewer.getByRole('button', { name: /סגור/ }).click();

  // Not in order → saved with what was found and a photo; then the repair, a day later
  const board = cardOf('בדיקת לוח שבועית — מנהל עבודה');
  const fill = async (c, lines) => {
    for (const [i, name] of lines.entries()) await c.getByRole('listitem').nth(i).getByRole('button', { name, exact: true }).click();
  };
  const photo = async (c) => {
    const n = await c.locator('img[alt^="תמונה"]').count();
    await c.locator('input[type=file]').setInputFiles(join(REPO, 'public', 'branding', 'safedoc-brand-illustration.png'));
    await c.locator('img[alt^="תמונה"]').nth(n).waitFor({ timeout: 20000 });
  };
  const submit = async (c, name) => {
    await drawSignature(page);
    const r = page.waitForResponse((x) => /\/checks$/.test(x.url()) && x.request().method() === 'POST', { timeout: 60000 });
    await c.getByRole('button', { name, exact: true }).click();
    const res = await r;
    return { status: res.status(), row: await res.json() };
  };
  await board.getByRole('button', { name: 'חתום על בדיקה' }).click();
  await fill(board, ['תקין', 'לא תקין', 'לא תקין', 'תקין']);
  await board.getByLabel(/^מה לא תקין: הלוח/).fill('דלת הלוח שבורה ולא ננעלת');
  await board.getByLabel(/^מה לא תקין: כבלים/).fill('כבל מאריך עם בידוד קרוע ליד השקע השני, הכבל מונח על הרצפה באזור מעבר של כלים');
  await board.getByLabel('שם הבודק').fill('בודק לדוגמה');
  await photo(board);
  await shot(page, '4b-site-defect-form');
  const defect = await submit(board, 'שמור כלא תקין');
  check(defect.status === 200 && defect.row.result === 'defect' && defect.row.defects.length === 2 && defect.row.photo_urls.length === 1, 'site: a failed check is saved with what was found and a photo');
  keep('site-check-defect.pdf', pdfOf(mock, defect.row.file_url));
  await board.getByText('ממתין לתיקון').waitFor();
  await shot(page, '4c-site-defect-open');
  mock.db.site_checks.find((c) => c.id === defect.row.id).performed_at = day(-1);
  mock.db.site_checks.find((c) => c.id === weekly.row.id).performed_at = day(-7);
  await page.reload();
  // Owner, 2026-12-28: from the upload form there was no way to sign instead. What was typed is kept.
  check(await board.getByRole('button', { name: 'תקן וחתום באפליקציה', exact: true }).waitFor({ timeout: 20000 }).then(() => true, () => false), 'site: an open defect offers repair and signing in the app');
  await board.getByRole('button', { name: 'העלה מסמך חתום', exact: true }).click();
  await board.getByLabel(/^מה תוקן/).fill('הוחלפה דלת הלוח');
  await board.getByRole('button', { name: 'חתום באפליקציה', exact: true }).click();
  check(await board.getByLabel('מה תוקן').inputValue() === 'הוחלפה דלת הלוח', 'site: switching from upload to signing keeps the text');
  await fill(board, ['תקין', 'תקין', 'תקין', 'תקין']);
  await board.getByLabel('מה תוקן').fill('הוחלפה דלת הלוח והותקן מנעול חדש. הכבל המאריך הוחלף והורם מהרצפה.');
  await board.getByLabel('שם הבודק').fill('בודק לדוגמה');
  await photo(board);
  await shot(page, '4d-site-fix-form');
  const fixed = await submit(board, 'הליקוי תוקן, שמור');
  check(fixed.status === 200 && fixed.row.fixes_id === defect.row.id && fixed.row.result === 'ok', 'site: the repair is recorded and closes the defect');
  keep('site-check-fixed.pdf', pdfOf(mock, fixed.row.file_url));
  await board.getByRole('button', { name: /^היסטוריה/ }).click();
  await board.getByText(/הוסר ב-.*אחרי יום אחד/).waitFor();
  await board.getByRole('button', { name: 'צפה בתמונה 1' }).first().click();
  await page.getByRole('dialog', { name: /^תמונה 1/ }).locator('img').waitFor({ timeout: 20000 });
  check(true, 'site: a photo from the history opens in the app');
  await page.getByRole('dialog', { name: /^תמונה 1/ }).getByRole('button', { name: /סגור/ }).click();
  check(await board.getByText('ממתין לתיקון').count() === 0, 'site: the history shows when the defect was found and removed');
  await shot(page, '4e-site-fixed');

  // The electrician's certificate: a photo, then the saved one again, then a PDF
  const quarterly = cardOf('בדיקת מפסקי פחת במכשיר — רבעונית');
  const electrician = async (attach) => {
    await quarterly.getByRole('button', { name: 'חתום על בדיקה' }).click();
    await fill(quarterly, ['תקין', 'תקין']);
    await quarterly.getByLabel('שם הבודק').fill('חשמלאי לדוגמה');
    await quarterly.getByLabel('מספר רישיון או תעודה').fill('54321');
    await attach();
    await quarterly.getByText(/^התעודה צורפה/).waitFor({ timeout: 20000 });
    return submit(quarterly, 'אישור ושמירה');
  };
  const certificateInput = quarterly.getByLabel('תעודה או רישיון של הבודק', { exact: true });
  const first = await electrician(() => certificateInput.setInputFiles(join(REPO, 'public', 'branding', 'safedoc-hero.png')));
  check(first.status === 200 && !!first.row.license_file_url, 'site: the electrician’s certificate is attached');
  keep('site-check-certificate.pdf', pdfOf(mock, first.row.file_url));
  const again = await electrician(() => quarterly.getByRole('button', { name: /^התעודה של חשמלאי לדוגמה/ }).click());
  check(again.status === 200 && again.row.license_file_url === first.row.license_file_url, 'site: the saved certificate is used again');
  const asPdf = await electrician(() => certificateInput.setInputFiles({ name: 'cert.pdf', mimeType: 'application/pdf', buffer: pdfOf(mock, weekly.row.file_url) }));
  check(asPdf.status === 200 && /\.pdf$/.test(asPdf.row.license_file_url), 'site: a PDF certificate is attached');
  keep('site-check-certificate-pdf.pdf', pdfOf(mock, asPdf.row.file_url));
  await shot(page, '4f-site-certificate');

  await page.getByRole('button', { name: /פיגום \(כל חזית/ }).click();
  await page.getByLabel('שם לזיהוי באתר').fill('חזית צפונית');
  await page.getByRole('button', { name: 'הוסף', exact: true }).click();
  await page.getByRole('heading', { name: 'חזית צפונית' }).waitFor();
  const approval = await sign('אישור בונה פיגומים לפני שימוש', true);
  check(approval.status === 200 && approval.row.signer_license === '12345', 'site: scaffold facade approved by the builder');
  const wk = await sign('בדיקת פיגום שבועית — מנהל עבודה', false);
  check(wk.status === 200, 'site: weekly scaffold check signed');
  await shot(page, '5-site-signed');
  const scaffold = page.locator('div.bg-gray-50', { has: page.getByRole('heading', { name: 'חזית צפונית' }) }).last();
  check(await scaffold.getByText('פג תוקף').count() === 0, 'site: the facade is in order');
  await page.waitForTimeout(1100);
  await scaffold.getByRole('button', { name: 'דיווח על אירוע' }).click();
  await scaffold.getByRole('button', { name: 'גשם או רוח' }).click();
  await scaffold.getByText('אין להשתמש לפני בדיקה חוזרת').waitFor();
  check(await scaffold.getByText('פג תוקף').count() > 0, 'site: after rain the facade needs a new check');
  await shot(page, '6-site-rain');
  await sign('בדיקת פיגום שבועית — מנהל עבודה', false);
  await page.waitForTimeout(300);
  check(await scaffold.getByText('אין להשתמש לפני בדיקה חוזרת').count() === 0, 'site: the new check clears it');
}

// ── 4. Run ───────────────────────────────────────────────────────
async function main() {
  if (!SKIP_BUILD) prepareWorkdir();
  if (SW_OVERRIDE) copyFileSync(resolve(SW_OVERRIDE), join(WORKDIR, 'public', 'sw.js'));
  assertNoEnvFiles();

  if (!SKIP_BUILD) {
    // Turbopack refuses a node_modules junction that points outside the project root;
    // webpack accepts it. With a physical node_modules copy the default (Turbopack) is used.
    const linked = lstatSync(join(WORKDIR, 'node_modules')).isSymbolicLink();
    const [cmd, a, o] = next(linked ? ['build', '--webpack'] : ['build']);
    const r = spawnSync(cmd, a, { ...o, stdio: 'inherit' });
    if (r.status !== 0) throw new Error('build failed');
  }

  const mock = createMockSupabase(SEED);
  await mock.listen(MOCK_PORT);
  const [cmd, a, o] = next(['start', '-p', String(APP_PORT), '-H', '127.0.0.1']);
  const app = spawn(cmd, a, { ...o, stdio: ['ignore', 'pipe', 'pipe'] });
  app.stderr.on('data', (d) => process.stderr.write(`[app] ${d}`));
  try {
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* starting */ }
      await new Promise((r) => setTimeout(r, 1000));
    }
    const require = createRequire(join(WORKDIR, 'package.json'));
    const { chromium } = require('playwright');
    await scenario(chromium, mock);
  } finally {
    app.kill();
    await mock.close();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${failed ? `${failed} FAILED` : 'ALL PASSED'} (${results.length} checks)`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });

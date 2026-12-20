// Smoke test: verifies personal navigation views and AI Trainer chat on phone & desktop,
// failing on any JS error or "Si è verificato un errore" screen.
import assert from 'node:assert/strict';
import path from 'node:path';
import { openDb } from '../db.mjs';

const { chromium, devices } = await import(process.env.PLAYWRIGHT_PATH || 'playwright');

const U = process.env.BASE_URL || 'http://127.0.0.1:9191';
const DB = process.env.DB || path.join(import.meta.dirname, '..', 'data', 'forma.db');
const d = openDb(DB);
d.exec('PRAGMA busy_timeout=5000');

const clean = () => d.prepare("DELETE FROM sessions WHERE tok LIKE 'test-sv%'").run();
clean();

const usr = d.prepare("SELECT id FROM users WHERE role='user' AND consent_v>=2 ORDER BY id LIMIT 1").get()?.id;
assert.ok(usr, 'Seeded personal demo user required');

d.prepare("INSERT INTO sessions VALUES('test-sv-usr',?,?)").run(usr, Date.now() + 36e5);

const b = await chromium.launch();
const bad = [];
try {
  for (const dev of ['Pixel 7', 'Desktop Chrome']) {
    const c = await b.newContext({ ...devices[dev] });
    await c.addInitScript(() => {
      localStorage.setItem('pwa-skip', String(Date.now() + 9e8));
      sessionStorage.pushAsked = 1;
    });
    await c.addCookies([{ name: 's', value: 'test-sv-usr', url: U }]);
    const p = await c.newPage();
    p.on('pageerror', e => bad.push(dev + ' pageerror: ' + e.message));
    p.on('response', r => {
      if (r.status() >= 500) bad.push(dev + ' HTTP ' + r.status() + ' ' + r.url());
    });
    await p.goto(U, { waitUntil: 'networkidle' });
    await p.waitForTimeout(900);

    const agBtn = p.locator('nav .ag-btn:visible');
    assert.equal(await agBtn.count(), 1, `AI button missing on ${dev}`);
    await agBtn.click();
    await p.waitForSelector('#ag.open', { timeout: 3000 });
    await p.locator('#ag input[type="text"]').fill('Come sono andato questa settimana?');
    await p.locator('#ag button[type="submit"]').click();
    await p.waitForFunction(() => document.querySelectorAll('#ag .ag-m.a:not(.ag-wel)').length >= 1, { timeout: 5000 });
    const replyTxt = await p.locator('#ag .ag-m.a:not(.ag-wel)').last().innerText();
    assert.ok(replyTxt.length > 20, `Empty AI reply on ${dev}`);
    assert.ok((await p.locator('#ag .ag-badge').innerText()).length > 0, `AI mode badge missing on ${dev}`);
    await p.locator('#ag .ag-x').click();
    await p.waitForTimeout(300);
    console.log(dev, 'AI chat OK:', replyTxt.slice(0, 60).replace(/\n/g, ' '));

    const n = await p.locator('nav button:not(.ag-btn):not(.nav-logout):visible').count();
    for (let i = 0; i < n; i++) {
      await p.locator('nav button:not(.ag-btn):not(.nav-logout):visible').nth(i).click();
      await p.waitForTimeout(450);
      if (await p.getByText('Si è verificato un errore').count()) {
        bad.push(dev + ': error view at nav index ' + i);
      }
      await p.getByRole('button', { name: 'OK', exact: true }).click({ timeout: 200 }).catch(() => {});
    }
    console.log(dev, 'views:', n);
    await c.close();
  }
  assert.deepEqual(bad, []);
  console.log('PASS smoke-views');
} finally {
  await b.close();
  clean();
  d.close();
}

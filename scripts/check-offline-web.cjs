const { chromium } = require('playwright');
const { spawn } = require('node:child_process');

(async () => {
  const url = 'http://127.0.0.1:4176/?view=today';
  const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview',
    '--outDir', 'dist-chrome', '--host', '127.0.0.1', '--port', '4176', '--strictPort']);
  let browser;
  try {
    for (let attempt = 0; ; attempt++) {
      if (await fetch(url).then(response => response.ok, () => false)) break;
      if (attempt === 40) throw new Error('Offline preview did not start');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(url);
    await page.getByRole('textbox', { name: /email/i }).waitFor();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.evaluate(backend => {
      const user = { id: 'browser-test', householdId: 'test-household', name: 'Offline tester',
        inviteCode: 'TESTCODE', color: '#888', createdAt: '2026-12-06T00:00:00Z' };
      localStorage.setItem('couples-workspace:active-device', JSON.stringify({ backend, user, partner: null }));
      const now = new Date();
      const scheduledDate = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')].join('-');
      localStorage.setItem('couples-workspace:test-household:browser-test:couples-todo-tasks', JSON.stringify([{
        id: 'offline-task', title: 'Cached task', scheduledDate, assignment: 'me', priority: 'C1', color: '#888',
        completed: false, createdBy: user.id, createdAt: now.toISOString(), updatedAt: now.toISOString(),
      }]));
    }, process.env.VITE_SUPABASE_URL);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Open saved workspace' }).click();
    await page.getByText('Cached task', { exact: true }).waitFor();
    await page.getByText('My Routine', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Life Meetings', exact: true }).click();
    const panel = page.getByTestId('life-meeting-panel');
    await panel.getByRole('button', { name: 'New', exact: true }).click();
    await panel.getByLabel('Shared notes').fill('Written with no network');
    await panel.getByRole('button', { name: 'Save meeting', exact: true }).click();
    await page.waitForFunction(() =>
      (localStorage.getItem('couples-workspace:test-household:browser-test:meeting-outbox') ?? '').includes('Written with no network'));
    await page.reload();
    await page.getByRole('button', { name: 'Open saved workspace' }).click();
    await page.getByRole('button', { name: 'Life Meetings', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('textarea')].some(field => field.value === 'Written with no network'));
    console.log('Offline reload restored a cached task, opened routines, and kept the queued meeting.');
  } finally {
    await browser?.close();
    preview.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

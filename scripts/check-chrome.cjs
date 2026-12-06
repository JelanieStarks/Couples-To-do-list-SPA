const { chromium } = require('playwright');
const { resolve } = require('node:path');

(async () => {
  const folder = resolve('dist-chrome');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except=' + folder, '--load-extension=' + folder],
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const page = await context.newPage();
    await page.goto(new URL('index.html', worker.url()).href);
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.trim().length > 10);
    if (!await page.locator('input,button').count()) throw new Error('Sign-in controls missing');
  } finally {
    await context.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

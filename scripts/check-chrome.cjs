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
    const loadedScripts = [];
    page.on('request', request => {
      if (request.resourceType() === 'script') loadedScripts.push(new URL(request.url()).pathname);
    });
    await page.goto(new URL('index.html?view=today', worker.url()).href);
    await page.waitForFunction(() => document.querySelector('#root')?.innerText.trim().length > 10);
    await page.getByRole('textbox', { name: /email/i }).waitFor();
    if (loadedScripts.some(path => /(?:Planner|SideDrawer|LifeMeetingPanel|TurboWeekTracker)-/.test(path))) {
      throw new Error('The signed-out page loaded planner features.');
    }
    console.log('Checked that sign-in opens without loading planner features.');
  } finally {
    await context.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

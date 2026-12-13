const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage({ viewport:{width:320,height:720},hasTouch:true });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e=>console.error(e.message));
    await page.addInitScript(()=>{
      const user={id:'demo-owner',name:'Alex',color:'#6366f1',inviteCode:'ABCDEFGH',createdAt:'2026-01-01'};
      const task={id:'sample',title:'Weekly grocery shopping and errands',description:'Check the pantry first',assignment:'both',priority:'A1',scheduledDate:'2020-01-01',scheduledTime:'21:59',color:user.color,createdBy:user.id,completed:false,createdAt:'2020-01-01',updatedAt:'2020-01-01'};
      for (const [key,value] of Object.entries({user,partner:{...user,id:'partner',name:'Taylor'},tasks:[task]}))
        localStorage.setItem('couples-todo-'+key,JSON.stringify(value));
    });
    await page.goto('http://127.0.0.1:5173/');
    await page.getByTestId('hamburger-btn').waitFor();
    await page.evaluate(()=>document.documentElement.dataset.android='true');
    const button = id => page.getByTestId(id).first();
    const open = async id => {
      await button('hamburger-btn').click();
      await page.waitForTimeout(600);
      await button('nav-'+id).click();
      await page.waitForTimeout(550);
    };
    const check = async label => {
      const issues=await page.evaluate(()=>{
        const bad=[];
        const root=document.documentElement;
        if(root.scrollWidth>innerWidth+1) bad.push('root '+root.scrollWidth);
        for(const el of document.querySelectorAll('.mission-card,.task-actions,.drawer-scroll,[data-filter-panel],button')){
          if(!el.getClientRects().length || el.closest('[inert],[hidden]')) continue;
          const r=el.getBoundingClientRect();
          if(el.scrollWidth>el.clientWidth+2 || r.right>innerWidth+2 || r.left < -2)
            bad.push([el.className,el.title||el.textContent.slice(0,25),r.x,r.width,el.scrollWidth]);
        }
        return bad;
      });
      console.log(label,JSON.stringify(issues.slice(0,6)));
      if(issues.length) process.exitCode=1;
    };
    for(const width of [320,360,412,768]){
      await page.setViewportSize({width,height:740});
      await page.waitForTimeout(300);
      await check('home '+width);
      await button('filter-button').click();
      await page.locator('[data-filter-panel] input').first().fill('grocery');
      await page.getByRole('button',{name:'Reset',exact:true}).click();
      await check('filter '+width);
      await page.getByRole('button',{name:'Done',exact:true}).click();
      await open('tasks');
      await page.locator('.task-actions').first().waitFor();
      assert.equal(await page.locator('.task-actions button').count(),9);
      await check('actions '+width);
      await page.locator('button[title="Edit task"]').click();
      await page.waitForTimeout(250);
      await check('editor '+width);
      await page.getByLabel('Close edit modal').click();
      await page.getByRole('button',{name:/← Home/}).click();
      for(const id of ['settings','export','partner']){
        await open(id);
        await check(id+' '+width);
        await page.getByLabel('Close drawer').click();
        await page.waitForTimeout(550);
      }
    }
    await page.evaluate(() => delete document.documentElement.dataset.android);
    await page.setViewportSize({width:1280,height:850});
    await page.getByTestId('life-meeting-panel').waitFor();
    await page.getByRole('button',{name:'Edit routine'}).first().waitFor();
    await page.locator('[data-testid="open-fullcalendar"]').first().waitFor();
    assert.equal(await page.locator('.today-heading + div').first().evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
    await button('hamburger-btn').click();
    await page.waitForTimeout(600);
    const handle = await button('drawer-resize-handle').boundingBox();
    const drawer = button('side-drawer');
    const before = await drawer.boundingBox();
    await page.mouse.move(handle.x + handle.width/2,handle.y+80);
    await page.mouse.down();
    await page.mouse.move(handle.x+150,handle.y+80,{steps:8});
    await page.mouse.up();
    assert.ok((await drawer.boundingBox()).width > before.width + 100, 'Menu must respond to mouse resize');
    console.log('Desktop dashboard, reduced border and mouse resize verified');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});

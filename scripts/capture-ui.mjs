import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
// UI review screenshots: npm run ui:capture -- before|after [YYYY-MM-DD]. The date defaults to today, so earlier reviews stay as they were.
const phase = process.argv[2] || 'after';
const date = process.argv[3] || new Date().toISOString().slice(0, 10);
if (!['before','after'].includes(phase)) throw new Error('Expected before or after');
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Expected the review date as YYYY-MM-DD');
const folder = new URL(`../docs/ui-review/${date}/${phase}/`, import.meta.url);
await mkdir(folder, { recursive: true });
const executablePath = ['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });
try {
  for (const [name, viewport] of [['desktop',{width:1440,height:1000}], ['mobile',{width:390,height:844}]]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor:1, reducedMotion:'reduce' });
    await page.goto('http://localhost:3200/demo');
    await page.getByLabel('Pytanie do dokumentacji').waitFor();
    await page.screenshot({path:new URL(`${name}-home.png`,folder).pathname.replace(/^\/(?:([A-Z]):)/,'$1:'),fullPage:true});
    await page.getByLabel('Pytanie do dokumentacji').fill('Gdzie znajdę parametry rampy ACC/DEC?');
    await page.getByRole('button',{name:'Szukaj w dokumentach',exact:true}).click();
    await page.getByRole('heading',{name:'Znaleziono w treści dokumentów'}).waitFor();
    {
      await page.locator('.keyword-result').first().click();
      await page.getByTestId('pdf-canvas').waitFor();
      await page.getByTestId('pdf-canvas').getAttribute('data-rendered').then(async value => {
        if (value !== 'true') await page.waitForFunction(() => document.querySelector('[data-testid="pdf-canvas"]')?.getAttribute('data-rendered') === 'true');
      });
    }
    await page.screenshot({path:new URL(`${name}-answer.png`,folder).pathname.replace(/^\/(?:([A-Z]):)/,'$1:'),fullPage:true});
    if (name === 'mobile') await page.getByRole('button',{name:'Zamknij podgląd źródła'}).click();
    await page.getByRole('button',{name:/^Dokumenty(?: \d+)?$/,exact:false}).first().click();
    await page.screenshot({path:new URL(`${name}-library.png`,folder).pathname.replace(/^\/(?:([A-Z]):)/,'$1:'),fullPage:true});
    await page.goto('http://localhost:3200/login');
    await page.getByRole('heading',{name:'Witaj ponownie'}).waitFor();
    await page.screenshot({path:new URL(`${name}-login.png`,folder).pathname.replace(/^\/(?:([A-Z]):)/,'$1:'),fullPage:true});
    await page.close();
  }
  console.log(`Captured ${phase}: desktop/mobile, home/answer/library/login.`);
} finally { await browser.close(); }

import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
const phase = process.argv[2] || 'after';
if (!['before','after'].includes(phase)) throw new Error('Expected before or after');
const folder = new URL(`../docs/ui-review/2026-10-29/${phase}/`, import.meta.url);
await mkdir(folder, { recursive: true });
const executablePath = ['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });
try {
  for (const [name, viewport] of [['desktop',{width:1440,height:1000}], ['mobile',{width:390,height:844}]]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor:1, reducedMotion:'reduce' });
    await page.goto('http://localhost:3100/demo');
    await page.getByLabel('Pytanie do dokumentacji').waitFor();
    await page.screenshot({path:new URL(`${name}-home.png`,folder).pathname.replace(/^\/(?:([A-Z]):)/,'$1:'),fullPage:true});
    await page.getByLabel('Pytanie do dokumentacji').fill('Gdzie znajdę parametry rampy ACC/DEC?');
    await page.getByRole('button',{name:'Szukaj w dokumentach',exact:true}).click();
    await page.getByRole('heading',{name:'Znaleziono w Twojej dokumentacji'}).waitFor();
    if (phase === 'after') {
      await page.getByRole('button',{name:'Sprawdź źródło i wersję',exact:true}).last().click();
      await page.getByTestId('pdf-canvas').waitFor();
      await page.getByTestId('pdf-canvas').getAttribute('data-rendered').then(async value => {
        if (value !== 'true') await page.waitForFunction(() => document.querySelector('[data-testid="pdf-canvas"]')?.getAttribute('data-rendered') === 'true');
      });
    }
    await page.screenshot({path:new URL(`${name}-answer.png`,folder).pathname.replace(/^\/(?:([A-Z]):)/,'$1:'),fullPage:true});
    if (phase === 'after' && name === 'mobile') await page.getByRole('button',{name:'Zamknij podgląd źródła'}).click();
    await page.getByRole('button',{name:/^Dokumenty(?: \d+)?$/,exact:false}).first().click();
    await page.screenshot({path:new URL(`${name}-library.png`,folder).pathname.replace(/^\/(?:([A-Z]):)/,'$1:'),fullPage:true});
    await page.close();
  }
  console.log(`Captured ${phase}: desktop/mobile, home/answer/library.`);
} finally { await browser.close(); }

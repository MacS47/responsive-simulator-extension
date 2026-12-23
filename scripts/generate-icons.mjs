import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const executablePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(executablePath)) throw new Error('Chrome não encontrado. Defina CHROME_PATH com o executável.');
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(resolve('public/icons/icon.svg')).href);
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.evaluate((value) => {
      const svg = document.querySelector('svg');
      svg.setAttribute('width', String(value));
      svg.setAttribute('height', String(value));
      document.documentElement.style.background = 'transparent';
      if (document.body) document.body.style.margin = '0';
    }, size);
    await page.locator('svg').screenshot({ path: `public/icons/icon-${size}.png`, omitBackground: true });
  }
} finally {
  await browser.close();
}

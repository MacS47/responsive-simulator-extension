import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';

const executablePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(executablePath)) throw new Error('Chrome não encontrado. Defina CHROME_PATH com o executável.');
const extension = resolve('dist');
if (!existsSync(join(extension, 'manifest.json'))) throw new Error('Execute npm run build antes do teste de navegador.');
const profile = await mkdtemp(join(tmpdir(), 'responsive-simulator-'));
const testExtension = await mkdtemp(join(tmpdir(), 'responsive-simulator-fixture-'));
await cp(extension, testExtension, { recursive: true });
const manifest = JSON.parse(await readFile(join(testExtension, 'manifest.json'), 'utf8'));
delete manifest.optional_host_permissions;
manifest.host_permissions = ['http://127.0.0.1/*'];
if (process.env.EXTERNAL_FRAME_URL) manifest.host_permissions.push(`${new URL(process.env.EXTERNAL_FRAME_URL).origin}/*`);
await writeFile(join(testExtension, 'manifest.json'), JSON.stringify(manifest, null, 2));
const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (request.url === '/embed') {
    response.end(`<!doctype html><html><body><iframe src="http://127.0.0.1:${server.address().port}/blocked"></iframe></body></html>`);
    return;
  }
  if (request.url === '/embed-allowed') {
    response.end(`<!doctype html><html><body><iframe src="http://127.0.0.1:${server.address().port}/source"></iframe></body></html>`);
    return;
  }
  if (request.url === '/blocked') {
    response.setHeader('X-Frame-Options', 'SAMEORIGIN');
    response.setHeader('Content-Security-Policy', "frame-ancestors 'self'; object-src 'none'");
  }
  response.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><h1>Fixture responsiva</h1><a href="/source#section" onclick="window.clicked=true">Navegar</a><script>window.fixture = { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, touch: navigator.maxTouchPoints, ua: navigator.userAgent, requestUA: ${JSON.stringify(request.headers['user-agent'] || '')}, mobileHint: ${JSON.stringify(request.headers['sec-ch-ua-mobile'] || '')}, coarse: matchMedia('(pointer: coarse)').matches, mobile: navigator.userAgentData?.mobile };</script></body></html>`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging'],
  });
  const manager = await browser.newPage();
  await manager.goto('chrome://extensions');
  const toggle = manager.locator('extensions-toolbar').locator('cr-toggle');
  if (await toggle.getAttribute('checked') === null) await toggle.click();
  const cdp = await browser.browser().newBrowserCDPSession();
  const result = await cdp.send('Extensions.loadUnpacked', { path: testExtension });
  const extensionId = result.id;
  const page = await browser.newPage();
  await manager.locator('extensions-item').waitFor();
  assert.deepEqual(await manager.locator('extensions-item').evaluate((element) => element.data.manifestErrors), []);
  const source = await browser.newPage();
  await source.goto(`${url}/source`);
  await source.bringToFront();
  const dashboard = await browser.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/index.html?url=${encodeURIComponent(`${url}/source`)}`);
  await dashboard.getByRole('textbox', { name: 'URL do site' }).waitFor();
  assert.equal(await dashboard.getByRole('textbox', { name: 'URL do site' }).inputValue(), `${url}/source`);
  await dashboard.close();
  await page.bringToFront();
  await page.goto(`chrome-extension://${extensionId}/index.html`);
  await page.getByRole('textbox', { name: 'URL do site' }).fill(url);
  await page.getByRole('button', { name: 'Abrir', exact: true }).click();
  const frame = page.frameLocator('iframe');
  await frame.getByRole('heading', { name: 'Fixture responsiva' }).waitFor();
  const viewport = await frame.locator('body').evaluate(() => new Promise((resolve) => {
    const get = () => {
      if (window.innerWidth) resolve({ width: window.innerWidth, height: window.innerHeight });
      else requestAnimationFrame(get);
    };
    get();
  }));
  assert.equal(viewport.width, 390);
  assert.equal(viewport.height, 844);
  const mobile = await frame.locator('body').evaluate(() => window.fixture);
  assert.match(mobile.ua, /Android/);
  assert.match(mobile.requestUA, /Android/);
  assert.equal(mobile.mobileHint, '?1');
  assert.equal(mobile.dpr, 3);
  assert.equal(mobile.touch, 5);
  assert.equal(mobile.coarse, true);
  assert.equal(mobile.mobile, true);
  const iframeBox = await page.locator('iframe').boundingBox();
  const linkBox = await frame.getByRole('link', { name: 'Navegar' }).evaluate((element) => { const box = element.getBoundingClientRect(); return { x: box.x, y: box.y, width: box.width, height: box.height }; });
  const scale = iframeBox.width / Number(await page.locator('iframe').getAttribute('width'));
  await page.mouse.click(iframeBox.x + (linkBox.x + linkBox.width / 2) * scale, iframeBox.y + (linkBox.y + linkBox.height / 2) * scale);
  await frame.getByRole('heading', { name: 'Fixture responsiva' }).waitFor();
  assert.equal(await frame.locator('body').evaluate(() => location.hash), '#section');
  assert.equal(await frame.locator('body').evaluate(() => devicePixelRatio), 3);
  assert.equal(await page.locator('iframe').getAttribute('width'), '390');
  await page.getByRole('button', { name: 'Retrato' }).click();
  assert.equal(await page.locator('iframe').getAttribute('width'), '844');
  await page.frameLocator('iframe').getByRole('heading', { name: 'Fixture responsiva' }).waitFor();
  assert.equal(await page.frameLocator('iframe').locator('body').evaluate(() => screen.width), 844);
  await page.getByRole('button', { name: 'Novo dispositivo' }).click();
  await page.getByRole('textbox', { name: 'Nome' }).fill('Meu preset');
  await page.getByRole('button', { name: 'Salvar dispositivo' }).click();
  await page.getByRole('button', { name: /Meu preset/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: /Meu preset/ }).waitFor();

  if (process.env.TEST_TAB !== '0') {
    const blocked = `http://localhost:${server.address().port}/blocked`;
    await page.getByRole('textbox', { name: 'URL do site' }).fill(blocked);
    await page.getByRole('button', { name: 'Abrir', exact: true }).click();
    const frameId = await page.locator('iframe').elementHandle().then((handle) => handle.contentFrame());
    await frameId.waitForURL('chrome-error://chromewebdata/', { timeout: 10000 });
    await page.getByText('O site não aparece ou mostra “conexão recusada”?').waitFor();
    const tabPromise = browser.waitForEvent('page');
    await page.getByRole('button', { name: 'Abrir site em aba real' }).click();
    const tab = await tabPromise;
    await tab.waitForURL(blocked);
    await tab.getByRole('heading', { name: 'Fixture responsiva' }).waitFor();
    await page.getByText('Site aberto em uma aba real').waitFor();
    assert.equal(await page.locator('iframe').count(), 0);
    await page.getByRole('button', { name: 'Voltar à moldura' }).click();
    await page.locator('iframe').waitFor();

    await page.getByRole('textbox', { name: 'URL do site' }).fill(`${url}/blocked`);
    await page.getByRole('button', { name: 'Abrir', exact: true }).click();
    await page.frameLocator('iframe').getByRole('heading', { name: 'Fixture responsiva' }).waitFor();
    await page.getByRole('button', { name: 'Revogar acesso a este site' }).waitFor();
    const tabId = await page.evaluate(async () => (await chrome.tabs.getCurrent()).id);
    const rules = (await page.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).filter((rule) => rule.id === tabId + 1);
    assert.equal(rules.length, 1);
    assert.deepEqual(rules[0].condition.resourceTypes, ['sub_frame']);
    assert.equal(rules[0].condition.urlFilter, `|${url}/`);
    assert.deepEqual(rules[0].action.responseHeaders, [
      { header: 'X-Frame-Options', operation: 'remove' },
      { header: 'Content-Security-Policy', operation: 'set', value: "object-src 'none'" },
    ]);
    const ordinaryAllowed = await browser.newPage();
    await ordinaryAllowed.goto(`http://localhost:${server.address().port}/embed-allowed`);
    const ordinaryAllowedFrame = ordinaryAllowed.frameLocator('iframe');
    await ordinaryAllowedFrame.getByRole('heading', { name: 'Fixture responsiva' }).waitFor();
    const ordinaryValues = await ordinaryAllowedFrame.locator('body').evaluate(() => window.fixture);
    assert.doesNotMatch(ordinaryValues.ua, /Android/);
    assert.doesNotMatch(ordinaryValues.requestUA, /Android/);
    await ordinaryAllowed.close();
    const ordinary = await browser.newPage();
    await ordinary.goto(`http://localhost:${server.address().port}/embed`);
    const ordinaryFrame = await ordinary.locator('iframe').elementHandle().then((handle) => handle.contentFrame());
    await ordinaryFrame.waitForURL('chrome-error://chromewebdata/', { timeout: 10000 });
    await ordinary.close();
    await page.bringToFront();
    await page.getByRole('button', { name: 'Revogar acesso a este site' }).click();
    assert.deepEqual((await page.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).filter((rule) => rule.id === tabId + 1), []);
  }
  if (process.env.EXTERNAL_FRAME_URL) {
    await page.getByRole('textbox', { name: 'URL do site' }).fill(process.env.EXTERNAL_FRAME_URL);
    await page.getByRole('button', { name: 'Abrir', exact: true }).click();
    const externalFrame = page.frameLocator('iframe');
    await page.getByRole('button', { name: 'Revogar acesso a este site' }).waitFor();
    await page.waitForFunction(() => document.querySelector('iframe')?.getAttribute('src')?.includes('__responsive_simulator__'));
    await externalFrame.locator('title').waitFor({ state: 'attached', timeout: 20000 });
    assert.match(await externalFrame.locator('title').textContent(), /HyBrasil/i);
    let externalValues;
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        externalValues = await externalFrame.locator('body').evaluate(() => ({ ua: navigator.userAgent, dpr: devicePixelRatio, touch: navigator.maxTouchPoints }));
        if (externalValues.ua.includes('Android')) break;
      } catch {}
      await page.waitForTimeout(200);
    }
    assert.match(externalValues.ua, /Android/);
    assert.equal(externalValues.dpr, 3);
    assert.equal(externalValues.touch, 5);
    if (process.env.DEBUG_EXTERNAL) console.log(await externalFrame.locator('body').evaluate(() => ({
      width: innerWidth, height: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent, touch: navigator.maxTouchPoints,
      mobile: matchMedia('(max-width: 767px)').matches, fine: matchMedia('(pointer:fine)').matches,
      header: getComputedStyle(document.querySelector('.header')).display,
      menu: getComputedStyle(document.querySelector('.menu')).display,
      hamburger: getComputedStyle(document.querySelector('.hamburger')).display,
      logo: getComputedStyle(document.querySelector('.logo')).display,
    })));
  }
  console.log('Chrome: extensão carregada sem erros de manifesto, iframe responsivo, rotação e presets persistidos; aba real e escopo da moldura testados.');
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, { recursive: true, force: true });
  await rm(testExtension, { recursive: true, force: true });
}

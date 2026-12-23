import { normalizeUrl, validateDevice } from './devices';
import type { Device } from './devices';
import type { PreviewRequest, PreviewResponse } from './messages';
import { frameOrigin, framePermission, frameRule, frameScriptId, sanitizeFramePolicy } from './frameAccess';
const STATE = 'responsive-simulator:preview';
interface PreviewState { tabId: number; url: string; device: Device; landscape: boolean }
let current: PreviewState | undefined;
let operation: Promise<PreviewResponse> = Promise.resolve({ ok: true });

function savedState(value: unknown): PreviewState | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const state = value as Partial<PreviewState>;
  if (typeof state.tabId !== 'number' || !Number.isInteger(state.tabId) || typeof state.url !== 'string' || !validateDevice(state.device) || typeof state.landscape !== 'boolean') return undefined;
  return { tabId: state.tabId, url: state.url, device: state.device, landscape: state.landscape };
}

async function restore(): Promise<void> {
  if (current) return;
  const data = await chrome.storage.session.get(STATE);
  const saved = savedState(data[STATE]);
  if (saved) {
    try {
      await chrome.tabs.get(saved.tabId);
      current = saved;
    } catch {
      await chrome.storage.session.remove(STATE);
    }
  }
}

async function disconnect(): Promise<void> {
  await restore();
  if (current) {
    const target = { tabId: current.tabId };
    current = undefined;
    await chrome.storage.session.remove(STATE);
    try {
      await chrome.tabs.remove(target.tabId);
    } catch (error) {
      if (/no tab with id/i.test(String(error))) return;
      throw error;
    }
  }
}

async function openPreview(request: Extract<PreviewRequest, { type: 'open-preview' }>): Promise<PreviewResponse> {
  const url = normalizeUrl(request.url);
  if (!url || !validateDevice(request.device) || typeof request.landscape !== 'boolean') {
    return { ok: false, error: 'URL ou dispositivo inválido.' };
  }
  await restore();
  let tabId = current?.tabId;
  if (tabId !== undefined) {
    try {
      await chrome.tabs.get(tabId);
    } catch {
      current = undefined;
      tabId = undefined;
      await chrome.storage.session.remove(STATE);
    }
  }
  if (tabId === undefined) {
    const tab = await chrome.tabs.create({ url, active: true });
    if (tab.id === undefined) return { ok: false, error: 'O Chrome não conseguiu abrir a aba de preview.' };
    tabId = tab.id;
  } else {
    if (current?.url !== url) await chrome.tabs.update(tabId, { url, active: true });
    else await chrome.tabs.update(tabId, { active: true });
  }
  current = { tabId, url, device: request.device, landscape: request.landscape };
  await chrome.storage.session.set({ [STATE]: current });
  return { ok: true, tabId, connected: true };
}

async function process(request: PreviewRequest): Promise<PreviewResponse> {
  if (request.type === 'open-preview') return openPreview(request);
  if (request.type === 'disconnect-preview') {
    await disconnect();
    return { ok: true, connected: false };
  }
  if (request.type === 'preview-status') {
    await restore();
    return { ok: true, connected: Boolean(current) };
  }
  return { ok: false, error: 'Ação desconhecida.' };
}

async function enableFrame(request: Extract<PreviewRequest, { type: 'enable-frame' }>, sender: chrome.runtime.MessageSender): Promise<PreviewResponse> {
  const origin = frameOrigin(request.url);
  const permission = framePermission(request.url);
  if (!origin || !permission) return { ok: false, error: 'URL inválida para a moldura.' };
  const tab = await chrome.tabs.get(request.tabId);
  if (tab.url !== sender.url || !sender.url?.startsWith(chrome.runtime.getURL('index.html'))) return { ok: false, error: 'A regra só pode ser aplicada ao painel da extensão.' };
  if (!await chrome.permissions.contains({ origins: [permission] })) return { ok: false, error: 'Conceda acesso ao site para permitir a moldura.' };
  const response = await fetch(request.url, { credentials: 'include', redirect: 'follow' });
  if (frameOrigin(response.url) !== origin) return { ok: false, error: 'O site redirecionou para outra origem. Abra em aba real ou conceda acesso à origem final.' };
  const raw = response.headers.get('Content-Security-Policy');
  const policy = sanitizeFramePolicy(raw);
  const rule = frameRule(request.tabId, request.url, policy, raw !== policy, request.device);
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [rule.id], addRules: [rule] });
  const id = frameScriptId(origin);
  const registered = await chrome.scripting.getRegisteredContentScripts();
  if (!registered.some((script) => script.id === id)) {
    await chrome.scripting.registerContentScripts([{ id, matches: [permission], allFrames: true, runAt: 'document_start', world: 'MAIN', persistAcrossSessions: false, js: ['frame-emulation.js'] }]);
  }
  return { ok: true };
}

async function disableFrame(request: Extract<PreviewRequest, { type: 'disable-frame' }>, sender: chrome.runtime.MessageSender): Promise<PreviewResponse> {
  const tab = await chrome.tabs.get(request.tabId);
  if (tab.url !== sender.url || !sender.url?.startsWith(chrome.runtime.getURL('index.html'))) return { ok: false, error: 'A regra só pode ser removida pelo painel da extensão.' };
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [request.tabId + 1] });
  if (request.url) {
    const origin = frameOrigin(request.url);
    if (origin) {
      const id = frameScriptId(origin);
      const registered = await chrome.scripting.getRegisteredContentScripts();
      const rules = await chrome.declarativeNetRequest.getSessionRules();
      if (registered.some((script) => script.id === id) && !rules.some((rule) => rule.condition.urlFilter === `|${origin}/`)) await chrome.scripting.unregisterContentScripts({ ids: [id] });
    }
  }
  return { ok: true };
}

chrome.runtime.onMessage.addListener((request: PreviewRequest, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !request || typeof request.type !== 'string') return false;
  if (request.type === 'enable-frame' || request.type === 'disable-frame') {
    const action = request.type === 'enable-frame' ? enableFrame(request, sender) : disableFrame(request, sender);
    void action.catch((error: unknown) => ({ ok: false, error: error instanceof Error ? error.message : String(error) })).then(sendResponse);
    return true;
  }
  if (request.type === 'open-preview') {
    operation = openPreview(request).catch((error: unknown) => ({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  } else {
    const action = operation.catch(() => undefined).then(() => process(request));
    operation = action.catch((error: unknown) => ({ ok: false, error: error instanceof Error ? error.message : String(error) }));
  }
  void operation.then(sendResponse);
  return true;
});

chrome.action.onClicked.addListener(async (tab) => {
  const url = tab.url ? normalizeUrl(tab.url) : null;
  const dashboard = new URL(chrome.runtime.getURL('index.html'));
  if (url) dashboard.searchParams.set('url', url);
  await chrome.tabs.create({ url: dashboard.href, active: true });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId >= 0 && tabId < 2147483647) {
    void chrome.declarativeNetRequest.getSessionRules().then((rules) => {
      if (rules.some((rule) => rule.id === tabId + 1)) return chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [tabId + 1] });
    }).catch((error: unknown) => console.error('Não foi possível remover a regra da moldura:', error));
  }
  if (current?.tabId === tabId) {
    current = undefined;
    void chrome.storage.session.remove(STATE);
  } else {
    void chrome.storage.session.get(STATE).then((data) => {
      if (savedState(data[STATE])?.tabId === tabId) void chrome.storage.session.remove(STATE);
    });
  }
});

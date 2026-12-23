import { normalizeUrl } from './devices';
import type { Device } from './devices';

export const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MARKER = '__responsive_simulator__';

export function frameOrigin(value: string): string | null {
  const normalized = normalizeUrl(value);
  if (!normalized) return null;
  return new URL(normalized).origin;
}

export function framePermission(value: string): string | null {
  const origin = frameOrigin(value);
  if (!origin) return null;
  const url = new URL(origin);
  return `${url.origin}/*`;
}

export function sanitizeFramePolicy(value: string | null): string | null {
  if (!value || !/(^|;|,)\s*frame-ancestors(?:\s|;|,|$)/i.test(value)) return value;
  const sanitized = value.replace(/(^|;|,)\s*frame-ancestors(?:\s+[^;,]+)?/gi, '$1');
  return sanitized.split(',').map((policy) => policy.split(';').map((directive) => directive.trim()).filter(Boolean).join('; ')).filter(Boolean).join(', ') || null;
}

export function frameRule(tabId: number, url: string, policy: string | null, hadPolicy: boolean, device?: Device): chrome.declarativeNetRequest.Rule {
  const origin = frameOrigin(url);
  if (!origin) throw new Error('URL inválida para a moldura.');
  if (!Number.isInteger(tabId) || tabId < 0 || tabId >= 2147483647) throw new Error('Aba de preview inválida.');
  const headers: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [{ header: 'X-Frame-Options', operation: 'remove' }];
  if (hadPolicy && policy === null) headers.push({ header: 'Content-Security-Policy', operation: 'remove' });
  else if (hadPolicy && policy !== null) headers.push({ header: 'Content-Security-Policy', operation: 'set', value: policy });
  const requestHeaders: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [];
  if (device?.mobile && device.userAgent) {
    requestHeaders.push({ header: 'User-Agent', operation: 'set', value: MOBILE_UA });
    requestHeaders.push({ header: 'Sec-CH-UA-Mobile', operation: 'set', value: '?1' });
  }
  return {
    id: tabId + 1,
    priority: 1,
    action: { type: 'modifyHeaders', responseHeaders: headers, ...(requestHeaders.length ? { requestHeaders } : {}) },
    condition: { tabIds: [tabId], resourceTypes: ['sub_frame'], urlFilter: `|${origin}/` },
  };
}

export function frameScriptId(origin: string): string {
  return `responsive-frame-${encodeURIComponent(origin)}`;
}

export function frameUrl(value: string, device: Device, landscape: boolean, extensionId?: string): string {
  const url = new URL(value);
  if (!extensionId) return url.href;
  const hash = url.hash;
  const width = landscape ? device.height : device.width;
  const height = landscape ? device.width : device.height;
  url.hash = `${MARKER}=${encodeURIComponent(JSON.stringify({ id: extensionId, hash, mobile: device.mobile, touch: device.touch, userAgent: device.userAgent, dpr: device.dpr, width, height }))}`;
  return url.href;
}

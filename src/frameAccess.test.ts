import { describe, expect, it } from 'vitest';
import { frameOrigin, framePermission, frameRule, frameUrl, sanitizeFramePolicy } from './frameAccess';
import { defaultDevice } from './devices';

describe('acesso da moldura', () => {
  it('gera permissão somente para a origem escolhida', () => {
    expect(frameOrigin('https://www.hybrasilstore.com.br/a')).toBe('https://www.hybrasilstore.com.br');
    expect(framePermission('https://www.hybrasilstore.com.br/a')).toBe('https://www.hybrasilstore.com.br/*');
    expect(framePermission('http://localhost:3000/a')).toBe('http://localhost:3000/*');
    expect(framePermission('chrome://settings')).toBeNull();
  });

  it('retira somente frame-ancestors e preserva as outras diretivas', () => {
    expect(sanitizeFramePolicy("block-all-mixed-content; frame-ancestors 'self'; upgrade-insecure-requests")).toBe('block-all-mixed-content; upgrade-insecure-requests');
    expect(sanitizeFramePolicy("default-src 'self'; frame-ancestors https://example.com 'self'; script-src 'none'")).toBe("default-src 'self'; script-src 'none'");
    expect(sanitizeFramePolicy("frame-ancestors 'self', default-src 'self'")).toBe("default-src 'self'");
    expect(sanitizeFramePolicy("frame-ancestors 'self'")).toBeNull();
    expect(sanitizeFramePolicy("default-src 'self'")).toBe("default-src 'self'");
    expect(sanitizeFramePolicy(null)).toBeNull();
  });

  it('limita a regra à aba do painel, ao iframe e à origem', () => {
    const rule = frameRule(42, 'https://www.hybrasilstore.com.br/a', "default-src 'self'", true);
    expect(rule.id).toBe(43);
    expect(rule.condition).toEqual({ tabIds: [42], resourceTypes: ['sub_frame'], urlFilter: '|https://www.hybrasilstore.com.br/' });
    expect(rule.action).toEqual({ type: 'modifyHeaders', responseHeaders: [
      { header: 'X-Frame-Options', operation: 'remove' },
      { header: 'Content-Security-Policy', operation: 'set', value: "default-src 'self'" },
    ] });
    expect(frameRule(42, 'http://localhost:3000/', null, true).action).toEqual({ type: 'modifyHeaders', responseHeaders: [
      { header: 'X-Frame-Options', operation: 'remove' },
      { header: 'Content-Security-Policy', operation: 'remove' },
    ] });
    expect(frameRule(42, 'https://example.com/', null, false).action).toEqual({ type: 'modifyHeaders', responseHeaders: [{ header: 'X-Frame-Options', operation: 'remove' }] });
  });

  it('identifica dispositivos móveis no pedido HTTP sem alterar desktop', () => {
    const mobile = frameRule(42, 'https://example.com/', null, false, defaultDevice);
    expect(mobile.action.requestHeaders).toEqual([
      { header: 'User-Agent', operation: 'set', value: expect.stringContaining('Android') },
      { header: 'Sec-CH-UA-Mobile', operation: 'set', value: '?1' },
    ]);
    expect(frameRule(42, 'https://example.com/', null, false, { ...defaultDevice, mobile: false }).action.requestHeaders).toBeUndefined();
  });

  it('transporta a configuração no fragmento sem alterar a URL da requisição', () => {
    const url = new URL(frameUrl('https://example.com/path?q=1#section', defaultDevice, true, 'extension-id'));
    expect(url.pathname).toBe('/path');
    expect(url.search).toBe('?q=1');
    const config = JSON.parse(decodeURIComponent(url.hash.split('=')[1]!));
    expect(config).toEqual({ id: 'extension-id', hash: '#section', mobile: true, touch: true, userAgent: true, dpr: 3, width: 844, height: 390 });
    expect(frameUrl('https://example.com/#section', defaultDevice, false)).toBe('https://example.com/#section');
  });
});

import { describe, expect, it } from 'vitest';
import { defaultDevice, devices, dimensions, normalizeUrl, validateDevice } from './devices';

describe('dispositivos', () => {
  it('mantém dimensões CSS e DPR separados e alterna a orientação', () => {
    expect(dimensions(defaultDevice, false)).toEqual({ width: 390, height: 844 });
    expect(dimensions(defaultDevice, true)).toEqual({ width: 844, height: 390 });
    expect(defaultDevice.dpr).toBe(3);
    expect(devices.every(validateDevice)).toBe(true);
  });

  it('aceita presets personalizados e rejeita dimensões ou DPR inválidos', () => {
    expect(validateDevice({ ...defaultDevice, id: 'custom', name: 'Meu dispositivo', custom: true })).toBe(true);
    expect(validateDevice({ ...defaultDevice, width: 0 })).toBe(false);
    expect(validateDevice({ ...defaultDevice, height: 240.5 })).toBe(false);
    expect(validateDevice({ ...defaultDevice, dpr: 0 })).toBe(false);
    expect(validateDevice({ ...defaultDevice, name: ' ' })).toBe(false);
    expect(validateDevice({ ...defaultDevice, frame: 'unknown' })).toBe(false);
  });
});

describe('URLs', () => {
  it('aceita HTTP(S), localhost e URLs sem protocolo', () => {
    expect(normalizeUrl('http://localhost:3000/path?q=1')).toBe('http://localhost:3000/path?q=1');
    expect(normalizeUrl('localhost:3000')).toBe('http://localhost:3000/');
    expect(normalizeUrl('127.0.0.1:5173')).toBe('http://127.0.0.1:5173/');
    expect(normalizeUrl('https://localhost:3000')).toBe('https://localhost:3000/');
    expect(normalizeUrl('example.com')).toBe('https://example.com/');
    expect(normalizeUrl(' https://example.com ')).toBe('https://example.com/');
  });

  it('rejeita páginas internas, credenciais e entradas inválidas', () => {
    for (const value of ['', 'chrome://settings', 'file:///tmp/x', 'data:text/html,hello', 'https://user:pass@example.com', 'https://exa mple.com', 'not a url']) {
      expect(normalizeUrl(value)).toBeNull();
    }
  });
});

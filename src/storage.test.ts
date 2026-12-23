import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultDevice } from './devices';
import { frameDisabled, readDevices, saveDevices, setFrameDisabled } from './storage';

afterEach(() => vi.unstubAllGlobals());

describe('armazenamento local', () => {
  it('salva e recupera presets sem depender de backend', async () => {
    const get = vi.fn().mockResolvedValue({ 'responsive-simulator:devices': [defaultDevice] });
    const set = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('chrome', { storage: { local: { get, set } } });
    expect(await readDevices()).toEqual([defaultDevice]);
    await saveDevices([defaultDevice]);
    expect(set).toHaveBeenCalledWith({ 'responsive-simulator:devices': [defaultDevice] });
  });

  it('não substitui dados inválidos silenciosamente', async () => {
    vi.stubGlobal('chrome', { storage: { local: { get: vi.fn().mockResolvedValue({ 'responsive-simulator:devices': [{ broken: true }] }) } } });
    await expect(readDevices()).rejects.toThrow('Nenhum dado foi substituído');
  });

  it('permite desativar e reativar um domínio sem alterar outros', async () => {
    const data: Record<string, unknown> = {};
    vi.stubGlobal('chrome', { storage: { local: {
      get: vi.fn(async (key: string) => ({ [key]: data[key] })),
      set: vi.fn(async (value: Record<string, unknown>) => { Object.assign(data, value); }),
    } } });
    expect(await frameDisabled('https://example.com')).toBe(false);
    await setFrameDisabled('https://example.com', true);
    await setFrameDisabled('https://other.com', true);
    await setFrameDisabled('https://example.com', false);
    expect(await frameDisabled('https://example.com')).toBe(false);
    expect(await frameDisabled('https://other.com')).toBe(true);
  });
});

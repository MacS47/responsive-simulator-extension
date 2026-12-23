import { validateDevice } from './devices';
import type { Device } from './devices';

const KEY = 'responsive-simulator:devices';
const FRAME_DISABLED = 'responsive-simulator:frame-disabled';

export async function readDevices(): Promise<Device[]> {
  if (typeof chrome === 'undefined' || !chrome.storage) return [];
  const data = await chrome.storage.local.get(KEY);
  const value: unknown = data[KEY];
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every(validateDevice)) {
    throw new Error('Os dispositivos salvos estão inválidos. Nenhum dado foi substituído.');
  }
  return value;
}

export async function saveDevices(devices: Device[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage) {
    throw new Error('O armazenamento está disponível somente na extensão.');
  }
  await chrome.storage.local.set({ [KEY]: devices });
}

export async function frameDisabled(origin: string): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.storage) return false;
  const data = await chrome.storage.local.get(FRAME_DISABLED);
  const origins: unknown = data[FRAME_DISABLED];
  return Array.isArray(origins) && origins.includes(origin);
}

export async function setFrameDisabled(origin: string, disabled: boolean): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage) throw new Error('O armazenamento está disponível somente na extensão.');
  const data = await chrome.storage.local.get(FRAME_DISABLED);
  const stored: unknown = data[FRAME_DISABLED];
  const origins = Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : [];
  await chrome.storage.local.set({ [FRAME_DISABLED]: disabled ? [...new Set([...origins, origin])] : origins.filter((item) => item !== origin) });
}

export type Frame = 'phone' | 'tablet' | 'desktop';
export type DeviceKind = 'mobile' | 'tablet' | 'desktop';

export interface Device {
  id: string;
  name: string;
  width: number;
  height: number;
  dpr: number;
  kind: DeviceKind;
  frame: Frame;
  mobile: boolean;
  touch: boolean;
  userAgent: boolean;
  custom?: boolean;
}

export const devices: Device[] = [
  { id: 'phone-compact', name: 'Celular compacto', width: 375, height: 667, dpr: 2, kind: 'mobile', frame: 'phone', mobile: true, touch: true, userAgent: true },
  { id: 'phone-standard', name: 'Celular padrão', width: 390, height: 844, dpr: 3, kind: 'mobile', frame: 'phone', mobile: true, touch: true, userAgent: true },
  { id: 'phone-large', name: 'Celular grande', width: 430, height: 932, dpr: 3, kind: 'mobile', frame: 'phone', mobile: true, touch: true, userAgent: true },
  { id: 'android', name: 'Android · referência', width: 412, height: 915, dpr: 2.625, kind: 'mobile', frame: 'phone', mobile: true, touch: true, userAgent: true },
  { id: 'tablet', name: 'Tablet', width: 768, height: 1024, dpr: 2, kind: 'tablet', frame: 'tablet', mobile: true, touch: true, userAgent: true },
  { id: 'tablet-large', name: 'Tablet grande', width: 1024, height: 1366, dpr: 2, kind: 'tablet', frame: 'tablet', mobile: true, touch: true, userAgent: true },
  { id: 'desktop', name: 'Desktop', width: 1440, height: 900, dpr: 1, kind: 'desktop', frame: 'desktop', mobile: false, touch: false, userAgent: false },
];

export const defaultDevice = devices[1]!;

export function dimensions(device: Device, landscape: boolean) {
  return landscape ? { width: device.height, height: device.width } : { width: device.width, height: device.height };
}

export function validateDevice(value: unknown): value is Device {
  if (!value || typeof value !== 'object') return false;
  const device = value as Partial<Device>;
  return typeof device.id === 'string' && device.id.length > 0 && typeof device.name === 'string' &&
    device.name.trim().length > 0 && device.name.length <= 60 &&
    Number.isInteger(device.width) && device.width! >= 240 && device.width! <= 2560 &&
    Number.isInteger(device.height) && device.height! >= 240 && device.height! <= 2560 &&
    typeof device.dpr === 'number' && Number.isFinite(device.dpr) && device.dpr >= 1 && device.dpr <= 4 &&
    (device.kind === 'mobile' || device.kind === 'tablet' || device.kind === 'desktop') &&
    (device.frame === 'phone' || device.frame === 'tablet' || device.frame === 'desktop') &&
    typeof device.mobile === 'boolean' && typeof device.touch === 'boolean' && typeof device.userAgent === 'boolean';
}

export function normalizeUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const hasProtocol = trimmed.includes('://');
    const url = new URL(hasProtocol ? trimmed : `https://${trimmed}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (!hasProtocol && (url.hostname === 'localhost' || url.hostname.endsWith('.localhost') || url.hostname.startsWith('127.') || url.hostname === '[::1]' || url.hostname === '0.0.0.0')) url.protocol = 'http:';
    return url.href;
  } catch {
    return null;
  }
}

export function suggestedUrl(): string {
  return 'http://localhost:3000';
}

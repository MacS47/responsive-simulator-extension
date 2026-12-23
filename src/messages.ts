import type { Device } from './devices';

export type PreviewMode = 'frame' | 'tab';

export type PreviewRequest =
  | { type: 'open-preview'; url: string; device: Device; landscape: boolean }
  | { type: 'disconnect-preview' }
  | { type: 'preview-status' }
  | { type: 'enable-frame'; url: string; tabId: number; device: Device }
  | { type: 'disable-frame'; tabId: number; url?: string };

export type PreviewResponse =
  | { ok: true; tabId?: number; url?: string; connected?: boolean }
  | { ok: false; error: string };

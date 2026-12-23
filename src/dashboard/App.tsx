import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUpRight, ChevronDown, ExternalLink, LoaderCircle, Maximize2, Menu, Monitor, Moon, Plus, RotateCw, Smartphone, Sun, Tablet, Trash2, X } from 'lucide-react';
import { defaultDevice, devices, dimensions, normalizeUrl, suggestedUrl } from '../devices';
import type { Device, DeviceKind, Frame } from '../devices';
import { frameDisabled, readDevices, saveDevices, setFrameDisabled } from '../storage';
import type { PreviewRequest, PreviewResponse } from '../messages';
import { Button, Field, Input, Select } from '../ui';
import { DeviceFrame } from './DeviceFrame';
import { frameOrigin, framePermission } from '../frameAccess';
import { fitScale, frameSize, zoomPercent } from './previewSizing';

type Notice = { message: string; kind: 'error' | 'info' };
type FrameState = { key: string; status: 'checking' | 'ready' | 'disabled' | 'error' };

async function send(request: PreviewRequest): Promise<PreviewResponse> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return { ok: false, error: 'O modo aba real está disponível somente na extensão instalada.' };
  return chrome.runtime.sendMessage(request);
}

function DeviceIcon({ kind, size = 16 }: { kind: DeviceKind; size?: number }) {
  return kind === 'desktop' ? <Monitor size={size} /> : kind === 'tablet' ? <Tablet size={size} /> : <Smartphone size={size} />;
}

export function App() {
  const [custom, setCustom] = useState<Device[]>([]);
  const [selected, setSelected] = useState(defaultDevice.id);
  const [url, setUrl] = useState(suggestedUrl);
  const [previewUrl, setPreviewUrl] = useState('');
  const [tabPreview, setTabPreview] = useState(false);
  const [frameAccess, setFrameAccess] = useState(false);
  const [frameState, setFrameState] = useState<FrameState>({ key: '', status: 'checking' });
  const [landscape, setLandscape] = useState(false);
  const [frame, setFrame] = useState(true);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [frameBusy, setFrameBusy] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [dark, setDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  const [customName, setCustomName] = useState('');
  const [customWidth, setCustomWidth] = useState('390');
  const [customHeight, setCustomHeight] = useState('844');
  const [customDpr, setCustomDpr] = useState('3');
  const [customFrame, setCustomFrame] = useState<Frame>('phone');
  const form = useRef<HTMLFormElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const current = [...devices, ...custom].find((device) => device.id === selected) ?? defaultDevice;
  const frameKey = `${previewUrl}|${current.id}|${current.dpr}|${current.mobile}|${current.touch}|${current.userAgent}`;
  const frameStatus = frameState.key === frameKey ? frameState.status : 'checking';
  const frameReady = typeof globalThis.chrome?.runtime?.id !== 'string' || frameStatus === 'ready' || frameStatus === 'disabled';
  const size = dimensions(current, landscape);
  const outer = frameSize(current, landscape, frame);
  const fit = fitScale(stageSize.width, stageSize.height, outer.outerWidth, outer.outerHeight);
  const displayedZoom = zoom === 'fit' ? fit * 100 : zoom;

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const update = () => {
      const style = getComputedStyle(element);
      setStageSize({ width: Math.max(0, element.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)), height: Math.max(0, element.clientHeight - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0)) });
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  useEffect(() => {
    let active = true;
    void readDevices().then((items) => { if (active) setCustom(items); }).catch((error: unknown) => {
      if (active) setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    });
    const initial = new URLSearchParams(window.location.search).get('url');
    if (initial) {
      const normalized = normalizeUrl(initial);
      if (normalized) { setUrl(normalized); setPreviewUrl(normalized); }
    }
    if (typeof globalThis.chrome?.runtime?.id === 'string') {
      void send({ type: 'preview-status' }).then((result) => {
        if (active && result.ok) setConnected(Boolean(result.connected));
      }).catch((error: unknown) => { if (active) setNotice({ kind: 'error', message: String(error) }); });
    }
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const refresh = () => {
      if (typeof globalThis.chrome?.runtime?.id === 'string') {
        void send({ type: 'preview-status' }).then((result) => {
          if (result.ok) setConnected(Boolean(result.connected));
        }).catch((error: unknown) => setNotice({ kind: 'error', message: String(error) }));
      }
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  useEffect(() => {
    if (!previewUrl || typeof globalThis.chrome?.runtime?.id !== 'string') return;
    let active = true;
    const permission = framePermission(previewUrl);
    if (!permission) return;
    const origin = frameOrigin(previewUrl)!;
    setFrameState({ key: frameKey, status: 'checking' });
    void frameDisabled(origin).then(async (disabled) => {
      if (!active) return;
      if (disabled) { setFrameAccess(false); setFrameState({ key: frameKey, status: 'disabled' }); return; }
      const granted = await chrome.permissions.contains({ origins: [permission] });
      if (!active) return;
      if (!granted) throw new Error('O Chrome não concedeu acesso ao site. Verifique as permissões da extensão.');
      const tab = await chrome.tabs.getCurrent();
      if (tab?.id === undefined || !active) return;
      const result = await send({ type: 'enable-frame', url: previewUrl, tabId: tab.id, device: current });
      if (!active) return;
      if (result.ok) { setFrameAccess(true); setFrameState({ key: frameKey, status: 'ready' }); }
      else { setFrameState({ key: frameKey, status: 'error' }); setNotice({ kind: 'error', message: result.error }); }
    }).catch((error: unknown) => { if (active) { setFrameState({ key: frameKey, status: 'error' }); setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) }); } });
    return () => { active = false; };
  }, [frameKey]);

  async function allowFrame() {
    const normalized = normalizeUrl(url);
    const origin = frameOrigin(url);
    if (!normalized || !origin) { setNotice({ kind: 'error', message: 'Informe uma URL HTTP ou HTTPS válida.' }); return; }
    if (typeof globalThis.chrome?.runtime?.id !== 'string') { setNotice({ kind: 'error', message: 'O acesso ao site só pode ser concedido na extensão instalada.' }); return; }
    setFrameBusy(true);
    try {
      await setFrameDisabled(origin, false);
      const tab = await chrome.tabs.getCurrent();
      if (tab?.id === undefined) throw new Error('Não foi possível identificar a aba do painel.');
      const result = await send({ type: 'enable-frame', url: normalized, tabId: tab.id, device: current });
      if (!result.ok) { setFrameState({ key: frameKey, status: 'error' }); setNotice({ kind: 'error', message: result.error }); return; }
      setFrameAccess(true);
      setPreviewUrl(normalized);
      setTabPreview(false);
      setRevision((value) => value + 1);
      setFrameState({ key: `${normalized}|${current.id}|${current.dpr}|${current.mobile}|${current.touch}|${current.userAgent}`, status: 'ready' });
      setNotice(null);
    } catch (error) { setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) }); }
    finally { setFrameBusy(false); }
  }

  async function revokeFrame() {
    const origin = frameOrigin(previewUrl || url);
    if (!origin || typeof globalThis.chrome?.runtime?.id !== 'string') return;
    setFrameBusy(true);
    try {
      const tab = await chrome.tabs.getCurrent();
      if (tab?.id === undefined) throw new Error('Não foi possível identificar a aba do painel.');
      const result = await send({ type: 'disable-frame', tabId: tab.id, url: previewUrl || url });
      if (!result.ok) { setNotice({ kind: 'error', message: result.error }); return; }
      await setFrameDisabled(origin, true);
      setFrameAccess(false);
      setFrameState({ key: frameKey, status: 'disabled' });
      setRevision((value) => value + 1);
      setNotice({ kind: 'info', message: 'Emulação desativada somente para este site. Você pode reativá-la aqui.' });
    } catch (error) { setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) }); }
    finally { setFrameBusy(false); }
  }

  function navigate(event?: FormEvent) {
    event?.preventDefault();
    const normalized = normalizeUrl(url);
    if (!normalized) {
      setNotice({ kind: 'error', message: 'Informe uma URL HTTP ou HTTPS válida, sem espaços ou credenciais.' });
      return;
    }
    if (frameAccess && frameOrigin(previewUrl) !== frameOrigin(normalized) && typeof globalThis.chrome?.runtime?.id === 'string') {
      void chrome.tabs.getCurrent().then((tab) => {
        if (tab?.id !== undefined) return send({ type: 'disable-frame', tabId: tab.id });
      }).then((result) => {
        if (result && !result.ok) setNotice({ kind: 'error', message: result.error });
      }).catch((error: unknown) => setNotice({ kind: 'error', message: String(error) }));
    }
    setUrl(normalized);
    setPreviewUrl(normalized);
    setFrameAccess(false);
    setTabPreview(false);
    setRevision((value) => value + 1);
    setNotice(null);
  }

  async function openTab(nextDevice = current, nextLandscape = landscape, nextUrl = url) {
    const normalized = normalizeUrl(nextUrl);
    if (!normalized) {
      setNotice({ kind: 'error', message: 'Informe uma URL HTTP ou HTTPS válida.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const result = await send({ type: 'open-preview', url: normalized, device: nextDevice, landscape: nextLandscape });
      if (result.ok) {
        setConnected(true);
        setUrl(normalized);
        setTabPreview(true);
      } else setNotice({ kind: 'error', message: result.error });
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      const result = await send({ type: 'disconnect-preview' });
      if (result.ok) { setConnected(false); setNotice({ kind: 'info', message: 'Aba de preview fechada.' }); }
      else setNotice({ kind: 'error', message: result.error });
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(false); }
  }

  function chooseDevice(id: string) {
    setSelected(id);
  }

  function toggleLandscape() {
    const next = !landscape;
    setLandscape(next);
  }

  async function addCustom(event: FormEvent) {
    event.preventDefault();
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const kind: DeviceKind = customFrame === 'desktop' ? 'desktop' : customFrame === 'tablet' ? 'tablet' : 'mobile';
    const item: Device = { id, name: customName.trim(), width: Number(customWidth), height: Number(customHeight), dpr: Number(customDpr), kind, frame: customFrame, mobile: kind !== 'desktop', touch: kind !== 'desktop', userAgent: kind !== 'desktop', custom: true };
    if (!customName.trim() || item.width < 240 || item.width > 2560 || item.height < 240 || item.height > 2560 || !Number.isInteger(item.width) || !Number.isInteger(item.height) || item.dpr < 1 || item.dpr > 4 || !Number.isFinite(item.dpr)) {
      setNotice({ kind: 'error', message: 'Preencha o nome, dimensões inteiras de 240 a 2560 e DPR entre 1 e 4.' });
      return;
    }
    try {
      const next = [...custom, item];
      await saveDevices(next);
      setCustom(next);
      setSelected(id);
      setShowCustom(false);
      setCustomName('');
      setNotice({ kind: 'info', message: 'Dispositivo personalizado salvo localmente.' });
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  }

  async function removeCustom() {
    try {
      const next = custom.filter((device) => device.id !== current.id);
      await saveDevices(next);
      setCustom(next);
      setSelected(defaultDevice.id);
    } catch (error) { setNotice({ kind: 'error', message: error instanceof Error ? error.message : String(error) }); }
  }

  return <div className="workspace">
    <div className="app-layout">
      {sidebarOpen && <button type="button" className="sidebar-backdrop" aria-label="Fechar controles" onClick={() => setSidebarOpen(false)} />}
      <aside className="sidebar" data-open={sidebarOpen} aria-label="Controles do simulador">
        <div className="sidebar-brand">
          <div className="flex min-w-0 items-center gap-2"><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Smartphone size={18} /></div><div className="min-w-0"><div className="truncate text-xs font-semibold tracking-tight">Responsive Simulator</div><div className="text-[10px] text-muted-foreground">Local e gratuito</div></div></div>
          <div className="flex"><Button variant="ghost" size="icon" aria-label={dark ? 'Ativar tema claro' : 'Ativar tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'} onClick={() => setDark(!dark)}>{dark ? <Sun size={16} /> : <Moon size={16} />}</Button><Button variant="ghost" size="icon" className="sidebar-toggle" aria-label="Fechar sidebar" onClick={() => setSidebarOpen(false)}><X size={16} /></Button></div>
        </div>
        <form className="grid gap-2" onSubmit={navigate}><Field label="URL do site"><Input aria-label="URL do site" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://seu-site.com ou localhost:3000" /></Field><Button type="submit" size="sm" className="w-full"><ArrowUpRight size={15} /> Abrir</Button></form>
        {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`mt-3 rounded-md border p-3 text-xs ${notice.kind === 'error' ? 'border-red-400/50 text-red-600 dark:text-red-400' : 'border-primary/30 text-primary'}`}>{notice.message}</div>}
        <details className="sidebar-section" open><summary>Visualização <ChevronDown size={15} /></summary><div className="sidebar-section-content grid gap-2">
          <div className="grid grid-cols-2 gap-2"><Button variant="outline" size="sm" onClick={toggleLandscape} disabled={busy} aria-pressed={landscape}><RotateCw size={14} />{landscape ? 'Paisagem' : 'Retrato'}</Button><Button variant={frame ? 'secondary' : 'outline'} size="sm" onClick={() => setFrame(!frame)} aria-pressed={frame}><Smartphone size={14} /> Moldura</Button></div>
          <div className="grid grid-cols-[1fr_auto] items-center gap-2"><label className="flex items-center gap-2 text-xs text-muted-foreground" htmlFor="zoom"><Maximize2 size={14} /> Zoom</label><div className="relative"><Select id="zoom" value={zoom} onChange={(event) => setZoom(event.target.value === 'fit' ? 'fit' : Number(event.target.value))} className="h-8 w-36 appearance-none pr-6 text-xs"><option value="fit">Ajustar à tela{stageSize.width > 0 && ` (${zoomPercent(fit)}%)`}</option>{[25, 50, 75, 100, 125].map((value) => <option key={value} value={value}>{value}%</option>)}</Select><ChevronDown size={13} className="pointer-events-none absolute right-2 top-2.5 text-muted-foreground" /></div></div>
          <Button variant="outline" size="sm" onClick={() => setRevision((value) => value + 1)} aria-label="Recarregar preview"><RotateCw size={14} /> Recarregar preview</Button>
          <div className="rounded-md border border-border p-2 text-[11px] text-muted-foreground"><div className="flex items-center gap-2 text-xs font-medium text-foreground"><DeviceIcon kind={current.kind} size={14} />{current.name}</div><div className="mt-1">{size.width} × {size.height} CSS · DPR {current.dpr}</div><div>{current.mobile ? (frameAccess ? 'Android · toque emulado' : frameStatus === 'disabled' ? 'Emulação desativada neste site' : 'Emulação automática') : 'Desktop'}</div></div>
        </div></details>
        <details className="sidebar-section" open><summary>Dispositivos <ChevronDown size={15} /></summary><div className="sidebar-section-content">
        <p className="mb-3 text-xs leading-relaxed text-muted-foreground">Escolha uma referência ou crie sua própria.</p>
          <div className="grid gap-1">{devices.map((device) => <button type="button" key={device.id} aria-pressed={selected === device.id} onClick={() => void chooseDevice(device.id)} className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors ${selected === device.id ? 'border-primary/35 bg-primary/10 text-primary' : 'border-transparent hover:bg-accent hover:text-accent-foreground'}`}>
            <DeviceIcon kind={device.kind} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{device.name}</span><span className="block text-[11px] text-muted-foreground">{device.width} × {device.height} · {device.dpr}×</span></span>{selected === device.id && <span className="status-dot" />}
          </button>)}</div>
          {custom.length > 0 && <div className="mt-3 grid gap-1 border-t border-border pt-3">{custom.map((device) => <button type="button" key={device.id} aria-pressed={selected === device.id} onClick={() => void chooseDevice(device.id)} className={`flex items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-accent ${selected === device.id ? 'bg-primary/10 text-primary' : ''}`}><DeviceIcon kind={device.kind} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{device.name}</span><span className="block text-[11px] text-muted-foreground">{device.width} × {device.height} · {device.dpr}×</span></span></button>)}</div>}
          <Button className="mt-3 w-full" variant="outline" onClick={() => setShowCustom(!showCustom)} aria-expanded={showCustom}><Plus size={15} /> Novo dispositivo</Button>
          {showCustom && <form ref={form} className="mt-3 grid gap-3 rounded-md border border-border p-3" onSubmit={(event) => void addCustom(event)}>
            <Field label="Nome"><Input value={customName} maxLength={60} required onChange={(event) => setCustomName(event.target.value)} placeholder="Meu dispositivo" /></Field>
            <div className="grid grid-cols-2 gap-2"><Field label="Largura CSS"><Input type="number" min="240" max="2560" required value={customWidth} onChange={(event) => setCustomWidth(event.target.value)} /></Field><Field label="Altura CSS"><Input type="number" min="240" max="2560" required value={customHeight} onChange={(event) => setCustomHeight(event.target.value)} /></Field></div>
            <div className="grid grid-cols-2 gap-2"><Field label="DPR"><Input type="number" min="1" max="4" step="0.125" required value={customDpr} onChange={(event) => setCustomDpr(event.target.value)} /></Field><Field label="Moldura"><Select value={customFrame} onChange={(event) => setCustomFrame(event.target.value as Frame)}><option value="phone">Celular</option><option value="tablet">Tablet</option><option value="desktop">Desktop</option></Select></Field></div>
            <Button type="submit" size="sm">Salvar dispositivo</Button>
          </form>}
          {current.custom && <Button className="mt-2 w-full" size="sm" variant="ghost" onClick={() => void removeCustom()}><Trash2 size={14} /> Remover dispositivo atual</Button>}
        </div></details>
        <details className="sidebar-section" open><summary>Acesso e aba real <ChevronDown size={15} /></summary><div className="sidebar-section-content grid gap-2"><p className="text-xs text-muted-foreground">A moldura é habilitada automaticamente. Se um site bloquear a incorporação, você também pode abrir uma aba real.</p><Button variant="outline" size="sm" disabled={frameBusy} onClick={() => void (frameAccess ? revokeFrame() : allowFrame())}>{frameAccess ? 'Desativar neste site' : 'Permitir neste site'}</Button>{frameStatus === 'error' && <Button variant="outline" size="sm" onClick={() => void allowFrame()}>Tentar novamente</Button>}<Button variant={connected ? 'secondary' : 'outline'} size="sm" disabled={busy} onClick={() => void openTab()}>{busy ? <LoaderCircle size={14} className="animate-spin" /> : <ExternalLink size={14} />}{connected ? 'Focar aba real' : 'Abrir aba real'}</Button>{connected && <Button variant="ghost" size="sm" onClick={() => void disconnect()} disabled={busy}>Fechar aba</Button>}</div></details>
        <details className="sidebar-section"><summary>Sobre a simulação <ChevronDown size={15} /></summary><div className="sidebar-section-content text-xs leading-relaxed text-muted-foreground"><p>A moldura é visual. A viewport usa pixels CSS; DPR é separado. O navegador continua sendo Chromium.</p><p className="mt-2">Após conceder acesso, presets móveis emulam user-agent Android, toque e DPR JavaScript. A resolução física e as media queries CSS de resolução continuam sendo do Chromium; use a aba real e DevTools (Mac: ⌘⌥I, depois ⌘⇧M) para validação nativa.</p></div></details>
      </aside>
      <main className="workspace-main">
        <Button className="sidebar-toggle" variant="outline" size="icon" aria-label="Abrir controles" onClick={() => setSidebarOpen(true)}><Menu size={18} /></Button>
        <div ref={stage} className="preview-stage" aria-label="Área do simulador"><div className="preview-canvas">
          {tabPreview ? <div className="flex min-h-72 flex-col items-center justify-center gap-3 text-center"><div className="flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-background text-primary"><ExternalLink size={26} /></div><h2 className="text-base font-semibold">Site aberto em uma aba real</h2><p className="max-w-xs text-sm text-muted-foreground">A moldura não é exibida nessa aba. Use o DevTools do Chrome para ajustar a viewport, se necessário.</p><div className="flex flex-wrap justify-center gap-2"><Button variant="outline" size="sm" onClick={() => void openTab()}><ExternalLink size={14} /> Focar aba real</Button><Button variant="ghost" size="sm" onClick={() => { setTabPreview(false); setPreviewUrl(normalizeUrl(url) ?? ''); }}>Voltar à moldura</Button></div></div> : previewUrl ? (frameReady ? <DeviceFrame device={current} landscape={landscape} zoom={displayedZoom} frame={frame} url={previewUrl} revision={revision} extensionId={frameAccess ? globalThis.chrome?.runtime?.id : undefined} /> : <div className="flex min-h-72 flex-col items-center justify-center gap-3 text-center" role="status"><LoaderCircle size={24} className={frameStatus === 'checking' ? 'animate-spin text-primary' : 'text-muted-foreground'} /><p className="text-sm text-muted-foreground">{frameStatus === 'checking' ? 'Preparando a moldura…' : 'Não foi possível preparar a moldura. Confira o aviso na sidebar.'}</p></div>) : <div className="flex min-h-72 flex-col items-center justify-center text-center"><div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-background text-primary"><Smartphone size={26} /></div><h2 className="text-base font-semibold">Pronto para testar?</h2><p className="mt-1 max-w-xs text-sm text-muted-foreground">Digite a URL e clique em Abrir para visualizar seu site dentro da moldura.</p></div>}
        </div></div>
      </main>
    </div>
  </div>;
}

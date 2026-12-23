import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, '', '/'); });

describe('painel', () => {
  it('abre um preview com a URL digitada e alterna orientação', () => {
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'URL do site' }), { target: { value: 'http://localhost:4321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.getByTitle('Preview do site').getAttribute('src')).toBe('http://localhost:4321/');
    expect(screen.getByTitle('Preview do site').getAttribute('width')).toBe('390');
    fireEvent.click(screen.getByRole('button', { name: 'Retrato' }));
    expect(screen.getByTitle('Preview do site').getAttribute('width')).toBe('844');
  });

  it('mostra erro para URLs internas e não abre iframe', () => {
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'URL do site' }), { target: { value: 'chrome://settings' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.getByRole('alert').textContent).toContain('URL HTTP ou HTTPS');
    expect(screen.queryByTitle('Preview do site')).toBeNull();
  });

  it('explica a indisponibilidade do modo real fora da extensão', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir aba real' }));
    expect((await screen.findByRole('alert')).textContent).toContain('somente na extensão instalada');
  });

  it('oferece fallback visível para sites que recusam a moldura', async () => {
    render(<App />);
    expect(screen.getByText(/A moldura é habilitada automaticamente/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir aba real' }));
    expect((await screen.findByRole('alert')).textContent).toContain('somente na extensão instalada');
  });

  it('usa a URL da aba atual em vez de reutilizar uma URL antiga', () => {
    window.history.replaceState({}, '', '/?url=https%3A%2F%2Fexample.com%2Fpagina');
    render(<App />);
    expect(screen.getByTitle('Preview do site').getAttribute('src')).toBe('https://example.com/pagina');
  });

  it('mostra que o site abriu em uma aba real e permite voltar à moldura', async () => {
    vi.stubGlobal('chrome', { runtime: { id: 'extension', sendMessage: vi.fn().mockResolvedValue({ ok: true, connected: true }) }, permissions: { contains: vi.fn().mockResolvedValue(true) }, tabs: { getCurrent: vi.fn().mockResolvedValue({ id: 42 }) } });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir aba real' }));
    expect(await screen.findByText('Site aberto em uma aba real')).toBeTruthy();
    expect(screen.queryByTitle('Preview do site')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à moldura' }));
    await waitFor(() => expect(screen.queryByText('Preparando a moldura…')).toBeNull());
    expect((await screen.findByTitle('Preview do site')).getAttribute('src')).toBe('http://localhost:3000/#__responsive_simulator__=' + encodeURIComponent(JSON.stringify({ id: 'extension', hash: '', mobile: true, touch: true, userAgent: true, dpr: 3, width: 390, height: 844 })));
  });

  it('prepara automaticamente o site e só então monta o iframe', async () => {
    const sendMessage = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('chrome', {
      runtime: { id: 'extension', sendMessage },
      permissions: { contains: vi.fn().mockResolvedValue(true) },
      tabs: { getCurrent: vi.fn().mockResolvedValue({ id: 42 }) },
    });
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'URL do site' }), { target: { value: 'https://www.hybrasilstore.com.br/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.queryByTitle('Preview do site')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Desativar neste site' })).toBeTruthy();
    expect(screen.getByTitle('Preview do site')).toBeTruthy();
    expect(sendMessage).toHaveBeenCalledWith({ type: 'enable-frame', url: 'https://www.hybrasilstore.com.br/', tabId: 42, device: expect.objectContaining({ mobile: true }) });
  });

  it('não monta um iframe com perfil desktop enquanto a preparação está pendente', async () => {
    let finish!: (value: { ok: boolean }) => void;
    const pending = new Promise<{ ok: boolean }>((resolve) => { finish = resolve; });
    vi.stubGlobal('chrome', {
      runtime: { id: 'extension', sendMessage: vi.fn((request) => request.type === 'enable-frame' ? pending : Promise.resolve({ ok: true })) },
      permissions: { contains: vi.fn().mockResolvedValue(true) },
      tabs: { getCurrent: vi.fn().mockResolvedValue({ id: 42 }) },
    });
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'URL do site' }), { target: { value: 'https://example.com/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.getByText('Preparando a moldura…')).toBeTruthy();
    expect(screen.queryByTitle('Preview do site')).toBeNull();
    finish({ ok: true });
    expect(await screen.findByTitle('Preview do site')).toBeTruthy();
  });

  it('mantém controles na sidebar e começa com zoom automático', () => {
    render(<App />);
    const sidebar = screen.getByRole('complementary', { name: 'Controles do simulador' });
    expect(sidebar.contains(screen.getByRole('textbox', { name: 'URL do site' }))).toBe(true);
    expect(sidebar.contains(screen.getByRole('combobox', { name: 'Zoom' }))).toBe(true);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Zoom' }).value).toBe('fit');
    expect(screen.getByRole('main').contains(screen.getByRole('combobox', { name: 'Zoom' }))).toBe(false);
  });
});

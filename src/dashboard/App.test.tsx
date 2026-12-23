import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    expect(screen.getByText('O site não aparece ou mostra “conexão recusada”?')).toBeTruthy();
    expect(screen.getByText(/Alguns sites bloqueiam a moldura/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir site em aba real' }));
    expect((await screen.findByRole('alert')).textContent).toContain('somente na extensão instalada');
  });

  it('usa a URL da aba atual em vez de reutilizar uma URL antiga', () => {
    window.history.replaceState({}, '', '/?url=https%3A%2F%2Fexample.com%2Fpagina');
    render(<App />);
    expect(screen.getByTitle('Preview do site').getAttribute('src')).toBe('https://example.com/pagina');
  });

  it('mostra que o site abriu em uma aba real e permite voltar à moldura', async () => {
    vi.stubGlobal('chrome', { runtime: { id: 'extension', sendMessage: vi.fn().mockResolvedValue({ ok: true, connected: true }) }, permissions: { contains: vi.fn().mockResolvedValue(false) } });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir site em aba real' }));
    expect(await screen.findByText('Site aberto em uma aba real')).toBeTruthy();
    expect(screen.queryByTitle('Preview do site')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à moldura' }));
    expect(screen.getByTitle('Preview do site').getAttribute('src')).toBe('http://localhost:3000/');
  });

  it('solicita acesso somente ao site informado e recarrega a moldura', async () => {
    const request = vi.fn().mockResolvedValue(true);
    const sendMessage = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('chrome', {
      runtime: { id: 'extension', sendMessage },
      permissions: { request, contains: vi.fn().mockResolvedValue(false) },
      tabs: { getCurrent: vi.fn().mockResolvedValue({ id: 42 }) },
    });
    render(<App />);
    fireEvent.change(screen.getByRole('textbox', { name: 'URL do site' }), { target: { value: 'https://www.hybrasilstore.com.br/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Permitir neste site' }));
    expect(request).toHaveBeenCalledWith({ origins: ['https://www.hybrasilstore.com.br/*'] });
    expect(await screen.findByRole('button', { name: 'Revogar acesso a este site' })).toBeTruthy();
    expect(sendMessage).toHaveBeenCalledWith({ type: 'enable-frame', url: 'https://www.hybrasilstore.com.br/', tabId: 42, device: expect.objectContaining({ mobile: true }) });
  });
});

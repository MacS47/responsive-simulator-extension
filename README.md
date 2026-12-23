# Responsive Simulator

Extensão para navegadores Chromium voltada ao fluxo de desenvolvimento de sites responsivos. O objetivo é oferecer um preview de dispositivos, com catálogo aberto e presets personalizados, sem assinatura, backend ou recursos bloqueados por plano. Não é uma cópia da extensão comercial mencionada no planejamento: a identidade, a interface e as molduras são próprias.

## Desenvolvimento

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

```bash
npm install
npm run build
npm test
```

Para carregar no Chrome ou Chromium:

1. Abra `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta `dist/`.
4. Abra um site e clique no ícone da extensão. O painel abre em uma nova aba; também é possível digitar uma URL manualmente.

`npm run dev` recompila ao salvar. Depois de alterar o service worker ou o manifesto, recarregue a extensão em `chrome://extensions`. O teste de integração opcional usa uma instalação local do Chrome e pode ser executado com `npm run test:browser`; defina `CHROME_PATH` se o executável não estiver no caminho padrão do macOS.

## MVP e roadmap

- [x] Estrutura Manifest V3, TypeScript, React e Vite.
- [x] Interface em português com Geist e componentes no padrão visual shadcn/ui, tema claro/escuro e molduras SVG próprias.
- [x] Catálogo editável em código, com dimensões CSS e DPR separados; dispositivos personalizados persistidos localmente.
- [x] Preview em iframe para sites que permitem incorporação, rotação, zoom de apresentação, recarregamento e opção sem moldura.
- [x] Workspace com controles e mensagens na sidebar e preview centralizado em área própria; zoom padrão **Ajustar à tela** adapta o mockup inteiro ao espaço disponível, sem alterar a viewport CSS.
- [x] Fallback em aba real e opção de permitir a moldura para um site escolhido, com emulação de DPR JavaScript, toque e user-agent Android. A resolução física nativa pode ser validada no DevTools do navegador, sem permissão de depuração na extensão.
- [x] Acesso HTTP/HTTPS concedido na instalação ou atualização; ao abrir um site, a extensão prepara automaticamente a emulação antes de montar o iframe, sem solicitar permissão por domínio.
- [x] Tratamento explícito de URLs inválidas, sites que bloqueiam iframe, páginas internas e desconexão; sem conta ou servidor.
- [ ] Comparação lado a lado, com sincronização de URL e dispositivo.
- [ ] Captura PNG com moldura e gravação em WebM; integração com o sistema de arquivos e indicação de limites de captura.
- [ ] Importação/exportação de presets e catálogo ampliado com fontes para cada modelo.
- [ ] Integração opcional com dispositivos físicos ou serviços externos, sem cobrança na extensão.
- [ ] Automação CDP de emulação: depende de autorização explícita para usar a permissão obrigatória `debugger`; o Chrome não permite declará-la como opcional.

### Etapas de implementação

1. **Fundação:** manifesto, service worker, interface, catálogo, persistência e testes. Esta etapa está implementada.
2. **Validação do preview:** viewport CSS real, rotação, fallback para sites que bloqueiam iframe e ausência de erros no manifesto. Esta etapa foi testada no Chrome.
3. **Fluxo de apresentação:** comparação lado a lado e capturas com moldura; só depois, gravação e importação/exportação de presets.
4. **Emulação avançada:** CDP automático é uma evolução separada e depende de autorização explícita para a permissão obrigatória de depuração. Não é necessário para a moldura e não é solicitado pela versão atual.

### Modos de preview

| Modo | Vantagens | Limites |
| --- | --- | --- |
| Moldura / iframe | Permite visualizar o dispositivo na própria interface; não exige permissão de depuração | Sites com `X-Frame-Options`/CSP `frame-ancestors` podem bloquear o carregamento até que o usuário conceda acesso ao site; após o acesso, presets móveis emulam user-agent Android, toque e DPR JavaScript. |
| Moldura com acesso ao site | Após o consentimento na instalação/atualização, permite renderizar sites que bloqueiam incorporação na moldura deste painel | O Chrome concede acesso HTTP/HTTPS à extensão; a regra de cada preview limita-se à aba do painel e a subframes da origem aberta. `X-Frame-Options` é removido; somente a diretiva CSP `frame-ancestors` é removida, preservando as demais diretivas. Abas comuns continuam protegidas. |
| Aba real | Abre a URL em uma aba top-level sem depender de incorporação; pode usar o DevTools nativo para emulação | A aba é separada e não desenha a moldura; a extensão não altera DPR, toque ou user-agent automaticamente. |

Ao escolher **Aba real**, uma aba própria é aberta e fica disponível até ser fechada. O botão **Focar aba real** retorna à mesma aba; **Fechar aba** encerra somente a aba criada pela extensão. Na aba real, abra DevTools (Mac: ⌘⌥I; Windows/Linux: Ctrl+Shift+I), ative a barra de dispositivos (⌘⇧M / Ctrl+Shift+M) e informe as medidas exibidas no painel. Se a página estiver em branco ou aparecer “A conexão … foi recusada”, verifique se a emulação está desativada para esse site ou use **Abrir aba real**. O painel indica quando o site foi aberto em outra aba e permite **Voltar à moldura**. O navegador não informa de forma confiável à extensão se um iframe de outra origem foi recusado; por isso não há detecção automática enganosa. O site `www.hybrasilstore.com.br`, por exemplo, responde com `X-Frame-Options: SAMEORIGIN` e CSP `frame-ancestors 'self'`: ele permite somente a própria origem na moldura por padrão.

Para renderizar esse site **dentro da moldura**, basta abrir a URL. A extensão possui acesso HTTP/HTTPS concedido na instalação/atualização, mas cria uma regra de sessão limitada à aba do painel e aos subframes da origem; ela não altera a aba normal do site. A extensão consulta os cabeçalhos e aguarda a configuração da regra e do script antes de montar o iframe, preservando as demais diretivas de CSP. **Desativar neste site** remove a regra e desativa a emulação somente nesse domínio, sem revogar o acesso geral da extensão; **Permitir neste site** reativa o domínio. Se o site redirecionar para outra origem, a extensão não aplica automaticamente a regra à origem final; use a aba real ou abra a origem final explicitamente no painel.

Após conceder acesso, presets móveis também emulam user-agent Android, `navigator.userAgentData.mobile`, toque, DPR JavaScript e dimensões de tela no iframe. A emulação só é ativada se o iframe pertencer ao painel desta extensão e ao site autorizado; abas comuns não são alteradas. A viewport CSS e as media queries de largura continuam nativas. O DPR JavaScript é emulado; media queries CSS de resolução/ponteiro e a renderização física do motor continuam sendo do Chromium. Para essas características nativas, use o DevTools da aba real.

Ao clicar no ícone da extensão, a URL da aba atual é passada somente ao novo painel. Abrir o painel manualmente não reutiliza uma URL antiga.

### Dados dos dispositivos

- `width` e `height` são dimensões CSS, não pixels físicos; `deviceScaleFactor` (DPR) é independente.
- O catálogo inicial contém presets genéricos e identificados como referências, não como medições oficiais de cada modelo. É possível ajustar ou criar presets.
- O zoom do painel altera somente a apresentação; não altera a viewport CSS.
- O zoom padrão, **Ajustar à tela**, recalcula ao redimensionar a janela e ao mudar dispositivo/orientação/moldura. Valores fixos permanecem disponíveis e podem permitir rolagem do workspace para inspeção ampliada.
- O user-agent móvel é um perfil Android genérico; a extensão não executa iOS/Android nem reproduz Safari/WebKit, GPU, teclado nativo ou performance real. O Chrome não permite listar `debugger` em `optional_permissions`.
- A aba real é restrita à aba criada pela extensão; URLs `chrome://`, `edge://`, `about:`, `file:`, `data:` e páginas de extensão não são aceitas. O modo iframe aceita somente HTTP(S); sites podem impor outras restrições.

## Arquitetura

- `src/background.ts`: service worker; cria/gerencia apenas a aba de preview e aplica regras de sessão da moldura. `storage`, `tabs`, `scripting` e `declarativeNetRequestWithHostAccess` são declaradas; o acesso HTTP/HTTPS é solicitado na instalação/atualização, enquanto as regras são limitadas à origem aberta no painel. A emulação de script só é ativada na moldura desta extensão, não em abas comuns. Não há permissão de depuração.
- `src/dashboard/`: interface React, estados e ações.
- `src/devices.ts`: catálogo, validação e conversão de presets.
- `src/ui/`: componentes de interface e estilos no padrão visual shadcn/ui; a fonte Geist é empacotada localmente via Fontsource.
- `src/storage.ts`: persistência local e fallback explícito em caso de erro.
- `src/protocol.ts`: comandos de emulação CDP isolados e testados para evolução futura; não são usados pela extensão atual.
- `scripts/browser-smoke.mjs`: teste real opcional de carregamento da extensão, iframe e fallback em aba real com uma instalação local do Chrome.

Não há telemetry, chamadas externas da extensão nem serviços pagos. As fontes e dependências são instaladas no build e servidas localmente pela extensão. A licença da fonte Geist é incluída no build em `fonts-LICENSE.txt`.

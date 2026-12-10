# Charter Exploratório

> Ferramenta web para condução e documentação de sessões de teste exploratório, com preenchimento assistido por IA e sincronização automática para Azure DevOps e Jira.

---

## Instalar na máquina do QA (Docker)

Forma mais simples de colocar a ferramenta na mão de um QA para validação/teste, sem precisar instalar Node, npm ou nenhuma dependência — só o Docker.

1. Instale o [Docker](https://www.docker.com/products/docker-desktop/) na máquina do QA (Docker Desktop no Windows/Mac, Docker Engine no Linux).
2. Copie a pasta `react-app/` inteira para a máquina dele (ou clone o repositório, se houver um).
3. Na pasta do projeto, rode:
   ```bash
   docker compose up --build
   ```
4. Acesse **http://localhost:8080** no navegador.

Isso sobe dois containers já conectados entre si — o container `web` (Nginx servindo o app) e o `jira-proxy` (necessário para as integrações com Jira e com provedores de IA, que bloqueiam CORS). Nenhuma configuração extra de rede ou variáveis de ambiente é necessária.

Para atualizar depois de uma mudança no código:
```bash
docker compose up --build -d
```

**Sobre credenciais**: o PAT do Azure DevOps ou o token do Jira ficam criptografados no navegador de quem está usando (localStorage), não em nenhum arquivo do container. Isso significa que **cada QA precisa configurar a própria credencial** na primeira vez que abrir a ferramenta — elas não vêm pré-carregadas do ambiente de quem fez o build.

---

## Visão Geral

O Charter Exploratório guia o QA por um fluxo de três etapas — planejamento, execução e reporte — mantendo todo o contexto da sessão em estado centralizado e criptografado no browser, com Métricas e Sobre sempre acessíveis pelo topo da tela. Ao final, o tester exporta o relatório em TXT ou HTML e sincroniza os achados diretamente para o tracker de bugs do time.

```
Planejar → Explorar → Reportar        (fluxo sequencial, sidebar)
Métricas · Sobre                       (sempre acessíveis, header)
```

---

## Funcionalidades

| Área | Descrição |
|---|---|
| **Wizard guiado** | Navegação sequencial entre Planejar → Explorar → Reportar, com gating por conclusão |
| **Timer de sessão** | Cronômetro com barra de progresso e duração configurável (30–120 min); pausa automaticamente após 5 min sem interação (mouse/teclado), pra não inflar achados/hora com tempo parado; chip compacto na barra de contexto, com controles de iniciar/pausar/encerrar |
| **Registro de achados** | Captura rápida com severidade (Crítico / Alto / Médio / Baixo / Observação / Melhoria) e timestamp |
| **Atalhos de teclado** | `Ctrl+Enter` registra o achado, `Ctrl+Alt+1`–`Ctrl+Alt+6` troca a severidade sem sair do campo de texto, `F1`/`F2` (globais, inclusive dentro de campos de texto) focam o campo de achado / pausam o cronômetro |
| **Achado por voz** | Web Speech API transcreve o relato falado direto para o campo de achado, sem depender de serviço externo |
| **Preenchimento com IA** | A partir da descrição livre do achado, sugere título, pré-condições, passos e resultado esperado — com guard rails contra prompt injection |
| **Debrief de sessão por IA** | Resume os achados registrados e sugere Conclusão + Próximas Sessões automaticamente na aba Reportar |
| **Editor detalhado** | Modal com pré-condições, passos, resultado atual/esperado, responsável e work items vinculados |
| **Tags e duplicatas** | Achados podem receber tags livres (com sugestões do escopo) e ser marcados como duplicata de outro achado já registrado na sessão |
| **Evidências** | Imagens, vídeos e notas de texto, cada uma com legenda própria; preview em grade e lightbox com navegação entre itens; gravação de tela nativa (`getDisplayMedia`/`MediaRecorder`) direto do navegador, sem app externo |
| **Exportação de relatório** | Relatório em TXT e HTML estilizado, com evidências (incluindo notas de texto) incorporadas |
| **Exportar/Importar sessão** | Salva a sessão inteira (missão, achados, conclusão) em um arquivo `.json` e recarrega depois — útil para passar uma sessão para outro QA |
| **Sincronização** | Cria bugs/issues no Azure DevOps ou Jira direto da aba Explorar ou do Reportar, com upload de evidências e vínculo a work items; cada bug criado recebe uma tag/label estável (`charter-exploratorio`), então o "Bugs da Equipe" das Métricas continua contando certo mesmo que alguém edite o título depois; o tipo escolhido na UI (Bug/Task/Melhoria) agora é respeitado também no Azure DevOps — antes só funcionava no Jira |
| **Sprint automática** | Busca a sprint/iteration atual no Azure DevOps e preenche o título do bug sozinho |
| **Status sincronizado ao vivo** | Botão para reconsultar o estado atual (ex: "Resolved") de um bug já sincronizado, sem sair da ferramenta |
| **Configurações rápidas** | Editar projeto, IA ou preferências de sessão abre um modal com abas sobre o app já em uso — sem re-autenticar; trocar credenciais/plataforma continua usando o fluxo de login completo |
| **Validação de modelo de IA** | Botões "Buscar modelos" (lista os modelos disponíveis na chave/provedor configurados) e "Testar" (ping mínimo pra confirmar que o modelo responde) na aba de IA — evita descobrir um nome de modelo errado só na hora de usar |
| **Métricas** | Dashboard com distribuição por severidade, linha do tempo e comparativo de bugs reportados por todo o time — incluindo detalhamento por severidade, por tipo (Bug/Task/Melhoria) e por status (o status é o que quer que o workflow do Azure/Jira do time use — mostrado como está, sem tentar normalizar) da sprint atual — filtrável por QA, sprint e Area Path |
| **Histórico de sessões** | Sessões anteriores ficam salvas e podem ser retomadas de onde pararam |
| **Autosave** | Snapshot da sessão em andamento salvo automaticamente — sobrevive a um refresh ou fechamento acidental do navegador |
| **Notas** | Painel lateral colapsável com anotações persistidas em localStorage; qualquer nota (ou o rascunho em edição) pode ser arrastada — ou enviada por botão — direto para o campo de "Novo Registro", sem perder a nota original; cada nota pode ser marcada com um tipo (Crítico/Alta/Média/Baixa/Observação/Melhoria — o mesmo vocabulário e as mesmas cores de severidade usados no resto do app), mostrado como um ponto colorido no card, e ao promover a nota vira o achado já com essa severidade em vez de herdar a severidade global da sessão |
| **Alertas (toasts)** | Pilha de notificações com tipo (sucesso/erro/aviso/info), ícone e cor por tipo, botão de fechar manual, e pausa sozinho enquanto o mouse está em cima (pra não sumir no meio de uma mensagem longa) |
| **Fila de sessões** | Queue para processar múltiplas sessões em sequência |
| **i18n** | Português (pt-BR) e Inglês (en) com alternância em tempo real |
| **Credenciais seguras** | Criptografia AES-GCM via Web Crypto API — nenhuma credencial vai para servidor |

---

## Stack

| Camada | Tecnologia |
|---|---|
| UI Framework | React 19 + Vite 8 |
| Estilização | Tailwind CSS 3 + `tailwindcss-animate` + CVA + clsx + tailwind-merge |
| Componentes headless | Radix UI (Dialog, Select, Label, Separator, Slot…) |
| Ícones | Lucide React |
| Animação | Framer Motion (cards com tilt, números animados, sparkline, ring progress — ver `components/ui/bento.jsx`); `tailwindcss-animate` para entrada/saída de Dialog e Toast |
| Loading | `Loader2` (Lucide) girando via a classe `.spin` — usado em todo lugar de forma consistente, de propósito (uma tentativa anterior de trocar só alguns pontos por uma animação Lottie foi revertida por deixar o app com dois estilos de loading convivendo) |
| Gráficos | Recharts + html-to-image (export como PNG) |
| APIs nativas do navegador | Web Speech API (achado por voz), `getDisplayMedia`/`MediaRecorder` (gravação de tela), Drag and Drop API (notas → achado), IndexedDB (autosave), Web Crypto (AES-GCM) |
| Testes | Vitest (unitários — `reportGenerator`, `platformSync`, `aiExtract`) |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |
| Container | Docker + Nginx alpine |

---

## Começando

### Desenvolvimento local

```bash
npm install
npm run dev
# http://localhost:5173
```

Esse modo básico não sobe o proxy — as integrações com **Jira** e com **provedores de IA** (preenchimento assistido) não funcionam sem ele; Azure DevOps continua funcionando normalmente. Para desenvolver com tudo funcionando de uma vez:

```bash
npm run dev:full
# roda o Vite (5173) e o proxy (4000) juntos, via concurrently
```

### Testes

```bash
npm test
```

### Produção via Docker

O projeto usa dois containers: `web` (Nginx servindo a build) e `jira-proxy` (repassa as chamadas ao Jira Cloud e aos provedores de IA server-to-server, contornando a falta de CORS dessas APIs — ver [Integração com Jira e IA](#integração-com-jira-e-ia) abaixo).

```bash
docker compose up --build -d
# http://localhost:8080
```

Se o time só usa **Azure DevOps** e não usa preenchimento por IA (ambos exigem o proxy), o container único antigo ainda funciona:

```bash
docker build -t charter-exploratorio-web .
docker run -d -p 8080:80 charter-exploratorio-web
# http://localhost:8080
```

### Rebuild sem cache

```bash
docker compose build --no-cache
docker compose up -d --force-recreate
```

---

## Arquitetura

### Estrutura de arquivos

```
src/
├── main.jsx                     # Entry point — monta LanguageProvider + ErrorBoundary + App
├── App.jsx                      # Shell: sidebar, topbar, roteamento entre etapas
│
├── contexts/
│   └── AppContext.jsx            # Estado global: config, missão, escopo, timer, achados, autosave
│
├── components/
│   ├── SetupScreen.jsx           # Login completo: credenciais Azure/Jira/IA + primeira seleção de projeto
│   ├── SettingsModal.jsx         # Edição rápida (Projeto/IA/Sessão) sobre o app já em uso, sem reautenticar
│   ├── AiModelField.jsx          # Campo "Modelo" da integração de IA — buscar modelos + testar, usado por SetupScreen e SettingsModal
│   ├── MissionCard.jsx           # Planejar: dados da missão de teste
│   ├── ScopeCard.jsx             # Planejar: escopo, riscos, heurísticas
│   ├── CharterTemplates.jsx      # Planejar: templates de missão prontos ou salvos
│   ├── SessionTimer.jsx          # Explorar: cronômetro (chip compacto + auto-pausa) e barra de contexto (missão/heurísticas/escopo)
│   ├── FindingsCard.jsx          # Explorar: captura rápida de achados, tags, duplicatas, IA, atalhos de severidade
│   ├── BugModal.jsx              # Explorar/Reportar: editor detalhado de achado (lazy-loaded)
│   ├── EvidenceEditor.jsx        # Hook + UI compartilhada de evidências (imagem/vídeo/texto/gravação de tela)
│   ├── ReportCard.jsx            # Reportar: relatório, debrief por IA e download
│   ├── PlatformCard.jsx          # Reportar: sincronização com Azure / Jira
│   ├── MetricsPage.jsx           # Métricas: dashboard e bugs do time por severidade/tipo/status (lazy-loaded)
│   ├── AboutPage.jsx             # Sobre: apresentação da ferramenta (lazy-loaded)
│   ├── SessionStats.jsx          # Histórico de sessões anteriores, retomáveis
│   ├── NotesPanel.jsx            # Painel lateral de anotações — arrastar/enviar nota para o campo de achado
│   ├── WaitingList.jsx           # Fila de sessões pendentes
│   ├── ErrorBoundary.jsx         # Tela de recuperação em caso de erro não tratado
│   └── ConfirmDialog.jsx         # Modal de confirmação reutilizável
│
├── components/ui/               # Design system interno
│   ├── button.jsx, card.jsx, dialog.jsx, input.jsx, select.jsx  # Primitivas (Radix + CVA + cn())
│   ├── label.jsx, badge.jsx, separator.jsx, textarea.jsx, multiselect.jsx
│   ├── toast.jsx                 # Toaster empilhável (sucesso/erro/aviso/info)
│   └── bento.jsx                 # Primitivos táteis (TiltCard, Sparkline, RingProgress…)
│
├── hooks/
│   └── usePlatformApi.js         # Funções de integração Azure DevOps + Jira
│
├── utils/
│   ├── crypto.js                  # encryptAndSave / loadAndDecrypt (AES-GCM)
│   ├── sessionStore.js            # Autosave/restore do snapshot da sessão em andamento
│   ├── sessionIO.js               # Exportar/importar sessão como JSON
│   ├── id.js                      # genId() — ids estáveis para tags/vínculo de duplicatas
│   ├── aiExtract.js               # Preenchimento de achado, debrief de sessão, teste/listagem de modelo via IA (+ testes)
│   ├── platformSync.js            # Título do bug, sync e status com Azure/Jira (+ testes)
│   └── reportGenerator.js         # Geração dos relatórios TXT/HTML (+ testes)
│
└── i18n/
    └── index.jsx                  # LanguageProvider, useT(), traduções pt-BR + en

proxy/
├── server.js                     # Reverse proxy p/ Jira Cloud e provedores de IA (sem dependências)
├── package.json
└── Dockerfile

.github/workflows/
└── ci.yml                        # Roda testes + build a cada push/PR
```

### Fluxo de dados

```
SetupScreen
    └─ encryptAndSave() → localStorage / sessionStorage
           └─ AppContext.config (PAT, org, project, chave de IA…)

AppContext (estado global, com autosave via sessionStore)
    ├─ mission    → MissionCard / ScopeCard
    ├─ timer      → SessionTimer
    ├─ findings[] → FindingsCard (+ aiExtract: por achado e debrief de sessão)
    │               → BugModal (evidências, assignee, work items, tags, duplicatas, status sincronizado)
    └─ config     → SettingsModal / PlatformCard / FindingsCard → Azure/Jira API (platformSync)
                    ReportCard  → TXT / HTML download (reportGenerator) + debrief por IA
                    MetricsPage → Recharts (pie, area, bar) + bugs do time
```

### Gating de navegação

As três etapas sequenciais (Planejar → Explorar → Reportar) só ficam acessíveis quando a anterior foi concluída. **Métricas** e **Sobre** não fazem parte desse fluxo — são abertas diretamente pelos ícones do header e sempre acessíveis, independente do estado da sessão.

### Comunicação entre componentes irmãos (CustomEvent)

`NotesPanel` (painel lateral, sempre montado) e `FindingsCard` (só existe na etapa Explorar) não compartilham estado global para notas — as notas vivem só em `localStorage`, locais ao `NotesPanel`. Para "mover" uma nota (ou o rascunho em edição) até o campo de achado, a ponte é um [`CustomEvent`](https://developer.mozilla.org/docs/Web/API/CustomEvent) nativo do DOM (`qa-move-to-finding`), disparado pelo botão/drag do `NotesPanel` e escutado via `useEffect` no `FindingsCard`. Arrastar (drag-and-drop nativo, `dataTransfer`) usa o mesmo payload sem precisar do evento — só o botão explícito (sem drag) passa pelo `CustomEvent`, já que não há um `dragstart`/`drop` disparando a transferência. Evita subir esse estado para o `AppContext` só para uma interação pontual entre dois componentes que, na maior parte do tempo, nem estão os dois na tela.

### Configurações: dois fluxos diferentes

Existem dois componentes de "configuração", cada um para um momento diferente, e a distinção é deliberada:

- **`SetupScreen`** — tela cheia, usada quando ainda não há sessão autenticada (`config` nulo) *ou* quando o usuário pede explicitamente para trocar de credenciais/plataforma (`Trocar credenciais` no `SettingsModal`). Faz o teste de conexão completo e a seleção inicial de projeto.
- **`SettingsModal`** — modal com abas (Projeto / IA / Sessão), aberto pelo ícone de engrenagem no topbar **enquanto a sessão já está rodando** (o app continua visível e escurecido atrás). Não re-testa a conexão — o usuário já está autenticado, então só atualiza a lista de projetos em segundo plano — e ao salvar, sobrescreve o mesmo config, sem criar uma segunda sessão.

Em `App.jsx`, o estado `changingCredentials` decide qual dos dois aparece: `true` (ou `!config`) renderiza `SetupScreen`; caso contrário, o app shell roda normalmente e `showSetup` controla se o `SettingsModal` aparece por cima.

### Code splitting

`MetricsPage`, `AboutPage`, `BugModal` e `SeverityBarChart` são carregados sob demanda via `React.lazy` — não pesam no carregamento inicial da ferramenta. `SeverityBarChart` é um caso à parte: vive na tela principal (Explorar), não numa aba separada, mas foi extraído do `FindingsCard.jsx` para seu próprio arquivo especificamente porque só ele já puxava o Recharts inteiro (~300KB) pro bundle principal — o resto do Recharts só é usado dentro do `MetricsPage`, que já era lazy.

---

## Integração com Jira e IA

A API REST do Jira Cloud (`*.atlassian.net/rest/api/3/...`) e a maioria dos provedores de IA não enviam headers CORS — uma chamada `fetch` feita direto do browser para lá é bloqueada pelo próprio navegador antes de completar. O Azure DevOps não tem essa limitação (responde `Access-Control-Allow-Origin: *`), então só as integrações Jira e IA precisam de ajuda.

Por isso `jiraListProjects`/`jiraCreateIssue` (`src/hooks/usePlatformApi.js`) e `extractFindingDetails`/`testAiModel`/`fetchAiModels` (`src/utils/aiExtract.js`) chamam `/api/jira/...` e `/api/ai/...` — mesma origem do app — em vez do domínio de destino diretamente. Qualquer subcaminho sob `/api/ai/` (ex.: `/api/ai/chat`, `/api/ai/models`) cai no mesmo destino fixo do lado do proxy (`/ai-chat`) — quem decide o alvo real é sempre o header `X-AI-Target-Url`, não o path local. O Nginx repassa essas rotas para o serviço `jira-proxy` (`proxy/server.js`), que faz a chamada real **servidor-a-servidor** (CORS é uma restrição só de browser, não existe nesse salto):

- O header `X-Jira-Target-Base` informa qual `https://<empresa>.atlassian.net` usar; o proxy recusa (`403`) qualquer alvo que não termine em `.atlassian.net`.
- O header `X-AI-Target-Url` informa a URL do provedor de IA; o proxy só encaminha para um allow-list fixo de hosts conhecidos (`ALLOWED_AI_HOSTS`), para não virar um relay aberto.

Isso só existe quando o app roda via `docker compose up` (dois containers) ou `npm run dev:full` localmente. Rodando o container `web` isolado ou `npm run dev` sem o proxy, a aba Jira do Setup e o botão "Preencher com IA" falham — Azure DevOps continua funcionando normalmente nesses casos.

Todos os provedores são tratados como compatíveis com a API de chat completions da OpenAI (mesmo payload, mesmo `Authorization: Bearer`) — inclusive Anthropic, através do endpoint de compatibilidade OpenAI da própria Anthropic (`api.anthropic.com/v1/chat/completions`). **Uma particularidade**: a Anthropic exige o header `anthropic-version` em toda chamada (mesmo nesse endpoint de compatibilidade) — sem ele, a API retorna `400`. `src/utils/aiExtract.js` já envia esse header automaticamente quando `aiProvider === 'anthropic'`, e `proxy/server.js` foi ajustado para repassá-lo adiante (por padrão o proxy só repassa `Authorization`/`Content-Type`/`Accept` para o alvo, então um header novo precisa ser explicitamente adicionado nos dois lados — frontend *e* proxy — pra não ser descartado no meio do caminho).

---

## Segurança de credenciais

As credenciais (PAT, Jira token, chave de IA) nunca saem do browser. O fluxo:

1. Usuário informa as credenciais na `SetupScreen`
2. `encryptAndSave()` gera uma chave AES-GCM aleatória e cifra o payload
3. A chave é armazenada em `sessionStorage`; o ciphertext em `localStorage` (ou ambos em session se "lembrar" não for marcado)
4. `loadAndDecrypt()` lê e decifra em memória quando necessário
5. `clearStoredConfig()` apaga tudo ao fazer logout

Além disso, um snapshot da sessão em andamento (missão, achados, cronômetro) é salvo automaticamente em background — se o navegador fechar ou recarregar no meio de uma sessão, a ferramenta oferece restaurá-la ao reabrir.

**Limite honesto**: a chave de decriptação mora no mesmo browser que o ciphertext (é inerente a um app 100% client-side, sem backend). Isso protege contra inspeção casual do `localStorage` e contra vazamento em disco — não protege contra um XSS nesse mesmo domínio, nem contra um dispositivo já comprometido. Por isso o CSP abaixo existe: não é sobre criptografia, é sobre reduzir a chance de um XSS acontecer em primeiro lugar.

### Content-Security-Policy (`nginx.conf`)

Todo response do `web` container carrega `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options` e `Referrer-Policy`. Dois detalhes que valem documentar:

- **`style-src` precisa de `'unsafe-inline'`** — o app usa `style={{}}` do React extensivamente (preview de evidência, estado de drag, cores de gráfico). Não existe mecanismo prático de nonce/hash para atributo `style` por elemento; bloquear isso quebraria a UI, não só endureceria. `script-src`, em compensação, fica estrito — sem inline, sem `eval`, sem host de terceiro — que é a metade que mais importa contra XSS.
- **`connect-src` fica em `https:` genérico, não numa allowlist fixa** — a URL da organização Azure DevOps é o que o usuário digitar no Setup; clientes de Azure DevOps Server (on-prem) usam hostname diferente de `dev.azure.com`, então travar nesse domínio quebraria esses casos. As chamadas Jira/IA já são allowlisted no lado do servidor (`proxy/server.js`), independente disso.
- **`nginx`'s `add_header` não herda** para um `location{}` que já define os próprios `add_header` — os dois locations que já tinham `Cache-Control` próprio (`/index.html` e assets estáticos) repetem os headers de segurança, em vez de confiar na herança do bloco `server{}`.

---

## Testes e CI

```bash
npm test        # roda a suíte de testes unitários (Vitest)
npm run build   # build de produção
npm run lint    # eslint
```

O `.github/workflows/ci.yml` roda `npm audit --audit-level=high`, `npm run lint`, `npm test` e `npm run build` a cada push/PR na branch principal — os quatro têm que passar. O audit só trava em achados **high/critical**; moderate/low (tipicamente ruído de ferramenta de build sem correção disponível ainda) não bloqueiam o CI. `npm run lint` está com **zero problemas**; chegou lá assim:

- **Bugs reais corrigidos**: `no-unused-vars`/`no-empty` (variáveis e catch vazio em `hooks/usePlatformApi.js`), `react-hooks/exhaustive-deps` (um objeto de cores recriado a cada render em `MetricsPage.jsx` — movido para escopo de módulo), `react-hooks/refs` (`NotesPanel.jsx` lia um `ref` durante o render pra decidir a transição CSS do redimensionamento — passou a existir um `useState` espelhando o `ref` só pra essa leitura, sem mudar a lógica de drag que genuinamente precisa do `ref`).
- **Falso positivo corrigido via config**: `proxy/server.js` é um script Node/CommonJS puro, mas o `eslint.config.js` só declarava globals de browser — `require`/`process`/`Buffer` apareciam como "não definidos". Um bloco de config à parte para `proxy/**/*.js` com `globals.node` resolveu.
- **Exceções documentadas, não escondidas**: `react-refresh/only-export-components` (13 ocorrências) é um aviso de DX do fast-refresh, não um bug — dispara em arquivos que deliberadamente exportam uma constante/hook junto do componente (`AppContext.jsx`, `SetupScreen.jsx`, `i18n/index.jsx`, `ui/button.jsx`, `ui/badge.jsx`, `SessionStats.jsx`, `EvidenceEditor.jsx`). Em vez de forçar um split de arquivo só pra silenciar o aviso, `eslint.config.js` desliga essa regra especificamente para essa lista — visível e revisável, não um `/* eslint-disable */` solto perdido no meio do código. Da mesma forma, os 3 avisos de `react-hooks/set-state-in-effect` (`BugModal.jsx`, `MetricsPage.jsx`) são o padrão comum "liga uma flag de loading, depois busca dados" — reestruturar isso só pra agradar a regra arriscava introduzir um bug de verdade num código que já funciona, então cada ocorrência tem um `eslint-disable-next-line` com o porquê ao lado, não um silenciamento genérico do arquivo inteiro.

---

## Internacionalização

```js
import { useT } from '../i18n/index.jsx';

const { t, lang, toggle } = useT();

t('findings.addBtn')           // → "Registrar achado" | "Log finding"
t('findings.count', { n: 3 }) // → "3 achados" | "3 findings"
```

Todas as strings vivem em `src/i18n/index.jsx`, organizado por namespaces: `sev`, `common`, `status`, `nav`, `topbar`, `errorBoundary`, `app`, `mission`, `scope`, `findings`, `timer`, `report`, `platform`, `bug`, `setup`, `queue`, `notes`, `metrics`, `confirmDialog`, `templates`, `voice`, `stats`, `about`.

---

## Design System

Paleta definida em `tailwind.config.js` e como variáveis CSS em `src/index.css`:

| Token | Valor | Uso |
|---|---|---|
| `bg` | `#0a0a0c` | Fundo global |
| `surface` | `#17171b` | Cards e painéis |
| `surface-high` | `#202024` | Modais, dropdowns |
| `primary` | `#9233EA` | Texto de destaque, ícones ativos |
| `primary-action` | `#7e22ce` | Botões de ação, seleções ativas |
| `sev-high` | `#f87171` | Severidade alta |
| `sev-med` | `#fb923c` | Severidade média |
| `sev-low` | `#4ade80` | Severidade baixa |
| `sev-obs` | `#818cf8` | Observações |

Fontes: **Outfit** (display), **Inter** (corpo), **JetBrains Mono** (código/timer).

Animações de entrada/saída (Dialog, Toast) usam o plugin `tailwindcss-animate` (`animate-in`/`animate-out`, `fade-in-0`, `zoom-in-95`, `slide-in-from-bottom-2` etc.) — registrado em `tailwind.config.js`. **Atenção ao adicionar uma classe `bg-[url(...)]` ou qualquer arbitrary value do Tailwind com um SVG/data-URI embutido**: o scanner do Tailwind corta o nome da classe no primeiro espaço em branco, e um `viewBox='0 0 16 16'` ou `d='M4 6l4 4 4-4'` sem espaços escapados (`_` no lugar de espaço) faz a classe inteira falhar silenciosamente — nenhum erro de build, só o estilo nunca aparece. `components/ui/select.jsx` teve exatamente esse bug (seta do `<select>` sumida); a correção foi mover o SVG para `style` inline em vez de tentar escapar tudo.

### Logo / marca

Sem arquivo de imagem: o ícone de marca é o `SearchCheck` do `lucide-react` (lupa + check — "encontrar e validar"), dentro de um badge arredondado com `bg-primary-action/12` + `border-primary-action/25`, no mesmo padrão dos ícones de cabeçalho dos cards (`CardHeaderIcon`). Aparece na sidebar (`App.jsx`), na tela de login e na página Sobre (`SetupScreen.jsx`/`AboutPage.jsx`) — os três com o mesmo componente, só o tamanho do badge muda. O favicon (`public/favicon.png`) é um arquivo separado, não gerado a partir desse ícone.

### Estilo "bento" (opcional)

`src/components/ui/bento.jsx` traz um conjunto de primitivos táteis e animados com Framer Motion — `TiltCard` (cartão que inclina seguindo o cursor), `LiveDot` (indicador pulsante), `AnimatedNumber` (número com spring em vez de salto), `Sparkline` e `RingProgress`. Usam as cores do tema do app por padrão (`var(--primary)`, `var(--sev-*)`) e já estão aplicados nos cards de KPI da página de Métricas — servem de base para qualquer novo dashboard/card que precise do mesmo acabamento.


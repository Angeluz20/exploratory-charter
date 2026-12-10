# Charter Exploratório

Ferramenta web para conduzir e documentar **sessões de teste exploratório**: você planeja a missão, registra os achados com evidências enquanto explora e envia os bugs direto para o **Azure DevOps** ou o **Jira**.

Roda 100% no navegador. Não há backend nem banco de dados: sessões, histórico e credenciais ficam no próprio navegador.

**[Abrir a demonstração online](https://angeluz20.github.io/exploratory-charter/?demo=1)**: roda no navegador, com dados fictícios e sem pedir nenhuma credencial.

![Planejar](docs/screenshots/02-planejar.png)

## Fluxo

```
Planejar  →  Explorar  →  Reportar
Métricas · Sobre   (sempre acessíveis pelo topo)
```

1. **Planejar**: defina a missão (o que explorar, objetivo, testador, duração), o escopo e as heurísticas de teste. Há templates de charter prontos e você pode salvar os seus.
2. **Explorar**: com o cronômetro rodando, registre achados com severidade, descrição, evidências (imagens coladas, gravação de tela, arquivos) e notas rápidas.
3. **Reportar**: escreva a conclusão e as próximas sessões, gere o relatório (TXT ou HTML) e sincronize os achados com o Azure DevOps ou o Jira.

| Explorar | Reportar |
| --- | --- |
| ![Explorar](docs/screenshots/03-explorar.png) | ![Reportar](docs/screenshots/05-reportar.png) |

## Experimente sem configurar nada

Na tela inicial, clique em **Ver demonstração** (ou abra o link com `?demo=1` no fim, que entra direto nela). O app abre com uma sessão de exemplo já preenchida (missão, escopo, achados e conclusão), histórico de sessões anteriores e um Azure DevOps simulado. Dá para navegar por todas as telas, enviar os achados (o envio é simulado) e ver as métricas da equipe.

- Os dados são fictícios e ficam só na memória do navegador. Nada é enviado para a internet e nenhuma credencial é salva.
- O Azure simulado fica em `src/demo/`. Para ajustar os dados de exemplo, edite `src/demo/index.js` (sessão e histórico) e `src/demo/mockAzure.js` (bugs da equipe).
- Para sair, use **Sair da demo** no topo. Os links de itens enviados apontam para endereços de exemplo e não abrem uma página real.

## Principais recursos

- **Registro rápido de achados**: severidade em 1 clique (`Ctrl+Alt+1` a `Ctrl+Alt+6`), `Ctrl+Enter` registra, e o foco volta ao campo para o próximo achado.
- **Paleta de comandos** (`Ctrl+K`): navegue entre etapas e execute ações pelo teclado.
- **Atalhos**: `F1` novo achado, `F2` pausar/retomar o cronômetro.
- **Desfazer ao excluir**: remover um achado mostra um aviso com a opção de desfazer.
- **Salvamento automático**: a sessão é gravada continuamente (IndexedDB). Ao reabrir, você pode retomar de onde parou.
- **Fila de sessões**: deixe uma sessão em espera e comece outra.
- **Exportar e importar** sessões em JSON.
- **Sincronização**: cria os work items no Azure DevOps ou no Jira, permite marcar um achado como duplicado e atualizar um item já enviado.
- **Preenchimento assistido por IA** (opcional): extrai título, passos e resultado esperado de um achado, usando uma API compatível com OpenAI configurada por você.
- **Modo visitante**: dá para usar o app sem conectar nenhuma plataforma e conectar depois, só na hora de enviar os bugs.
- **Métricas**: gráficos da sessão e visão dos bugs da equipe na sprint.

![Métricas](docs/screenshots/06-metricas.png)

- **Português e inglês**.
- **Acessibilidade**: navegação por teclado, foco visível, `prefers-reduced-motion` e `prefers-contrast`.

![Paleta de comandos](docs/screenshots/04-paleta.png)

## Stack

| Área | Tecnologia |
| --- | --- |
| UI | React 19, Vite 8 |
| Estilo | Tailwind CSS 3, Radix UI, class-variance-authority |
| Ícones e gráficos | lucide-react, Recharts |
| Testes | Vitest |
| Qualidade | ESLint 10 (com `eslint-plugin-react-hooks`) |
| Fontes | DM Sans e Bricolage Grotesque (via `@fontsource-variable`) |
| Produção | Nginx e Docker |

## Como rodar

Pré-requisito: Node.js 20.19 ou superior.

```bash
npm install
npm run dev
```

Abra o endereço que o Vite mostrar (normalmente `http://localhost:5173`).

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run dev:full` | App e proxy juntos (necessário para Jira e IA, ver abaixo) |
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm run preview` | Serve o build localmente |
| `npm test` | Roda os testes |
| `npm run lint` | Roda o ESLint |

> Em Linux, se o Vite acusar `ENOSPC: System limit for number of file watchers`, rode com `CHOKIDAR_USEPOLLING=1 npm run dev`.

### Com Docker

```bash
docker compose up --build
```

Acesse `http://localhost:8080`. Sobem dois containers: o `web` (Nginx servindo o app) e o `jira-proxy`.

## Publicar no GitHub Pages

O workflow `.github/workflows/deploy.yml` gera o build e publica a cada push na `main`.

1. No repositório, abra **Settings → Pages** e, em **Source**, escolha **GitHub Actions**.
2. Faça um push na `main` (ou rode o workflow manualmente na aba **Actions**).
3. O site fica em `https://<usuario>.github.io/<repositorio>/`.

O prefixo do endereço vem da variável `VITE_BASE`, que o workflow define sozinho. Em desenvolvimento e no Docker ela fica vazia e o app roda na raiz. O Pages só serve arquivos estáticos, então Jira e IA (que precisam do proxy) não funcionam por lá. A demonstração funciona por completo.

## Jira e IA exigem um proxy

O Azure DevOps aceita chamadas diretas do navegador. O **Jira** e os provedores de **IA** bloqueiam requisições do navegador (CORS), então o app passa por um pequeno proxy sem estado em `proxy/server.js`, que apenas repassa a chamada. Em desenvolvimento, use `npm run dev:full`. Com Docker, o proxy já vem configurado.

## Segurança das credenciais

- O PAT do Azure DevOps e o token do Jira são **criptografados no navegador** com AES-GCM antes de ir para o `localStorage`.
- Nenhuma credencial é enviada para um servidor próprio. Elas só são usadas nas chamadas ao Azure, ao Jira ou ao provedor de IA que você configurou.
- Cada pessoa configura a própria credencial na primeira vez que abre o app.
- Não coloque tokens no código nem em variáveis de ambiente do build.

## Estrutura

```
src/
  App.jsx               Layout, navegação e atalhos
  contexts/             Estado da sessão (AppContext)
  components/           Telas e cartões (Missão, Escopo, Achados, Relatório…)
  components/ui/        Componentes base (botão, campo, cartão, diálogo…)
  hooks/                Integração com Azure DevOps e Jira
  utils/                Persistência, criptografia, relatórios, sincronização
  i18n/                 Textos em português e inglês
  demo/                Dados de exemplo e Azure simulado da demonstração
proxy/                  Proxy para Jira e IA
docs/                   Documentação técnica e imagens
```

A documentação técnica completa (arquitetura, fluxo de dados e decisões) está em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md). Observação: a seção de design system desse arquivo descreve a aparência anterior e pode estar desatualizada.

## Dados de exemplo

Os prints deste README foram feitos com dados fictícios. Nenhum dado real, credencial ou nome de projeto aparece neles.

## Licença

Defina a licença do seu repositório (por exemplo MIT) e adicione o arquivo `LICENSE`.

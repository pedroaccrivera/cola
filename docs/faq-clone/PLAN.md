# Plano — Clone de FAQ de sites externos (Cola v0.14)

Status: **planejado** · Data: 2026-10-19 · Escopo: capturar perguntas/respostas de uma página
externa (ex.: `investors.dupont.com/.../faq/default.aspx`) e criar as FAQ lists + perguntas no
CMS Q4 automaticamente, seguindo o fluxo manual documentado abaixo.

Fixtures de referência (snapshots do CMS):
`-sources/faq/faq-list.html`, `faq-list-new.html`, `faq-list-edit-empty.html`,
`faq-list-edit-populated.html`, `faq-question-add.html`.

---

## 1. Objetivo

1. **Capturar** de uma página externa os pares pergunta → resposta (HTML da resposta), agrupados
   por bloco de FAQ (ex.: 4 blocos na página da DuPont).
2. **Criar** no CMS Q4, para cada bloco, uma FAQ list com as perguntas na mesma ordem, ou
   **anexar apenas as perguntas faltantes** em uma FAQ list já existente.
3. **Automatizar** integralmente os passos manuais 1–9 descritos pelo usuário (abaixo),
   com retomada após cada reload de postback, relatório final e cancelamento a qualquer momento.

Fora do escopo da v1: subir imagens para o CMS, publicar (Publish/Live), replicar para vários
idiomas, criar o módulo `q4Faq` na página pública (só o conteúdo das listas).

---

## 2. Decisões fechadas (respostas do usuário em 2026-10-19)

| # | Tema | Decisão |
|---|------|---------|
| 1 | Captura na origem | Auto-detecção (Q4 Evergreen) + **picker de 2 cliques** como fallback |
| 2 | Agrupamento | **Uma FAQ list por bloco**; preview permite selecionar, renomear e mesclar |
| 3 | Lista existente com mesmo nome | **Anexar faltantes** (compara por título normalizado e adiciona só o que falta) |
| 4 | HTML da resposta | **Limpo + URLs absolutas** (sem script/style/iframe/ids/classes/on*; tags semânticas mantidas) |
| 5 | Imagens | **Manter `<img src>` absoluto** apontando para a origem (upload no CMS fica para fase 2) |
| 6 | Workflow final | **Só Save** → item fica `In Progress` (nada de Submit/Publish automático) |
| 7 | Idiomas | **Só o idioma ativo** da página de destino (English por padrão) |
| 8 | Início do build | Usuário abre a página **Faq List** da seção destino e inicia pela aba FAQ do dock |

---

## 3. Evidências levantadas

### 3.1 Origem (página da DuPont)

A página pública usa o widget **Evergreen q4Faq**. O HTML servido vem com os containers vazios;
o widget preenche via `POST /Services/FaqService.svc/GetFaq` com `serviceDto`
(`ViewType`, `ViewDate`, `RevisionNumber`, `LanguageId`, `Signature`) + `workflowId` (GUID da FAQ list).

A página da DuPont declara 4 módulos de FAQ (4 blocos = 4 futuras FAQ lists):

| Bloco (`.ModuleTitle`) | `faqId` |
|---|---|
| Stockholder Q&A | `1a12cac9-6644-443d-b105-1970f5f1eeef` |
| Stockholder Services Q&A | `8b105916-b9eb-4914-bf5c-74c126840c61` |
| Stock and Dividends Q&A | `d3e56b1f-cf8a-43f2-8456-3188160bf48b` |
| Escheatment Q&A | `f92ef7e5-36e7-4b5e-86d3-a0c7b22100c0` |

Template renderizado pelo widget (classe por classe, do próprio `evergreen.q4Faq.1.0.0.min.js`):

```
.evergreen-faq
  .ModuleTitle                      ← nome do bloco
  .evergreen-faq-item               ← item repetido
    .evergreen-faq-question-text    ← título ({{{question}}})
    .evergreen-faq-answer           ← conteúdo ({{{answer}}}, HTML cru)
```

Consequências para o plano:

- O conteúdo das respostas **já está no DOM** mesmo com o accordion fechado (o toggle só esconde),
  então o scraping pós-render é suficiente; não é preciso chamar a API (que tem Cloudflare e
  exigiria cookies/sessão do site de origem).
- Links e imagens das respostas podem ser relativos ao domínio de origem → precisam ser
  absolutizados na captura.
- A detecção automática pode reconhecer `.evergreen-faq-item` sem nenhum clique.

### 3.2 Fluxo manual no CMS (passos 1–9 do usuário → fases da automação)

| Passo | Página | Elemento acionado | Fase no engine |
|---|---|---|---|
| 1 | `faq-list.html` | grid `#_ctrl0_ctl19_UCFaq_dataGrid` | `locate` |
| 2 | list → new | `input#_ctrl0_ctl19_btnAddNew_submitButton` (submit) | `create-list` |
| 3 | `faq-list-new.html` | nome `#_ctrl0_ctl19_UCNames_rtrNames_ctl00_txtName` + Save `a#_ctrl0_ctl19_ctl00_btnSave` | `set-name` |
| 4 | `faq-list-edit-*.html` | Add New pergunta `#_ctrl0_ctl19_btnAddNew_submitButton` (submit) | `add-question` |
| 5 | `faq-question-add.html` | título `#_ctrl0_ctl19_txtQuestion` | `set-question` |
| 6 | `faq-question-add.html` | `#_ctrl0_ctl19_RADeditor1` (RadEditor) | `set-question` |
| 7 | question → edit | Save `input#_ctrl0_ctl19_btnSave` (submit) | `verify-question` |
| 8 | edit → list | Save `a#_ctrl0_ctl19_ctl00_btnSave` + Back `a#_ctrl0_ctl19_ctl00_btnBack` | `save-list` / `back-list` |
| 9 | repetir | — | `next-list` → loop |

### 3.3 Seletores e detalhes técnicos observados

- IDs têm prefixo variável (`_ctrl0_ctl19_...`): usar **sufixo/contains** nos seletores
  (`[id$="_UCFaq_dataGrid"]`, `[id$="_btnAddNew_submitButton"]`, `[id$="_txtQuestion"]`,
  `[id$="_RADeditor1"]`, `[id$="_ctl00_btnSave"]`…), nunca o ID literal completo.
- **Mesmo ID em páginas diferentes**: `btnAddNew_submitButton` existe na listagem e na edição;
  a detecção de página combina mais de um sinal (grid vs. campo de nome vs. RadEditor).
- **Submit inputs** (`btnAddNew`, `btnSave` da pergunta): `.click()` no isolated world dispara o
  postback normalmente.
- **Âncoras com `javascript:`** (Save/Back da lista e Save da new page): bloqueadas por CSP no
  isolated world; precisam da ponte MAIN world (mesma solução do `mainWorldSave`/`pagerPostBack`
  já existentes em `content-main.js`). O plano adiciona um `clickElementById` genérico à ponte.
- **RadEditor**: o conteúdo é enviado pelo `<textarea name="_ctrl0$ctl19$RADeditor1">`
  (`#..._RADeditor1ContentHiddenTextarea`), que o próprio editor sincroniza a partir do iframe
  no `form.submit`/`__doPostBack`. O caminho confiável é `$find("<id>").set_html(html)`; fallback:
  escrever no `iframe#..._RADeditor1_contentIframe` + textarea e chamar `editor.saveContent()`.
- **Perguntas existentes** (verificação/anexo): `tr.question` com
  `[id*="rtrQuestions"][id$="_lblQuestion"]`; cada linha também tem `txtWorkflowID` (id numérico).
- **Listagem** (lookup/anexo): linhas com `td.grid-list-action a.grid-list-action-edit`
  (href contém `ItemID=<guid>`), nome na célula `td.DataGridItemBorder`; paginação em
  `tr.DataGridPager` via `__doPostBack` (ponte MAIN world já resolve).
- Depois de salvar a pergunta o CMS volta para a edição com `UserMessage=15`; a confirmação é
  feita relendo o repeater de perguntas.

---

## 4. Arquitetura

### 4.1 Novo engine `scripts/faq.js`

- IIFE no isolated world, expondo `window.Q4Faq` (mesmo padrão de `Q4BulkInact`/`Q4Page`).
- Responsabilidades: detecção de páginas FAQ do CMS, captura/picker na origem, snapshot,
  máquina de estados do build, resume self-boot, overlay de progresso e relatório.
- Carregado no `manifest.json` **depois de `bulk-inactivate.js` e antes de `dock.js`**
  (o dock consulta `window.Q4Faq`; o `content.js` não deve chamá-lo, como já ocorre com o bulk).
- Resume self-boot **somente na aba dona** (`Q4TabBinding.owns('q4_faq_run', state)`), igual ao
  bulk-inactivate — evita que outra aba roube a execução.

### 4.2 Aba FAQ no DevDock

- `TABS` ganha `{ id: 'faq', icon: 'question', label: 'FAQ' }` (ícone novo em `ICONS`).
- `renderFaqTab()` é **context-aware**:
  - **Origem (qualquer site)**: card de captura, botão `Capture FAQ`, picker, lista de grupos
    com contagem, preview editável (renomear, mesclar, remover pergunta) e `Save capture`.
  - **CMS (páginas FAQ)**: resumo do snapshot (`N lists · M questions`), opções (limpo/bruto,
    anexar existentes), botão `Build FAQ lists` e progresso do run.
  - **Durante o run**: coluna C mostra fase, `x de y` e botões Cancel/Resume.
- `computeRun()` e a lista de engines suportados em `renderColC()` ganham `'faq'`.
- `refresh()`/listener de `chrome.storage.onChanged` passam a observar `q4_faq_snapshot` e
  `q4_faq_run`.
- Ações novas: `faq-capture-start`, `faq-pick-reset`, `faq-group-toggle`, `faq-group-rename`,
  `faq-question-remove`, `faq-build-start`, `faq-run-cancel`, `faq-run-resume`, `faq-clear`.

### 4.3 Ponte MAIN world (`content-main.js`)

- Novo handler `q4cloner:click:request` → `clickElementById(selector)` (clica no elemento real,
  cobrindo âncoras `javascript:`), com resposta `q4cloner:click:response`.
- Reutiliza `pagerPostBack` existente para a paginação da listagem.
- `Q4Faq` chama via `Q4Cloner._callMain('click', { selector })` (método já existente; só
  adicionar o mapeamento `action → request/response`).

### 4.4 Chaves de storage (namespace próprio)

| Chave | Conteúdo |
|---|---|
| `q4_faq_snapshot` | captura: `{ version, sourceUrl, sourceTitle, mode, groups[], stats, warnings[] }` |
| `q4_faq_selection` | opções: `{ groupIds[], names{}, mapping{groupId→listName\|'new'}, clean, appendExisting, delayMs }` |
| `q4_faq_run` | execução: `{ phase, queue[], index, current{}, done[], errors[], trace[], tabToken, baseListUrl, sectionId, languageId, startedAt, updatedAt }` |
| `q4_faq_last` | relatório da última execução |

Snapshot (`groups[]`): `{ id, name, sourceHint, questions: [{ title, htmlRaw, htmlClean, sortOrder }] }`.
Guardar `htmlRaw` **e** `htmlClean` permite auditar e trocar a política depois sem recapturar.

### 4.5 Manifest / versão

- `manifest.json`: adicionar `scripts/faq.js` em `content_scripts.js`; bump `0.13.12 → 0.14.0`.
- `package.json`: mesma versão (o `scripts/release.js` cuida do pacote).

---

## 5. Fase A — Captura na origem

### 5.1 Detecção automática

1. Ao abrir a aba FAQ em uma página não-CMS, tentar auto-detectar:
   - **Q4 Evergreen**: itens `.evergreen-faq-item`; bloco = `.evergreen-faq`; nome = `.ModuleTitle`;
     título = `.evergreen-faq-question-text`; conteúdo = `.evergreen-faq-answer`.
   - **Genéricos**: `details > summary`, `[aria-expanded]` + painel, `dl > dt/dd`, headings +
     conteúdo irmão. Nesses casos o resultado entra no mesmo preview para revisão.
2. Antes de capturar, **expandir accordions fechados** (`details:not([open])`,
   `[aria-expanded="false"]`) e aguardar o DOM estabilizar (sem mutações por ~500 ms, teto ~3 s).
3. Se a auto-detecção achar 0 itens (ou o usuário clicar em `Re-pick`), cai no picker.

### 5.2 Picker de 2 cliques

1. Dock entra em modo picker e mostra instruções: *"Clique no título da 1ª pergunta"* →
   *"Clique no conteúdo da 1ª resposta"*. Overlay na página destaca o elemento sob o cursor
   (reusa classes `.q4-cloner-*` de `floating-toolbar.css`), `Esc` cancela.
2. Com `qEl` (título) e `aEl` (conteúdo) capturados:
   - **Item repetido**: menor ancestral comum de `qEl` e `aEl` cujo pai tenha ≥ 2 filhos com a
     mesma assinatura (tag + classes). Se não houver, cai em `li/article/section/div/tr/details`.
   - **Seletor relativo** do título e do conteúdo dentro do item (preferindo id/classe quando
     únicos; `:nth-of-type` só quando necessário).
   - **Blocos**: agrupar os itens pelo ancestral que tenha heading (`h1–h6`) ou
     `[class*="title" i]`/`.ModuleTitle`; nome do grupo = texto do heading. Sem heading, o nome
     vira `<título da página> #N`, editável.
3. Extração: `title = textContent` normalizado (espaços colapsados); `content = innerHTML` bruto.
4. Validações no preview: itens com título vazio ou resposta vazia são marcados (e, por padrão,
   **não** entram no build — decisão menor nº 2 em §13).

### 5.3 Preview e edição (dock)

- Cabeçalho: `N blocos · M perguntas · I imagens · L links`.
- Por bloco: checkbox (entra ou não), nome editável, contagem, e ações `Merge ↑` (mescla com o
  bloco anterior) e `Preview`.
- Por pergunta: título editável inline, `Remove`, e aviso quando a resposta contém
  imagem/iframe/script removido.
- `Save capture` grava `q4_faq_snapshot` (sobrevive a reload e a troca de aba).

### 5.4 Snapshot — exemplo

```js
{
  version: '0.14.0',
  sourceUrl: 'https://www.investors.dupont.com/investors/dupont-investors/faq/default.aspx',
  sourceTitle: 'DuPont de Nemours, Inc. - DowDuPont FAQ',
  mode: 'auto',                       // 'auto' | 'picker'
  groups: [{
    id: 'g1', name: 'Stockholder Q&A', sourceHint: '.evergreen-faq .ModuleTitle',
    questions: [{ title: '...', htmlRaw: '<p>...</p>', htmlClean: '<p>...</p>', sortOrder: 1 }]
  }],
  stats: { groups: 4, questions: 0, images: 0, links: 0 },
  warnings: []
}
```

---

## 6. Fase B — Build no CMS

Pré-condição: usuário está na página **Faq List** da seção destino
(`admin/default.aspx?...&SectionId=<guid>`), com o snapshot salvo, e clica em `Build FAQ lists`.

### 6.1 Detecção de páginas (sinais combinados)

| Página | Sinais |
|---|---|
| `list` | `[id$="_UCFaq_dataGrid"]` **e** `input[id$="_btnAddNew_submitButton"]` |
| `edit` (new ou edit) | `input[id*="_UCNames_"][id$="_txtName"]` (e `select[id$="_ddlLanguage"]`, `a[id$="_ctl00_btnSave"]`) |
| `question` | `input[id$="_txtQuestion"]` **e** `[id$="_RADeditor1"]` |

### 6.2 Máquina de estados

Cada passo navega (postback/reload) e **mata o contexto JS**; o estado é persistido antes do clique
e o resume continua no próximo load (mesmo padrão de `page.js`/`bulk-inactivate.js`).

```
locate ──► create-list ──► set-name ──► add-question ──► set-question ──► verify-question
   ▲                                          ▲                                │
   │                                          └──────── (faltam perguntas) ◄───┤
   │                                                                           ▼
   └── next-list ◄── back-list ◄── save-list ◄─────────────────────────── (fim da lista)
```

| Fase | Página | Ação | Persistência / verificação |
|---|---|---|---|
| `locate` | list | Montar a fila: para cada grupo, varrer o grid por nome normalizado; se achar → `action: 'append'` + href do edit; se não → `action: 'create'`. Se não achar e houver paginação, percorrer páginas (read-only, teto de hops) e voltar. | `queue[]`, `baseListUrl`, `sectionId` |
| `create-list` | list | `click(btnAddNew_submitButton)` | `current.action='create'` |
| `set-name` | new/edit | Preencher `txtName` (nome do grupo), garantir `chkActive` marcado, manter `ddlLanguage` no idioma ativo; `click(ctl00_btnSave)` via MAIN world | Nome + `phase='set-name'` |
| `add-question` | edit | Se ainda há perguntas faltantes → `click(btnAddNew_submitButton)` | Índice da pergunta atual |
| `set-question` | question | `txtQuestion.value = título` (+ eventos `input`/`change`); `$find(RADeditor1).set_html(htmlClean)`; `click(btnSave)` | Pergunta serializada no estado |
| `verify-question` | edit | Reler `[id*="rtrQuestions"][id$="_lblQuestion"]`; confirmar que o título está lá (case/espaço normalizados). Falhou → retry único; depois registra erro e segue | `done[]` / `errors[]` |
| `save-list` | edit | `click(ctl00_btnSave)` (MAIN world) | Aguarda reload (`UserMessage=15`) |
| `back-list` | edit | `click(ctl00_btnBack)` (MAIN world) | Volta ao grid |
| `next-list` | list | Confirmar que a lista existe no grid (por nome); avançar `index`; voltar a `locate` para o próximo grupo | `done[]` |
| `done` | — | Gravar `q4_faq_last`, toast + overlay de conclusão | Relatório |

Regras de execução:

- **Aguardar navegação**: após cada clique, poll do "fingerprint" da página
  (`location.href` + presença dos seletores-alvo) com timeout (~15 s). Sem mudança → reclick único
  → erro claro.
- **RadEditor assíncrono**: antes de `set_html`, esperar `$find(id)` existir (poll até ~10 s).
  Fallback: iframe + textarea + `editor.saveContent()`; segundo fallback: textarea direto
  (só se o editor não inicializou — nesse caso o submit sincroniza a partir do iframe, então o
  iframe também é preenchido).
- **Delay entre perguntas**: default ~1200 ms (configurável) para não martelar o CMS.
- **Erro por pergunta**: registra em `errors[]`, **não** aborta o restante; no fim o relatório
  lista o que falhou com link para a lista.
- **Erro por lista** (ex.: validação de nome, sessão expirada): aborta a lista, marca o grupo como
  incompleto e segue para o próximo.
- **Sessão expirada / tela de login**: detectar ausência dos seletores + presença de form de login
  → pausar o run e avisar (`Resume` retoma depois do login).
- **Cancelar**: flag em `q4_faq_run.cancelled`; o próximo checkpoint para, mantendo o progresso.
- **Resume**: self-boot do `faq.js` na aba dona; `Resume` manual no dock re-adota o run
  (`Q4TabBinding.adopt`).

### 6.3 Anexar faltantes (lista existente)

**Nome da origem ≠ nome no destino.** Caso real: o bloco "Stockholder Services Q&A" da DuPont
corresponde à lista "Frequently Asked Questions" no CMS (mesmo `workflowId` `8b105916…`).
Por isso o `locate` **não confia só no nome**: ao iniciar o build, o dock varre a listagem e
oferece, por grupo, um dropdown `Nova lista | <listas existentes encontradas>`; o default é
name-match normalizado, e o usuário pode corrigir o mapeamento antes de rodar. O mapeamento
escolhido é gravado em `q4_faq_selection.mapping[groupId]` e sobrevive a reloads.

1. No `locate`, resolver o destino de cada grupo: mapping manual > name-match normalizado
   (trim, espaços colapsados, case-insensitive) > `create`. Para `append`, navegar pelo
   `a.grid-list-action-edit` da linha (não clicar em Add New).
2. No `edit`, ler os títulos existentes (`tr.question`).
3. Calcular **multiset diff**: para cada pergunta do snapshot, se existe título igual ainda não
   "consumido" na lista, pular; senão adicionar (preserva duplicatas legítimas da origem).
4. Sem faltantes → `back-list` direto (não mexe na lista, não faz Save).
5. Com faltantes → adiciona normalmente e finaliza com `save-list` + `back-list`.
   Observação: se a lista estava `Live`, salvar cria/atualiza a revisão `In Progress` — coerente
   com a decisão 6 (Só Save), mas deve aparecer no relatório.

### 6.4 Verificações e relatório

- Por pergunta: presença no repeater após o save (título normalizado).
- Por lista: presença da linha no grid após o `back-list` (nome normalizado) + contagem de
  perguntas adicionadas.
- Relatório `q4_faq_last`:

```js
{
  at, sourceUrl, targetSectionId,
  lists: [{ name, action: 'create'|'append'|'skip', added, skipped, errors[] }],
  totals: { lists, added, skipped, errors },
  cancelled: false
}
```

- Toast/overlay final + `Export JSON` (mesmo padrão dos outros engines) e entrada no Audit log
  (`faq-create-list`, `faq-append-questions`) via `recordAudit`.

---

## 7. Regras de conteúdo

**Título (campo `txtQuestion`)**: `textContent` do elemento escolhido, espaços colapsados, trim.
Sem HTML (o campo é um `<input type="text">`).

**Resposta (`htmlClean`, padrão)**:

- Remover: `<script>`, `<style>`, `<link>`, `<meta>`, `<iframe>`, `<form>` e controles,
  atributos `on*`, `id`, `class`, `data-*`, `srcset`.
- Remover atributos `style` (exceto `width`/`align` de tabela, que viram atributos quando possível).
- Absolutizar `href`/`src` relativos usando a URL da página de origem.
- `javascript:` → remove o `href` (mantém o texto); `mailto:`/`tel:`/`#` mantidos.
- Links com `target="_blank"` ganham `rel="noopener noreferrer"`.
- `<img>`: manter `src` absoluto (decisão 5) e `alt`; descartar `img` sem `src`.
- Normalizar espaços e remover parágrafos vazios.
- Guardar o HTML resultante em `htmlClean`; `htmlRaw` fica no snapshot para auditoria/toggle futuro.

**`htmlRaw`**: exatamente o `innerHTML` capturado (usado se a política mudar depois).

---

## 8. Robustez e segurança

- **Tab binding**: run amarrado à aba dona (`tabToken` em `sessionStorage`) — reloads continuam,
  outra aba não rouba.
- **Run único**: `faq-build-start` é bloqueado se já existe `q4_faq_run` ativo e não cancelado.
- **Nunca montar postbacks crus**: sempre clicar nos controles reais (viewstate, anti-CSRF e
  `__RequestVerificationToken` ficam por conta do CMS).
- **Sessão**: nenhuma credencial é lida ou armazenada; a extensão depende da sessão logada do CMS.
- **Falha segura**: em erro, o run para na lista atual e preserva progresso; nada é apagado
  (a automação só cria/salva; `Flag as Deleted`, Delete e Reject nunca são acionados).
- **Overlay bloqueante** durante o run (reusa `.q4-cloner-overlay`), com Cancel.

---

## 9. Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| IDs/estrutura do CMS mudarem | automação para | seletores por sufixo + detecção combinada + mensagem clara; fixture test |
| RadEditor não inicializado | resposta vazia | poll do `$find`, fallback iframe+textarea, verificação pós-save |
| Validação de tamanho do RadEditor | pergunta não salva | detectar mensagem de validação e registrar em `errors[]` |
| Cloudflare/anti-bot na origem | captura falha | captura é DOM no navegador do usuário (sem fetch externo); picker manual como fallback |
| Respostas com widgets/iframes | conteúdo perdido | aviso no preview e no relatório (clean remove; raw disponível) |
| Nomes duplicados/variações | lista errada | normalização + mapeamento manual grupo → lista existente no dock (default por nome) + relatório do que foi encontrado |
| Lista `Live` sendo anexada | vira `In Progress` | relatório explícito; usuário decide republicar |
| Muitas perguntas | sessão/tempo | delay configurável, progresso persistido, resume após reload |
| Paginação da listagem | lista existente não encontrada | walk dirigido com teto de hops (padrão do bulk-inactivate) |

---

## 10. Plano de implementação (fases)

| Fase | Entrega | Arquivos |
|---|---|---|
| **P0 — Captura** | `Q4Faq` com detecção Q4 + picker 2 cliques + snapshot + preview na aba FAQ | `scripts/faq.js` (novo), `scripts/dock.js`, `scripts/dock.css`, `manifest.json` |
| **P1 — Criar lista + 1 pergunta** | `locate`/`create-list`/`set-name`/`add-question`/`set-question`/`verify-question` com resume | `scripts/faq.js`, `scripts/content-main.js` (click por id) |
| **P2 — Finalizar e iterar** | `save-list`/`back-list`/`next-list`, relatório, overlay, cancel/resume no dock | `scripts/faq.js`, `scripts/dock.js` |
| **P3 — Múltiplas listas + anexar** | `locate` com paginação, append-missing, multiset diff, audit log | `scripts/faq.js`, `scripts/dock.js` |
| **P4 — Polimento** | opções (clean/raw), export JSON, avisos, README + PROGRESS, teste-lab FAQ | `scripts/faq.js`, `scripts/dock.js`, `README.md`, `docs/redesign/PROGRESS.md`, `test-lab-faq.html` |

Cada fase termina com build manual no Chrome (`chrome://extensions` → reload) e teste em projeto
sandbox (`dupont2026rd.s4.q4web.com`).

---

## 11. Testes

1. **Detecção (fixtures locais)**: abrir `-sources/faq/faq-list.html`, `faq-list-new.html`,
   `faq-list-edit-empty.html`, `faq-list-edit-populated.html` e `faq-question-add.html` via
   `file://` e validar que `isFaqListPage` / `isFaqEditPage` / `isFaqQuestionPage` acertam
   (os forms apontam para o CMS real; usar só para detecção/leitura).
2. **Captura**: capturar a página da DuPont (auto) e conferir 4 blocos, nomes, ordem, contagem,
   links absolutos e imagens; testar picker em uma página não-Q4 (ex.: uma FAQ com `<details>`).
3. **Dry-run**: botão `Simulate` no preview gera o plano de criação (lista → perguntas) sem
   tocar no CMS — valida a máquina de estados e o diff do append.
4. **E2E sandbox**: criar 4 listas em uma seção de teste; conferir nome, `In Progress`, ordem das
   perguntas, HTML limpo, links; rodar de novo para validar o append (0 adicionadas, tudo pulado);
   adicionar 1 pergunta nova na origem e rodar de novo (1 adicionada).
5. **Interrupção**: reload no meio (resume continua), Cancel (progresso preservado), fechar e
   reabrir a aba (run não é roubado por outra aba), tentar iniciar run duplicado (bloqueado).
6. **Erros**: pergunta com resposta vazia; título duplicado na origem; lista existente `Live`;
   sessão expirada (pausa + mensagem).
7. **Regressão**: garantir que a aba FAQ não interfere em Modules/Page/People/Branding/Bulk/Audit
   (rodar o smoke existente do test-lab).

---

## 12. Fora de escopo (v1) / futuro

- Upload de imagens para o CMS (baixar da origem + file manager) — fase 2.
- Publish/Submit automático e publicação multi-idioma.
- Criar o módulo `q4Faq` na página pública (só as listas de conteúdo entram na v1).
- Captura por URL em background (sem abrir a página) — a origem pode exigir sessão/JS.
- Reordenar perguntas no CMS (a ordem é a de criação, que já é a ordem da origem).

---

## 13. Decisões menores pendentes (defaults propostos)

1. **Delay entre perguntas**: 1200 ms (ajustável na UI).
2. **Perguntas com resposta vazia**: ficam **fora** do build e aparecem no relatório como
   `skipped` (título vazio sempre fica fora).
3. **Nome de bloco sem heading**: `<título da página> #N`, editável no preview.
4. **Links `#` (âncoras internas)**: mantidos como texto sem `href`.
5. **`Save & Submit` / Publish**: nunca automático na v1; botões existem no CMS e ficam para o
   usuário.

Se algum default não servir, é só apontar — todos são pontos isolados no engine.

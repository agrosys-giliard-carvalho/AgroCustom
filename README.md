# AgroCustom

Extensão do Google Chrome (Manifest V3) com ferramentas para o sistema de chamados da Agrosys.

Na tela **Histórico de Chamado** (`wch020c5`) de `https://chamados.agrosys.com.br`, a extensão coloca dois botões na faixa de título do chamado. Eles exportam o histórico inteiro do chamado para a pasta **Downloads**:

| Botão | Gera | O que vai no arquivo |
|-------|------|----------------------|
| **PDF** | `Chamado_<número>_Historico.pdf` | Capa, todos os lançamentos numerados (com imagens embutidas) e o chat do chamado. O texto do PDF é selecionável, e cada página tem rodapé com título e "Página X de Y". |
| **MD** | `Chamado_<número>_Historico.md` | Os mesmos lançamentos em Markdown, o chat em citação **e o conteúdo dos anexos do chamado** (texto, PDF e imagens). |

Além disso, no menu da engrenagem do topo do ERP a extensão adiciona o item **Reuniões** (primeiro da lista), que abre a tela `wag205c5` (Calendário de Reuniões) no frame do ERP.

Versão atual: **1.3.0**

---

## Instalação

A extensão não está na Chrome Web Store. Ela é carregada sem compactação:

1. Baixe ou clone este repositório numa pasta local.
2. No Chrome (ou Edge), abra `chrome://extensions`.
3. Ative o **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e escolha a pasta do projeto (a que tem o `manifest.json`).
5. Abra um chamado em `chamados.agrosys.com.br` e entre no histórico. Os ícones PDF e MD aparecem à direita do título.

Para atualizar depois de baixar uma versão nova, clique no ícone de recarregar da extensão em `chrome://extensions` e recarregue a página do chamado.

> **Aviso do Chrome ao gerar PDF:** enquanto o PDF é gerado, o Chrome mostra a faixa *"AgroCustom começou a depurar este navegador"*. É esperado: a extensão usa a permissão `debugger` só para imprimir a aba temporária em PDF, e a faixa some quando ela termina.

---

## Como usar

1. Abra o chamado e vá para o **Histórico de Chamado**.
2. Clique no ícone **PDF** ou **MD** na faixa de título.
3. Acompanhe o andamento na mensagem ao lado dos botões (*Lendo histórico... → Embutindo imagens... → Lendo anexo 2 de 5... → Gerando MD...*).
4. O arquivo cai direto em **Downloads**, sem perguntar onde salvar. Se já existir um arquivo com o mesmo nome, o Chrome numera o novo.

Os botões ficam desabilitados durante a exportação. Ao terminar, a mensagem mostra o resultado, inclusive quantos anexos não puderam ser lidos.

### Anexos no Markdown

Somente o formato **MD** traz os anexos. A extensão abre a tela de anexos do chamado (`wch051c4`), lista os arquivos e baixa cada um com a sessão do usuário. Cada anexo vira uma seção `### Anexo N. nome`:

| Tipo de arquivo | Como entra no MD |
|-----------------|------------------|
| PDF | Texto extraído página a página com pdf.js (`#### Página N de M`). PDF digitalizado, sem camada de texto, é sinalizado. |
| Imagem (`png`, `jpg`, `jpeg`, `gif`, `bmp`, `webp`) | Embutida em base64 (`![nome](data:image/...)`). |
| Texto (`txt`, `log`, `csv`, `xml`, `json`, `sql`, `md`, `ini`, `properties`, `yml`, `yaml`, `html`, `htm`, `js`, `css`) | Bloco de código com a linguagem certa. |
| Fontes Progress (`p`, `i`, `cls`, `w`, `df`, `d`, `tpl`) | Bloco de código. |
| Outros (`docx`, `xlsx`, `zip`...) | Só o nome, com a nota "conteúdo não incluído no MD". |

Arquivos de texto são lidos como UTF-8 e, se não forem UTF-8 válido, como Windows-1252 (o padrão dos fontes do ERP). O bloco de código usa uma cerca de crases maior que qualquer sequência dentro do arquivo, então o conteúdo não quebra o Markdown.

---

## Estrutura do projeto

```
AgroCustom/
├── manifest.json          Manifest V3: permissões, content script e recursos expostos
├── background.js          Service worker: gera o PDF e faz os downloads
├── content.js             Content script da tela wch020c5: botões, leitura do DOM, anexos, Markdown
├── menu.js                Content script do ERP (frame principal): item "Reuniões" no menu da engrenagem
├── content.css            Visual da barra de botões injetada
├── report.html            Página temporária onde o histórico é montado para virar PDF
├── report.js              Recebe o HTML do service worker e avisa quando as imagens carregaram
├── report.css             Layout A4 do PDF (capa, lançamentos, chat)
├── icons/                 Ícones da extensão (16, 48 e 128 px)
└── lib/
    ├── pdf.min.mjs        pdf.js 4.10.38 (Mozilla, Apache 2.0)
    └── pdf.worker.min.mjs Worker do pdf.js
```

---

## Como funciona

### 1. Injeção dos botões (`content.js`)

O content script roda em todos os frames da URL `.../webpro/webadm/wch020c5*`, porque o histórico é carregado dentro de um iframe. Um `MutationObserver` espera aparecer a lista de lançamentos (`#areaHistCha`), já que a tela pode ser recarregada via ajax. A barra é colocada dentro de `.box_titulo`. Se o título não existir, ela fica flutuando no canto superior direito.

### 2. Leitura do histórico

A extração lê o DOM que já está na tela, sem fazer nova consulta ao servidor:

| Seletor | Conteúdo |
|---------|----------|
| `.box_titulo` | Título do chamado. O número sai de `Chamado: <n>` e vai para o nome do arquivo. |
| `#areaHistCha > div` | Cada lançamento: `span` = data/setor, primeiro `b` = autor/ação, conteúdo = tudo depois do primeiro `hr`. A classe `cor3` marca o lançamento como destaque (borda amarela no PDF). |
| `.boxGeralChat` | Chat referente ao chamado. |
| `a[href*="wch051c4"]` | Link para a tela de anexos (usado só no MD). |

Antes de exportar, cada lançamento é limpo: saem `script`, `style`, `iframe`, `input`, `button` e atributos `on*`, links `javascript:` perdem o `href`, links relativos viram absolutos e as imagens são baixadas e embutidas como `data:` URL (com cache por endereço). Se uma imagem falhar, o link original é mantido.

### 3. Geração do Markdown

`htmlParaMd` percorre o HTML do lançamento e converte negrito, itálico, links, imagens, listas, tabelas, `pre` e quebras de linha, escapando `*`, `_`, `` ` `` e `\`. O `content.js` envia o texto pronto ao service worker, que codifica em base64 (UTF-8) e baixa com `chrome.downloads`.

### 4. Geração do PDF (`background.js` + `report.*`)

1. O `content.js` monta o HTML do histórico e envia ao service worker.
2. O service worker guarda o trabalho com um UUID e abre `report.html#<uuid>` numa aba em segundo plano.
3. O `report.js` pede o conteúdo, injeta no `<main>`, espera imagens e fontes carregarem e responde `pronto`.
4. O service worker se anexa à aba com `chrome.debugger` e chama `Page.printToPDF` do Chrome DevTools Protocol (A4, fundo impresso, rodapé com título e paginação).
5. A aba é fechada e o PDF é baixado. Se tudo isso passar de **120 segundos**, o trabalho é cancelado com erro.

Usar o DevTools Protocol, e não `window.print()`, gera PDF com texto real e sem a caixa de diálogo de impressão.

### Mensagens entre as partes

| `tipo` | De → Para | Função |
|--------|-----------|--------|
| `md` | content → background | Baixa o Markdown pronto. |
| `pdf` | content → background | Inicia a geração do PDF. |
| `job` | report → background | Busca título e HTML do trabalho pelo UUID. |
| `pronto` | report → background | Avisa que a página está pronta para imprimir. |

---

### 5. Item "Reuniões" no menu (`menu.js`)

Roda só no frame principal de `chamados.agrosys.com.br`. Localiza o dropdown da engrenagem (`li` com `.ui-icon-gear` > `ul.ui-menu`), clona o item que já aponta para `wag205c5` (ou o primeiro item), troca o texto para "Reuniões" e insere no topo, com `href="/webpro/webadm/wag205c5"` e `target="frameprog"`. Um `MutationObserver` reinsere o item se o menu for reconstruído. Para mudar nome, posição ou tela, edite `ITEM` e `inserir()` no `menu.js`.

---

## Permissões

| Permissão | Para quê |
|-----------|----------|
| `downloads` | Salvar o PDF e o MD em Downloads. |
| `debugger` | Chamar `Page.printToPDF` na aba temporária do `report.html`. A extensão só se anexa a essa aba e se desanexa logo depois. |
| `host_permissions`: `https://chamados.agrosys.com.br/*` | Baixar imagens e anexos do chamado com a sessão do usuário. |
| `web_accessible_resources`: `lib/pdf*.mjs` | Permitir que o content script importe o pdf.js. |

Nenhum dado sai do navegador: a extensão só lê do sistema de chamados e grava em Downloads.

---

## Desenvolvimento

- Não há build nem dependências npm. Os arquivos são carregados como estão pelo Chrome.
- Depois de editar, recarregue a extensão em `chrome://extensions` e recarregue a página do chamado.
- Logs do `content.js` saem no console da página (no frame do histórico) com o prefixo `[AgroCustom]`. Os do `background.js` saem no console do service worker (link **service worker** no card da extensão).
- Se o layout da tela de chamados mudar, os seletores ficam concentrados no objeto `SEL` no início do `content.js`.
- Ao publicar uma versão nova, atualize `version` no `manifest.json`.

### Limitações conhecidas

- Só funciona na tela de histórico `wch020c5`. Outras telas de chamado não recebem os botões.
- O PDF não inclui o conteúdo dos anexos, só o MD.
- PDFs digitalizados (só imagem) não têm o texto extraído, porque não há OCR.
- Imagens embutidas em base64 deixam o `.md` grande quando o chamado tem muitas capturas de tela.

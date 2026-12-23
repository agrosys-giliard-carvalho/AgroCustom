/*
 * AgroCustom - content script
 * Roda dentro do iframe do Histórico de Chamado (wch020c5) e injeta os
 * botões "PDF" e "MD". A extração lê o DOM já carregado:
 *   .box_titulo                  -> título do chamado
 *   #areaHistCha > div.newtr     -> lançamentos (span = data/setor, b = autor/ação, hr, conteúdo)
 *   .boxGeralChat                -> chat referente ao chamado
 */
(() => {
    'use strict';
    if (window.__agrocustom) return;
    window.__agrocustom = true;

    const SEL = {
        titulo: '.box_titulo',
        lista: '#areaHistCha',
        lancamento: '#areaHistCha > div',
        chat: '.boxGeralChat',
        iconeAnexos: 'a[href*="wch051c4"], [onclick*="wch051c4"]',
        botaoBaixarAnexo: '[onclick*="BaixarAnexo"]'
    };

    const CONTORNO_ARQUIVO = 'M1468 1156q28 -28 48 -76t20 -88v-1152q0 -40 -28 -68t-68 -28h-1344q-40 0 -68 28t-28 68v1600q0 40 28 68t68 28h896q40 0 88 -20t76 -48zM1024 1400v-376h376q-10 29 -22 41l-313 313q-12 12 -41 22zM1408 -128v1024h-416q-40 0 -68 28t-28 68v416h-768v-1536h1280z';
    const SIMBOLO_PDF = 'M894 465q33 -26 84 -56q59 7 117 7q147 0 177 -49q16 -22 2 -52q0 -1 -1 -2l-2 -2v-1q-6 -38 -71 -38q-48 0 -115 20t-130 53q-221 -24 -392 -83q-153 -262 -242 -262q-15 0 -28 7l-24 12q-1 1 -6 5q-10 10 -6 36q9 40 56 91.5t132 96.5q14 9 23 -6q2 -2 2 -4q52 85 107 197q68 136 104 262q-24 82 -30.5 159.5t6.5 127.5q11 40 42 40h21h1q23 0 35 -15q18 -21 9 -68q-2 -6 -4 -8q1 -3 1 -8v-30q-2 -123 -14 -192q55 -164 146 -238zM318 54q52 24 137 158q-51 -40 -87.5 -84t-49.5 -74zM716 974q-15 -42 -2 -132q1 7 7 44q0 3 7 43q1 4 4 8q-1 1 -1 2q-1 2 -1 3q-1 22 -13 36q0 -1 -1 -2v-2zM592 313q135 54 284 81q-2 1 -13 9.5t-16 13.5q-76 67 -127 176q-27 -86 -83 -197q-30 -56 -45 -83zM1238 329q-24 24 -140 24q76 -28 124 -28q14 0 18 1q0 1 -2 3z';
    const CAIXA_ICONE = 'viewBox="-96 -1536 1728 1792" aria-hidden="true" focusable="false"';
    const ICONE_PDF = `<svg ${CAIXA_ICONE}><path transform="scale(1,-1)" d="${CONTORNO_ARQUIVO}${SIMBOLO_PDF}"/></svg>`;
    const ICONE_MD = `<svg ${CAIXA_ICONE}>` +
        '<mask id="agc-mascara-md" maskUnits="userSpaceOnUse" x="-96" y="-1536" width="1728" height="1792">' +
        '<rect x="-96" y="-1536" width="1728" height="1792" fill="#fff"/>' +
        '<rect x="-170" y="-1180" width="1600" height="1040" rx="120" fill="#000"/></mask>' +
        `<g mask="url(#agc-mascara-md)"><path transform="scale(1,-1)" d="${CONTORNO_ARQUIVO}"/></g>` +
        '<rect class="agc-rotulo" x="-60" y="-1070" width="1380" height="820" rx="70"/>' +
        '<text class="agc-rotulo-texto" x="630" y="-660">MD</text></svg>';

    const DISTANCIA_BORDA_DIREITA = 12;
    const FOLGA_ICONE_NATIVO = 6;
    const ICONES_NATIVOS_TITULO = 'a, img, i, svg, button, input, [onclick]';
    const LARGURA_MAXIMA_ICONE_NATIVO = 80;

    function posicionarBarra(barra) {
        const titulo = document.querySelector(SEL.titulo);
        if (!titulo) {
            barra.classList.add('agc-flutuante');
            document.body.appendChild(barra);
            return;
        }
        barra.classList.add('agc-no-titulo');
        titulo.appendChild(barra);
        alinharBarraAoTitulo();
    }

    function origemDoBlocoContenedor(barra) {
        const referencia = barra.offsetParent;
        if (!referencia || (referencia === document.body && getComputedStyle(referencia).position === 'static')) {
            return { esquerda: -window.scrollX, topo: -window.scrollY };
        }
        const caixaReferencia = referencia.getBoundingClientRect();
        return {
            esquerda: caixaReferencia.left + referencia.clientLeft - referencia.scrollLeft,
            topo: caixaReferencia.top + referencia.clientTop - referencia.scrollTop
        };
    }

    function iconesNativosSobrepostos(titulo, barra, esquerdaBarra, caixaBarra) {
        const direitaBarra = esquerdaBarra + caixaBarra.width;
        return [...titulo.querySelectorAll(ICONES_NATIVOS_TITULO)]
            .filter(elemento => !barra.contains(elemento))
            .map(elemento => elemento.getBoundingClientRect())
            .filter(caixaIcone => caixaIcone.width > 0 && caixaIcone.height > 0 && caixaIcone.width <= LARGURA_MAXIMA_ICONE_NATIVO)
            .filter(caixaIcone =>
                caixaIcone.left < direitaBarra + FOLGA_ICONE_NATIVO &&
                caixaIcone.right > esquerdaBarra - FOLGA_ICONE_NATIVO &&
                caixaIcone.top < caixaBarra.bottom &&
                caixaIcone.bottom > caixaBarra.top);
    }

    function alinharBarraAoTitulo() {
        const barra = document.getElementById('agrocustom-bar');
        const titulo = document.querySelector(SEL.titulo);
        if (!barra || !titulo || !barra.classList.contains('agc-no-titulo') || !barra.offsetParent) return;
        const caixaTitulo = titulo.getBoundingClientRect();
        const bordaDireitaTitulo = titulo.offsetWidth - titulo.clientWidth - titulo.clientLeft;
        const origem = origemDoBlocoContenedor(barra);
        const caixaBarraAtual = barra.getBoundingClientRect();
        let esquerdaBarra = caixaTitulo.right - bordaDireitaTitulo - DISTANCIA_BORDA_DIREITA - caixaBarraAtual.width;
        const topoBarra = caixaTitulo.top + (caixaTitulo.height - caixaBarraAtual.height) / 2;
        const caixaVertical = { top: topoBarra, bottom: topoBarra + caixaBarraAtual.height, width: caixaBarraAtual.width };
        for (let tentativa = 0; tentativa < 5; tentativa++) {
            const sobrepostos = iconesNativosSobrepostos(titulo, barra, esquerdaBarra, caixaVertical);
            if (!sobrepostos.length) break;
            const esquerdaMaisProxima = Math.min(...sobrepostos.map(caixaIcone => caixaIcone.left));
            esquerdaBarra = esquerdaMaisProxima - FOLGA_ICONE_NATIVO - caixaBarraAtual.width;
        }
        barra.style.left = `${Math.round(esquerdaBarra - origem.esquerda)}px`;
        barra.style.top = `${Math.round(topoBarra - origem.topo)}px`;
    }

    let alinhamentoAgendado = false;

    function agendarAlinhamento() {
        if (alinhamentoAgendado) return;
        alinhamentoAgendado = true;
        requestAnimationFrame(() => {
            alinhamentoAgendado = false;
            alinharBarraAoTitulo();
        });
    }

    window.addEventListener('resize', agendarAlinhamento);
    window.addEventListener('load', agendarAlinhamento);

    // ---------------------------------------------------------------- UI
    function injetarBotoes() {
        if (document.getElementById('agrocustom-bar')) {
            agendarAlinhamento();
            return;
        }
        if (!document.querySelector(SEL.lista)) return;

        const bar = document.createElement('div');
        bar.id = 'agrocustom-bar';
        bar.innerHTML =
            '<span class="agc-msg"></span>' +
            `<button type="button" data-fmt="pdf" title="AgroCustom: exportar todo o histórico em PDF" aria-label="Exportar em PDF">${ICONE_PDF}</button>` +
            `<button type="button" data-fmt="md" title="AgroCustom: exportar todo o histórico em Markdown" aria-label="Exportar em Markdown">${ICONE_MD}</button>`;
        posicionarBarra(bar);

        bar.addEventListener('click', async (ev) => {
            const btn = ev.target.closest('button');
            if (!btn) return;
            const botoes = bar.querySelectorAll('button');
            botoes.forEach(b => (b.disabled = true));
            try {
                aviso(await exportar(btn.dataset.fmt), 5000);
            } catch (e) {
                console.error('[AgroCustom]', e);
                aviso('Erro: ' + (e.message || e), 6000);
            } finally {
                botoes.forEach(b => (b.disabled = false));
            }
        });
    }

    function aviso(txt, ms) {
        const el = document.querySelector('#agrocustom-bar .agc-msg');
        if (!el) return;
        el.textContent = txt;
        el.style.display = 'inline-block';
        alinharBarraAoTitulo();
        clearTimeout(el._t);
        if (ms) {
            el._t = setTimeout(() => {
                el.style.display = 'none';
                alinharBarraAoTitulo();
            }, ms);
        }
    }

    // A tela pode ser recarregada via ajax; observa até a lista aparecer.
    injetarBotoes();
    new MutationObserver(injetarBotoes).observe(document.documentElement, { childList: true, subtree: true });

    // ---------------------------------------------------------- Extração
    const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

    function lerTitulo() {
        const elementoTitulo = document.querySelector(SEL.titulo);
        const copiaTitulo = elementoTitulo ? elementoTitulo.cloneNode(true) : null;
        if (copiaTitulo) copiaTitulo.querySelectorAll('#agrocustom-bar').forEach(barra => barra.remove());
        const titulo = txt(copiaTitulo) || 'Chamado';
        const m = titulo.match(/Chamado:\s*(\d+)/i);
        return { titulo, numero: m ? m[1] : 'sem-numero' };
    }

    /** Separa cada lançamento em cabeçalho (span), autor/ação (1º b) e conteúdo (após o 1º hr). */
    function lerLancamentos() {
        return [...document.querySelectorAll(SEL.lancamento)].map((div) => {
            const nodes = [...div.childNodes];
            const span = div.querySelector(':scope > span');
            const autor = div.querySelector(':scope > b');
            const hr = div.querySelector(':scope > hr');
            let inicio = hr ? nodes.indexOf(hr) + 1 : (autor ? nodes.indexOf(autor) + 1 : 0);
            const conteudo = document.createElement('div');
            nodes.slice(inicio).forEach(n => conteudo.appendChild(n.cloneNode(true)));
            return {
                cabecalho: txt(span),
                autor: txt(autor),
                destaque: div.classList.contains('cor3'),
                conteudo
            };
        });
    }

    function lerChat() {
        const box = document.querySelector(SEL.chat);
        if (!box) return '';
        const linhas = box.innerText.split('\n').map(l => l.trimEnd());
        // remove o cabeçalho "Chat Referente ao Chamado"
        if (linhas.length && /chat referente/i.test(linhas[0])) linhas.shift();
        return linhas.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }

    function urlTelaAnexos() {
        const icone = document.querySelector(SEL.iconeAnexos);
        if (!icone) return null;
        let chamada = icone.getAttribute('href') || icone.getAttribute('onclick') || '';
        try {
            chamada = decodeURIComponent(chamada);
        } catch (erroDecodificacao) {
            chamada = chamada.replace(/%27/gi, "'");
        }
        const encontrado = chamada.match(/wch051c4\?[^'"\s,)]*/);
        return encontrado ? new URL(encontrado[0], location.href).href : null;
    }

    async function lerAnexos() {
        const enderecoTela = urlTelaAnexos();
        if (!enderecoTela) return [];
        const resposta = await fetch(enderecoTela, { credentials: 'include' });
        if (!resposta.ok) throw new Error(`lista de anexos indisponível (HTTP ${resposta.status})`);
        const bytes = await resposta.arrayBuffer();
        const pagina = new DOMParser().parseFromString(new TextDecoder('windows-1252').decode(bytes), 'text/html');
        const campoDiretorio = pagina.getElementById('vdir-download');
        const diretorio = (campoDiretorio && campoDiretorio.value) || '/sistema/imagens/uploadchamados/';
        const nomesVistos = new Set();
        const anexos = [];
        pagina.querySelectorAll(SEL.botaoBaixarAnexo).forEach((botao) => {
            const encontrado = (botao.getAttribute('onclick') || '').match(/BaixarAnexo\(\s*["']([^"']+)["']/);
            if (!encontrado || nomesVistos.has(encontrado[1])) return;
            nomesVistos.add(encontrado[1]);
            anexos.push({
                nome: encontrado[1].replace(/[\\/]+/g, '_'),
                url: new URL(diretorio + encodeURIComponent(encontrado[1]), location.origin).href
            });
        });
        return anexos;
    }

    const EXTENSOES_IMAGEM = new Set(['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp']);
    const LINGUAGEM_POR_EXTENSAO = {
        txt: 'text', log: 'text', csv: 'csv', xml: 'xml', json: 'json', sql: 'sql', md: 'markdown',
        ini: 'ini', properties: 'properties', yml: 'yaml', yaml: 'yaml', html: 'html', htm: 'html',
        js: 'javascript', css: 'css', tpl: 'html', p: 'text', i: 'text', cls: 'text', w: 'text', df: 'text', d: 'text'
    };

    function extensaoDe(nomeArquivo) {
        const partes = nomeArquivo.split('.');
        return partes.length > 1 ? partes.pop().toLowerCase() : '';
    }

    function decodificarTexto(bytes) {
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch (erroUtf8) {
            return new TextDecoder('windows-1252').decode(bytes);
        }
    }

    function bytesParaDataUrl(bytes, tipoMime) {
        return new Promise((resolve, reject) => {
            const leitor = new FileReader();
            leitor.onload = () => resolve(leitor.result);
            leitor.onerror = () => reject(leitor.error);
            leitor.readAsDataURL(new Blob([bytes], { type: tipoMime }));
        });
    }

    let carregamentoPdfJs = null;

    function carregarPdfJs() {
        if (!carregamentoPdfJs) {
            carregamentoPdfJs = (async () => {
                const enderecoWorker = chrome.runtime.getURL('lib/pdf.worker.min.mjs');
                globalThis.pdfjsWorker = await import(enderecoWorker);
                const bibliotecaPdf = await import(chrome.runtime.getURL('lib/pdf.min.mjs'));
                bibliotecaPdf.GlobalWorkerOptions.workerSrc = enderecoWorker;
                return bibliotecaPdf;
            })().catch((erroCarga) => {
                carregamentoPdfJs = null;
                throw erroCarga;
            });
        }
        return carregamentoPdfJs;
    }

    async function extrairPaginasPdf(bytes) {
        const bibliotecaPdf = await carregarPdfJs();
        const documentoPdf = await bibliotecaPdf.getDocument({
            data: new Uint8Array(bytes),
            isEvalSupported: false,
            disableFontFace: true
        }).promise;
        try {
            const paginas = [];
            for (let numeroPagina = 1; numeroPagina <= documentoPdf.numPages; numeroPagina++) {
                const pagina = await documentoPdf.getPage(numeroPagina);
                const conteudoPagina = await pagina.getTextContent();
                const textoPagina = conteudoPagina.items
                    .map(trecho => (trecho.str || '') + (trecho.hasEOL ? '\n' : ''))
                    .join('')
                    .replace(/[ \t]+\n/g, '\n')
                    .replace(/\n{3,}/g, '\n\n')
                    .trim();
                paginas.push(textoPagina);
            }
            return paginas;
        } finally {
            await documentoPdf.destroy();
        }
    }

    const EXTENSOES_OFFICE = new Set(['doc', 'docx', 'docm', 'xls', 'xlsx', 'xlsm']);
    const LIMITE_LINHAS_PLANILHA = 1000;
    const LIMITE_COLUNAS_PLANILHA = 40;

    function comecaCom(bytes, assinatura) {
        const visao = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, assinatura.length));
        return visao.length === assinatura.length && assinatura.every((valorByte, posicao) => visao[posicao] === valorByte);
    }

    function lerEntradasZip(bytes) {
        const visao = new DataView(bytes);
        const limiteBusca = Math.max(0, bytes.byteLength - 65557);
        let posicaoFim = -1;
        for (let posicao = bytes.byteLength - 22; posicao >= limiteBusca; posicao--) {
            if (visao.getUint32(posicao, true) === 0x06054b50) {
                posicaoFim = posicao;
                break;
            }
        }
        if (posicaoFim < 0) throw new Error('arquivo compactado inválido');
        const totalEntradas = visao.getUint16(posicaoFim + 10, true);
        let posicaoCentral = visao.getUint32(posicaoFim + 16, true);
        const decodificadorNome = new TextDecoder('utf-8');
        const entradas = new Map();
        for (let contadorEntrada = 0; contadorEntrada < totalEntradas; contadorEntrada++) {
            if (visao.getUint32(posicaoCentral, true) !== 0x02014b50) throw new Error('índice do arquivo compactado inválido');
            const tamanhoNome = visao.getUint16(posicaoCentral + 28, true);
            const tamanhoExtra = visao.getUint16(posicaoCentral + 30, true);
            const tamanhoComentario = visao.getUint16(posicaoCentral + 32, true);
            const nomeEntrada = decodificadorNome.decode(new Uint8Array(bytes, posicaoCentral + 46, tamanhoNome));
            entradas.set(nomeEntrada.replace(/^\/+/, ''), {
                metodo: visao.getUint16(posicaoCentral + 10, true),
                tamanhoCompactado: visao.getUint32(posicaoCentral + 20, true),
                posicaoLocal: visao.getUint32(posicaoCentral + 42, true)
            });
            posicaoCentral += 46 + tamanhoNome + tamanhoExtra + tamanhoComentario;
        }
        return entradas;
    }

    async function lerTextoZip(bytes, entradas, nomeEntrada) {
        const entrada = entradas.get(nomeEntrada);
        if (!entrada) return null;
        const visao = new DataView(bytes);
        const inicioDados = entrada.posicaoLocal + 30
            + visao.getUint16(entrada.posicaoLocal + 26, true)
            + visao.getUint16(entrada.posicaoLocal + 28, true);
        const dados = new Uint8Array(bytes, inicioDados, entrada.tamanhoCompactado);
        if (entrada.metodo === 0) return new TextDecoder('utf-8').decode(dados);
        if (entrada.metodo !== 8) throw new Error(`compressão ${entrada.metodo} não suportada em ${nomeEntrada}`);
        const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new TextDecoder('utf-8').decode(await new Response(fluxo).arrayBuffer());
    }

    async function lerXmlZip(bytes, entradas, nomeEntrada) {
        const texto = await lerTextoZip(bytes, entradas, nomeEntrada);
        if (texto === null) return null;
        const documentoXml = new DOMParser().parseFromString(texto, 'application/xml');
        if (documentoXml.getElementsByTagName('parsererror').length) throw new Error(`XML inválido em ${nomeEntrada}`);
        return documentoXml;
    }

    function filhosPorNome(elemento, nomeLocal) {
        return [...elemento.children].filter(filho => filho.localName === nomeLocal);
    }

    function descendentesPorNome(elemento, nomeLocal) {
        return [...elemento.getElementsByTagNameNS('*', nomeLocal)];
    }

    function tabelaMarkdown(linhas) {
        const totalColunas = linhas.reduce((maior, linha) => Math.max(maior, linha.length), 0);
        if (!linhas.length || !totalColunas) return '';
        const celulaMarkdown = valor => String(valor === undefined || valor === null ? '' : valor)
            .replace(/\r\n?|\n/g, '<br>')
            .replace(/\t/g, ' ')
            .replace(/\|/g, '\\|')
            .trim() || ' ';
        const linhaMarkdown = linha => '| ' + Array.from({ length: totalColunas }, (valorIgnorado, indiceColuna) => celulaMarkdown(linha[indiceColuna])).join(' | ') + ' |';
        const separador = '| ' + Array(totalColunas).fill('---').join(' | ') + ' |';
        return [linhaMarkdown(linhas[0]), separador, ...linhas.slice(1).map(linhaMarkdown)].join('\n');
    }

    function textoParagrafoWord(paragrafo) {
        let texto = '';
        const percorrer = (elemento) => {
            for (const filho of elemento.children) {
                const nomeLocal = filho.localName;
                if (nomeLocal === 't') texto += filho.textContent;
                else if (nomeLocal === 'tab') texto += '\t';
                else if (nomeLocal === 'br' || nomeLocal === 'cr') texto += '\n';
                else if (nomeLocal === 'noBreakHyphen') texto += '-';
                else if (!['pPr', 'rPr', 'instrText', 'delText', 'Fallback'].includes(nomeLocal)) percorrer(filho);
            }
        };
        percorrer(paragrafo);
        return texto;
    }

    function blocoParagrafoWord(paragrafo) {
        const texto = textoParagrafoWord(paragrafo)
            .split('\n')
            .map(linha => linha.replace(/\t/g, ' ').trim())
            .join('  \n')
            .trim();
        if (!texto) return '';
        const propriedades = filhosPorNome(paragrafo, 'pPr')[0];
        const estilo = propriedades && filhosPorNome(propriedades, 'pStyle')[0];
        const nomeEstilo = estilo ? (estilo.getAttributeNS(estilo.namespaceURI, 'val') || estilo.getAttribute('w:val') || '') : '';
        if (/^(heading|title|t[ií]?tulo)/i.test(nomeEstilo)) return `**${texto}**`;
        if (propriedades && filhosPorNome(propriedades, 'numPr').length) return `- ${texto}`;
        return texto;
    }

    function tabelaWord(tabela) {
        const linhas = filhosPorNome(tabela, 'tr').map((linhaTabela) => {
            const celulas = [];
            filhosPorNome(linhaTabela, 'tc').forEach((celula) => {
                celulas.push(descendentesPorNome(celula, 'p').map(textoParagrafoWord).map(texto => texto.trim()).filter(Boolean).join('\n'));
                const propriedadesCelula = filhosPorNome(celula, 'tcPr')[0];
                const mesclagem = propriedadesCelula && filhosPorNome(propriedadesCelula, 'gridSpan')[0];
                const colunasMescladas = mesclagem ? Number(mesclagem.getAttributeNS(mesclagem.namespaceURI, 'val') || mesclagem.getAttribute('w:val')) || 1 : 1;
                for (let colunaExtra = 1; colunaExtra < colunasMescladas; colunaExtra++) celulas.push('');
            });
            return celulas;
        });
        return { linhas };
    }

    function blocosWord(conteiner) {
        const blocos = [];
        for (const filho of conteiner.children) {
            if (filho.localName === 'p') blocos.push(blocoParagrafoWord(filho));
            else if (filho.localName === 'tbl') blocos.push(tabelaWord(filho));
            else if (['sdt', 'sdtContent', 'customXml', 'smartTag'].includes(filho.localName)) blocos.push(...blocosWord(filho));
        }
        return blocos.filter(Boolean);
    }

    async function converterDocumentoWord(bytes, entradas) {
        const documentoXml = await lerXmlZip(bytes, entradas, 'word/document.xml');
        const corpo = descendentesPorNome(documentoXml, 'body')[0];
        if (!corpo) return '';
        const larguraTabela = tabela => tabela.linhas.reduce((maior, linha) => Math.max(maior, linha.length), 0);
        const blocosUnidos = [];
        for (const bloco of blocosWord(corpo)) {
            const anterior = blocosUnidos[blocosUnidos.length - 1];
            if (typeof bloco !== 'string' && anterior && typeof anterior !== 'string' && larguraTabela(anterior) === larguraTabela(bloco)) {
                anterior.linhas.push(...bloco.linhas);
            } else {
                blocosUnidos.push(typeof bloco === 'string' ? bloco : { linhas: [...bloco.linhas] });
            }
        }
        return blocosUnidos.map(bloco => (typeof bloco === 'string' ? bloco : tabelaMarkdown(bloco.linhas))).filter(Boolean).join('\n\n');
    }

    function textoRicoExcel(elemento) {
        return descendentesPorNome(elemento, 't')
            .filter(trecho => !trecho.parentElement || trecho.parentElement.localName !== 'rPh')
            .map(trecho => trecho.textContent)
            .join('');
    }

    function tipoFormatoData(idFormato, codigoFormato) {
        if (idFormato >= 14 && idFormato <= 17) return 'data';
        if (idFormato === 22) return 'datahora';
        if ((idFormato >= 18 && idFormato <= 21) || (idFormato >= 45 && idFormato <= 47)) return 'hora';
        if (!codigoFormato) return null;
        const codigoLimpo = codigoFormato.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
        const temData = /[dy]/i.test(codigoLimpo);
        const temHora = /[hs]/i.test(codigoLimpo);
        if (temData && temHora) return 'datahora';
        if (temData) return 'data';
        if (temHora) return 'hora';
        return null;
    }

    function formatarDataExcel(serial, tipoData, sistema1904) {
        const milissegundos = Math.round(((sistema1904 ? serial + 1462 : serial) - 25569) * 86400000);
        const data = new Date(milissegundos);
        if (Number.isNaN(data.getTime())) return String(serial);
        const doisDigitos = numero => String(numero).padStart(2, '0');
        const textoData = `${doisDigitos(data.getUTCDate())}/${doisDigitos(data.getUTCMonth() + 1)}/${data.getUTCFullYear()}`;
        const segundos = data.getUTCSeconds();
        const textoHora = `${doisDigitos(data.getUTCHours())}:${doisDigitos(data.getUTCMinutes())}${segundos ? ':' + doisDigitos(segundos) : ''}`;
        if (tipoData === 'data') return textoData;
        if (tipoData === 'hora') return textoHora;
        return `${textoData} ${textoHora}`;
    }

    function formatarNumeroExcel(valor) {
        const numero = Number(valor);
        if (!Number.isFinite(numero)) return valor;
        return String(Number(numero.toPrecision(15))).replace('.', ',');
    }

    function indiceColunaExcel(referencia) {
        const letras = (referencia.match(/^[A-Z]+/i) || [''])[0].toUpperCase();
        let indice = 0;
        for (const letra of letras) indice = indice * 26 + (letra.charCodeAt(0) - 64);
        return indice - 1;
    }

    function letraColunaExcel(indice) {
        let letras = '';
        for (let resto = indice + 1; resto > 0; resto = Math.floor((resto - 1) / 26)) {
            letras = String.fromCharCode(65 + ((resto - 1) % 26)) + letras;
        }
        return letras;
    }

    async function converterPlanilhaExcel(bytes, entradas) {
        const pastaTrabalho = await lerXmlZip(bytes, entradas, 'xl/workbook.xml');
        const relacoes = await lerXmlZip(bytes, entradas, 'xl/_rels/workbook.xml.rels');
        const destinoPorId = new Map();
        if (relacoes) {
            descendentesPorNome(relacoes, 'Relationship').forEach(relacao => destinoPorId.set(relacao.getAttribute('Id'), relacao.getAttribute('Target') || ''));
        }
        const textosCompartilhados = [];
        const xmlTextos = await lerXmlZip(bytes, entradas, 'xl/sharedStrings.xml');
        if (xmlTextos) descendentesPorNome(xmlTextos, 'si').forEach(item => textosCompartilhados.push(textoRicoExcel(item)));
        const tipoDataPorEstilo = new Map();
        const estilos = await lerXmlZip(bytes, entradas, 'xl/styles.xml');
        if (estilos) {
            const formatosPersonalizados = new Map();
            descendentesPorNome(estilos, 'numFmt').forEach(formato => formatosPersonalizados.set(Number(formato.getAttribute('numFmtId')), formato.getAttribute('formatCode') || ''));
            const listaEstilosCelula = descendentesPorNome(estilos, 'cellXfs')[0];
            if (listaEstilosCelula) {
                filhosPorNome(listaEstilosCelula, 'xf').forEach((estiloCelula, indiceEstilo) => {
                    const idFormato = Number(estiloCelula.getAttribute('numFmtId') || 0);
                    const tipoData = tipoFormatoData(idFormato, formatosPersonalizados.get(idFormato));
                    if (tipoData) tipoDataPorEstilo.set(indiceEstilo, tipoData);
                });
            }
        }
        const propriedadesPasta = descendentesPorNome(pastaTrabalho, 'workbookPr')[0];
        const sistema1904 = !!propriedadesPasta && ['1', 'true'].includes(propriedadesPasta.getAttribute('date1904'));

        const secoes = [];
        for (const aba of descendentesPorNome(pastaTrabalho, 'sheet')) {
            const nomeAba = aba.getAttribute('name') || 'sem nome';
            const idRelacao = [...aba.attributes].find(atributo => atributo.localName === 'id' && atributo.prefix);
            const destino = idRelacao ? destinoPorId.get(idRelacao.value) || '' : '';
            const caminhoAba = destino.startsWith('/') ? destino.slice(1) : 'xl/' + destino.replace(/^\.\//, '');
            const titulo = `#### Planilha: ${nomeAba}${aba.getAttribute('state') && aba.getAttribute('state') !== 'visible' ? ' (oculta)' : ''}`;
            const xmlAba = destino ? await lerXmlZip(bytes, entradas, caminhoAba) : null;
            if (!xmlAba) {
                secoes.push(`${titulo}\n\n*Aba sem dados de células (gráfico ou não encontrada).*`);
                continue;
            }
            const linhasLidas = [];
            let menorColuna = Infinity;
            let maiorColuna = -1;
            let numeroLinhaAnterior = 0;
            for (const linhaXml of descendentesPorNome(xmlAba, 'row')) {
                const numeroLinha = Number(linhaXml.getAttribute('r')) || numeroLinhaAnterior + 1;
                numeroLinhaAnterior = numeroLinha;
                const valores = new Map();
                let colunaAnterior = -1;
                for (const celula of filhosPorNome(linhaXml, 'c')) {
                    const referencia = celula.getAttribute('r');
                    const indiceColuna = referencia ? indiceColunaExcel(referencia) : colunaAnterior + 1;
                    colunaAnterior = indiceColuna;
                    const tipoCelula = celula.getAttribute('t') || 'n';
                    const elementoValor = filhosPorNome(celula, 'v')[0];
                    const valorBruto = elementoValor ? elementoValor.textContent : '';
                    let valor;
                    if (tipoCelula === 'inlineStr') {
                        const textoEmbutido = filhosPorNome(celula, 'is')[0];
                        valor = textoEmbutido ? textoRicoExcel(textoEmbutido) : '';
                    } else if (tipoCelula === 's') {
                        valor = textosCompartilhados[Number(valorBruto)] ?? '';
                    } else if (tipoCelula === 'b') {
                        valor = valorBruto === '1' ? 'VERDADEIRO' : (valorBruto === '0' ? 'FALSO' : '');
                    } else if (tipoCelula === 'str' || tipoCelula === 'e' || tipoCelula === 'd') {
                        valor = valorBruto;
                    } else if (valorBruto === '') {
                        valor = '';
                    } else {
                        const tipoData = tipoDataPorEstilo.get(Number(celula.getAttribute('s') || 0));
                        valor = tipoData ? formatarDataExcel(Number(valorBruto), tipoData, sistema1904) : formatarNumeroExcel(valorBruto);
                    }
                    if (String(valor).trim() === '') continue;
                    valores.set(indiceColuna, valor);
                    menorColuna = Math.min(menorColuna, indiceColuna);
                    maiorColuna = Math.max(maiorColuna, indiceColuna);
                }
                if (valores.size) linhasLidas.push({ numeroLinha, valores });
            }
            if (!linhasLidas.length) {
                secoes.push(`${titulo}\n\n*Aba vazia.*`);
                continue;
            }
            const ultimaColuna = Math.min(maiorColuna, menorColuna + LIMITE_COLUNAS_PLANILHA - 1);
            const indicesColunas = [];
            for (let indiceColuna = menorColuna; indiceColuna <= ultimaColuna; indiceColuna++) indicesColunas.push(indiceColuna);
            const linhasExibidas = linhasLidas.slice(0, LIMITE_LINHAS_PLANILHA);
            const tabela = tabelaMarkdown([
                ['#', ...indicesColunas.map(letraColunaExcel)],
                ...linhasExibidas.map(linhaLida => [String(linhaLida.numeroLinha), ...indicesColunas.map(indiceColuna => linhaLida.valores.get(indiceColuna) ?? '')])
            ]);
            const avisos = [];
            if (linhasLidas.length > linhasExibidas.length) avisos.push(`${linhasLidas.length - linhasExibidas.length} linha(s) com dados omitida(s) além do limite de ${LIMITE_LINHAS_PLANILHA}.`);
            if (maiorColuna > ultimaColuna) avisos.push(`Colunas ${letraColunaExcel(ultimaColuna + 1)} a ${letraColunaExcel(maiorColuna)} omitidas além do limite de ${LIMITE_COLUNAS_PLANILHA}.`);
            secoes.push([titulo, tabela, ...avisos.map(aviso => `*${aviso}*`)].join('\n\n'));
        }
        return secoes.join('\n\n');
    }

    async function converterAnexoOffice(anexo, extensao, bytes) {
        if (comecaCom(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
            return { nome: anexo.nome, ok: true, tipo: 'outro', extensao, motivo: `Arquivo .${extensao} no formato binário antigo do Office (97-2003): conteúdo não incluído no MD.` };
        }
        if (!comecaCom(bytes, [0x50, 0x4b, 0x03, 0x04])) {
            return { nome: anexo.nome, ok: true, tipo: 'outro', extensao, motivo: `Arquivo .${extensao} em formato não reconhecido: conteúdo não incluído no MD.` };
        }
        const entradas = lerEntradasZip(bytes);
        let markdown;
        if (entradas.has('word/document.xml')) markdown = await converterDocumentoWord(bytes, entradas);
        else if (entradas.has('xl/workbook.xml')) markdown = await converterPlanilhaExcel(bytes, entradas);
        else return { nome: anexo.nome, ok: true, tipo: 'outro', extensao, motivo: `Arquivo .${extensao} compactado sem documento Word nem planilha Excel: conteúdo não incluído no MD.` };
        return { nome: anexo.nome, ok: true, tipo: 'office', markdown };
    }

    async function lerConteudoAnexo(anexo) {
        const extensao = extensaoDe(anexo.nome);
        const ehPdf = extensao === 'pdf';
        const ehImagem = EXTENSOES_IMAGEM.has(extensao);
        const ehTexto = Object.prototype.hasOwnProperty.call(LINGUAGEM_POR_EXTENSAO, extensao);
        const ehOffice = EXTENSOES_OFFICE.has(extensao);
        if (!ehPdf && !ehImagem && !ehTexto && !ehOffice) return { nome: anexo.nome, ok: true, tipo: 'outro', extensao };
        try {
            const resposta = await fetch(anexo.url, { credentials: 'include' });
            if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
            const bytes = await resposta.arrayBuffer();
            if (!bytes.byteLength) throw new Error('arquivo vazio');
            if (ehPdf) return { nome: anexo.nome, ok: true, tipo: 'pdf', paginas: await extrairPaginasPdf(bytes) };
            if (ehOffice) return await converterAnexoOffice(anexo, extensao, bytes);
            if (ehImagem) {
                const tipoMime = `image/${extensao === 'jpg' ? 'jpeg' : extensao}`;
                return { nome: anexo.nome, ok: true, tipo: 'imagem', dataUrl: await bytesParaDataUrl(bytes, tipoMime) };
            }
            return { nome: anexo.nome, ok: true, tipo: 'texto', linguagem: LINGUAGEM_POR_EXTENSAO[extensao], texto: decodificarTexto(bytes) };
        } catch (erroLeitura) {
            return { nome: anexo.nome, ok: false, erro: erroLeitura.message || String(erroLeitura) };
        }
    }

    function blocoCodigo(texto, linguagem) {
        const sequencias = texto.match(/`+/g) || [];
        const maiorSequencia = sequencias.reduce((maior, sequencia) => Math.max(maior, sequencia.length), 2);
        const cerca = '`'.repeat(maiorSequencia + 1);
        return `${cerca}${linguagem}\n${texto.replace(/\r\n?/g, '\n').trimEnd()}\n${cerca}`;
    }

    function montarSecaoAnexos(resultadosAnexos, pastaImagens) {
        let secao = '## Anexos\n\n';
        resultadosAnexos.forEach((anexo, posicao) => {
            secao += `### Anexo ${posicao + 1}. ${anexo.nome}\n\n`;
            if (!anexo.ok) {
                secao += `*Não foi possível ler o anexo: ${anexo.erro}*\n\n`;
            } else if (anexo.tipo === 'outro') {
                secao += `*${anexo.motivo || `Arquivo .${anexo.extensao || 'sem extensão'}: conteúdo não incluído no MD.`}*\n\n`;
            } else if (anexo.tipo === 'office') {
                secao += (anexo.markdown || '*Documento sem texto.*') + '\n\n';
            } else if (anexo.tipo === 'imagem') {
                secao += `![${anexo.nome}](<${pastaImagens.registrar(anexo.nome, anexo.dataUrl)}>)\n\n`;
            } else if (anexo.tipo === 'texto') {
                secao += blocoCodigo(anexo.texto, anexo.linguagem) + '\n\n';
            } else if (!anexo.paginas.some(Boolean)) {
                secao += '*PDF sem texto extraível (provavelmente digitalizado).*\n\n';
            } else {
                anexo.paginas.forEach((textoPagina, indicePagina) => {
                    secao += `#### Página ${indicePagina + 1} de ${anexo.paginas.length}\n\n`;
                    secao += (textoPagina ? blocoCodigo(textoPagina, 'text') : '*Página sem texto.*') + '\n\n';
                });
            }
        });
        return secao;
    }

    // ------------------------------------------------------------ Imagens
    const cacheImg = new Map();

    async function paraDataURL(src) {
        if (!src || src.startsWith('data:')) return src;
        if (cacheImg.has(src)) return cacheImg.get(src);
        const p = (async () => {
            try {
                const r = await fetch(src, { credentials: 'include' });
                if (!r.ok) throw new Error(r.status);
                const blob = await r.blob();
                return await new Promise((ok, err) => {
                    const fr = new FileReader();
                    fr.onload = () => ok(fr.result);
                    fr.onerror = err;
                    fr.readAsDataURL(blob);
                });
            } catch (e) {
                console.warn('[AgroCustom] imagem não embutida:', src, e);
                return src; // mantém o link original
            }
        })();
        cacheImg.set(src, p);
        return p;
    }

    /** Remove o que não deve ir para o arquivo e embute as imagens. */
    async function prepararConteudo(div) {
        div.querySelectorAll('script, style, iframe, object, embed, input, button, #agrocustom-bar').forEach(e => e.remove());
        div.querySelectorAll('*').forEach(e => {
            [...e.attributes].forEach(a => { if (/^on/i.test(a.name)) e.removeAttribute(a.name); });
        });
        await Promise.all([...div.querySelectorAll('img')].map(async (img) => {
            img.setAttribute('src', await paraDataURL(img.src));
            img.removeAttribute('srcset');
        }));
        div.querySelectorAll('a[href]').forEach(a => {
            if (/^javascript:/i.test(a.getAttribute('href'))) a.removeAttribute('href');
            else a.setAttribute('href', a.href); // absoluto
        });
        // remove <br> e espaços sobrando no início/fim do lançamento
        const sobra = (n) => n && (n.nodeName === 'BR' || (n.nodeType === Node.TEXT_NODE && !n.nodeValue.trim()));
        while (sobra(div.lastChild)) div.lastChild.remove();
        while (sobra(div.firstChild)) div.firstChild.remove();
        return div;
    }

    // ----------------------------------------------------------- Markdown
    function htmlParaMd(raiz) {
        const out = [];
        const bloco = new Set(['P', 'DIV', 'TABLE', 'UL', 'OL', 'PRE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'CENTER']);

        function walk(n, ctx) {
            if (n.nodeType === Node.TEXT_NODE) {
                let t = n.nodeValue.replace(/[ \t\r\n]+/g, ' ');
                if (!ctx.pre) t = t.replace(/([*_`\\])/g, '\\$1');
                out.push(ctx.pre ? n.nodeValue : t);
                return;
            }
            if (n.nodeType !== Node.ELEMENT_NODE) return;
            const tag = n.tagName;
            const filhos = () => n.childNodes.forEach(c => walk(c, ctx));
            const inline = (marca) => {
                const ini = out.length; filhos();
                const s = out.splice(ini).join('');
                if (s.trim()) out.push(marca + s.trim() + marca + ' ');
            };

            switch (tag) {
                case 'BR': out.push('  \n'); return;
                case 'HR': out.push('\n\n---\n\n'); return;
                case 'B': case 'STRONG': inline('**'); return;
                case 'I': case 'EM': inline('*'); return;
                case 'IMG': out.push(`\n\n![${n.getAttribute('alt') || 'imagem'}](${n.getAttribute('src')})\n\n`); return;
                case 'A': {
                    const ini = out.length; filhos();
                    const s = out.splice(ini).join('').trim();
                    const href = n.getAttribute('href');
                    out.push(href ? `[${s || href}](${href})` : s);
                    return;
                }
                case 'LI': out.push('\n- '); filhos(); return;
                case 'TR': out.push('\n| '); filhos(); return;
                case 'TD': case 'TH': filhos(); out.push(' | '); return;
                case 'PRE': out.push('\n\n```\n'); ctx.pre = true; filhos(); ctx.pre = false; out.push('\n```\n\n'); return;
                default:
                    if (/^H[1-6]$/.test(tag)) { out.push('\n\n**'); filhos(); out.push('**\n\n'); return; }
                    if (bloco.has(tag)) { out.push('\n\n'); filhos(); out.push('\n\n'); return; }
                    filhos();
            }
        }
        walk(raiz, { pre: false });
        return out.join('')
            .replace(/[ \t]+\n/g, (m) => (m.endsWith('  \n') ? '  \n' : '\n'))
            .replace(/^[ \t]+$/gm, '')
            .replace(/ {2,}(?=\S)/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    }

    const EXTENSAO_POR_TIPO_IMAGEM = {
        'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif',
        'image/webp': 'webp', 'image/bmp': 'bmp', 'image/svg+xml': 'svg'
    };
    const EXTENSAO_POR_INICIO_BASE64 = [['iVBORw0', 'png'], ['/9j/', 'jpg'], ['R0lGOD', 'gif'], ['UklGR', 'webp'], ['Qk', 'bmp']];

    function nomeArquivoSeguro(nome) {
        return String(nome).replace(/[\\/:*?"<>|]+/g, '_').replace(/^\.+/, '_').trim() || 'arquivo';
    }

    function extensaoDataUrl(dataUrl) {
        const tipoMime = ((dataUrl.match(/^data:([^;,]+)/i) || [])[1] || '').toLowerCase();
        if (EXTENSAO_POR_TIPO_IMAGEM[tipoMime]) return EXTENSAO_POR_TIPO_IMAGEM[tipoMime];
        const conteudoBase64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
        const encontrado = EXTENSAO_POR_INICIO_BASE64.find(([inicio]) => conteudoBase64.startsWith(inicio));
        return encontrado ? encontrado[1] : 'png';
    }

    async function resumoConteudo(texto) {
        const resumo = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
        return [...new Uint8Array(resumo).slice(0, 6)].map(valorByte => valorByte.toString(16).padStart(2, '0')).join('');
    }

    function criarPastaImagens(numeroChamado) {
        const pasta = `Chamado_${nomeArquivoSeguro(numeroChamado)}`;
        const arquivos = new Map();
        return {
            pasta,
            arquivos,
            registrar(nomeArquivo, dataUrl) {
                const caminhoRelativo = `${pasta}/${nomeArquivoSeguro(nomeArquivo)}`;
                arquivos.set(caminhoRelativo, dataUrl);
                return caminhoRelativo;
            }
        };
    }

    async function separarImagensLancamentos(lancs, pastaImagens) {
        for (const lancamento of lancs) {
            for (const imagem of lancamento.conteudo.querySelectorAll('img')) {
                const origem = imagem.getAttribute('src') || '';
                if (!/^data:/i.test(origem)) continue;
                const nomeImagem = `img_${await resumoConteudo(origem)}.${extensaoDataUrl(origem)}`;
                imagem.setAttribute('src', pastaImagens.registrar(nomeImagem, origem));
            }
        }
    }

    function montarMd(cab, lancs, chat, resultadosAnexos, pastaImagens) {
        const agora = new Date().toLocaleString('pt-BR');
        let md = `# ${cab.titulo}\n\n`;
        md += `> Histórico completo exportado pelo AgroCustom em ${agora} · ${lancs.length} lançamento(s)`;
        if (resultadosAnexos.length) md += ` · ${resultadosAnexos.length} anexo(s)`;
        md += '\n\n---\n\n';
        lancs.forEach((l, i) => {
            md += `### ${i + 1}. ${l.cabecalho}\n\n`;
            if (l.autor) md += `**${l.autor}**\n\n`;
            const corpo = htmlParaMd(l.conteudo);
            if (corpo) md += corpo + '\n\n';
            md += '---\n\n';
        });
        if (resultadosAnexos.length) {
            md += montarSecaoAnexos(resultadosAnexos, pastaImagens) + '---\n\n';
        }
        if (chat) {
            md += '## Chat referente ao chamado\n\n';
            md += chat.split('\n').map(l => '> ' + l).join('\n') + '\n';
        }
        return md;
    }

    // ---------------------------------------------------------------- PDF
    const esc = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    function montarHtml(cab, lancs, chat) {
        const agora = new Date().toLocaleString('pt-BR');
        let h = `<header class="capa"><h1>${esc(cab.titulo)}</h1>` +
            `<p>Histórico completo · ${lancs.length} lançamento(s) · exportado em ${esc(agora)}</p></header>`;
        lancs.forEach((l, i) => {
            h += `<section class="lanc${l.destaque ? ' destaque' : ''}">` +
                `<div class="cab"><span class="n">${i + 1}</span>${esc(l.cabecalho)}</div>` +
                (l.autor ? `<div class="autor">${esc(l.autor)}</div>` : '') +
                `<div class="corpo">${l.conteudo.innerHTML}</div></section>`;
        });
        if (chat) h += `<section class="chat"><h2>Chat referente ao chamado</h2><pre>${esc(chat)}</pre></section>`;
        return h;
    }

    // -------------------------------------------------------- Orquestração
    async function exportar(fmt) {
        aviso('Lendo histórico...');
        const cab = lerTitulo();
        const lancs = lerLancamentos();
        if (!lancs.length) throw new Error('nenhum lançamento encontrado');
        aviso(fmt === 'pdf' ? 'Embutindo imagens...' : 'Lendo imagens...');
        await Promise.all(lancs.map(l => prepararConteudo(l.conteudo)));
        const chat = lerChat();
        const base = `Chamado_${cab.numero}_Historico`;

        const resultadosAnexos = [];
        const pastaImagens = criarPastaImagens(cab.numero);
        if (fmt === 'md') {
            await separarImagensLancamentos(lancs, pastaImagens);
            aviso('Lendo anexos...');
            const anexos = await lerAnexos();
            for (let posicao = 0; posicao < anexos.length; posicao++) {
                aviso(`Lendo anexo ${posicao + 1} de ${anexos.length}...`);
                resultadosAnexos.push(await lerConteudoAnexo(anexos[posicao]));
            }
        }

        aviso(fmt === 'pdf' ? 'Gerando PDF...' : 'Gerando MD...');
        const msg = fmt === 'pdf'
            ? { tipo: 'pdf', arquivo: base + '.pdf', titulo: cab.titulo, html: montarHtml(cab, lancs, chat) }
            : { tipo: 'md', arquivo: base + '.md', conteudo: montarMd(cab, lancs, chat, resultadosAnexos, pastaImagens) };
        if (fmt === 'md') msg.imagens = [...pastaImagens.arquivos].map(([arquivo, dataUrl]) => ({ arquivo, dataUrl }));

        const r = await chrome.runtime.sendMessage(msg);
        if (!r || !r.ok) throw new Error((r && r.erro) || 'falha na exportação');

        if (fmt === 'pdf') return 'Exportado para Downloads';
        const partes = ['Exportado para Downloads'];
        const falhasAnexos = resultadosAnexos.filter(anexo => !anexo.ok).length;
        if (resultadosAnexos.length) {
            partes.push(falhasAnexos
                ? `${falhasAnexos} de ${resultadosAnexos.length} anexo(s) não lido(s)`
                : `${resultadosAnexos.length} anexo(s) no MD`);
        }
        const totalImagens = pastaImagens.arquivos.size;
        if (totalImagens) {
            partes.push(r.falhasImagens
                ? `${r.falhasImagens} de ${totalImagens} imagem(ns) não salva(s) em ${pastaImagens.pasta}`
                : `${totalImagens} imagem(ns) em ${pastaImagens.pasta}`);
        }
        return partes.join(' · ');
    }
})();

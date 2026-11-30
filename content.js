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

    function posicionarBarra(barra) {
        const titulo = document.querySelector(SEL.titulo);
        if (!titulo) {
            barra.classList.add('agc-flutuante');
            document.body.appendChild(barra);
            return;
        }
        if (getComputedStyle(titulo).position === 'static') titulo.style.position = 'relative';
        barra.classList.add('agc-no-titulo');
        titulo.appendChild(barra);
    }

    // ---------------------------------------------------------------- UI
    function injetarBotoes() {
        if (document.getElementById('agrocustom-bar')) return;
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
        clearTimeout(el._t);
        if (ms) el._t = setTimeout(() => (el.style.display = 'none'), ms);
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

    async function lerConteudoAnexo(anexo) {
        const extensao = extensaoDe(anexo.nome);
        const ehPdf = extensao === 'pdf';
        const ehImagem = EXTENSOES_IMAGEM.has(extensao);
        const ehTexto = Object.prototype.hasOwnProperty.call(LINGUAGEM_POR_EXTENSAO, extensao);
        if (!ehPdf && !ehImagem && !ehTexto) return { nome: anexo.nome, ok: true, tipo: 'outro', extensao };
        try {
            const resposta = await fetch(anexo.url, { credentials: 'include' });
            if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
            const bytes = await resposta.arrayBuffer();
            if (!bytes.byteLength) throw new Error('arquivo vazio');
            if (ehPdf) return { nome: anexo.nome, ok: true, tipo: 'pdf', paginas: await extrairPaginasPdf(bytes) };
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

    function montarSecaoAnexos(resultadosAnexos) {
        let secao = '## Anexos\n\n';
        resultadosAnexos.forEach((anexo, posicao) => {
            secao += `### Anexo ${posicao + 1}. ${anexo.nome}\n\n`;
            if (!anexo.ok) {
                secao += `*Não foi possível ler o anexo: ${anexo.erro}*\n\n`;
            } else if (anexo.tipo === 'outro') {
                secao += `*Arquivo .${anexo.extensao || 'sem extensão'}: conteúdo não incluído no MD.*\n\n`;
            } else if (anexo.tipo === 'imagem') {
                secao += `![${anexo.nome}](${anexo.dataUrl})\n\n`;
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

    function montarMd(cab, lancs, chat, resultadosAnexos) {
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
            md += montarSecaoAnexos(resultadosAnexos) + '---\n\n';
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
        aviso('Embutindo imagens...');
        await Promise.all(lancs.map(l => prepararConteudo(l.conteudo)));
        const chat = lerChat();
        const base = `Chamado_${cab.numero}_Historico`;

        const resultadosAnexos = [];
        if (fmt === 'md') {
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
            : { tipo: 'md', arquivo: base + '.md', conteudo: montarMd(cab, lancs, chat, resultadosAnexos) };

        const r = await chrome.runtime.sendMessage(msg);
        if (!r || !r.ok) throw new Error((r && r.erro) || 'falha na exportação');

        if (!resultadosAnexos.length) return 'Exportado para Downloads';
        const falhas = resultadosAnexos.filter(anexo => !anexo.ok).length;
        return falhas
            ? `Exportado para Downloads · ${falhas} de ${resultadosAnexos.length} anexo(s) não lido(s)`
            : `Exportado para Downloads com ${resultadosAnexos.length} anexo(s) no MD`;
    }
})();

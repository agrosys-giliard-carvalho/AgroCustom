/*
 * AgroCustom - service worker
 *  md : recebe o texto pronto e baixa em Downloads.
 *  pdf: abre report.html numa aba em segundo plano com o HTML do histórico,
 *       gera o PDF com texto real via Chrome DevTools Protocol (Page.printToPDF),
 *       fecha a aba e baixa em Downloads.
 */
'use strict';

const jobs = new Map(); // id -> { titulo, html, resolve, reject }

chrome.runtime.onMessage.addListener((msg, sender, responder) => {
    if (msg.tipo === 'md') {
        baixarMd(msg)
            .then(resultado => responder({ ok: true, ...resultado }), e => responder({ ok: false, erro: e.message }));
        return true;
    }

    if (msg.tipo === 'pdf') {
        gerarPdf(msg)
            .then(b64 => baixar(b64, 'application/pdf', msg.arquivo))
            .then(() => responder({ ok: true }), e => responder({ ok: false, erro: e.message }));
        return true;
    }

    // report.html pede o conteúdo do job
    if (msg.tipo === 'job') {
        const j = jobs.get(msg.id);
        responder(j ? { titulo: j.titulo, html: j.html } : null);
        return false;
    }

    // report.html terminou de renderizar (imagens carregadas)
    if (msg.tipo === 'pronto') {
        const j = jobs.get(msg.id);
        if (j) imprimir(sender.tab.id).then(j.resolve, j.reject);
        return false;
    }
});

function gerarPdf({ titulo, html }) {
    return new Promise((resolve, reject) => {
        const id = crypto.randomUUID();
        let tabId;
        const fim = (fn) => (v) => {
            jobs.delete(id);
            clearTimeout(timer);
            if (tabId) chrome.tabs.remove(tabId).catch(() => {});
            fn(v);
        };
        const timer = setTimeout(fim(reject), 120000, new Error('tempo esgotado gerando o PDF'));
        jobs.set(id, { titulo, html, resolve: fim(resolve), reject: fim(reject) });
        chrome.tabs.create({ url: chrome.runtime.getURL('report.html#' + id), active: false })
            .then(t => (tabId = t.id), fim(reject));
    });
}

async function imprimir(tabId) {
    const alvo = { tabId };
    await chrome.debugger.attach(alvo, '1.3');
    try {
        const { data } = await chrome.debugger.sendCommand(alvo, 'Page.printToPDF', {
            printBackground: true,
            preferCSSPageSize: true,
            displayHeaderFooter: true,
            headerTemplate: '<div></div>',
            footerTemplate:
                '<div style="font-family:Arial;font-size:8px;color:#777;width:100%;padding:0 12mm;display:flex;justify-content:space-between">' +
                '<span class="title"></span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>',
            transferMode: 'ReturnAsBase64'
        });
        return data;
    } finally {
        await chrome.debugger.detach(alvo).catch(() => {});
    }
}

async function baixar(b64, mime, arquivo) {
    await chrome.downloads.download({
        url: `data:${mime};base64,${b64}`,
        filename: caminhoSeguro(arquivo),
        conflictAction: 'uniquify',
        saveAs: false
    });
}

async function baixarMd({ conteudo, arquivo, imagens }) {
    let falhasImagens = 0;
    for (const imagem of imagens || []) {
        try {
            await chrome.downloads.download({
                url: imagem.dataUrl,
                filename: caminhoSeguro(imagem.arquivo),
                conflictAction: 'overwrite',
                saveAs: false
            });
        } catch (erroImagem) {
            falhasImagens++;
        }
    }
    await baixar(utf8Base64(conteudo), 'text/markdown', arquivo);
    return { falhasImagens };
}

function caminhoSeguro(caminho) {
    return caminho
        .split('/')
        .map(segmento => segmento.replace(/[\\:*?"<>|]+/g, '_').replace(/^\.+/, '_').trim())
        .filter(Boolean)
        .join('/');
}

function utf8Base64(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
}

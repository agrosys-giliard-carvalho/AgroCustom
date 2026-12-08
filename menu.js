/*
 * AgroCustom - content script do menu (engrenagem do topo do ERP)
 * Adiciona o item "Reuniões" no topo do dropdown da engrenagem. O item abre
 * a tela wag205c5 (Calendário de Reuniões) no frame do ERP (target="frameprog"),
 * do mesmo jeito que os itens "Reports", "Acessos" etc.
 *
 * Em vez de montar o <li> do zero, clona o item que já aponta para wag205c5
 * (ou o primeiro item do dropdown), para herdar o handler do jQuery UI Menu e
 * o visual. O menu pode ser reconstruído via ajax: o MutationObserver reinsere.
 */
(() => {
    'use strict';
    if (window.top !== window) return;
    if (window.__agrocustomMenu) return;
    window.__agrocustomMenu = true;

    const ITEM = {
        rotulo: 'Reuniões',
        href: '/webpro/webadm/wag205c5',
        alvo: 'frameprog'
    };
    const MARCA = 'data-agrocustom-menu';

    function acharDropdown() {
        // dropdown da engrenagem: o <ul> que tem o ícone ui-icon-gear no <li> pai
        const engrenagem = document.querySelector('.ui-menu-item-wrapper > .ui-icon-gear');
        const li = engrenagem && engrenagem.closest('li.ui-menu-item');
        return li ? li.querySelector(':scope > ul.ui-menu') : null;
    }

    function inserir() {
        const ul = acharDropdown();
        if (!ul || ul.querySelector(`[${MARCA}]`)) return;
        const primeiro = ul.querySelector(':scope > li.ui-menu-item');
        if (!primeiro) return;

        const modelo = ul.querySelector(':scope > li.ui-menu-item > a[href*="wag205c5"]');
        const li = (modelo ? modelo.parentElement : primeiro).cloneNode(true);
        li.setAttribute(MARCA, '1');
        const a = li.querySelector('a');
        a.removeAttribute('id');
        a.setAttribute('href', ITEM.href);
        a.setAttribute('target', ITEM.alvo);
        // troca só o texto, mantendo o <span> do ícone
        const icone = a.querySelector('.ui-icon');
        a.textContent = '';
        if (icone) a.appendChild(icone);
        a.appendChild(document.createTextNode(ITEM.rotulo));
        ul.insertBefore(li, ul.firstElementChild);
    }

    inserir();
    new MutationObserver(inserir).observe(document.documentElement, { childList: true, subtree: true });
})();

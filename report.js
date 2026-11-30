'use strict';
(async () => {
  const id = location.hash.slice(1);
  const job = await chrome.runtime.sendMessage({ tipo: 'job', id });
  if (!job) return;
  document.title = job.titulo;
  document.getElementById('doc').innerHTML = job.html;

  // espera todas as imagens carregarem (ou falharem) antes de imprimir
  await Promise.all([...document.images].map(img =>
    img.complete ? null : new Promise(ok => { img.onload = img.onerror = ok; })));
  await document.fonts.ready;
  chrome.runtime.sendMessage({ tipo: 'pronto', id });
})();

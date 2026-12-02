// Teste do painel v2 da TV (02/12/2026). Rodar com o servidor local na pasta dashboard-juridico:
//   python -m http.server 8765 --bind 127.0.0.1
//   node v2/teste-painel.js "<raiz do projeto CLAUDE CODE - WILLIAM>"
// 1) Regressão: a primeira leitura da planilha falha (500). Antes de 02/12 a tela ficava em "Carregando a planilha"
//    até o próximo ciclo; agora o motor tenta de novo e a tela aparece em segundos.
// 2) As três telas: todo mundo aparece (inclusive Sofia), fotos carregam e nada sai da tela de 1920x1080.
const path = require('path');
const { chromium } = require(path.join(process.argv[2], 'node_modules', 'playwright'));
const BASE = 'http://127.0.0.1:8765/v2/';
let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALHA') + ' ' + msg); if (!cond) falhas++; };

(async () => {
  const b = await chromium.launch();

  // 1) regressão: primeira chamada da planilha devolve 500
  {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    let chamadas = 0;
    await p.route('**/sheet-xlsx**', (r) => (chamadas++ === 0 ? r.fulfill({ status: 500, body: 'erro simulado' }) : r.continue()));
    await p.goto(BASE + 'mes.html', { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(12000);
    const n = await p.evaluate(() => document.querySelectorAll('#palco .podio .nome, #palco .linha .nm').length);
    ok(n > 0, 'planilha falhou na 1ª leitura e a tela do mês se recuperou sozinha (' + n + ' nomes, ' + chamadas + ' leituras)');
    await p.close();
  }

  // 2) as três telas
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const t of ['mes', 'encerramentos', 'trimestre']) {
    await p.goto(BASE + t + '.html', { waitUntil: 'networkidle' });
    await p.waitForTimeout(9000);
    const info = await p.evaluate(() => {
      const pal = document.getElementById('palco');
      const nomes = [...pal.querySelectorAll('.podio .nome,.linha .nm')].map((e) => e.childNodes[0].textContent);
      const fora = [...pal.querySelectorAll('.linha,.podio .c,footer')].filter((e) => e.getBoundingClientRect().bottom > window.innerHeight + 1).length;
      const semFoto = [...pal.querySelectorAll('.av-ini')].length;
      return { nomes, fora, semFoto };
    });
    ok(info.nomes.length >= 10, t + ': ' + info.nomes.length + ' pessoas (' + info.nomes.join(', ') + ')');
    ok(info.nomes.includes('Sofia'), t + ': Sofia aparece');
    ok(info.fora === 0, t + ': nada fora da tela');
    ok(info.semFoto === 0, t + ': todas com foto');
    await p.screenshot({ path: path.join(process.env.TEMP || '.', 'painel-v2-' + t + '.png') });
  }
  await b.close();
  console.log(falhas ? falhas + ' falha(s)' : 'tudo certo');
  process.exit(falhas ? 1 : 0);
})();

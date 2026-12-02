// Painel v2 da TV do jurídico (02/12/2026, modelo aprovado pelo William no chat).
// Três telas (window.TELA = 'mes' | 'enc' | 'tri'), cada uma num iframe do rotador da TV (../index.html).
// Os dados vêm dos MESMOS motores de planilha do painel v1 (../mes/dados-planilha.js, ../dados-planilha.js e
// dados-encerramentos.js), carregados por texto e rodados cada um no seu escopo, para dois motores conviverem
// na mesma página (a tela do trimestre usa o do trimestre e o do mês).
(function () {
  'use strict';
  const CFG = {
    // Advogados x estagiários (William 05/08/2026). Quem não está aqui conta como estagiário.
    ADVOGADOS: ['ANA', 'SUELLEN', 'MAX', 'RODRIGO', 'EBONY', 'ISABELLA', 'ISABELA', 'RAPHAELLA', 'RAPHAELA', 'SOFIA'],
    // Virou advogado depois: conta como advogado a partir deste mês (vencedores antigos não mudam).
    ADVOGADO_DESDE: { ISABELLA: '2026-10', ISABELA: '2026-10', RAPHAELLA: '2026-10', RAPHAELA: '2026-10' },
    // Saiu do escritório mas a coluna ainda está na planilha: não aparece na TV.
    SAIRAM: ['LUIZA'],
    // Quem tem que aparecer mesmo sem coluna na planilha (entra com 0 e a etiqueta FALTA NA PLANILHA). Sofia: advogada desde 12/2026, sem coluna nas iniciais.
    SEMPRE: ['SOFIA'],
    NOMES: { EBONY: 'Ébony', VITORIA: 'Vitória' },
    FOTO_EXTS: ['png', 'jpg'],
    FOTO_VER: '20261202'
  };
  const TELA = window.TELA || 'mes';
  const TV = /[?&]tv=1/.test(location.search);
  const POLL_MS = TV ? 300000 : 30000;
  const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  const cap = (s) => s.charAt(0) + s.slice(1).toLowerCase();
  const mesNome = (m) => cap(MESES[m - 1]);
  function hoje() {
    const m = location.search.match(/[?&]hoje=(\d{4})-(\d{2})-(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date();
  }

  // ---------- nomes, cargos e fotos
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
  const nomeTela = (n) => CFG.NOMES[norm(n)] || norm(n).split(/\s+/).map(cap).join(' ');
  const slug = (n) => norm(n).toLowerCase();
  function ehAdvogado(nome, mes) {
    const n = norm(nome);
    if (CFG.ADVOGADOS.indexOf(n) < 0) return false;
    return !(mes && CFG.ADVOGADO_DESDE[n] && mes < CFG.ADVOGADO_DESDE[n]);
  }
  window.__foto = function (img) {
    const i = (+img.dataset.ext || 0) + 1;
    if (i < CFG.FOTO_EXTS.length) { img.dataset.ext = i; img.src = '../fotos/' + img.dataset.slug + '.' + CFG.FOTO_EXTS[i] + '?v=' + CFG.FOTO_VER; return; }
    const d = document.createElement('div');
    d.className = 'av-ini'; d.textContent = img.dataset.ini;
    img.replaceWith(d);
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const avatar = (nome) => '<img class="av" alt="' + esc(nomeTela(nome)) + '" data-slug="' + slug(nome) + '" data-ext="0" data-ini="' +
    esc(nomeTela(nome).charAt(0)) + '" src="../fotos/' + slug(nome) + '.' + CFG.FOTO_EXTS[0] + '?v=' + CFG.FOTO_VER + '" onerror="__foto(this)">';

  // ---------- motores de planilha (texto rodado num escopo próprio)
  // 02/12/2026: a exportação da planilha às vezes volta sem a linha dos nomes (ranking vazio) e na tentativa seguinte
  // vem certa. Tenta até 3 vezes; se ainda vier vazia, falha, e a tela mantém os últimos dados bons (não mostra tudo zerado).
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function motor(caminho) {
    const src = await (await fetch(caminho + '?v=' + Date.now(), { cache: 'no-store' })).text();
    // eslint-disable-next-line no-new-func
    const montar = new Function(src + '\n;return montarDadosDaPlanilha;')();
    let ultimoErro = null;
    for (let t = 0; t < 3; t++) {
      try {
        const d = await montar();
        if (d && d.ranking && d.ranking.length) return d;
        ultimoErro = new Error('planilha sem nomes (tentativa ' + (t + 1) + ')');
      } catch (e) { ultimoErro = e; }
      await espera(1500);
    }
    throw ultimoErro;
  }
  const pessoas = (ranking) => (ranking || []).filter((x) => CFG.SAIRAM.indexOf(norm(x.nome)) < 0)
    .map((x) => ({ nome: x.nome, n: x.qtd || 0, hoje: x.qtdHoje || 0 }));
  // completa a lista com quem está em CFG.SEMPRE e não veio da planilha (fica no fim, com 0, sem marcar vermelho)
  function completar(lista) {
    const tem = lista.map((x) => norm(x.nome));
    return lista.concat(CFG.SEMPRE.filter((n) => tem.indexOf(n) < 0).map((n) => ({ nome: n.charAt(0) + n.slice(1).toLowerCase(), n: 0, hoje: null, falta: true })));
  }
  function separar(lista, mes) {
    return { adv: lista.filter((x) => ehAdvogado(x.nome, mes)), est: lista.filter((x) => !ehAdvogado(x.nome, mes)) };
  }

  // ---------- pedaços da tela
  function podio(lista) {
    const top = lista.slice(0, 3);
    const ordem = [[top[1], 2], [top[0], 1], [top[2], 3]];
    return '<div class="podio">' + ordem.map(([p, lugar]) => !p ? '<div class="c"></div>' :
      '<div class="c l' + lugar + '">' + avatar(p.nome) + '<span class="nome">' + esc(nomeTela(p.nome)) + '</span>' +
      '<div class="col"><b>' + p.n + '</b><small>' + lugar + 'º LUGAR</small></div></div>').join('') + '</div>';
  }
  function lista(resto, inicio, max, vermelho) {
    // até 4 abaixo do pódio: 2 colunas; mais que isso: 3 colunas, para caber todo mundo (até 9 por lado sem rolar)
    return '<div class="lista' + (resto.length > 4 ? ' tres' : '') + '">' + resto.map((x, i) => {
      const verm = vermelho && x.hoje === 0;
      const pct = Math.round(x.n / Math.max(1, max) * 100);
      return '<div class="linha' + (verm ? ' verm' : '') + '"><span class="pos">' + String(inicio + i).padStart(2, '0') + '</span>' + avatar(x.nome) +
        '<span class="nm">' + esc(nomeTela(x.nome)) + (verm ? '<span class="tag verm">SEM INICIAL</span>' : '') + (x.falta ? '<span class="tag">FALTA NA PLANILHA</span>' : '') + '</span>' +
        '<div class="barra"><i style="width:' + pct + '%"></i></div><span class="q">' + x.n + '</span></div>';
    }).join('') + '</div>';
  }
  function vencedores(v, cargo) {
    if (!v || !v.ranking || !v.ranking.length) return '';
    const mesV = v.ano + '-' + String(v.mes).padStart(2, '0');
    const top = pessoas(v.ranking).filter((x) => x.n > 0 && (cargo === 'adv' ? ehAdvogado(x.nome, mesV) : !ehAdvogado(x.nome, mesV))).slice(0, 3);
    if (!top.length) return '';
    const cores = ['#C5A57A', '#C0C0C0', '#CD7F32'];
    return '<div class="venc"><span class="rot">VENCEDORES DE ' + MESES[v.mes - 1] + '</span>' + top.map((x, i) =>
      '<div class="p"><span class="med" style="background:' + cores[i] + '">' + (i + 1) + '</span>' + avatar(x.nome).replace('class="av"', 'class="av" style="width:36px;height:36px"') +
      '<span class="nm">' + esc(nomeTela(x.nome)) + '</span><span class="q">' + x.n + '</span></div>').join('') + '</div>';
  }
  function grupo(titulo, lst, sub, venc, cargo, vermelho) {
    return '<section class="grupo"><div class="grupo-cab"><span class="t">' + titulo + '</span><span class="s mono">' + sub + '</span></div>' +
      vencedores(venc, cargo) + podio(lst) + lista(lst.slice(3), 4, lst.length ? lst[0].n : 1, vermelho) + '</section>';
  }
  function fita(itens) {
    const s = itens.filter(Boolean).map((t) => '<span><em>◆</em>' + esc(t) + '</span>').join('');
    return '<footer><div class="rot">DESTAQUES</div><div class="janela"><div class="fita">' + s + s + '</div></div></footer>';
  }
  function cabecalho(n, titulo, palavra, periodo, atualizado) {
    return '<header><div class="marca"><img src="logo-sp-mg.png" alt="Silva Pimenta e Magalhães Gomes Advogados"><div class="sep"></div>' +
      '<div class="titulo-tela"><span class="rot mono">TELA ' + n + ' DE 3 · JURÍDICO</span><span class="t serif">' + titulo + ' <em>' + palavra + '</em></span></div></div>' +
      '<div class="cab-dir"><span class="vivo mono"><i></i>ATUALIZADO ' + atualizado + '</span><span class="periodo serif">' + periodo + '</span></div></header>';
  }
  const num = (rot, v) => '<div class="num"><small>' + rot + '</small><b>' + v + '</b></div>';
  const soma = (l) => l.reduce((s, x) => s + x.n, 0);
  const lider = (l) => (l[0] && l[0].n > 0) ? l[0] : null;
  const hhmm = (d) => String(d.getHours()).padStart(2, '0') + 'h' + String(d.getMinutes()).padStart(2, '0');

  // ---------- as três telas
  let vigiaNomes = [];
  async function telaMes() {
    const d = await motor('../mes/dados-planilha.js');
    const agora = hoje(), m = agora.getMonth() + 1, mesStr = agora.getFullYear() + '-' + String(m).padStart(2, '0');
    const todos = pessoas(d.ranking), g = separar(completar(todos), mesStr);
    const total = soma(todos), hojeTot = todos.reduce((s, x) => s + x.hoje, 0);
    const v = d.vencedores, ant = v && v.ranking ? soma(pessoas(v.ranking)) : null, antNome = v ? mesNome(v.mes) : '';
    vigiaNomes = todos.filter((x) => x.hoje === 0).map((x) => nomeTela(x.nome));
    const vigia = vigiaNomes.length
      ? '<div class="vigia"><img src="../fernanda-detetive.png" alt="Inspetora Fernanda"><div><div class="tit">INSPETORA FERNANDA DE OLHO · ' + vigiaNomes.length +
        ' SEM INICIAL HOJE</div><div class="chips">' + vigiaNomes.map((n) => '<span>' + esc(n) + '</span>').join('') + '</div></div></div>'
      : '<div class="vigia ok"><img src="../fernanda-detetive.png" alt="Inspetora Fernanda"><div><div class="tit">INSPETORA FERNANDA · TODO MUNDO JÁ FEZ INICIAL HOJE</div></div></div>';
    const la = lider(g.adv), le = lider(g.est);
    return cabecalho(1, 'Iniciais do', 'mês', mesNome(m) + ' de ' + agora.getFullYear(), hhmm(new Date())) +
      '<section class="faixa"><div class="grande"><b>' + total + '</b><span>iniciais\nno mês</span></div>' +
      (ant !== null ? num(MESES[v.mes - 1], ant) : '') + num('ESTOQUE', d.estoque != null ? d.estoque : '-') + num('HOJE', hojeTot) + vigia + '</section>' +
      '<main>' + grupo('Advogados', g.adv, soma(g.adv) + ' NO MÊS', v, 'adv', true) + grupo('Estagiários', g.est, soma(g.est) + ' NO MÊS', v, 'est', true) + '</main>' +
      fita([total + ' iniciais em ' + mesNome(m),
        la ? nomeTela(la.nome) + ' lidera os advogados com ' + la.n : 'Advogados: ninguém lançou inicial no mês ainda',
        le ? nomeTela(le.nome) + ' lidera os estagiários com ' + le.n : 'Estagiários: ninguém lançou inicial no mês ainda',
        hojeTot ? hojeTot + (hojeTot === 1 ? ' inicial hoje' : ' iniciais hoje') : null,
        ant !== null ? antNome + ' fechou com ' + ant + ' iniciais' : null,
        d.estoque != null ? 'Estoque de ' + d.estoque + ' processos' : null]);
  }
  async function telaEnc() {
    const d = await motor('dados-encerramentos.js');
    const agora = hoje(), m = agora.getMonth() + 1, mesStr = agora.getFullYear() + '-' + String(m).padStart(2, '0');
    const todos = pessoas(d.ranking), g = separar(completar(todos), mesStr), total = soma(todos), hojeTot = todos.reduce((s, x) => s + x.hoje, 0);
    const v = d.vencedores, ant = v && v.ranking ? soma(pessoas(v.ranking)) : null;
    const la = lider(g.adv), le = lider(g.est);
    return cabecalho(2, 'Encerramentos do', 'mês', mesNome(m) + ' de ' + agora.getFullYear(), hhmm(new Date())) +
      '<section class="faixa"><div class="grande"><b>' + total + '</b><span>processos encerrados\nno mês</span></div>' +
      (ant !== null ? num(MESES[v.mes - 1], ant) : '') + num('HOJE', hojeTot) + '</section>' +
      '<main>' + grupo('Advogados', g.adv, soma(g.adv) + ' NO MÊS', v, 'adv', false) + grupo('Estagiários', g.est, soma(g.est) + ' NO MÊS', v, 'est', false) + '</main>' +
      (d.avisoAba ? '<div class="aviso">' + esc(d.avisoAba) + '</div>' : '') +
      fita([total + ' encerramentos em ' + mesNome(m),
        la ? nomeTela(la.nome) + ' lidera os advogados com ' + la.n : 'Advogados: nenhum encerramento lançado no mês ainda',
        le ? nomeTela(le.nome) + ' lidera os estagiários com ' + le.n : 'Estagiários: nenhum encerramento lançado no mês ainda',
        ant !== null ? mesNome(v.mes) + ' fechou com ' + ant + ' encerramentos' : null]);
  }
  async function telaTri() {
    const [d, dm] = await Promise.all([motor('../dados-planilha.js'), motor('../mes/dados-planilha.js').catch(() => null)]);
    const agora = hoje(), m = agora.getMonth() + 1, q0 = Math.floor((m - 1) / 3) * 3 + 1, idx = m - q0;
    const todos = pessoas(d.ranking), g = separar(completar(todos), agora.getFullYear() + '-' + String(m).padStart(2, '0')), total = soma(todos);
    // meses do trimestre: o atual pelo motor do mês, o anterior pelos vencedores dele, o primeiro pela diferença
    let meses = null;
    if (dm) {
      const atual = soma(pessoas(dm.ranking)), ant = dm.vencedores && dm.vencedores.ranking ? soma(pessoas(dm.vencedores.ranking)) : 0;
      const vals = idx === 0 ? [atual, null, null] : idx === 1 ? [total - atual, atual, null] : [total - ant - atual, ant, atual];
      const mx = Math.max(1, ...vals.filter((x) => x != null));
      meses = '<div class="meses">' + vals.map((v, i) => '<div><b>' + (v == null ? '' : v) + '</b><i class="' + (i === idx ? 'atual' : '') + '" style="height:' +
        (v == null ? 0 : Math.max(4, Math.round(v / mx * 72))) + 'px"></i><small>' + MESES[q0 - 1 + i] + '</small></div>').join('') + '</div>';
    }
    const top = todos.slice().sort((a, b) => b.n - a.n)[0];
    return cabecalho(3, 'Iniciais do', 'trimestre', mesNome(q0) + ' a ' + mesNome(q0 + 2).toLowerCase(), hhmm(new Date())) +
      '<section class="faixa"><div class="grande"><b>' + total + '</b><span>iniciais\nno trimestre</span></div>' + (meses || '') +
      num('ENTRADAS', d.totalEntradas != null ? d.totalEntradas : '-') + num('ESTOQUE', d.estoque != null ? d.estoque : '-') + num('REVISADOS', d.revisados != null ? d.revisados : '-') + '</section>' +
      '<main>' + grupo('Advogados', g.adv, soma(g.adv) + ' NO TRIMESTRE', null, 'adv', false) + grupo('Estagiários', g.est, soma(g.est) + ' NO TRIMESTRE', null, 'est', false) + '</main>' +
      fita([total + ' iniciais no trimestre', top && top.n ? nomeTela(top.nome) + ' lidera o trimestre com ' + top.n : null,
        d.totalEntradas != null ? d.totalEntradas + ' entradas no trimestre' : null, d.estoque != null ? 'Estoque de ' + d.estoque + ' processos' : null]);
  }

  // ---------- montar, atualizar, escalar
  const palco = document.getElementById('palco');
  function escala() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    palco.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  }
  addEventListener('resize', escala); escala();
  let ultimoOk = 0;
  async function refresh() {
    try {
      const html = await ({ mes: telaMes, enc: telaEnc, tri: telaTri }[TELA])();
      palco.innerHTML = html;
      ultimoOk = Date.now();
    } catch (e) {
      console.log('[painel v2] falha ao ler a planilha', e);
      if (!ultimoOk) {
        palco.innerHTML = '<div style="margin:auto;font:300 40px Fraunces,serif;color:#A9A196">Carregando a planilha…</div>';
        setTimeout(refresh, 15000); // sem nenhum dado bom ainda: tenta de novo logo
      }
    }
  }
  window.__tvVisivel = true;
  window.__ultRefresh = Date.now();
  addEventListener('message', (e) => {
    if (!(e && e.data && e.data.tv)) return;
    window.__tvVisivel = (e.data.tv === 'visible');
    if (window.__tvVisivel && Date.now() - window.__ultRefresh > Math.min(POLL_MS, 300000)) { window.__ultRefresh = Date.now(); refresh(); }
  });
  refresh();
  setInterval(() => { if (window.__tvVisivel !== false) { window.__ultRefresh = Date.now(); refresh(); } }, POLL_MS);
  setTimeout(() => location.reload(), 30 * 60 * 1000);

  // ---------- Inspetora Fernanda (só na tela do mês): destaque gira entre quem está sem inicial, som e cobrança das 17h
  if (TELA !== 'mes') return;
  let iv = 0;
  setInterval(() => {
    const chips = palco.querySelectorAll('.vigia .chips span');
    chips.forEach((c, k) => c.classList.toggle('on', k === iv % chips.length));
    iv++;
  }, 2500);
  function tom(ctx, f, ini, dur, vol, tipo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.value = f;
    const t0 = ctx.currentTime + ini;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + dur);
  }
  function somInspetora() {
    try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const ctx = new C(); tom(ctx, 660, 0, 0.25, 0.18, 'triangle'); tom(ctx, 990, 0.22, 0.35, 0.16, 'triangle'); } catch (e) {}
  }
  setInterval(() => { if (window.__tvVisivel !== false && vigiaNomes.length) somInspetora(); }, 180000);
  function mostrarCobranca() {
    if (document.getElementById('cobranca-overlay')) return;
    const ov = document.createElement('div');
    ov.id = 'cobranca-overlay';
    ov.innerHTML = '<img src="../fernanda-detetive.png" alt=""><div class="txt">TEM GENTE QUE AINDA<br>NÃO FEZ HOJE, HEIN!</div>';
    palco.appendChild(ov);
    try { const C = window.AudioContext || window.webkitAudioContext; if (C) { const ctx = new C(); [[523, 0, .18], [659, .2, .18], [784, .4, .35]].forEach(([f, i, d]) => tom(ctx, f, i, d, .22, 'square')); } } catch (e) {}
    setTimeout(() => {
      try {
        const u = new SpeechSynthesisUtterance('Atenção! Tem gente que ainda não fez hoje, hein!');
        u.lang = 'pt-BR'; u.rate = 0.95; u.pitch = 1.05;
        const pt = speechSynthesis.getVoices().find((v) => /pt[-_]BR/i.test(v.lang));
        if (pt) u.voice = pt;
        speechSynthesis.speak(u);
      } catch (e) {}
    }, 700);
    setTimeout(() => ov.remove(), 22000);
  }
  setInterval(() => {
    const agora = new Date();
    if (agora.getHours() !== 17 || agora.getMinutes() >= 2 || window.__tvVisivel === false || !vigiaNomes.length) return;
    const key = 'fernanda-cobranca-' + agora.getFullYear() + '-' + (agora.getMonth() + 1) + '-' + agora.getDate();
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) {}
    mostrarCobranca();
  }, 5000);
  if (location.search.indexOf('cobranca=teste') >= 0) setTimeout(mostrarCobranca, 5000);
})();

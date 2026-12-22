const CACHE_NAME = 'levantamento-v7';

const FILES_TO_CACHE = [
    './',
    './index.html',
    './manifest.json'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(FILES_TO_CACHE))
    );

    self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        if (response) {
          return response;
        }
        return fetch(event.request).catch(() => {
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
        });
      })
  );
});

function abrirFinanceiroGeral() {
  document.getElementById('tela-selecao').style.display = 'none';
  document.getElementById('app-principal').style.display = 'none';
  document.getElementById('tela-financeiro-geral').style.display = 'block';
  renderFinanceiroGeral();
}

function fecharFinanceiroGeral() {
  document.getElementById('tela-financeiro-geral').style.display = 'none';
  document.getElementById('tela-selecao').style.display = 'flex';
}

function renderFinanceiroGeral() {
  const year = new Date().getFullYear();
  document.getElementById('finGeralYear').textContent = year;

  const faturadoAno = servicos
    .filter(s => s.data && new Date(s.data + 'T00:00:00').getFullYear() === year)
    .reduce((acc, s) => acc + Number(s.valor), 0);

  const receberAgri = servicos
    .filter(s => (s.atividade || 'agrimensura') === 'agrimensura')
    .reduce((acc, s) => acc + (Number(s.valor) - totalPago(s)), 0);

  const receberSis = servicos
    .filter(s => s.atividade === 'analista')
    .reduce((acc, s) => acc + (Number(s.valor) - totalPago(s)), 0);

  document.getElementById('finGeralFaturado').textContent = fmt(faturadoAno);
  document.getElementById('finGeralReceber').textContent = fmt(receberAgri + receberSis);
  document.getElementById('finGeralAgri').textContent = fmt(receberAgri);
  document.getElementById('finGeralSis').textContent = fmt(receberSis);

  const pendentes = servicos
    .map(s => ({ ...s, saldo: Number(s.valor) - totalPago(s) }))
    .filter(s => s.saldo > 0.004)
    .sort((a, b) => b.saldo - a.saldo);

  const list = document.getElementById('finGeralList');
  if (pendentes.length === 0) {
    list.innerHTML = `<div class="empty"><div class="eyebrow">Tudo em dia</div>Nenhum saldo pendente nas duas atividades.</div>`;
    return;
  }

  list.innerHTML = pendentes.map(s => {
    const tag = (s.atividade === 'analista') ? 'Sistemas' : 'Agrimensura';
    const corTag = (s.atividade === 'analista') ? '#1E88E5' : '#7FB88F';
    return `
      <div class="fin-row">
        <div>
          <div class="name">${escapeHtml(s.cliente)} <span style="font-size:11px; color:${corTag}; font-family:'JetBrains Mono', monospace;">[${tag}]</span></div>
          <div class="desc">${escapeHtml(s.descricao || 'Serviço sem descrição')}</div>
        </div>
        <div class="amt">${fmt(s.saldo)}</div>
      </div>
    `;
  }).join('');
}

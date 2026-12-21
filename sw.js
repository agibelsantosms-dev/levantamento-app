const CACHE_NAME = 'levantamento-v2';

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

let atividadeAtual = null;

function abrirAtividade(tipo) {
  atividadeAtual = tipo;
  document.getElementById('tela-selecao').style.display = 'none';
  document.getElementById('app-principal').style.display = 'block'; // envolva o conteúdo atual em uma <div id="app-principal" style="display:none;">

  const headerTitulo = document.getElementById('header-titulo');
  const headerIcone = document.getElementById('header-icone');

  if (tipo === 'agrimensura') {
    headerIcone.textContent = '📐';
    headerTitulo.textContent = 'Agibel Santos — Técnico Geomensor';
  } else {
    headerIcone.textContent = '💻';
    headerTitulo.textContent = 'Agibel Santos — Analista de Sistemas';
  }

  carregarSelectClientes();
  renderizarServicos(); // filtra pela variável atividadeAtual
}

function voltarSelecao() {
  document.getElementById('app-principal').style.display = 'none';
  document.getElementById('tela-selecao').style.display = 'flex';
}

const KEY_CLIENTES = 'clientes_agibel';

function getClientes() {
  return JSON.parse(localStorage.getItem(KEY_CLIENTES)) || [];
}

function abrirModalClientes() {
  document.getElementById('modal-clientes').style.display = 'flex';
  renderizarListaClientes();
}

function fecharModalClientes() {
  document.getElementById('modal-clientes').style.display = 'none';
}

function salvarCliente() {
  const id = document.getElementById('cliente-id').value;
  const nome = document.getElementById('cliente-nome').value.trim();
  const cpf = document.getElementById('cliente-cpf').value.trim() || '000.000.000-00';
  const contato = document.getElementById('cliente-contato').value.trim();

  if (!nome || !contato) {
    alert('Preencha pelo menos Nome e Contato.');
    return;
  }

  let clientes = getClientes();
  if (id) {
    const idx = clientes.findIndex(c => c.id === id);
    if (idx !== -1) clientes[idx] = { id, nome, cpf, contato };
  } else {
    clientes.push({ id: Date.now().toString(), nome, cpf, contato });
  }

  localStorage.setItem(KEY_CLIENTES, JSON.stringify(clientes));
  document.getElementById('cliente-id').value = '';
  document.getElementById('cliente-nome').value = '';
  document.getElementById('cliente-cpf').value = '';
  document.getElementById('cliente-contato').value = '';

  renderizarListaClientes();
  carregarSelectClientes();
}

function renderizarListaClientes() {
  const lista = document.getElementById('lista-clientes');
  const clientes = getClientes();
  if (clientes.length === 0) {
    lista.innerHTML = '<p style="color:#777; font-size:14px;">Nenhum cliente cadastrado ainda.</p>';
    return;
  }
  lista.innerHTML = clientes.map(c => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border:1px solid #eee; border-radius:6px;">
      <div>
        <strong>${c.nome}</strong><br>
        <small style="color:#666;">CPF/CNPJ: ${c.cpf} | Tel: ${c.contato}</small>
      </div>
      <button onclick="editarCliente('${c.id}')" style="border:none; background:#e3f2fd; color:#1565c0; padding:6px 10px; border-radius:6px; cursor:pointer;">Editar</button>
    </div>
  `).join('');
}

function editarCliente(id) {
  const c = getClientes().find(x => x.id === id);
  if (!c) return;
  document.getElementById('cliente-id').value = c.id;
  document.getElementById('cliente-nome').value = c.nome;
  document.getElementById('cliente-cpf').value = c.cpf === '000.000.000-00' ? '' : c.cpf;
  document.getElementById('cliente-contato').value = c.contato;
}

function carregarSelectClientes() {
  const select = document.getElementById('servico-cliente-id');
  if (!select) return;
  const clientes = getClientes().sort((a, b) => a.nome.localeCompare(b.nome));
  select.innerHTML = '<option value="">-- Selecione um cliente --</option>' +
    clientes.map(c => `<option value="${c.id}">${c.nome} (${c.cpf})</option>`).join('');
}

const CLIENT_ID = '298689728813-n1pa123cvd9gub3ui63trnom57hm5amg.apps.googleusercontent.com';
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets';
const SPREADSHEET_ID = '1wTqyJrtTMFgblPa0Gw3HiIeLEitPWbVJOqaIdHbdOXA';

const NOMES_ABAS_MES = [
  '1.JANEIRO', '2.FEVEREIRO', '3.MARÇO', '4.ABRIL',
  '5.MAIO', '6.JUNHO', '7.JULHO', '8.AGOSTO',
  '9.SETEMBRO', '10.OUTUBRO', '11.NOVEMBRO', '12.DEZEMBRO'
];

let accessToken = null;
let tokenClient;

window.addEventListener('load', () => {
  if (typeof google !== 'undefined') {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (response) => {
        if (response.access_token) {
          accessToken = response.access_token;
          sincronizarPendentesCarneLeao();
        }
      }
    });
  }
});

function conectarGoogleSheets() {
  if (!tokenClient) {
    alert('Biblioteca Google ainda não carregou ou você está offline.');
    return;
  }
  tokenClient.requestAccessToken();
}

// Chama esta função sempre que registrar um "+Pagamento"
async function registrarPagamentoNoCarneLeao(pagamento) {
  // pagamento = { pagador, cpf, descricao, tipoPag, valor, dataISO }
  const dataObj = new Date(pagamento.dataISO + 'T12:00:00');
  const mesIdx = dataObj.getMonth();
  const aba = NOMES_ABAS_MES[mesIdx];
  const diaMes = String(dataObj.getDate()).padStart(2, '0') + '/' + String(mesIdx + 1).padStart(2, '0');

  const linha = [
    pagamento.pagador,
    pagamento.cpf || '000.000.000-00',
    pagamento.descricao,
    pagamento.tipoPag || 'Pix',
    `R$ ${Number(pagamento.valor).toFixed(2).replace('.', ',')}`,
    diaMes
  ];

  // Se estiver offline ou sem token, guarda na fila local
  if (!navigator.onLine || !accessToken) {
    const fila = JSON.parse(localStorage.getItem('carne_leao_pendentes')) || [];
    fila.push({ aba, linha });
    localStorage.setItem('carne_leao_pendentes', JSON.stringify(fila));
    alert('Pagamento salvo localmente! Quando estiver online e conectado ao Google, ele será enviado para o Carnê Leão.');
    return;
  }

  await enviarLinhaSheets(aba, linha);
}

async function enviarLinhaSheets(aba, linha) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodeURIComponent(aba + '!A:F')}:append?valueInputOption=USER_ENTERED`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ values: [linha] })
  });

  if (!resp.ok) {
    throw new Error('Erro ao gravar na planilha: ' + resp.status);
  }
}

async function sincronizarPendentesCarneLeao() {
  const fila = JSON.parse(localStorage.getItem('carne_leao_pendentes')) || [];
  if (fila.length === 0 || !accessToken) return;

  const restantes = [];
  for (const item of fila) {
    try {
      await enviarLinhaSheets(item.aba, item.linha);
    } catch (e) {
      restantes.push(item);
    }
  }
  localStorage.setItem('carne_leao_pendentes', JSON.stringify(restantes));
  if (restantes.length === 0) {
    alert('Todos os pagamentos pendentes foram enviados para o Carnê Leão!');
  }
}

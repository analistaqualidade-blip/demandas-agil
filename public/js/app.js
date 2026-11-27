import {
  iniciarBanco,
  reconectarBanco,
  criarDemanda,
  atualizarDemanda,
  adicionarAndamento,
  excluirDemanda,
  importarDemandasEmLote,
} from './db.js';
import {
  obterFirebaseConfig,
  salvarFirebaseConfigLocal,
  limparFirebaseConfigLocal,
  extrairConfigDeTexto,
  gerarLinkSolicitacao,
} from './firebase-config.js';
import { iniciarPWA, acionarInstalacaoPWA } from './pwa.js';
import {
  escaparHTML,
  obterDataHojeISO,
  avaliarPrazo,
  obterEstiloPrioridade,
  renderizarCards,
  renderizarKanban,
  renderizarTimeline,
} from './ui.js';
import {
  exportarCSV,
  exportarBackupJSON,
  lerArquivoBackupJSON,
  converterDadosRTDBParaLista,
  prepararEImprimirPDF,
} from './export.js';

const estado = {
  demandas: [],
  filtroStatus: 'todos',
  apenasAtrasadas: false,
  filtroSetor: 'todos',
  filtroPrioridade: 'todas',
  ordenacao: 'recentes',
  busca: '',
  viewMode: localStorage.getItem('iep_view_mode') || 'cards',
  idParaExcluir: null,
  idHistoricoAtual: null,
  bannerDispensado: false,
  arrastandoId: null,
};

let toastTimeout = null;

function mostrarToast(mensagem, tipo = 'sucesso') {
  const toast = document.getElementById('toast-notificacao');
  const texto = document.getElementById('toast-texto');
  const dot = document.getElementById('toast-dot');
  if (!toast || !texto) return;

  texto.textContent = mensagem;
  if (dot) {
    dot.className =
      tipo === 'erro'
        ? 'w-2 h-2 rounded-full bg-rose-400'
        : tipo === 'info'
        ? 'w-2 h-2 rounded-full bg-amber-400'
        : 'w-2 h-2 rounded-full bg-emerald-400';
  }

  toast.classList.remove('translate-y-20', 'opacity-0');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.add('translate-y-20', 'opacity-0');
  }, 3500);
}

function abrirModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}

function fecharModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function fecharTodosModais() {
  [
    'modal-demanda',
    'modal-historico',
    'modal-excluir',
    'modal-firebase',
    'modal-instalar-pwa',
    'modal-link-solicitacao',
  ].forEach(fecharModal);
}

function atualizarIndicadorConexao(status) {
  const badge = document.getElementById('status-conexao');
  const banner = document.getElementById('banner-firebase');
  const bannerTitulo = document.getElementById('banner-firebase-titulo');
  const bannerTexto = document.getElementById('banner-firebase-texto');
  const btnReconectar = document.getElementById('btn-banner-reconectar');

  if (!badge) return;

  if (status.modo === 'online') {
    badge.className =
      'inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-pointer';
    badge.innerHTML =
      '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Online (Firestore)';
    if (banner) banner.classList.add('hidden');
  } else if (status.modo === 'offline-cache') {
    badge.className =
      'inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 cursor-pointer';
    badge.innerHTML =
      '<span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span> Offline (Cache Firestore)';
    if (banner) banner.classList.add('hidden');
  } else if (status.modo === 'conectando') {
    badge.className =
      'inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 cursor-pointer';
    badge.innerHTML =
      '<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span> Conectando...';
  } else {
    badge.className =
      'inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 cursor-pointer';
    badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span> ${escaparHTML(
      status.mensagem
    )}`;

    if (banner && !estado.bannerDispensado) {
      banner.classList.remove('hidden');
      if (status.modo === 'erro-permissao') {
        if (bannerTitulo) {
          bannerTitulo.innerHTML =
            '<span>⚠️</span> Permissão negada no Cloud Firestore (Modo Local Ativo)';
        }
        if (bannerTexto) {
          bannerTexto.innerHTML =
            'Publique as regras do arquivo <strong>firestore.rules</strong> no Console do Firebase (Firestore Database &gt; Regras) e clique em <strong>Reconectar</strong>.';
        }
        if (btnReconectar) btnReconectar.classList.remove('hidden');
      } else {
        if (bannerTitulo) {
          bannerTitulo.innerHTML =
            '<span>⚠️</span> Modo Local ativo — conecte ao Cloud Firestore para sincronizar em equipe';
        }
        if (bannerTexto) {
          bannerTexto.innerHTML =
            'Seus registros estão salvos no navegador. Clique em <strong>Configurar Firebase</strong> e cole a configuração do seu projeto para sincronizar na nuvem.';
        }
        if (btnReconectar) btnReconectar.classList.add('hidden');
      }
    }
  }
}

function calcularMetricas() {
  const total = estado.demandas.length;
  const solicitar = estado.demandas.filter((d) => d.status === 'A solicitar').length;
  const aguardando = estado.demandas.filter(
    (d) => d.status === 'Aguardando retorno'
  ).length;
  const concluido = estado.demandas.filter((d) => d.status === 'Concluído').length;
  const atrasadas = estado.demandas.filter(
    (d) => avaliarPrazo(d.prazo, d.status).categoria === 'atrasada'
  ).length;
  const percentual = total > 0 ? Math.round((concluido / total) * 100) : 0;

  return { total, solicitar, aguardando, concluido, atrasadas, percentual };
}

function atualizarKPIs(m) {
  document.getElementById('contador-total').textContent = m.total;
  document.getElementById('contador-solicitar').textContent = m.solicitar;
  document.getElementById('contador-aguardando').textContent = m.aguardando;
  document.getElementById('contador-concluido').textContent = m.concluido;
  document.getElementById('contador-atrasadas').textContent = m.atrasadas;
  document.getElementById('percentual-concluido').textContent = `${m.percentual}%`;
  document.getElementById('barra-progresso').style.width = `${m.percentual}%`;
}

function atualizarOpcoesSetor() {
  const select = document.getElementById('filtro-setor');
  const datalist = document.getElementById('lista-setores');
  const setores = Array.from(
    new Set(
      estado.demandas
        .map((d) => (d.responsavel || '').trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  if (select) {
    const valorAtual = estado.filtroSetor;
    select.innerHTML =
      '<option value="todos">Todos os setores/responsáveis</option>' +
      setores
        .map(
          (s) =>
            `<option value="${escaparHTML(s)}" ${
              valorAtual === s ? 'selected' : ''
            }>${escaparHTML(s)}</option>`
        )
        .join('');
    if (valorAtual !== 'todos' && !setores.includes(valorAtual)) {
      estado.filtroSetor = 'todos';
      select.value = 'todos';
    }
  }

  if (datalist) {
    datalist.innerHTML = setores
      .map((s) => `<option value="${escaparHTML(s)}"></option>`)
      .join('');
  }
}

function obterDemandasFiltradas() {
  const termo = estado.busca.toLowerCase().trim();

  const filtradas = estado.demandas.filter((d) => {
    if (estado.filtroStatus !== 'todos' && d.status !== estado.filtroStatus) {
      return false;
    }
    if (
      estado.apenasAtrasadas &&
      avaliarPrazo(d.prazo, d.status).categoria !== 'atrasada'
    ) {
      return false;
    }
    if (
      estado.filtroSetor !== 'todos' &&
      (d.responsavel || '').trim() !== estado.filtroSetor
    ) {
      return false;
    }
    if (
      estado.filtroPrioridade !== 'todas' &&
      (d.prioridade || 'Média') !== estado.filtroPrioridade
    ) {
      return false;
    }
    if (termo) {
      const bate =
        (d.titulo && d.titulo.toLowerCase().includes(termo)) ||
        (d.solicitante && d.solicitante.toLowerCase().includes(termo)) ||
        (d.responsavel && d.responsavel.toLowerCase().includes(termo)) ||
        (d.descricao && d.descricao.toLowerCase().includes(termo));
      if (!bate) return false;
    }
    return true;
  });

  filtradas.sort((a, b) => {
    switch (estado.ordenacao) {
      case 'prazo': {
        const pa = a.prazo || '9999-12-31';
        const pb = b.prazo || '9999-12-31';
        if (pa !== pb) return pa.localeCompare(pb);
        return (b.criadoEmMs || 0) - (a.criadoEmMs || 0);
      }
      case 'prioridade': {
        const wa = obterEstiloPrioridade(a.prioridade).peso;
        const wb = obterEstiloPrioridade(b.prioridade).peso;
        if (wa !== wb) return wb - wa;
        return (b.criadoEmMs || 0) - (a.criadoEmMs || 0);
      }
      case 'titulo':
        return (a.titulo || '').localeCompare(b.titulo || '', 'pt-BR');
      case 'recentes':
      default:
        return (b.criadoEmMs || 0) - (a.criadoEmMs || 0);
    }
  });

  return filtradas;
}

function atualizarBotoesFiltro() {
  document.querySelectorAll('.btn-filtro').forEach((btn) => {
    const ativo = btn.dataset.filtro === estado.filtroStatus;
    btn.className = ativo
      ? 'btn-filtro px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer bg-emerald-700 text-white shadow-sm'
      : 'btn-filtro px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700';
  });

  const btnAtrasadas = document.getElementById('btn-filtro-atrasadas');
  if (btnAtrasadas) {
    btnAtrasadas.className = estado.apenasAtrasadas
      ? 'px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer bg-rose-600 text-white shadow-sm'
      : 'px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60';
  }

  const btnCards = document.getElementById('btn-view-cards');
  const btnKanban = document.getElementById('btn-view-kanban');
  if (btnCards && btnKanban) {
    const classeAtivo =
      'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-sm';
    const classeInativo =
      'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white';
    btnCards.className = estado.viewMode === 'cards' ? classeAtivo : classeInativo;
    btnKanban.className = estado.viewMode === 'kanban' ? classeAtivo : classeInativo;
  }
}

function renderizar() {
  const metricas = calcularMetricas();
  atualizarKPIs(metricas);
  atualizarOpcoesSetor();
  atualizarBotoesFiltro();

  const listaEl = document.getElementById('lista-demandas');
  const kanbanEl = document.getElementById('quadro-kanban');
  const vazioEl = document.getElementById('estado-vazio');

  const filtradas = obterDemandasFiltradas();

  if (estado.viewMode === 'kanban') {
    listaEl.classList.add('hidden');
    vazioEl.classList.add('hidden');
    kanbanEl.classList.remove('hidden');
    kanbanEl.innerHTML = renderizarKanban(filtradas);
    vincularDragAndDropKanban();
  } else {
    kanbanEl.classList.add('hidden');
    if (filtradas.length === 0) {
      listaEl.innerHTML = '';
      listaEl.classList.add('hidden');
      vazioEl.classList.remove('hidden');
    } else {
      vazioEl.classList.add('hidden');
      listaEl.classList.remove('hidden');
      listaEl.innerHTML = renderizarCards(filtradas);
    }
  }

  // Se o modal de histórico estiver aberto, atualiza a timeline em tempo real
  if (estado.idHistoricoAtual) {
    const modalHist = document.getElementById('modal-historico');
    if (modalHist && !modalHist.classList.contains('hidden')) {
      const demandaAtual = estado.demandas.find(
        (d) => d.id === estado.idHistoricoAtual
      );
      if (demandaAtual) {
        document.getElementById('historico-lista').innerHTML =
          renderizarTimeline(demandaAtual);
      }
    }
  }
}

function vincularDragAndDropKanban() {
  const kanbanEl = document.getElementById('quadro-kanban');
  if (!kanbanEl) return;

  kanbanEl.querySelectorAll('[data-kanban-card="true"]').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      estado.arrastandoId = card.dataset.id;
      card.classList.add('dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.dataset.id);
      }
    });
    card.addEventListener('dragend', () => {
      estado.arrastandoId = null;
      card.classList.remove('dragging');
      kanbanEl
        .querySelectorAll('[data-kanban-col]')
        .forEach((col) => col.classList.remove('kanban-col-over'));
    });
  });

  kanbanEl.querySelectorAll('[data-kanban-col]').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('kanban-col-over');
    });
    col.addEventListener('dragleave', () => {
      col.classList.remove('kanban-col-over');
    });
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('kanban-col-over');
      const id =
        estado.arrastandoId ||
        (e.dataTransfer ? e.dataTransfer.getData('text/plain') : null);
      const novoStatus = col.dataset.kanbanCol;
      if (id && novoStatus) {
        await alterarStatusDemanda(id, novoStatus);
      }
    });
  });
}

async function alterarStatusDemanda(id, novoStatus) {
  const demanda = estado.demandas.find((d) => d.id === id);
  if (!demanda || demanda.status === novoStatus) return;

  const autor = localStorage.getItem('iep_autor_padrao') || 'Equipe';
  const registro = {
    id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tipo: 'status',
    texto: `Status alterado de "${demanda.status}" para "${novoStatus}".`,
    autor,
    criadoEmMs: Date.now(),
  };

  try {
    await atualizarDemanda(id, { status: novoStatus }, registro);
    mostrarToast(`Status alterado para "${novoStatus}"`);
  } catch (erro) {
    console.error('Erro ao alterar status:', erro);
    mostrarToast('Erro ao atualizar status.', 'erro');
  }
}

async function alterarPrioridadeDemanda(id, novaPrioridade) {
  const demanda = estado.demandas.find((d) => d.id === id);
  if (!demanda || (demanda.prioridade || 'Média') === novaPrioridade) return;

  const autor = localStorage.getItem('iep_autor_padrao') || 'Equipe';
  const registro = {
    id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tipo: 'edicao',
    texto: `Prioridade alterada de "${demanda.prioridade || 'Média'}" para "${novaPrioridade}".`,
    autor,
    criadoEmMs: Date.now(),
  };

  try {
    await atualizarDemanda(id, { prioridade: novaPrioridade }, registro);
    mostrarToast(`Prioridade definida como "${novaPrioridade}"`);
  } catch (erro) {
    console.error('Erro ao alterar prioridade:', erro);
    mostrarToast('Erro ao atualizar prioridade.', 'erro');
  }
}

function abrirModalNovaDemanda() {
  document.getElementById('modal-titulo').textContent = 'Nova Demanda';
  document.getElementById('form-demanda').reset();
  document.getElementById('demanda-id').value = '';
  document.getElementById('demanda-status').value = 'A solicitar';
  document.getElementById('demanda-prioridade').value = 'Média';
  document.getElementById('demanda-solicitante').value = '';
  document.getElementById('demanda-data-solicitacao').value = obterDataHojeISO();
  abrirModal('modal-demanda');
  setTimeout(() => document.getElementById('demanda-titulo').focus(), 80);
}

function abrirModalEditarDemanda(id) {
  const demanda = estado.demandas.find((d) => d.id === id);
  if (!demanda) return;

  document.getElementById('modal-titulo').textContent = 'Editar Demanda';
  document.getElementById('demanda-id').value = demanda.id;
  document.getElementById('demanda-titulo').value = demanda.titulo || '';
  document.getElementById('demanda-status').value = demanda.status || 'A solicitar';
  document.getElementById('demanda-prioridade').value = demanda.prioridade || 'Média';
  document.getElementById('demanda-solicitante').value = demanda.solicitante || '';
  document.getElementById('demanda-responsavel').value = demanda.responsavel || '';
  document.getElementById('demanda-data-solicitacao').value =
    demanda.dataSolicitacao || '';
  document.getElementById('demanda-prazo').value = demanda.prazo || '';
  document.getElementById('demanda-descricao').value = demanda.descricao || '';

  abrirModal('modal-demanda');
}

function abrirModalHistorico(id) {
  const demanda = estado.demandas.find((d) => d.id === id);
  if (!demanda) return;

  estado.idHistoricoAtual = id;
  document.getElementById('historico-demanda-id').value = id;
  document.getElementById('historico-titulo-demanda').textContent = demanda.titulo;
  document.getElementById('historico-lista').innerHTML = renderizarTimeline(demanda);
  document.getElementById('andamento-autor').value =
    localStorage.getItem('iep_autor_padrao') || '';
  document.getElementById('andamento-texto').value = '';

  abrirModal('modal-historico');
  setTimeout(() => document.getElementById('andamento-texto').focus(), 80);
}

function abrirModalFirebase() {
  const cfg = obterFirebaseConfig();
  document.getElementById('fb-snippet').value = '';
  document.getElementById('fb-apiKey').value = cfg.apiKey || '';
  document.getElementById('fb-projectId').value = cfg.projectId || '';
  document.getElementById('fb-authDomain').value = cfg.authDomain || '';
  document.getElementById('fb-appId').value = cfg.appId || '';
  abrirModal('modal-firebase');
}

function abrirModalAjudaPWA(contexto) {
  const el = document.getElementById('conteudo-instalar-pwa');
  if (!el) return;

  if (contexto.jaInstalado) {
    el.innerHTML = `
      <p class="font-semibold text-emerald-700 dark:text-emerald-300">✅ O aplicativo já está instalado neste dispositivo!</p>
      <p>Você pode abri-lo diretamente pelo atalho na tela inicial ou menu de aplicativos.</p>
    `;
  } else if (contexto.isFileProtocol) {
    el.innerHTML = `
      <p class="font-semibold text-amber-700 dark:text-amber-300">ℹ️ Aviso de execução via arquivo local (<code class="font-mono">file://</code>)</p>
      <p>Para instalar como aplicativo (PWA), o navegador exige que o site esteja rodando em <strong>HTTPS</strong> (ex: Firebase Hosting) ou em <strong>localhost</strong>.</p>
      <p>Consulte o arquivo <code class="font-mono">README.md</code> para publicar gratuitamente em 2 minutos.</p>
    `;
  } else if (contexto.isIOS) {
    el.innerHTML = `
      <p class="font-semibold text-slate-800 dark:text-slate-100">Instalar no iPhone / iPad (Safari):</p>
      <ol class="list-decimal pl-5 space-y-1.5">
        <li>Toque no ícone de <strong>Compartilhar</strong> (quadrado com seta para cima) na barra do Safari.</li>
        <li>Role as opções e toque em <strong>"Adicionar à Tela de Início"</strong>.</li>
        <li>Confirme tocando em <strong>Adicionar</strong>.</li>
      </ol>
    `;
  } else {
    el.innerHTML = `
      <p class="font-semibold text-slate-800 dark:text-slate-100">Como instalar no computador ou Android:</p>
      <ul class="list-disc pl-5 space-y-1.5">
        <li><strong>Chrome / Edge (PC):</strong> clique no ícone de instalação (computador com seta) no canto direito da barra de endereços, ou acesse <em>Menu (⋮) &gt; Salvar e compartilhar &gt; Instalar página como app</em>.</li>
        <li><strong>Android (Chrome):</strong> abra o menu <em>(⋮)</em> e toque em <strong>"Instalar aplicativo"</strong> ou <strong>"Adicionar à tela inicial"</strong>.</li>
      </ul>
    `;
  }

  abrirModal('modal-instalar-pwa');
}

function alternarTema() {
  const html = document.documentElement;
  const vaiEscuro = !html.classList.contains('dark');
  html.classList.toggle('dark', vaiEscuro);
  localStorage.setItem('iep_tema', vaiEscuro ? 'dark' : 'light');
}

function registrarEventos() {
  // Fechar modais via botão [data-close-modal] ou clique fora do cartão
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => fecharModal(btn.dataset.closeModal));
  });

  [
    'modal-demanda',
    'modal-historico',
    'modal-excluir',
    'modal-firebase',
    'modal-instalar-pwa',
    'modal-link-solicitacao',
  ].forEach((id) => {
    const modal = document.getElementById(id);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) fecharModal(id);
      });
    }
  });

  // Botões principais
  document
    .getElementById('btn-nova-demanda')
    ?.addEventListener('click', abrirModalNovaDemanda);
  document
    .getElementById('fab-nova-demanda')
    ?.addEventListener('click', abrirModalNovaDemanda);
  document
    .getElementById('btn-vazio-nova')
    ?.addEventListener('click', abrirModalNovaDemanda);

  document.getElementById('btn-vazio-limpar')?.addEventListener('click', () => {
    estado.filtroStatus = 'todos';
    estado.apenasAtrasadas = false;
    estado.filtroSetor = 'todos';
    estado.filtroPrioridade = 'todas';
    estado.busca = '';
    document.getElementById('campo-busca').value = '';
    document.getElementById('filtro-prioridade').value = 'todas';
    document.getElementById('btn-limpar-busca').classList.add('hidden');
    renderizar();
  });

  document.getElementById('btn-tema')?.addEventListener('click', alternarTema);
  document
    .getElementById('btn-link-solicitacao')
    ?.addEventListener('click', () => {
      const info = gerarLinkSolicitacao();
      const input = document.getElementById('input-link-solicitacao');
      const linkAbrir = document.getElementById('link-abrir-formulario');
      const aviso = document.getElementById('aviso-link-local');

      if (input) input.value = info.url;
      if (linkAbrir) linkAbrir.href = info.url;
      if (aviso) {
        aviso.classList.toggle('hidden', !info.ehLocalhost && info.firebaseConfigurado);
      }
      abrirModal('modal-link-solicitacao');
    });

  document
    .getElementById('btn-copiar-link-solicitacao')
    ?.addEventListener('click', async () => {
      const input = document.getElementById('input-link-solicitacao');
      if (!input || !input.value) return;
      try {
        await navigator.clipboard.writeText(input.value);
        mostrarToast('Link de solicitação copiado!');
      } catch {
        input.select();
        document.execCommand('copy');
        mostrarToast('Link de solicitação copiado!');
      }
    });

  document
    .getElementById('btn-config-firebase')
    ?.addEventListener('click', abrirModalFirebase);
  document
    .getElementById('status-conexao')
    ?.addEventListener('click', abrirModalFirebase);
  document
    .getElementById('btn-banner-configurar')
    ?.addEventListener('click', abrirModalFirebase);
  document
    .getElementById('btn-banner-reconectar')
    ?.addEventListener('click', reconectarBanco);
  document.getElementById('btn-banner-fechar')?.addEventListener('click', () => {
    estado.bannerDispensado = true;
    document.getElementById('banner-firebase')?.classList.add('hidden');
  });

  // KPIs clicáveis
  document.querySelectorAll('[data-kpi-filtro]').forEach((card) => {
    card.addEventListener('click', () => {
      estado.filtroStatus = card.dataset.kpiFiltro;
      estado.apenasAtrasadas = false;
      renderizar();
    });
  });

  document.getElementById('kpi-atrasadas')?.addEventListener('click', () => {
    estado.apenasAtrasadas = !estado.apenasAtrasadas;
    if (estado.apenasAtrasadas) estado.filtroStatus = 'todos';
    renderizar();
  });

  // Filtros
  document.querySelectorAll('.btn-filtro').forEach((btn) => {
    btn.addEventListener('click', () => {
      estado.filtroStatus = btn.dataset.filtro;
      renderizar();
    });
  });

  document
    .getElementById('btn-filtro-atrasadas')
    ?.addEventListener('click', () => {
      estado.apenasAtrasadas = !estado.apenasAtrasadas;
      renderizar();
    });

  document.getElementById('filtro-setor')?.addEventListener('change', (e) => {
    estado.filtroSetor = e.target.value;
    renderizar();
  });

  document
    .getElementById('filtro-prioridade')
    ?.addEventListener('change', (e) => {
      estado.filtroPrioridade = e.target.value;
      renderizar();
    });

  document.getElementById('ordenacao')?.addEventListener('change', (e) => {
    estado.ordenacao = e.target.value;
    renderizar();
  });

  const campoBusca = document.getElementById('campo-busca');
  const btnLimparBusca = document.getElementById('btn-limpar-busca');
  campoBusca?.addEventListener('input', (e) => {
    estado.busca = e.target.value;
    btnLimparBusca?.classList.toggle('hidden', !estado.busca);
    renderizar();
  });
  btnLimparBusca?.addEventListener('click', () => {
    estado.busca = '';
    campoBusca.value = '';
    btnLimparBusca.classList.add('hidden');
    renderizar();
  });

  // Alternar Cards | Kanban
  document.getElementById('btn-view-cards')?.addEventListener('click', () => {
    estado.viewMode = 'cards';
    localStorage.setItem('iep_view_mode', 'cards');
    renderizar();
  });
  document.getElementById('btn-view-kanban')?.addEventListener('click', () => {
    estado.viewMode = 'kanban';
    localStorage.setItem('iep_view_mode', 'kanban');
    renderizar();
  });

  // Delegação de ações nos containers de Cards e Kanban
  const tratarCliqueContainer = (e) => {
    const botao = e.target.closest('[data-action]');
    if (!botao || botao.tagName === 'SELECT') return;
    const { action, id } = botao.dataset;
    if (!id) return;

    if (action === 'editar') abrirModalEditarDemanda(id);
    if (action === 'historico') abrirModalHistorico(id);
    if (action === 'excluir') {
      estado.idParaExcluir = id;
      abrirModal('modal-excluir');
    }
  };

  const tratarMudancaContainer = (e) => {
    const select = e.target.closest('select[data-action]');
    if (!select) return;
    if (select.dataset.action === 'status') {
      alterarStatusDemanda(select.dataset.id, select.value);
    } else if (select.dataset.action === 'prioridade') {
      alterarPrioridadeDemanda(select.dataset.id, select.value);
    }
  };

  ['lista-demandas', 'quadro-kanban'].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener('click', tratarCliqueContainer);
    el?.addEventListener('change', tratarMudancaContainer);
  });

  // Salvar demanda (criar ou editar)
  document.getElementById('form-demanda')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('demanda-id').value;
    const titulo = document.getElementById('demanda-titulo').value.trim();
    const status = document.getElementById('demanda-status').value;
    const prioridade = document.getElementById('demanda-prioridade').value;
    const solicitante = document.getElementById('demanda-solicitante').value.trim();
    const dataSolicitacao = document.getElementById('demanda-data-solicitacao').value;
    const prazo = document.getElementById('demanda-prazo').value;
    const responsavel = document.getElementById('demanda-responsavel').value.trim();
    const descricao = document.getElementById('demanda-descricao').value.trim();

    if (!titulo) return;

    try {
      if (id) {
        const anterior = estado.demandas.find((d) => d.id === id);
        const autor = localStorage.getItem('iep_autor_padrao') || 'Equipe';
        const mudouStatus = anterior && anterior.status !== status;
        const registro = {
          id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          tipo: mudouStatus ? 'status' : 'edicao',
          texto: mudouStatus
            ? `Demanda editada e status alterado de "${anterior.status}" para "${status}".`
            : 'Dados da demanda atualizados.',
          autor,
          criadoEmMs: Date.now(),
        };
        const res = await atualizarDemanda(
          id,
          { titulo, status, prioridade, solicitante, dataSolicitacao, prazo, responsavel, descricao },
          registro
        );
        mostrarToast(
          res.modo === 'nuvem'
            ? 'Demanda atualizada no Firestore!'
            : 'Demanda atualizada localmente!'
        );
      } else {
        const autor = localStorage.getItem('iep_autor_padrao') || 'Equipe';
        const res = await criarDemanda(
          { titulo, status, prioridade, solicitante, dataSolicitacao, prazo, responsavel, descricao },
          autor
        );
        mostrarToast(
          res.modo === 'nuvem'
            ? 'Nova demanda salva no Firestore!'
            : 'Nova demanda salva localmente!'
        );
      }
      fecharModal('modal-demanda');
    } catch (erro) {
      console.error('Erro ao salvar demanda:', erro);
      mostrarToast('Erro ao salvar demanda. Verifique o Firebase.', 'erro');
    }
  });

  // Novo andamento / comentário
  document.getElementById('form-andamento')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('historico-demanda-id').value;
    const autor = document.getElementById('andamento-autor').value.trim() || 'Equipe';
    const texto = document.getElementById('andamento-texto').value.trim();
    if (!id || !texto) return;

    localStorage.setItem('iep_autor_padrao', autor);
    try {
      await adicionarAndamento(id, { texto, autor, tipo: 'comentario' });
      document.getElementById('andamento-texto').value = '';
      mostrarToast('Andamento registrado!');
    } catch (erro) {
      console.error('Erro ao registrar andamento:', erro);
      mostrarToast('Erro ao registrar andamento.', 'erro');
    }
  });

  // Confirmar exclusão
  document
    .getElementById('btn-confirmar-exclusao')
    ?.addEventListener('click', async () => {
      if (!estado.idParaExcluir) return;
      try {
        const res = await excluirDemanda(estado.idParaExcluir);
        mostrarToast(
          res.modo === 'nuvem'
            ? 'Demanda excluída do Firestore.'
            : 'Demanda excluída localmente.'
        );
      } catch (erro) {
        console.error('Erro ao excluir:', erro);
        mostrarToast('Erro ao excluir demanda.', 'erro');
      } finally {
        estado.idParaExcluir = null;
        fecharModal('modal-excluir');
      }
    });

  // Modal Firebase: colar snippet preenche os inputs automaticamente
  document.getElementById('fb-snippet')?.addEventListener('input', (e) => {
    const extraido = extrairConfigDeTexto(e.target.value);
    if (!extraido) return;
    if (extraido.apiKey) document.getElementById('fb-apiKey').value = extraido.apiKey;
    if (extraido.projectId)
      document.getElementById('fb-projectId').value = extraido.projectId;
    if (extraido.authDomain)
      document.getElementById('fb-authDomain').value = extraido.authDomain;
    if (extraido.appId) document.getElementById('fb-appId').value = extraido.appId;
  });

  document.getElementById('form-firebase')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const snippetExtra = extrairConfigDeTexto(
      document.getElementById('fb-snippet').value
    );
    const config = {
      ...(snippetExtra || {}),
      apiKey: document.getElementById('fb-apiKey').value.trim(),
      projectId: document.getElementById('fb-projectId').value.trim(),
      authDomain: document.getElementById('fb-authDomain').value.trim(),
      appId: document.getElementById('fb-appId').value.trim(),
    };

    if (!config.apiKey || !config.projectId) {
      mostrarToast('Informe ao menos apiKey e projectId.', 'erro');
      return;
    }

    salvarFirebaseConfigLocal(config);
    estado.bannerDispensado = false;
    fecharModal('modal-firebase');
    await reconectarBanco();
    mostrarToast('Configuração salva! Conectando ao Firestore...');
  });

  document.getElementById('btn-fb-modo-local')?.addEventListener('click', async () => {
    limparFirebaseConfigLocal();
    fecharModal('modal-firebase');
    await reconectarBanco();
    mostrarToast('Operando em Modo Local.');
  });

  document.getElementById('btn-importar-rtdb')?.addEventListener('click', async () => {
    const projectId =
      document.getElementById('fb-projectId')?.value.trim() || 'demandas-agil';
    const url = `https://${encodeURIComponent(projectId)}-default-rtdb.firebaseio.com/demandas.json`;
    try {
      const resp = await fetch(url);
      if (resp.status === 401 || resp.status === 403) {
        mostrarToast(
          'Realtime Database bloqueado por regras. Exporte o JSON no Console e use Relatórios > Importar Backup.',
          'info'
        );
        return;
      }
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const dados = await resp.json();
      const lista = converterDadosRTDBParaLista(dados);
      if (lista.length === 0) {
        mostrarToast('Nenhuma demanda encontrada no Realtime Database.', 'info');
        return;
      }
      const qtd = await importarDemandasEmLote(lista);
      fecharModal('modal-firebase');
      mostrarToast(`${qtd} demanda(s) migrada(s) do Realtime Database!`);
    } catch (erro) {
      console.warn('Falha ao migrar do Realtime Database:', erro);
      mostrarToast(
        'Não foi possível acessar o Realtime DB direto. Exporte o JSON lá e use Relatórios > Importar Backup.',
        'erro'
      );
    }
  });

  // Dropdown Exportar / Relatórios
  const btnMenuExportar = document.getElementById('btn-menu-exportar');
  const dropdownExportar = document.getElementById('dropdown-exportar');
  btnMenuExportar?.addEventListener('click', (e) => {
    e.stopPropagation();
    const aberto = !dropdownExportar.classList.contains('hidden');
    dropdownExportar.classList.toggle('hidden', aberto);
    btnMenuExportar.setAttribute('aria-expanded', String(!aberto));
  });

  document.addEventListener('click', (e) => {
    if (
      dropdownExportar &&
      !dropdownExportar.classList.contains('hidden') &&
      !dropdownExportar.contains(e.target) &&
      e.target !== btnMenuExportar
    ) {
      dropdownExportar.classList.add('hidden');
      btnMenuExportar?.setAttribute('aria-expanded', 'false');
    }
  });

  document.getElementById('btn-exportar-csv')?.addEventListener('click', () => {
    dropdownExportar?.classList.add('hidden');
    const filtradas = obterDemandasFiltradas();
    exportarCSV(filtradas);
    mostrarToast(`Planilha CSV gerada (${filtradas.length} registro(s)).`);
  });

  document.getElementById('btn-imprimir-pdf')?.addEventListener('click', () => {
    dropdownExportar?.classList.add('hidden');
    const filtradas = obterDemandasFiltradas();
    const partes = [
      estado.filtroStatus === 'todos' ? 'Todos os status' : estado.filtroStatus,
    ];
    if (estado.apenasAtrasadas) partes.push('Apenas atrasadas');
    if (estado.filtroSetor !== 'todos') partes.push(`Setor: ${estado.filtroSetor}`);
    if (estado.filtroPrioridade !== 'todas')
      partes.push(`Prioridade: ${estado.filtroPrioridade}`);
    prepararEImprimirPDF(filtradas, partes.join(' • '), calcularMetricas());
  });

  document.getElementById('btn-exportar-json')?.addEventListener('click', () => {
    dropdownExportar?.classList.add('hidden');
    exportarBackupJSON(estado.demandas);
    mostrarToast('Backup JSON baixado!');
  });

  const inputImportar = document.getElementById('input-importar-json');
  document.getElementById('btn-importar-json')?.addEventListener('click', () => {
    dropdownExportar?.classList.add('hidden');
    inputImportar?.click();
  });

  inputImportar?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    inputImportar.value = '';
    if (!file) return;
    try {
      const lista = await lerArquivoBackupJSON(file);
      const qtd = await importarDemandasEmLote(lista);
      mostrarToast(`${qtd} demanda(s) importada(s) com sucesso!`);
    } catch (erro) {
      console.error('Erro ao importar JSON:', erro);
      mostrarToast('Arquivo JSON inválido.', 'erro');
    }
  });

  // Atalhos de teclado
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      fecharTodosModais();
      dropdownExportar?.classList.add('hidden');
      return;
    }

    const tag = (e.target?.tagName || '').toUpperCase();
    const digitando =
      tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;
    if (digitando) return;

    if (e.key === '/') {
      e.preventDefault();
      campoBusca?.focus();
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      abrirModalNovaDemanda();
    }
  });
}

function configurarPWA() {
  const btnInstalar = document.getElementById('btn-instalar-pwa');
  const txtInstalar = document.getElementById('texto-btn-instalar');

  const atualizarBotaoPWA = ({ instalado, promptDisponivel }) => {
    if (!btnInstalar || !txtInstalar) return;
    if (instalado) {
      txtInstalar.textContent = 'App Instalado';
      btnInstalar.classList.add('opacity-80');
    } else if (promptDisponivel) {
      txtInstalar.textContent = 'Instalar App';
      btnInstalar.classList.remove('opacity-80');
    } else {
      txtInstalar.textContent = 'Baixar App';
    }
  };

  iniciarPWA({
    onEstadoInstalacao: atualizarBotaoPWA,
    onInstalado: () => mostrarToast('Aplicativo instalado com sucesso!'),
  });

  btnInstalar?.addEventListener('click', () => {
    acionarInstalacaoPWA(abrirModalAjudaPWA, atualizarBotaoPWA);
  });
}

// Inicialização da aplicação
registrarEventos();
configurarPWA();
renderizar();

iniciarBanco({
  onDados: (lista) => {
    estado.demandas = lista;
    renderizar();
  },
  onStatus: (status) => {
    atualizarIndicadorConexao(status);
  },
  onErro: (msg, tipo = 'erro') => {
    mostrarToast(msg, tipo);
  },
});

// Suporte a shortcut do PWA (?acao=nova)
const params = new URLSearchParams(window.location.search);
if (params.get('acao') === 'nova') {
  abrirModalNovaDemanda();
}

import { enviarSolicitacaoExterna } from './db.js';
import { obterFirebaseConfig, configFirebaseValida } from './firebase-config.js';
import { escaparHTML, formatarDataHoraBR } from './ui.js';

const badge = document.getElementById('badge-destino-req');
const cardFormulario = document.getElementById('card-formulario');
const cardSucesso = document.getElementById('card-sucesso');
const form = document.getElementById('form-solicitacao');
const btnEnviar = document.getElementById('btn-enviar-solicitacao');
const erroBox = document.getElementById('erro-solicitacao');
const resumoBox = document.getElementById('resumo-solicitacao');
const btnNova = document.getElementById('btn-nova-solicitacao');

function atualizarBadgeDestino() {
  if (!badge) return;
  const prontoNuvem = configFirebaseValida(obterFirebaseConfig());
  if (prontoNuvem) {
    badge.className =
      'inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0';
    badge.innerHTML =
      '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Nuvem (Firestore)';
  } else {
    badge.className =
      'inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 shrink-0';
    badge.innerHTML =
      '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Modo Local';
  }
}

atualizarBadgeDestino();

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (erroBox) {
    erroBox.classList.add('hidden');
    erroBox.textContent = '';
  }

  const nome = document.getElementById('req-nome').value.trim();
  const setor = document.getElementById('req-setor').value.trim();
  const titulo = document.getElementById('req-titulo').value.trim();
  const descricao = document.getElementById('req-descricao').value.trim();

  if (!nome || !setor || !descricao) {
    if (erroBox) {
      erroBox.textContent = 'Por favor, preencha seu nome, setor e a descrição da alteração.';
      erroBox.classList.remove('hidden');
    }
    return;
  }

  btnEnviar.disabled = true;
  btnEnviar.textContent = 'Enviando...';

  try {
    const res = await enviarSolicitacaoExterna({ nome, setor, titulo, descricao });
    const d = res.demanda;

    if (resumoBox) {
      resumoBox.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
          <span class="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-800">
            🔴 ${escaparHTML(d.status)}
          </span>
          <span class="text-xs text-slate-500 dark:text-slate-400">
            Registrado em <strong>${escaparHTML(formatarDataHoraBR(d.criadoEmMs))}</strong>
          </span>
        </div>
        <div><span class="text-slate-500 dark:text-slate-400">Solicitante:</span> <strong>${escaparHTML(d.solicitante)}</strong></div>
        <div><span class="text-slate-500 dark:text-slate-400">Setor:</span> <strong>${escaparHTML(d.responsavel)}</strong></div>
        <div><span class="text-slate-500 dark:text-slate-400">Título do card:</span> <strong>${escaparHTML(d.titulo)}</strong></div>
        <div><span class="text-slate-500 dark:text-slate-400">Descrição:</span> <span class="whitespace-pre-line">${escaparHTML(d.descricao)}</span></div>
      `;
    }

    cardFormulario.classList.add('hidden');
    cardSucesso.classList.remove('hidden');
  } catch (erro) {
    console.error('Erro ao enviar solicitação:', erro);
    if (erroBox) {
      if (erro?.code === 'permission-denied') {
        erroBox.textContent =
          'Permissão negada pelo Firebase (permission-denied). O administrador precisa publicar a versão atualizada do arquivo firestore.rules no Console do Firebase.';
      } else {
        const codigo = erro?.code ? ` (${erro.code})` : '';
        erroBox.textContent =
          `Não foi possível enviar sua solicitação para o servidor${codigo}. Verifique a conexão e tente novamente.`;
      }
      erroBox.classList.remove('hidden');
    }
  } finally {
    btnEnviar.disabled = false;
    btnEnviar.textContent = 'Enviar Solicitação';
  }
});

btnNova?.addEventListener('click', () => {
  form?.reset();
  cardSucesso.classList.add('hidden');
  cardFormulario.classList.remove('hidden');
  document.getElementById('req-nome')?.focus();
});

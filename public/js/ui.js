export function escaparHTML(texto) {
  if (texto === null || texto === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(texto);
  return div.innerHTML;
}

export function obterDataHojeISO() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function formatarDataBR(dataISO) {
  if (!dataISO) return '';
  const partes = String(dataISO).split('-');
  if (partes.length !== 3) return dataISO;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function formatarDataHoraBR(ms) {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function avaliarPrazo(prazoISO, status) {
  if (status === 'Concluído') {
    return {
      categoria: 'concluida',
      label: prazoISO ? 'Concluído' : 'Sem prazo',
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    };
  }

  if (!prazoISO) {
    return {
      categoria: 'semPrazo',
      label: 'Sem prazo',
      badgeClass:
        'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
    };
  }

  const hojeISO = obterDataHojeISO();
  const dtHoje = new Date(`${hojeISO}T00:00:00`);
  const dtPrazo = new Date(`${prazoISO}T00:00:00`);
  const diffDias = Math.round((dtPrazo - dtHoje) / (1000 * 60 * 60 * 24));

  if (diffDias < 0) {
    const dias = Math.abs(diffDias);
    return {
      categoria: 'atrasada',
      label: `Atrasada (${dias}d)`,
      badgeClass:
        'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-800',
    };
  }

  if (diffDias === 0) {
    return {
      categoria: 'hoje',
      label: 'Vence hoje',
      badgeClass:
        'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-800',
    };
  }

  if (diffDias <= 3) {
    return {
      categoria: 'proxima',
      label: `Vence em ${diffDias}d`,
      badgeClass:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    };
  }

  return {
    categoria: 'emDia',
    label: 'No prazo',
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
}

export function obterEstiloPrioridade(prioridade) {
  switch (prioridade) {
    case 'Urgente':
      return {
        peso: 4,
        badge:
          'bg-rose-600 text-white border-rose-700 dark:bg-rose-700 dark:border-rose-600',
        icone: '🔥',
      };
    case 'Alta':
      return {
        peso: 3,
        badge:
          'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800',
        icone: '▲',
      };
    case 'Baixa':
      return {
        peso: 1,
        badge:
          'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        icone: '▼',
      };
    case 'Média':
    default:
      return {
        peso: 2,
        badge:
          'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800',
        icone: '●',
      };
  }
}

export function obterEstiloStatus(status) {
  switch (status) {
    case 'A solicitar':
      return {
        select:
          'bg-rose-50 text-rose-700 border-rose-200 focus:ring-rose-500 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
        bordaCard: 'border-l-4 border-l-rose-500',
        dot: 'bg-rose-500',
      };
    case 'Aguardando retorno':
      return {
        select:
          'bg-amber-50 text-amber-800 border-amber-200 focus:ring-amber-500 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
        bordaCard: 'border-l-4 border-l-amber-500',
        dot: 'bg-amber-500',
      };
    case 'Concluído':
      return {
        select:
          'bg-emerald-50 text-emerald-700 border-emerald-200 focus:ring-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
        bordaCard: 'border-l-4 border-l-emerald-600',
        dot: 'bg-emerald-500',
      };
    default:
      return {
        select:
          'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
        bordaCard: 'border-l-4 border-l-slate-400',
        dot: 'bg-slate-400',
      };
  }
}

export function renderizarCards(demandasFiltradas) {
  return demandasFiltradas
    .map((demanda) => {
      const estilo = obterEstiloStatus(demanda.status);
      const prio = obterEstiloPrioridade(demanda.prioridade);
      const prazoInfo = avaliarPrazo(demanda.prazo, demanda.status);
      const concluida = demanda.status === 'Concluído';
      const atrasada = prazoInfo.categoria === 'atrasada';
      const qtdHistorico = Array.isArray(demanda.historico) ? demanda.historico.length : 0;

      return `
        <article data-card-id="${escaparHTML(demanda.id)}" class="animate-card bg-white dark:bg-slate-900 rounded-2xl border ${
          atrasada
            ? 'border-rose-300 dark:border-rose-800/80 ring-1 ring-rose-200/70 dark:ring-rose-900/50'
            : 'border-slate-200 dark:border-slate-800'
        } ${estilo.bordaCard} p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <select
                  data-action="prioridade"
                  data-id="${escaparHTML(demanda.id)}"
                  aria-label="Definir nível de prioridade"
                  title="Alterar prioridade"
                  class="text-[11px] font-semibold px-2 py-1 rounded-md border ${prio.badge} cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-600 transition-colors"
                >
                  <option value="Baixa" ${demanda.prioridade === 'Baixa' ? 'selected' : ''}>▼ Baixa</option>
                  <option value="Média" ${(demanda.prioridade || 'Média') === 'Média' ? 'selected' : ''}>● Média</option>
                  <option value="Alta" ${demanda.prioridade === 'Alta' ? 'selected' : ''}>▲ Alta</option>
                  <option value="Urgente" ${demanda.prioridade === 'Urgente' ? 'selected' : ''}>🔥 Urgente</option>
                </select>
                ${
                  demanda.prazo
                    ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${prazoInfo.badgeClass}">
                        ${escaparHTML(prazoInfo.label)}
                      </span>`
                    : ''
                }
                ${
                  demanda.origem === 'formulario'
                    ? `<span class="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Via formulário
                      </span>`
                    : ''
                }
              </div>

              <select
                data-action="status"
                data-id="${escaparHTML(demanda.id)}"
                aria-label="Alterar status da demanda"
                class="shrink-0 text-xs font-semibold px-2.5 py-1.5 rounded-xl border ${estilo.select} cursor-pointer focus:outline-none focus:ring-2 transition-colors"
              >
                <option value="A solicitar" ${demanda.status === 'A solicitar' ? 'selected' : ''}>🔴 A solicitar</option>
                <option value="Aguardando retorno" ${demanda.status === 'Aguardando retorno' ? 'selected' : ''}>🟡 Aguardando retorno</option>
                <option value="Concluído" ${demanda.status === 'Concluído' ? 'selected' : ''}>🟢 Concluído</option>
              </select>
            </div>

            <div>
              <h3 class="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug ${
                concluida ? 'line-through text-slate-400 dark:text-slate-500' : ''
              }">
                ${escaparHTML(demanda.titulo)}
              </h3>

              ${
                demanda.descricao
                  ? `<p class="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">${escaparHTML(
                      demanda.descricao
                    )}</p>`
                  : ''
              }
            </div>
          </div>

          <div class="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div class="flex flex-wrap items-center gap-2.5">
              ${
                demanda.solicitante
                  ? `<span class="inline-flex items-center gap-1 font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-lg">
                      Solicitante: <strong>${escaparHTML(demanda.solicitante)}</strong>
                    </span>`
                  : ''
              }

              ${
                demanda.responsavel
                  ? `<span class="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                      <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      ${escaparHTML(demanda.responsavel)}
                    </span>`
                  : ''
              }

              ${
                demanda.dataSolicitacao || demanda.criadoEm
                  ? `<span class="inline-flex items-center gap-1">
                      <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Criado em: <strong class="text-slate-700 dark:text-slate-200">${
                        demanda.dataSolicitacao
                          ? formatarDataBR(demanda.dataSolicitacao)
                          : escaparHTML(demanda.criadoEm)
                      }</strong>
                    </span>`
                  : ''
              }

              ${
                demanda.prazo
                  ? `<span class="inline-flex items-center gap-1">
                      <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      Prazo: <strong class="${
                        atrasada
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-200'
                      }">${formatarDataBR(demanda.prazo)}</strong>
                    </span>`
                  : ''
              }
            </div>

            <div class="flex items-center gap-1 ml-auto">
              <button
                type="button"
                data-action="historico"
                data-id="${escaparHTML(demanda.id)}"
                title="Ver histórico e andamentos"
                class="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 rounded-lg transition-colors cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
                <span>${qtdHistorico}</span>
              </button>

              <button
                type="button"
                data-action="editar"
                data-id="${escaparHTML(demanda.id)}"
                title="Editar demanda"
                class="p-1.5 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 rounded-lg transition-colors cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </button>

              <button
                type="button"
                data-action="excluir"
                data-id="${escaparHTML(demanda.id)}"
                title="Excluir demanda"
                class="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg transition-colors cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

export function renderizarKanban(demandasFiltradas) {
  const colunas = [
    {
      status: 'A solicitar',
      titulo: 'A solicitar',
      corHeader: 'border-rose-500 text-rose-700 dark:text-rose-300',
      dot: 'bg-rose-500',
    },
    {
      status: 'Aguardando retorno',
      titulo: 'Aguardando retorno',
      corHeader: 'border-amber-500 text-amber-700 dark:text-amber-300',
      dot: 'bg-amber-500',
    },
    {
      status: 'Concluído',
      titulo: 'Concluído',
      corHeader: 'border-emerald-600 text-emerald-700 dark:text-emerald-300',
      dot: 'bg-emerald-500',
    },
  ];

  return colunas
    .map((col) => {
      const itens = demandasFiltradas.filter((d) => d.status === col.status);
      const cardsHTML = itens
        .map((demanda) => {
          const prio = obterEstiloPrioridade(demanda.prioridade);
          const prazoInfo = avaliarPrazo(demanda.prazo, demanda.status);
          const estilo = obterEstiloStatus(demanda.status);
          const qtdHistorico = Array.isArray(demanda.historico)
            ? demanda.historico.length
            : 0;

          return `
            <article
              draggable="true"
              data-kanban-card="true"
              data-id="${escaparHTML(demanda.id)}"
              class="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 ${
                estilo.bordaCard
              } p-3.5 shadow-sm hover:shadow-md transition-all cursor-grab active:cursor-grabbing space-y-2.5"
            >
              <div class="flex items-center justify-between gap-2">
                <select
                  data-action="prioridade"
                  data-id="${escaparHTML(demanda.id)}"
                  aria-label="Definir prioridade"
                  class="text-[10px] font-semibold px-1.5 py-0.5 rounded border ${prio.badge} cursor-pointer focus:outline-none"
                >
                  <option value="Baixa" ${demanda.prioridade === 'Baixa' ? 'selected' : ''}>▼ Baixa</option>
                  <option value="Média" ${(demanda.prioridade || 'Média') === 'Média' ? 'selected' : ''}>● Média</option>
                  <option value="Alta" ${demanda.prioridade === 'Alta' ? 'selected' : ''}>▲ Alta</option>
                  <option value="Urgente" ${demanda.prioridade === 'Urgente' ? 'selected' : ''}>🔥 Urgente</option>
                </select>
                ${
                  demanda.prazo
                    ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded border ${prazoInfo.badgeClass}">
                        ${escaparHTML(prazoInfo.label)}
                      </span>`
                    : ''
                }
              </div>

              <h4 class="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug ${
                demanda.status === 'Concluído'
                  ? 'line-through text-slate-400 dark:text-slate-500'
                  : ''
              }">
                ${escaparHTML(demanda.titulo)}
              </h4>

              ${
                demanda.solicitante || demanda.responsavel
                  ? `<div class="text-xs text-slate-600 dark:text-slate-300 font-medium space-y-0.5">
                      ${demanda.solicitante ? `<div>🙋 ${escaparHTML(demanda.solicitante)}</div>` : ''}
                      ${demanda.responsavel ? `<div>🏢 ${escaparHTML(demanda.responsavel)}</div>` : ''}
                    </div>`
                  : ''
              }

              <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <select
                  data-action="status"
                  data-id="${escaparHTML(demanda.id)}"
                  aria-label="Mover status"
                  class="text-[11px] font-semibold px-2 py-1 rounded-lg border ${estilo.select} cursor-pointer focus:outline-none"
                >
                  <option value="A solicitar" ${demanda.status === 'A solicitar' ? 'selected' : ''}>A solicitar</option>
                  <option value="Aguardando retorno" ${demanda.status === 'Aguardando retorno' ? 'selected' : ''}>Aguardando</option>
                  <option value="Concluído" ${demanda.status === 'Concluído' ? 'selected' : ''}>Concluído</option>
                </select>

                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    data-action="historico"
                    data-id="${escaparHTML(demanda.id)}"
                    title="Andamentos"
                    class="px-1.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 rounded cursor-pointer"
                  >
                    💬 ${qtdHistorico}
                  </button>
                  <button
                    type="button"
                    data-action="editar"
                    data-id="${escaparHTML(demanda.id)}"
                    title="Editar"
                    class="p-1 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 rounded cursor-pointer"
                  >
                    ✏️
                  </button>
                </div>
              </div>
            </article>
          `;
        })
        .join('');

      return `
        <div
          data-kanban-col="${escaparHTML(col.status)}"
          class="bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-col gap-3 min-h-[340px] transition-colors"
        >
          <div class="flex items-center justify-between px-1 pb-2 border-b-2 ${col.corHeader}">
            <div class="flex items-center gap-2 font-bold text-sm">
              <span class="w-2.5 h-2.5 rounded-full ${col.dot}"></span>
              <span>${escaparHTML(col.titulo)}</span>
            </div>
            <span class="text-xs font-bold px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
              ${itens.length}
            </span>
          </div>

          <div class="flex flex-col gap-2.5 flex-1">
            ${
              cardsHTML ||
              `<div class="flex-1 flex items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6">
                Arraste uma demanda para "${escaparHTML(col.titulo)}"
              </div>`
            }
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderizarTimeline(demanda) {
  const historico = Array.isArray(demanda?.historico) ? [...demanda.historico] : [];
  if (historico.length === 0) {
    return `
      <div class="text-center py-6 text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
        Nenhum andamento registrado ainda. Adicione o primeiro comentário abaixo.
      </div>
    `;
  }

  historico.sort((a, b) => (b.criadoEmMs || 0) - (a.criadoEmMs || 0));

  const iconesPorTipo = {
    criacao: { icon: '✨', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
    status: { icon: '🔄', badge: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
    edicao: { icon: '📝', badge: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' },
    comentario: { icon: '💬', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  };

  return historico
    .map((item) => {
      const visual = iconesPorTipo[item.tipo] || iconesPorTipo.comentario;
      return `
        <div class="flex gap-3 items-start p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
          <div class="w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 ${visual.badge}">
            ${visual.icon}
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <strong class="text-slate-700 dark:text-slate-200">${escaparHTML(item.autor || 'Equipe')}</strong>
              <span>${escaparHTML(formatarDataHoraBR(item.criadoEmMs))}</span>
            </div>
            <p class="mt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line break-words">
              ${escaparHTML(item.texto)}
            </p>
          </div>
        </div>
      `;
    })
    .join('');
}

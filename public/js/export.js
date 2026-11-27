import { escaparHTML, formatarDataBR, avaliarPrazo } from './ui.js';

function escaparCelulaCSV(valor) {
  const texto = String(valor ?? '').replace(/\r?\n/g, ' ');
  if (texto.includes(';') || texto.includes('"')) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

function dispararDownload(conteudo, nomeArquivo, tipoMime) {
  const blob = new Blob([conteudo], { type: tipoMime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportarCSV(demandasFiltradas) {
  const cabecalho = [
    'Título',
    'Status',
    'Prioridade',
    'Solicitante',
    'Setor / Responsável',
    'Data Solicitação',
    'Prazo',
    'Situação Prazo',
    'Detalhes / Observações',
    'Qtd Andamentos',
    'Último Andamento',
    'Criado Em',
  ];

  const linhas = demandasFiltradas.map((d) => {
    const prazoInfo = avaliarPrazo(d.prazo, d.status);
    const historico = Array.isArray(d.historico) ? d.historico : [];
    const ultimo = historico.length > 0 ? historico[historico.length - 1].texto : '';

    return [
      d.titulo,
      d.status,
      d.prioridade || 'Média',
      d.solicitante || '',
      d.responsavel || '',
      formatarDataBR(d.dataSolicitacao),
      formatarDataBR(d.prazo),
      prazoInfo.label,
      d.descricao || '',
      historico.length,
      ultimo,
      d.criadoEm || '',
    ]
      .map(escaparCelulaCSV)
      .join(';');
  });

  const conteudo = '\uFEFF' + [cabecalho.join(';'), ...linhas].join('\r\n');
  const hoje = new Date().toISOString().slice(0, 10);
  dispararDownload(conteudo, `demandas-iep-${hoje}.csv`, 'text/csv;charset=utf-8;');
}

export function exportarBackupJSON(todasDemandas) {
  const payload = {
    versao: 2,
    exportadoEm: new Date().toISOString(),
    total: todasDemandas.length,
    demandas: todasDemandas,
  };
  const hoje = new Date().toISOString().slice(0, 10);
  dispararDownload(
    JSON.stringify(payload, null, 2),
    `backup-demandas-iep-${hoje}.json`,
    'application/json;charset=utf-8;'
  );
}

export function converterDadosRTDBParaLista(parsed) {
  if (!parsed || typeof parsed !== 'object') return [];

  if (Array.isArray(parsed)) {
    return parsed;
  }

  if (Array.isArray(parsed.demandas)) {
    return parsed.demandas;
  }

  const mapa =
    parsed.demandas && typeof parsed.demandas === 'object'
      ? parsed.demandas
      : parsed;

  return Object.entries(mapa)
    .filter(([, valor]) => valor && typeof valor === 'object' && valor.titulo)
    .map(([id, item]) => ({
      ...item,
      id,
      criadoEmMs:
        typeof item.criadoEmMs === 'number'
          ? item.criadoEmMs
          : typeof item.timestamp === 'number'
          ? item.timestamp
          : Date.now(),
    }));
}

export async function lerArquivoBackupJSON(file) {
  const texto = await file.text();
  const parsed = JSON.parse(texto);
  const lista = converterDadosRTDBParaLista(parsed);
  if (lista.length > 0 || Array.isArray(parsed) || Array.isArray(parsed?.demandas)) {
    return lista;
  }
  throw new Error('Formato de backup inválido. Esperada uma lista de demandas.');
}

export function prepararEImprimirPDF(demandasFiltradas, resumoFiltros, metricas) {
  const container = document.getElementById('area-impressao');
  if (!container) return;

  const agora = new Date().toLocaleString('pt-BR');

  const linhasHTML = demandasFiltradas
    .map((d) => {
      const prazoInfo = avaliarPrazo(d.prazo, d.status);
      const historico = Array.isArray(d.historico) ? d.historico : [];
      const ultimo = historico.length > 0 ? historico[historico.length - 1] : null;
      return `
        <tr>
          <td>
            <strong>${escaparHTML(d.titulo)}</strong>
            ${d.descricao ? `<div class="print-desc">${escaparHTML(d.descricao)}</div>` : ''}
            ${ultimo ? `<div class="print-last">Último andamento: ${escaparHTML(ultimo.texto)}</div>` : ''}
          </td>
          <td>${escaparHTML(d.status)}</td>
          <td>${escaparHTML(d.prioridade || 'Média')}</td>
          <td>
            ${escaparHTML(d.responsavel || '—')}
            ${d.solicitante ? `<div class="print-desc">Solicitante: ${escaparHTML(d.solicitante)}</div>` : ''}
          </td>
          <td>${escaparHTML(formatarDataBR(d.dataSolicitacao) || '—')}</td>
          <td>
            ${escaparHTML(formatarDataBR(d.prazo) || '—')}
            ${d.prazo ? `<div class="print-prazo">${escaparHTML(prazoInfo.label)}</div>` : ''}
          </td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="print-header">
      <div>
        <h1>Controle de Demandas — Padrão IEP</h1>
        <p>Relatório de Solicitações • Filtros: ${escaparHTML(resumoFiltros)}</p>
      </div>
      <div class="print-meta">
        <div>Emitido em: ${escaparHTML(agora)}</div>
        <div>Registros listados: <strong>${demandasFiltradas.length}</strong></div>
      </div>
    </div>

    <div class="print-kpis">
      <div><span>Total Geral</span><strong>${metricas.total}</strong></div>
      <div><span>A solicitar</span><strong>${metricas.solicitar}</strong></div>
      <div><span>Aguardando retorno</span><strong>${metricas.aguardando}</strong></div>
      <div><span>Concluído</span><strong>${metricas.concluido}</strong></div>
      <div><span>Atrasadas</span><strong>${metricas.atrasadas}</strong></div>
    </div>

    <table class="print-table">
      <thead>
        <tr>
          <th>Demanda</th>
          <th>Status</th>
          <th>Prioridade</th>
          <th>Setor / Responsável</th>
          <th>Solicitação</th>
          <th>Prazo</th>
        </tr>
      </thead>
      <tbody>
        ${
          linhasHTML ||
          '<tr><td colspan="6" style="text-align:center;padding:16px;">Nenhuma demanda correspondente aos filtros selecionados.</td></tr>'
        }
      </tbody>
    </table>
  `;

  window.print();
}

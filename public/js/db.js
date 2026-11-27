import { initializeApp, getApps, deleteApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  arrayUnion,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

import { obterFirebaseConfig, configFirebaseValida } from './firebase-config.js';

const COLECAO_DEMANDAS = 'demandas';
const CHAVE_LOCAL = 'iep_demandas_local_v2';

let appInstance = null;
let dbInstance = null;
let unsubscribeSnapshot = null;
let modoLocal = true;
let sincronizandoPendentes = false;
let demandasLocais = [];
let statusAtual = {
  modo: 'conectando',
  online: false,
  mensagem: 'Conectando...',
};

let callbacks = {
  onDados: () => {},
  onStatus: () => {},
  onErro: () => {},
};

function emitirStatus(novoStatus) {
  statusAtual = novoStatus;
  callbacks.onStatus(statusAtual);
}

export function obterStatusConexao() {
  return statusAtual;
}

function normalizarDemanda(id, raw = {}) {
  const criadoEmMs = typeof raw.criadoEmMs === 'number' ? raw.criadoEmMs : Date.now();
  const atualizadoEmMs =
    typeof raw.atualizadoEmMs === 'number' ? raw.atualizadoEmMs : criadoEmMs;

  return {
    id,
    titulo: String(raw.titulo || ''),
    status: raw.status || 'A solicitar',
    prioridade: raw.prioridade || 'Média',
    solicitante: String(raw.solicitante || ''),
    responsavel: String(raw.responsavel || ''),
    origem: raw.origem === 'formulario' ? 'formulario' : 'painel',
    dataSolicitacao: String(raw.dataSolicitacao || ''),
    prazo: String(raw.prazo || ''),
    descricao: String(raw.descricao || ''),
    historico: Array.isArray(raw.historico) ? raw.historico : [],
    criadoEm: String(raw.criadoEm || new Date(criadoEmMs).toLocaleDateString('pt-BR')),
    criadoEmMs,
    atualizadoEmMs,
  };
}

function carregarLocais() {
  try {
    const raw = localStorage.getItem(CHAVE_LOCAL);
    const parsed = raw ? JSON.parse(raw) : [];
    demandasLocais = Array.isArray(parsed)
      ? parsed.map((d) => normalizarDemanda(d.id, d))
      : [];
  } catch (err) {
    console.warn('Erro ao ler localStorage:', err);
    demandasLocais = [];
  }
  demandasLocais.sort((a, b) => b.criadoEmMs - a.criadoEmMs);
  return demandasLocais;
}

function salvarLocais() {
  try {
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify(demandasLocais));
  } catch (err) {
    console.warn('Erro ao salvar no localStorage:', err);
  }
}

async function limparConexaoAnterior() {
  if (unsubscribeSnapshot) {
    unsubscribeSnapshot();
    unsubscribeSnapshot = null;
  }
  dbInstance = null;
  if (appInstance) {
    try {
      await deleteApp(appInstance);
    } catch {
      // Ignora erro se app já tiver sido removido
    }
    appInstance = null;
  } else {
    const apps = getApps();
    for (const a of apps) {
      try {
        await deleteApp(a);
      } catch {
        // Ignora
      }
    }
  }
}

async function sincronizarLocaisParaFirestore() {
  if (!dbInstance || sincronizandoPendentes) return 0;

  let pendentes = [];
  try {
    const raw = localStorage.getItem(CHAVE_LOCAL);
    const parsed = raw ? JSON.parse(raw) : [];
    pendentes = Array.isArray(parsed)
      ? parsed.filter((item) => String(item.id || '').startsWith('local_'))
      : [];
  } catch {
    pendentes = [];
  }

  if (pendentes.length === 0) return 0;

  sincronizandoPendentes = true;
  let migradas = 0;
  try {
    const colRef = collection(dbInstance, COLECAO_DEMANDAS);
    const restantes = [];
    for (const item of pendentes) {
      try {
        const { id, ...dados } = normalizarDemanda(item.id, item);
        await addDoc(colRef, dados);
        migradas += 1;
      } catch (err) {
        console.warn('Falha ao migrar demanda local:', err);
        restantes.push(item);
      }
    }
    if (restantes.length === 0) {
      localStorage.removeItem(CHAVE_LOCAL);
    } else {
      localStorage.setItem(CHAVE_LOCAL, JSON.stringify(restantes));
    }
  } finally {
    sincronizandoPendentes = false;
  }
  return migradas;
}

export async function iniciarBanco(novosCallbacks) {
  if (novosCallbacks) {
    callbacks = { ...callbacks, ...novosCallbacks };
  }
  await reconectarBanco();
}

export async function reconectarBanco() {
  await limparConexaoAnterior();

  const config = obterFirebaseConfig();
  if (!configFirebaseValida(config)) {
    modoLocal = true;
    emitirStatus({
      modo: 'sem-config',
      online: false,
      mensagem: 'Modo Local (Firebase não configurado)',
    });
    callbacks.onDados(carregarLocais());
    return;
  }

  emitirStatus({
    modo: 'conectando',
    online: false,
    mensagem: 'Conectando ao Firestore...',
  });

  try {
    appInstance = initializeApp(config);
    try {
      dbInstance = initializeFirestore(appInstance, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      dbInstance = getFirestore(appInstance);
    }

    const q = query(
      collection(dbInstance, COLECAO_DEMANDAS),
      orderBy('criadoEmMs', 'desc')
    );

    unsubscribeSnapshot = onSnapshot(
      q,
      { includeMetadataChanges: true },
      async (snapshot) => {
        modoLocal = false;

        const estaOffline = snapshot.metadata.fromCache && !navigator.onLine;
        emitirStatus({
          modo: estaOffline ? 'offline-cache' : 'online',
          online: !estaOffline,
          mensagem: estaOffline ? 'Offline (Cache Firestore)' : 'Online (Firestore)',
        });

        const lista = snapshot.docs.map((docSnap) =>
          normalizarDemanda(docSnap.id, docSnap.data())
        );
        callbacks.onDados(lista);

        if (!snapshot.metadata.fromCache) {
          const qtd = await sincronizarLocaisParaFirestore();
          if (qtd > 0) {
            callbacks.onErro(
              `${qtd} demanda(s) local(is) sincronizada(s) com o Firestore!`,
              'info'
            );
          }
        }
      },
      (erro) => {
        console.error('Erro no listener Firestore:', erro);
        modoLocal = true;
        const ehPermissao =
          erro?.code === 'permission-denied' ||
          String(erro?.message || '').toLowerCase().includes('permission');

        emitirStatus({
          modo: ehPermissao ? 'erro-permissao' : 'erro-conexao',
          online: false,
          mensagem: ehPermissao
            ? 'Sem permissão no Firestore (Modo Local)'
            : 'Erro de conexão (Modo Local)',
        });

        callbacks.onDados(carregarLocais());
        callbacks.onErro(
          ehPermissao
            ? 'Permissão negada no Cloud Firestore. Verifique as regras de segurança.'
            : 'Não foi possível conectar ao Cloud Firestore. Operando localmente.',
          'erro'
        );
      }
    );
  } catch (erro) {
    console.error('Erro ao inicializar Firebase:', erro);
    modoLocal = true;
    emitirStatus({
      modo: 'erro-conexao',
      online: false,
      mensagem: 'Configuração inválida (Modo Local)',
    });
    callbacks.onDados(carregarLocais());
    callbacks.onErro('Falha ao iniciar o Firebase. Verifique as credenciais.', 'erro');
  }
}

export async function criarDemanda(dados, autorInicial = 'Equipe') {
  const agora = Date.now();
  const payload = {
    titulo: String(dados.titulo || '').trim(),
    status: dados.status || 'A solicitar',
    prioridade: dados.prioridade || 'Média',
    solicitante: String(dados.solicitante || '').trim(),
    responsavel: String(dados.responsavel || '').trim(),
    origem: dados.origem === 'formulario' ? 'formulario' : 'painel',
    dataSolicitacao: String(dados.dataSolicitacao || ''),
    prazo: String(dados.prazo || ''),
    descricao: String(dados.descricao || '').trim(),
    historico: Array.isArray(dados.historico) && dados.historico.length > 0
      ? dados.historico.slice(0, 100)
      : [
          {
            id: `h_${agora}`,
            tipo: 'criacao',
            texto: `Demanda registrada com status "${dados.status || 'A solicitar'}" e prioridade "${dados.prioridade || 'Média'}".`,
            autor: autorInicial || 'Equipe',
            criadoEmMs: agora,
          },
        ],
    criadoEm: dados.criadoEm || new Date(agora).toLocaleDateString('pt-BR'),
    criadoEmMs: typeof dados.criadoEmMs === 'number' ? dados.criadoEmMs : agora,
    atualizadoEmMs: agora,
  };

  if (modoLocal || !dbInstance) {
    carregarLocais();
    const novo = { id: `local_${agora}_${Math.random().toString(36).slice(2, 6)}`, ...payload };
    demandasLocais.unshift(novo);
    salvarLocais();
    callbacks.onDados([...demandasLocais]);
    return { modo: 'local', id: novo.id };
  }

  const ref = await addDoc(collection(dbInstance, COLECAO_DEMANDAS), payload);
  return { modo: 'nuvem', id: ref.id };
}

export async function atualizarDemanda(id, patch, registroHistorico = null) {
  const agora = Date.now();

  if (modoLocal || !dbInstance || String(id).startsWith('local_')) {
    carregarLocais();
    const idx = demandasLocais.findIndex((d) => d.id === id);
    if (idx === -1) return { modo: 'local' };

    const atual = demandasLocais[idx];
    const historicoAtualizado = registroHistorico
      ? [...(atual.historico || []), registroHistorico].slice(-100)
      : atual.historico || [];

    demandasLocais[idx] = normalizarDemanda(id, {
      ...atual,
      ...patch,
      historico: historicoAtualizado,
      atualizadoEmMs: agora,
    });
    salvarLocais();
    callbacks.onDados([...demandasLocais]);
    return { modo: 'local' };
  }

  const docRef = doc(dbInstance, COLECAO_DEMANDAS, id);
  const updatePayload = {
    ...patch,
    atualizadoEmMs: agora,
  };
  if (registroHistorico) {
    updatePayload.historico = arrayUnion(registroHistorico);
  }
  await updateDoc(docRef, updatePayload);
  return { modo: 'nuvem' };
}

export async function adicionarAndamento(id, { texto, autor = 'Equipe', tipo = 'comentario' }) {
  const agora = Date.now();
  const registro = {
    id: `h_${agora}_${Math.random().toString(36).slice(2, 6)}`,
    tipo,
    texto: String(texto || '').trim(),
    autor: String(autor || 'Equipe').trim() || 'Equipe',
    criadoEmMs: agora,
  };

  if (!registro.texto) return null;

  if (modoLocal || !dbInstance || String(id).startsWith('local_')) {
    carregarLocais();
    const idx = demandasLocais.findIndex((d) => d.id === id);
    if (idx === -1) return null;

    const atual = demandasLocais[idx];
    demandasLocais[idx] = normalizarDemanda(id, {
      ...atual,
      historico: [...(atual.historico || []), registro].slice(-100),
      atualizadoEmMs: agora,
    });
    salvarLocais();
    callbacks.onDados([...demandasLocais]);
    return { modo: 'local', registro };
  }

  const docRef = doc(dbInstance, COLECAO_DEMANDAS, id);
  await updateDoc(docRef, {
    historico: arrayUnion(registro),
    atualizadoEmMs: agora,
  });
  return { modo: 'nuvem', registro };
}

export async function excluirDemanda(id) {
  if (modoLocal || !dbInstance || String(id).startsWith('local_')) {
    carregarLocais();
    demandasLocais = demandasLocais.filter((d) => d.id !== id);
    salvarLocais();
    callbacks.onDados([...demandasLocais]);
    return { modo: 'local' };
  }

  await deleteDoc(doc(dbInstance, COLECAO_DEMANDAS, id));
  return { modo: 'nuvem' };
}

export async function importarDemandasEmLote(lista) {
  if (!Array.isArray(lista) || lista.length === 0) return 0;

  let importadas = 0;
  for (const item of lista) {
    if (!item || !String(item.titulo || '').trim()) continue;
    await criarDemanda({
      titulo: item.titulo,
      status: ['A solicitar', 'Aguardando retorno', 'Concluído'].includes(item.status)
        ? item.status
        : 'A solicitar',
      prioridade: ['Baixa', 'Média', 'Alta', 'Urgente'].includes(item.prioridade)
        ? item.prioridade
        : 'Média',
      solicitante: item.solicitante || '',
      responsavel: item.responsavel || '',
      origem: item.origem === 'formulario' ? 'formulario' : 'painel',
      dataSolicitacao: item.dataSolicitacao || '',
      prazo: item.prazo || '',
      descricao: item.descricao || '',
      historico: Array.isArray(item.historico) ? item.historico : [],
      criadoEm: item.criadoEm,
      criadoEmMs: typeof item.criadoEmMs === 'number' ? item.criadoEmMs : Date.now(),
    });
    importadas += 1;
  }
  return importadas;
}

function derivarTituloSolicitacao(tituloInformado, descricao) {
  const limpo = String(tituloInformado || '').trim();
  if (limpo) return limpo.slice(0, 200);

  const primeiraLinha = String(descricao || '')
    .trim()
    .split(/\r?\n/)[0]
    .trim();
  if (primeiraLinha.length <= 90) return primeiraLinha || 'Solicitação de alteração';
  return `${primeiraLinha.slice(0, 87).trimEnd()}...`;
}

function obterHojeLocalISO() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export async function enviarSolicitacaoExterna({ nome, setor, titulo, descricao }) {
  const agora = Date.now();
  const nomeLimpo = String(nome || '').trim();
  const setorLimpo = String(setor || '').trim();
  const descricaoLimpa = String(descricao || '').trim();
  const tituloFinal = derivarTituloSolicitacao(titulo, descricaoLimpa);
  const autor = setorLimpo ? `${nomeLimpo} (${setorLimpo})` : nomeLimpo;

  const payload = {
    titulo: tituloFinal,
    status: 'A solicitar',
    prioridade: 'Média',
    solicitante: nomeLimpo,
    responsavel: setorLimpo,
    origem: 'formulario',
    dataSolicitacao: obterHojeLocalISO(),
    prazo: '',
    descricao: descricaoLimpa,
    historico: [
      {
        id: `h_${agora}`,
        tipo: 'criacao',
        texto: `Solicitação enviada via link compartilhável por ${autor}.`,
        autor,
        criadoEmMs: agora,
      },
    ],
    criadoEm: new Date(agora).toLocaleDateString('pt-BR'),
    criadoEmMs: agora,
    atualizadoEmMs: agora,
  };

  const config = obterFirebaseConfig();
  if (!configFirebaseValida(config)) {
    carregarLocais();
    const novo = {
      id: `local_${agora}_${Math.random().toString(36).slice(2, 6)}`,
      ...payload,
    };
    demandasLocais.unshift(novo);
    salvarLocais();
    return { modo: 'local', id: novo.id, demanda: novo };
  }

  const app = getApps()[0] || initializeApp(config);
  const db = getFirestore(app);
  const docRef = await addDoc(collection(db, COLECAO_DEMANDAS), payload);
  return { modo: 'nuvem', id: docRef.id, demanda: { id: docRef.id, ...payload } };
}

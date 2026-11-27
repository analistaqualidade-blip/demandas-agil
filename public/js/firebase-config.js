export const STORAGE_CONFIG_KEY = 'iep_firebase_config_v1';

/**
 * Configuração padrão do Firebase (Cloud Firestore).
 * Para deixar pré-configurado para toda a equipe sem precisar preencher na tela,
 * cole aqui os valores obtidos em: Console do Firebase > Configurações do Projeto > Seus apps (Web).
 */
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDJZBj-PDuztiGnE7cop397mGAKVf7ka4Q',
  authDomain: 'demandas-agil.firebaseapp.com',
  projectId: 'demandas-agil',
  storageBucket: 'demandas-agil.firebasestorage.app',
  messagingSenderId: '105355527468',
  appId: '1:105355527468:web:78dc1a4da83f4424e6d889',
};

const CAMPOS_CONFIG = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
];

const PLACEHOLDERS = new Set(['', 'SUA_API_KEY', 'SEU_PROJECT_ID', 'COLE_AQUI']);

function codificarBase64Url(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodificarBase64Url(token) {
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json);
}

function lerConfigDaURL() {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('cfg');
    if (!token) return null;
    const parsed = decodificarBase64Url(token);
    return parsed && typeof parsed === 'object' ? filtrarCamposConfig(parsed) : null;
  } catch (err) {
    console.warn('Parâmetro cfg inválido na URL:', err);
    return null;
  }
}

export function obterFirebaseConfig() {
  let local = {};
  try {
    const salvo = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (salvo) {
      local = JSON.parse(salvo);
    }
  } catch (err) {
    console.warn('Não foi possível ler a configuração Firebase salva:', err);
  }

  const daUrl = lerConfigDaURL() || {};
  const resultado = { ...DEFAULT_FIREBASE_CONFIG };
  for (const campo of CAMPOS_CONFIG) {
    if (typeof local[campo] === 'string' && local[campo].trim()) {
      resultado[campo] = local[campo].trim();
    }
    if (typeof daUrl[campo] === 'string' && daUrl[campo].trim()) {
      resultado[campo] = daUrl[campo].trim();
    }
  }
  return resultado;
}

export function salvarFirebaseConfigLocal(config) {
  const limpa = {};
  for (const campo of CAMPOS_CONFIG) {
    if (typeof config[campo] === 'string') {
      limpa[campo] = config[campo].trim();
    }
  }
  localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(limpa));
  return obterFirebaseConfig();
}

export function limparFirebaseConfigLocal() {
  localStorage.removeItem(STORAGE_CONFIG_KEY);
}

export function configFirebaseValida(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  const apiKey = (cfg.apiKey || '').trim();
  const projectId = (cfg.projectId || '').trim();
  return (
    apiKey.length >= 10 &&
    projectId.length >= 3 &&
    !PLACEHOLDERS.has(apiKey) &&
    !PLACEHOLDERS.has(projectId)
  );
}

export function gerarLinkSolicitacao() {
  const url = new URL('./solicitar.html', window.location.href);
  url.search = '';

  const cfgAtual = obterFirebaseConfig();
  const temConfigPadraoNoCodigo = configFirebaseValida(DEFAULT_FIREBASE_CONFIG);
  const temConfigValida = configFirebaseValida(cfgAtual);

  if (!temConfigPadraoNoCodigo && temConfigValida) {
    url.searchParams.set('cfg', codificarBase64Url(filtrarCamposConfig(cfgAtual)));
  }

  return {
    url: url.toString(),
    ehLocalhost: ['localhost', '127.0.0.1', ''].includes(window.location.hostname),
    firebaseConfigurado: temConfigValida,
  };
}

/**
 * Extrai com segurança os campos do firebaseConfig a partir de JSON puro
 * ou do trecho JavaScript copiado diretamente do Console do Firebase.
 */
export function extrairConfigDeTexto(texto) {
  if (!texto || typeof texto !== 'string') {
    return null;
  }

  const conteudo = texto.trim();
  if (!conteudo) return null;

  // Tenta JSON direto primeiro
  try {
    const parsed = JSON.parse(conteudo);
    if (parsed && typeof parsed === 'object') {
      return filtrarCamposConfig(parsed);
    }
  } catch {
    // Segue para parser tolerante a objeto JS
  }

  const encontrado = {};
  for (const campo of CAMPOS_CONFIG) {
    const regex = new RegExp(
      `["']?${campo}["']?\\s*:\\s*["']([^"']+)["']`,
      'i'
    );
    const match = conteudo.match(regex);
    if (match && match[1]) {
      encontrado[campo] = match[1].trim();
    }
  }

  return Object.keys(encontrado).length > 0 ? encontrado : null;
}

function filtrarCamposConfig(obj) {
  const out = {};
  for (const campo of CAMPOS_CONFIG) {
    if (typeof obj[campo] === 'string' && obj[campo].trim()) {
      out[campo] = obj[campo].trim();
    }
  }
  return out;
}

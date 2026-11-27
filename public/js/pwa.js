let deferredPrompt = null;

function estaEmModoStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function detectarContextoDispositivo() {
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isFileProtocol = window.location.protocol === 'file:';
  const isAndroid = /Android/i.test(ua);
  return { isIOS, isFileProtocol, isAndroid };
}

export function iniciarPWA({ onEstadoInstalacao, onInstalado } = {}) {
  if (
    'serviceWorker' in navigator &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((reg) => reg.update().catch(() => {}))
        .catch((err) => console.warn('Falha ao registrar Service Worker:', err));
    });
  }

  const notificarEstado = () => {
    if (onEstadoInstalacao) {
      onEstadoInstalacao({
        instalado: estaEmModoStandalone(),
        promptDisponivel: Boolean(deferredPrompt),
      });
    }
  };

  notificarEstado();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notificarEstado();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (onEstadoInstalacao) {
      onEstadoInstalacao({ instalado: true, promptDisponivel: false });
    }
    if (onInstalado) {
      onInstalado();
    }
  });
}

export async function acionarInstalacaoPWA(onAbrirModalAjuda, onEstadoInstalacao) {
  if (estaEmModoStandalone()) {
    onAbrirModalAjuda({ ...detectarContextoDispositivo(), jaInstalado: true });
    return;
  }

  if (deferredPrompt) {
    try {
      deferredPrompt.prompt();
      const escolha = await deferredPrompt.userChoice;
      if (escolha?.outcome === 'accepted') {
        deferredPrompt = null;
        if (onEstadoInstalacao) {
          onEstadoInstalacao({ instalado: true, promptDisponivel: false });
        }
        return;
      }
    } catch (err) {
      console.warn('Erro ao acionar prompt PWA:', err);
    }
  }

  onAbrirModalAjuda({
    ...detectarContextoDispositivo(),
    jaInstalado: false,
  });
}

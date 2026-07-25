/**
 * pwa.js — Installation PWA et Service Worker
 *
 * Gère :
 * - L'enregistrement du SW
 * - Le prompt d'installation (beforeinstallprompt)
 * - La détection de mise à jour du SW
 */

let deferredInstallPrompt = null;

/**
 * Initialiser les fonctionnalités PWA.
 */
export function initPWA() {
  registerServiceWorker();
  setupInstallPrompt();
}

/**
 * Enregistrer le service worker.
 */
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.info('[PWA] Service Worker non supporté');
    return;
  }

  try {
    const registration = await navigator.serviceWorker.register('./sw.js', {
      scope: './',
    });

    console.info('[PWA] SW enregistré :', registration.scope);

    // Détecter les mises à jour
    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      newWorker?.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          // Nouvelle version disponible
          notifyUpdate();
        }
      });
    });

    // Réactivation après reconnexion
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      console.info('[PWA] Nouveau SW actif');
    });

  } catch (err) {
    console.error('[PWA] Échec enregistrement SW :', err);
  }
}

/**
 * Gérer le prompt d'installation natif.
 */
function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstallPrompt = e;

    const btn = document.getElementById('btn-install');
    if (btn) {
      btn.hidden = false;
      btn.addEventListener('click', triggerInstall);
    }
  });

  // Masquer le bouton si déjà installé
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    const btn = document.getElementById('btn-install');
    if (btn) btn.hidden = true;
    console.info('[PWA] Application installée');
  });
}

/**
 * Déclencher le prompt d'installation.
 */
async function triggerInstall() {
  if (!deferredInstallPrompt) return;

  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  console.info(`[PWA] Choix utilisateur : ${outcome}`);
  deferredInstallPrompt = null;
}

/**
 * Notifier l'utilisateur qu'une mise à jour est disponible.
 */
function notifyUpdate() {
  // Import dynamique pour éviter la dépendance circulaire
  import('./ui.js').then(({ showToast }) => {
    showToast('Mise à jour disponible — rechargez la page', 'info', 8000);
  });
}
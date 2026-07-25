/**
 * app.js — Point d'entrée
 * CORRECTIF : re-render systématique après chaque commit
 * AJOUT : sidebar, gestion magasins, route "shops"
 */

import { store }      from './store.js';
import { Storage }    from './storage.js';
import { Items }      from './items.js';
import { Categories } from './categories.js';
import { Shops }      from './shops.js';
import { initRouter, onRoute, navigate } from './router.js';
import { initPWA }    from './pwa.js';
import {
  renderItemList, renderShopView, renderCategories,
  renderShops, renderHistory,
  renderSidebarShopSelector, renderCategoryFilter,
  openItemModal, openCategoryModal, openShopModal,
  openHistoryDetail, openModal, closeModal,
  showToast, confirm, formatPrice,
  updateHeaderContext, readCategoryOrder,
} from './ui.js';

// ═══════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  window._uiHelpers = { closeModal };

  initRouter();
  initPWA();
  initSidebar();
  initRouteCallbacks();
  initStoreSubscriptions();
  initEventListeners();

  // Rendu initial
  renderAll();

  // Splash → app
  setTimeout(() => {
    const splash = document.getElementById('splash-screen');
    splash?.classList.add('hidden');
    setTimeout(() => {
      if (splash) splash.hidden = true;
      document.getElementById('app').hidden = false;
    }, 400);
  }, 900);
});

// ═══════════════════════════════════════════════════════════
// RENDU GLOBAL
// ═══════════════════════════════════════════════════════════

function renderAll() {
  renderCategoryFilter();
  renderSidebarShopSelector();
  updateHeaderContext();
  renderCurrentRoute();
}

function renderCurrentRoute() {
  const route = store.state.ui.currentRoute;
  switch (route) {
    case 'list':       renderCategoryFilter(); renderItemList();  break;
    case 'shop':       renderShopView();                          break;
    case 'categories': renderCategories();                        break;
    case 'shops':      renderShops();                             break;
    case 'history':    renderHistory();                           break;
  }
}

// ═══════════════════════════════════════════════════════════
// ABONNEMENTS STORE — LE VRAI FIX
// ═══════════════════════════════════════════════════════════

function initStoreSubscriptions() {
  /**
   * CORRECTIF PRINCIPAL :
   * store.emit() propage maintenant 'change' automatiquement.
   * On re-render ici après CHAQUE mutation.
   */
  store.on('change', () => {
    renderSidebarShopSelector();
    updateHeaderContext();
    renderCurrentRoute();
  });

  // Changement de magasin actif (non persisté, pas de 'change')
  store.on('shop:changed', () => {
    renderSidebarShopSelector();
    updateHeaderContext();
    if (store.state.ui.currentRoute === 'shop') renderShopView();
    if (store.state.ui.currentRoute === 'shops') renderShops();
  });
}

// ═══════════════════════════════════════════════════════════
// ROUTES
// ═══════════════════════════════════════════════════════════

function initRouteCallbacks() {
  onRoute('list',       () => { renderCategoryFilter(); renderItemList(); });
  onRoute('shop',       () => renderShopView());
  onRoute('categories', () => renderCategories());
  onRoute('shops',      () => renderShops());
  onRoute('history',    () => renderHistory());
}

// ═══════════════════════════════════════════════════════════
// SIDEBAR
// ═══════════════════════════════════════════════════════════

function initSidebar() {
  const sidebar  = document.getElementById('sidebar');
  const overlay  = document.getElementById('sidebar-overlay');
  const btnMenu  = document.getElementById('btn-menu');
  const btnClose = document.getElementById('sidebar-close');

  function openSidebar() {
    sidebar.classList.add('open');
    overlay.classList.add('visible');
    btnMenu?.setAttribute('aria-expanded', 'true');
    store.state.ui.sidebarOpen = true;
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    overlay.classList.remove('visible');
    btnMenu?.setAttribute('aria-expanded', 'false');
    store.state.ui.sidebarOpen = false;
  }

  btnMenu?.addEventListener('click', () => {
    store.state.ui.sidebarOpen ? closeSidebar() : openSidebar();
  });

  btnClose?.addEventListener('click', closeSidebar);
  overlay?.addEventListener('click', closeSidebar);

  // Navigation sidebar
  sidebar.querySelectorAll('[data-route]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigate(btn.dataset.route);
      // Fermer sidebar sur mobile
      if (window.innerWidth < 1024) closeSidebar();
    });
  });

  // Sélection de magasin dans la sidebar
  document.getElementById('shop-selector')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-action="sidebar-select-shop"]');
    if (!btn) return;
    Shops.setActive(btn.dataset.id || '');
    if (window.innerWidth < 1024) closeSidebar();
  });

  // Nouveau magasin depuis sidebar
  document.getElementById('btn-add-shop')?.addEventListener('click', () => {
    openShopModal(null);
    if (window.innerWidth < 1024) closeSidebar();
  });

  // Export / Import dans sidebar
  document.getElementById('btn-export')?.addEventListener('click', exportJSON);
  document.getElementById('btn-import')?.addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file')?.addEventListener('change', e => {
    const file = e.target.files[0];
    if (file) importJSON(file);
    e.target.value = '';
  });

  // Install
  document.getElementById('btn-install')?.addEventListener('click', () => {
    window._installPrompt?.prompt();
  });

  // Synchroniser active sur les items nav de la sidebar
  store.on('change', syncSidebarNav);
  syncSidebarNav();
}

function syncSidebarNav() {
  const route = store.state.ui.currentRoute;
  document.querySelectorAll('.sidebar__nav-item').forEach(btn => {
    const isActive = btn.dataset.route === route;
    btn.classList.toggle('active', isActive);
  });
}

// ═══════════════════════════════════════════════════════════
// ROUTER — Sync nav-tabs + sidebar
// ═══════════════════════════════════════════════════════════

// Surcharger navigate pour sync sidebar nav
import { navigate as _navigate } from './router.js';

// On réexporte navigate après l'avoir patché via onRoute
// (les callbacks onRoute s'en chargent déjà)

// ═══════════════════════════════════════════════════════════
// ÉVÉNEMENTS
// ═══════════════════════════════════════════════════════════

function initEventListeners() {

  // ── FAB ──────────────────────────────────────────────
  document.getElementById('fab-add').addEventListener('click', () => {
    openItemModal(null);
  });

  // ── Formulaire article ────────────────────────────────
  document.getElementById('form-item').addEventListener('submit', e => {
    e.preventDefault();
    handleItemFormSubmit();
  });

  // ── Formulaire catégorie ──────────────────────────────
  document.getElementById('form-category').addEventListener('submit', e => {
    e.preventDefault();
    handleCategoryFormSubmit();
  });

  // ── Formulaire magasin ────────────────────────────────
  document.getElementById('form-shop').addEventListener('submit', e => {
    e.preventDefault();
    handleShopFormSubmit();
  });

  // ── Nouveau magasin (vue magasins) ────────────────────
  document.getElementById('btn-add-shop-view')?.addEventListener('click', () => {
    openShopModal(null);
  });

  // ── Nouvelle catégorie ────────────────────────────────
  document.getElementById('btn-add-category').addEventListener('click', () => {
    openCategoryModal(null);
  });

  // ── Recherche ─────────────────────────────────────────
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');

  searchInput.addEventListener('input', () => {
    store.state.ui.searchQuery = searchInput.value;
    searchClear.hidden = !searchInput.value;
    renderItemList();
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    store.state.ui.searchQuery = '';
    searchClear.hidden = true;
    searchInput.focus();
    renderItemList();
  });

  // ── Filtre catégorie ──────────────────────────────────
  document.getElementById('filter-category').addEventListener('change', e => {
    store.state.ui.filterCategory = e.target.value;
    renderItemList();
  });

  // ── Tri ───────────────────────────────────────────────
  document.getElementById('sort-select').addEventListener('change', e => {
    store.state.ui.sortBy = e.target.value;
    renderItemList();
  });

  // ── Supprimer cochés ──────────────────────────────────
  document.getElementById('btn-clear-checked').addEventListener('click', async () => {
    const count = store.state.items.filter(i => i.checked).length;
    if (!count) { showToast('Aucun article coché', 'info'); return; }
    const ok = await confirm(
      `Supprimer les ${count} article${count > 1 ? 's' : ''} cochés ?`,
      'Supprimer les articles cochés'
    );
    if (ok) {
      Items.clearChecked();
      showToast(`${count} article${count > 1 ? 's supprimés' : ' supprimé'}`, 'success');
    }
  });

  // ── Délégation liste ──────────────────────────────────
  document.getElementById('item-list').addEventListener('click', e => {
    handleItemListClick(e);
  });

  // ── Délégation mode magasin ───────────────────────────
  document.getElementById('shop-list').addEventListener('click', e => {
    // Toggle article
    const toggleTarget = e.target.closest('[data-action="shop-toggle"]');
    if (toggleTarget) {
      Items.toggle(toggleTarget.dataset.id);
      return;
    }
    // Sélection magasin (chips)
    const chipTarget = e.target.closest('[data-action="select-shop"]');
    if (chipTarget) {
      Shops.setActive(chipTarget.dataset.id || '');
    }
  });

  // Chips de sélection magasin dans la vue shop
  document.getElementById('shop-view-selector')?.addEventListener('click', e => {
    const chip = e.target.closest('[data-action="select-shop"]');
    if (chip) Shops.setActive(chip.dataset.id || '');
  });

  document.getElementById('shop-list').addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') {
      const t = e.target.closest('[data-action="shop-toggle"]');
      if (t) { e.preventDefault(); Items.toggle(t.dataset.id); }
    }
  });

  // ── Archiver ──────────────────────────────────────────
  document.getElementById('btn-archive-shop')?.addEventListener('click', async () => {
    const count = store.state.items.length;
    if (!count) { showToast('Liste vide, rien à archiver', 'info'); return; }
    const ok = await confirm(
      `Archiver ${count} article${count > 1 ? 's' : ''} dans l'historique et vider la liste ?`,
      'Archiver la liste'
    );
    if (ok) {
      const shop    = Shops.getActive();
      const label   = shop ? `Courses — ${shop.name}` : 'Courses';
      Items.archiveToHistory(label);
      showToast('Liste archivée', 'success');
      navigate('history');
    }
  });

  // ── Délégation catégories ─────────────────────────────
  document.getElementById('cat-list').addEventListener('click', e => {
    handleCatListClick(e);
  });

  // ── Délégation magasins ───────────────────────────────
  document.getElementById('shops-grid')?.addEventListener('click', e => {
    handleShopsGridClick(e);
  });

  // ── Historique ────────────────────────────────────────
  document.getElementById('history-list').addEventListener('click', e => {
    const card = e.target.closest('[data-action="view-history"]');
    if (card) openHistoryDetail(card.dataset.id);
  });

  document.getElementById('history-list').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      const card = e.target.closest('[data-action="view-history"]');
      if (card) { e.preventDefault(); openHistoryDetail(card.dataset.id); }
    }
  });

  document.getElementById('btn-clear-history').addEventListener('click', async () => {
    const count = store.state.history.length;
    if (!count) return;
    const ok = await confirm(
      `Supprimer tout l'historique (${count} session${count > 1 ? 's' : ''}) ?`,
      'Vider l\'historique'
    );
    if (ok) {
      store.commit('history:cleared', s => { s.history = []; }, ['history']);
      showToast('Historique vidé', 'success');
    }
  });

  // ── Restaurer session ─────────────────────────────────
  document.getElementById('btn-restore-session').addEventListener('click', () => {
    const histId = document.getElementById('btn-restore-session').dataset.histId;
    if (!histId) return;
    Items.restoreFromHistory(histId);
    closeModal('modal-history-detail');
    navigate('list');
    showToast('Liste restaurée', 'success');
  });

  // ── Fermeture modales [data-close] ────────────────────
  document.addEventListener('click', e => {
    const closer = e.target.closest('[data-close]');
    if (closer) closeModal(closer.dataset.close);
  });

  // ── Escape ────────────────────────────────────────────
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not([hidden])').forEach(m => {
        m.hidden = true;
      });
    }
  });
}

// ═══════════════════════════════════════════════════════════
// DÉLÉGATIONS
// ═══════════════════════════════════════════════════════════

function handleItemListClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  switch (action) {
    case 'toggle': Items.toggle(id); break;
    case 'edit': {
      const item = store.state.items.find(i => i.id === id);
      if (item) openItemModal(item);
      break;
    }
    case 'delete': handleDeleteItem(id); break;
  }
}

async function handleDeleteItem(id) {
  const item = store.state.items.find(i => i.id === id);
  if (!item) return;
  const ok = await confirm(`Supprimer "${item.name}" ?`);
  if (ok) {
    Items.remove(id);
    showToast(`"${item.name}" supprimé`, 'success');
  }
}

function handleCatListClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  switch (action) {
    case 'edit-cat': {
      const cat = store.state.categories.find(c => c.id === id);
      if (cat) openCategoryModal(cat);
      break;
    }
    case 'delete-cat': handleDeleteCategory(id); break;
  }
}

async function handleDeleteCategory(id) {
  const cat   = store.state.categories.find(c => c.id === id);
  const count = Categories.countItems(id);
  if (!cat) return;
  const msg = count > 0
    ? `Supprimer "${cat.name}" ? Les ${count} article${count > 1 ? 's' : ''} perdront leur catégorie.`
    : `Supprimer la catégorie "${cat.name}" ?`;
  const ok = await confirm(msg);
  if (ok) {
    Categories.remove(id);
    showToast(`Catégorie "${cat.name}" supprimée`, 'success');
  }
}

function handleShopsGridClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  switch (action) {
    case 'activate-shop': {
      const currentActive = store.state.ui.activeShopId;
      Shops.setActive(currentActive === id ? '' : id);
      break;
    }
    case 'edit-shop': {
      const shop = store.state.shops.find(s => s.id === id);
      if (shop) openShopModal(shop);
      break;
    }
    case 'delete-shop': handleDeleteShop(id); break;
  }
}

async function handleDeleteShop(id) {
  const shop = store.state.shops.find(s => s.id === id);
  if (!shop) return;
  const ok = await confirm(`Supprimer le magasin "${shop.name}" ?`);
  if (ok) {
    Shops.remove(id);
    showToast(`Magasin "${shop.name}" supprimé`, 'success');
  }
}

// ═══════════════════════════════════════════════════════════
// FORMULAIRES
// ═══════════════════════════════════════════════════════════

function handleItemFormSubmit() {
  const nameInput = document.getElementById('item-name');
  const name      = nameInput.value.trim();

  if (!name) {
    nameInput.classList.add('error');
    nameInput.focus();
    showToast('Le nom est requis', 'error');
    return;
  }
  nameInput.classList.remove('error');

  const data = {
    name,
    qty:        document.getElementById('item-qty').value,
    unit:       document.getElementById('item-unit').value,
    price:      document.getElementById('item-price').value,
    categoryId: document.getElementById('item-category').value,
    note:       document.getElementById('item-note').value,
  };

  const id = document.getElementById('item-id').value;

  if (id) {
    Items.update(id, data);
    showToast(`"${name}" modifié`, 'success');
  } else {
    Items.add(data);
    showToast(`"${name}" ajouté`, 'success');
  }

  closeModal('modal-item');
  document.getElementById('form-item').reset();
}

function handleCategoryFormSubmit() {
  const nameInput = document.getElementById('cat-name');
  const name      = nameInput.value.trim();

  if (!name) {
    nameInput.classList.add('error');
    nameInput.focus();
    showToast('Le nom est requis', 'error');
    return;
  }
  nameInput.classList.remove('error');

  const data = {
    name,
    color: document.getElementById('cat-color').value,
    icon:  document.getElementById('cat-icon').value,
  };

  const id = document.getElementById('cat-id').value;

  if (id) {
    Categories.update(id, data);
    showToast(`Catégorie "${name}" modifiée`, 'success');
  } else {
    Categories.add(data);
    showToast(`Catégorie "${name}" créée`, 'success');
  }

  closeModal('modal-category');
  document.getElementById('form-category').reset();
}

function handleShopFormSubmit() {
  const nameInput = document.getElementById('shop-name');
  const name      = nameInput.value.trim();

  if (!name) {
    nameInput.classList.add('error');
    nameInput.focus();
    showToast('Le nom est requis', 'error');
    return;
  }
  nameInput.classList.remove('error');

  const categoryOrder = readCategoryOrder();

  const data = {
    name,
    color:         document.getElementById('shop-color').value,
    icon:          document.getElementById('shop-icon').value,
    categoryOrder,
  };

  const id = document.getElementById('shop-id').value;

  if (id) {
    Shops.update(id, data);
    showToast(`Magasin "${name}" modifié`, 'success');
  } else {
    const newShop = Shops.add(data);
    showToast(`Magasin "${name}" créé`, 'success');
    // Activer automatiquement si c'est le premier
    if (store.state.shops.length === 1) {
      Shops.setActive(newShop.id);
    }
  }

  closeModal('modal-shop');
  document.getElementById('form-shop').reset();
}

// ═══════════════════════════════════════════════════════════
// EXPORT / IMPORT
// ═══════════════════════════════════════════════════════════

function exportJSON() {
  const data = {
    version:    '1.1',
    exportedAt: new Date().toISOString(),
    ...Storage.exportAll(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href     = url;
  link.download = `app-mag-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast('Export réussi', 'success');
}

async function importJSON(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (typeof data !== 'object') throw new Error('Format invalide');

    const ok = await confirm(
      'Importer ce fichier remplacera toutes les données actuelles. Continuer ?',
      'Confirmer l\'import'
    );
    if (!ok) return;

    const { version, exportedAt, ...storeData } = data;
    Storage.importAll(storeData);

    // Recharger l'état
    store.state.items      = Storage.get('items', []);
    store.state.categories = Storage.get('categories', []);
    store.state.history    = Storage.get('history', []);
    store.state.shops      = Storage.get('shops', []);

    store.emit('change');
    showToast('Import réussi', 'success');
  } catch (err) {
    console.error('[Import]', err);
    showToast(`Import échoué : ${err.message}`, 'error');
  }
}
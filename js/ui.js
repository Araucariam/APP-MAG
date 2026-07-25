/**
 * ui.js — Rendu DOM
 * CORRECTIF : fonction el() gère correctement data-* en camelCase
 * REFONTE : modale magasin adaptée à l'usage réel (marché, supermarché…)
 */

import { store }      from './store.js';
import { Storage }    from './storage.js';
import { Items }      from './items.js';
import { Categories, CATEGORY_COLORS, CATEGORY_ICONS } from './categories.js';
import { Shops, SHOP_ICONS, SHOP_COLORS } from './shops.js';
import { applyFilters, groupByCategory } from './filters.js';

// ═══════════════════════════════════════════════════════════
// HELPERS DOM
// ═══════════════════════════════════════════════════════════

const $ = id => document.getElementById(id);

export function formatPrice(val) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency', currency: 'EUR', minimumFractionDigits: 2,
  }).format(val || 0);
}

function formatQty(qty, unit) {
  if (!qty && !unit) return '';
  const q = qty % 1 === 0 ? qty : qty.toFixed(1);
  return unit ? `${q} ${unit}` : `× ${q}`;
}

/**
 * CORRECTIF PRINCIPAL — Crée un élément HTML.
 * data-* avec tirets → convertis en camelCase pour dataset.
 * Ex : data-cat-id → dataset.catId ✓
 *
 * @param {string} tag
 * @param {Object} attrs
 * @param {string} html
 * @returns {HTMLElement}
 */
function el(tag, attrs = {}, html = '') {
  const elem = document.createElement(tag);

  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') {
      elem.className = v;
    } else if (k.startsWith('data-')) {
      // Convertir data-cat-id → catId (camelCase)
      const dataKey = k
        .slice(5)                          // retirer "data-"
        .replace(/-([a-z])/g, (_, c) => c.toUpperCase()); // kebab → camelCase
      elem.dataset[dataKey] = v;
    } else {
      elem.setAttribute(k, v);
    }
  });

  if (html) elem.innerHTML = html;
  return elem;
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ═══════════════════════════════════════════════════════════
// TOAST — Fix suppression fiable
// ═══════════════════════════════════════════════════════════

/**
 * Afficher un toast avec suppression garantie.
 *
 * Problème précédent :
 *   .removing + animationend → jamais déclenché si l'animation
 *   d'entrée (toastIn) était déjà terminée → toast restait visible.
 *
 * Solution :
 *   1. Ajouter .hiding → déclenche une transition CSS (pas animation)
 *   2. Écouter transitionend sur opacity (le plus fiable)
 *   3. Fallback setTimeout si transitionend ne se déclenche pas
 *
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 * @param {number} duration  ms avant disparition
 */
export function showToast(message, type = 'info', duration = 3000) {
  const icons = {
    success: 'check_circle',
    error:   'error',
    info:    'info',
  };

  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.innerHTML = `
    <span class="material-symbols-outlined toast__icon">
      ${icons[type] || 'info'}
    </span>
    <span>${escHtml(message)}</span>
  `;

  container.appendChild(toast);

  /**
   * Supprimer le toast de manière fiable.
   * On utilise une transition CSS (pas animation) + fallback timer.
   */
  function dismissToast() {
    // Déjà en cours de suppression
    if (toast.classList.contains('hiding')) return;

    toast.classList.add('hiding');

    // Attendre la fin de la transition (opacity: 0 dure 200ms)
    // + fallback à 350ms si transitionend ne se déclenche pas
    let removed = false;

    const remove = () => {
      if (removed) return;
      removed = true;
      toast.remove();
    };

    toast.addEventListener('transitionend', e => {
      // On attend la transition de l'opacity spécifiquement
      if (e.propertyName === 'opacity') remove();
    }, { once: true });

    // Fallback absolu — garantit la suppression
    setTimeout(remove, 400);
  }

  // Déclencher la disparition après `duration` ms
  const timer = setTimeout(dismissToast, duration);

  // Clic pour fermer immédiatement
  toast.addEventListener('click', () => {
    clearTimeout(timer);
    dismissToast();
  });
}

// ═══════════════════════════════════════════════════════════
// MODALES — Style drawer avec transitions
// ═══════════════════════════════════════════════════════════

/**
 * Ouvrir une modale avec animation drawer.
 *
 * Séquence :
 *   1. modal.hidden = false  → display: flex
 *   2. requestAnimationFrame → navigateur calcule le layout
 *   3. Ajout .is-open        → transition CSS démarre
 *
 * @param {string} id
 */
export function openModal(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;

  // Nettoyer les classes résiduelles
  overlay.classList.remove('is-closing');
  overlay.hidden = false;

  // Forcer un reflow pour que la transition parte de zéro
  // eslint-disable-next-line no-unused-expressions
  overlay.offsetHeight;

  // Déclencher l'animation d'entrée
  requestAnimationFrame(() => {
    overlay.classList.add('is-open');
  });

  // Fermeture au clic sur l'overlay (hors .modal)
  const onOverlayClick = e => {
    if (e.target === overlay) closeModal(id);
  };
  overlay._clickHandler = onOverlayClick;
  overlay.addEventListener('click', onOverlayClick);

  // Focus premier champ interactif
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      overlay
        .querySelector('input:not([type=hidden]), select, textarea, button:not([data-close])')
        ?.focus();
    });
  });
}

/**
 * Fermer une modale avec animation drawer.
 *
 * Séquence :
 *   1. Remplacer .is-open par .is-closing  → transition sortie
 *   2. Attendre la fin de la transition
 *   3. modal.hidden = true + cleanup
 *
 * @param {string} id
 */
export function closeModal(id) {
  const overlay = document.getElementById(id);
  if (!overlay || overlay.hidden) return;

  // Retirer l'écouteur de clic
  if (overlay._clickHandler) {
    overlay.removeEventListener('click', overlay._clickHandler);
    overlay._clickHandler = null;
  }

  overlay.classList.remove('is-open');
  overlay.classList.add('is-closing');

  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    overlay.hidden = true;
    overlay.classList.remove('is-closing');
  };

  // Attendre la transition la plus longue (transform du .modal)
  // Sur mobile c'est 280ms, sur desktop 240ms
  // On écoute transitionend sur le .modal lui-même
  const panel = overlay.querySelector('.modal');
  if (panel) {
    panel.addEventListener('transitionend', e => {
      if (e.propertyName === 'transform') finish();
    }, { once: true });
  }

  // Fallback
  setTimeout(finish, 400);
}

export function confirm(message, title = 'Confirmer') {
  return new Promise(resolve => {
    $('modal-confirm-title').textContent = title;
    $('modal-confirm-body').textContent  = message;
    openModal('modal-confirm');

    const ok     = $('btn-confirm-ok');
    const cancel = $('btn-confirm-cancel');

    const cleanup = result => {
      closeModal('modal-confirm');
      ok.removeEventListener('click', onOk);
      cancel.removeEventListener('click', onCancel);
      resolve(result);
    };

    const onOk     = () => cleanup(true);
    const onCancel = () => cleanup(false);

    ok.addEventListener('click', onOk,     { once: true });
    cancel.addEventListener('click', onCancel, { once: true });
  });
}

// ═══════════════════════════════════════════════════════════
// RENDU LISTE
// ═══════════════════════════════════════════════════════════

export function renderItemList() {
  const { items, categories, ui } = store.state;
  const list  = $('item-list');
  const empty = $('empty-state');

  const filtered = applyFilters(items, {
    query:      ui.searchQuery,
    categoryId: ui.filterCategory,
    sortBy:     ui.sortBy,
    categories,
  });

  if (items.length === 0) {
    list.innerHTML = '';
    empty.hidden = false;
  } else if (filtered.length === 0) {
    list.innerHTML = `
      <li class="empty-state">
        <span class="material-symbols-outlined empty-state__icon">search_off</span>
        <p class="empty-state__title">Aucun résultat</p>
        <p class="empty-state__sub">Modifiez votre recherche ou vos filtres</p>
      </li>`;
    empty.hidden = true;
  } else {
    empty.hidden = true;
    list.innerHTML = '';
    filtered.forEach((item, i) => {
      const li = renderItemCard(item, categories);
      li.style.animationDelay = `${i * 25}ms`;
      list.appendChild(li);
    });
  }

  renderStats(items, filtered);
  renderProgress(items);
  renderBudget();
}

function renderItemCard(item, categories) {
  const cat   = categories.find(c => c.id === item.categoryId);
  const qty   = formatQty(item.qty, item.unit);
  const price = item.price > 0 ? formatPrice(item.price * item.qty) : '';

  const li = el('li', {
    class: `item-card${item.checked ? ' checked' : ''}`,
    'data-id': item.id,
  });

  li.innerHTML = `
    <button class="item-check" data-action="toggle" data-id="${item.id}"
      aria-label="${item.checked ? 'Décocher' : 'Cocher'} ${escHtml(item.name)}"
      aria-pressed="${item.checked}">
      <span class="material-symbols-outlined">check</span>
    </button>
    <div class="item-card__body">
      <div class="item-card__name">${escHtml(item.name)}</div>
      <div class="item-card__meta">
        ${qty   ? `<span class="item-card__qty">${escHtml(qty)}</span>` : ''}
        ${price ? `<span class="item-card__price">${price}</span>` : ''}
        ${cat   ? `
          <span class="item-card__cat-badge" style="background:${cat.color}">
            <span class="material-symbols-outlined">${cat.icon}</span>
            ${escHtml(cat.name)}
          </span>` : ''}
      </div>
      ${item.note ? `<div class="item-card__note">${escHtml(item.note)}</div>` : ''}
    </div>
    <div class="item-card__actions">
      <button class="icon-btn btn-edit" data-action="edit" data-id="${item.id}"
        aria-label="Modifier ${escHtml(item.name)}">
        <span class="material-symbols-outlined">edit</span>
      </button>
      <button class="icon-btn btn-delete" data-action="delete" data-id="${item.id}"
        aria-label="Supprimer ${escHtml(item.name)}">
        <span class="material-symbols-outlined">delete</span>
      </button>
    </div>
  `;
  return li;
}

function renderStats(all, filtered) {
  const total   = all.length;
  const checked = all.filter(i => i.checked).length;
  const price   = filtered.reduce((s, i) => s + i.price * i.qty, 0);
  $('stat-total').textContent   = `${total} article${total > 1 ? 's' : ''}`;
  $('stat-checked').textContent = `${checked} coché${checked > 1 ? 's' : ''}`;
  $('stat-price').textContent   = formatPrice(price);
}

function renderProgress(items) {
  const total   = items.length;
  const checked = items.filter(i => i.checked).length;
  const pct     = total > 0 ? Math.round(checked / total * 100) : 0;
  $('progress-fill').style.width = `${pct}%`;
  $('progress-bar').setAttribute('aria-valuenow', pct);
  $('progress-label').textContent = `${pct} %`;
}

function renderBudget() {
  $('budget-total').textContent = formatPrice(Items.getTotal());
}

// ═══════════════════════════════════════════════════════════
// RENDU MODE MAGASIN
// ═══════════════════════════════════════════════════════════

export function renderShopView() {
  const { items, categories } = store.state;
  const shopList  = $('shop-list');
  const shopEmpty = $('shop-empty');

  renderShopViewSelector();

  // Info magasin actif
  const activeShop = Shops.getActive();
  const infoEl     = $('shop-active-info');
  if (infoEl) {
    if (activeShop) {
      infoEl.innerHTML = `
        <span class="material-symbols-outlined" style="color:${activeShop.color}">${activeShop.icon}</span>
        <span>Parcours <strong>${escHtml(activeShop.name)}</strong> — articles triés par rayon</span>
      `;
      infoEl.style.display = 'flex';
    } else {
      infoEl.innerHTML = `
        <span class="material-symbols-outlined">info</span>
        <span>Sélectionnez un magasin pour voir l'ordre des rayons</span>
      `;
    }
  }

  if (items.length === 0) {
    shopList.innerHTML = '';
    if (shopEmpty) shopEmpty.hidden = false;
    updateShopRing(0, 0);
    return;
  }

  if (shopEmpty) shopEmpty.hidden = true;

  // Grouper selon le magasin actif
  let groups;
  if (activeShop) {
    groups = Shops.getItemsForShop(activeShop.id, items);
  } else {
    const sorted = [...items].sort((a, b) => {
      if (a.checked !== b.checked) return a.checked ? 1 : -1;
      return (a.order ?? 0) - (b.order ?? 0);
    });
    groups = [...groupByCategory(sorted, categories).values()];
  }

  shopList.innerHTML = '';

  groups.forEach(({ category, items: gItems }) => {
    if (!gItems || !gItems.length) return;

    const catName  = category?.name  || 'Sans catégorie';
    const catIcon  = category?.icon  || 'category';
    const catColor = category?.color || 'var(--clr-text-3)';

    const section = document.createElement('div');
    section.className = 'shop-group';

    const header = document.createElement('h3');
    header.className = 'shop-group__title';
    header.innerHTML = `
      <span class="material-symbols-outlined" style="color:${catColor}">${catIcon}</span>
      ${escHtml(catName)}
      <span class="badge">${gItems.length}</span>
    `;
    section.appendChild(header);

    gItems.forEach(item => {
      const qty   = formatQty(item.qty, item.unit);
      const price = item.price > 0 ? formatPrice(item.price * item.qty) : '';

      const div = document.createElement('div');
      div.className = `shop-item${item.checked ? ' checked' : ''}`;
      div.setAttribute('data-id',      item.id);
      div.setAttribute('data-action',  'shop-toggle');
      div.setAttribute('role',         'checkbox');
      div.setAttribute('aria-checked', String(item.checked));
      div.setAttribute('tabindex',     '0');

      div.innerHTML = `
        <span class="material-symbols-outlined"
          style="color:${item.checked ? 'var(--clr-success)' : 'var(--clr-text-3)'}">
          ${item.checked ? 'check_circle' : 'radio_button_unchecked'}
        </span>
        <span class="shop-item__name">${escHtml(item.name)}</span>
        <span class="shop-item__detail">
          ${qty ? escHtml(qty) : ''}${price ? ` · ${price}` : ''}
        </span>
      `;

      section.appendChild(div);
    });

    shopList.appendChild(section);
  });

  const total   = items.length;
  const checked = items.filter(i => i.checked).length;
  updateShopRing(checked, total);
}

function updateShopRing(checked, total) {
  const pct    = total > 0 ? Math.round(checked / total * 100) : 0;
  const offset = 314 - (pct / 100) * 314;
  const fill   = $('shop-ring-fill');
  if (fill) fill.style.strokeDashoffset = offset;
  const pctEl  = $('shop-pct');
  if (pctEl) pctEl.textContent = `${pct} %`;
  const countEl = $('shop-count');
  if (countEl) countEl.textContent = `${checked} / ${total}`;
}

function renderShopViewSelector() {
  const container = $('shop-view-selector');
  if (!container) return;

  const { shops } = store.state;
  const activeId  = store.state.ui.activeShopId;
  container.innerHTML = '';

  // Chip "Tous"
  const allChip = document.createElement('button');
  allChip.className = `shop-chip${!activeId ? ' active' : ''}`;
  allChip.setAttribute('data-action', 'select-shop');
  allChip.setAttribute('data-id', '');
  if (!activeId) allChip.style.background = 'var(--clr-bg-600)';
  allChip.innerHTML = `<span class="material-symbols-outlined">apps</span>Tous`;
  container.appendChild(allChip);

  shops.forEach(shop => {
    const isActive = shop.id === activeId;
    const chip = document.createElement('button');
    chip.className = `shop-chip${isActive ? ' active' : ''}`;
    chip.setAttribute('data-action', 'select-shop');
    chip.setAttribute('data-id', shop.id);
    if (isActive) chip.style.background = shop.color;
    chip.innerHTML = `
      <span class="material-symbols-outlined">${shop.icon}</span>
      ${escHtml(shop.name)}
    `;
    container.appendChild(chip);
  });
}

// ═══════════════════════════════════════════════════════════
// RENDU MAGASINS (vue liste)
// ═══════════════════════════════════════════════════════════

export function renderShops() {
  const { shops, categories } = store.state;
  const grid    = $('shops-grid');
  const activeId = store.state.ui.activeShopId;
  if (!grid) return;

  if (shops.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <span class="material-symbols-outlined empty-state__icon">store</span>
        <p class="empty-state__title">Aucun magasin</p>
        <p class="empty-state__sub">
          Créez vos magasins pour organiser vos courses par rayon
        </p>
      </div>`;
    return;
  }

  grid.innerHTML = '';

  shops.forEach(shop => {
    const isActive = shop.id === activeId;

    const rayons = (shop.categoryOrder || [])
      .map(id => categories.find(c => c.id === id))
      .filter(Boolean);

    const card = document.createElement('div');
    card.className = `shop-card${isActive ? ' active-shop' : ''}`;
    card.dataset.id = shop.id;

    card.innerHTML = `
      <div class="shop-card__header">
        <div class="shop-card__icon" style="background:${shop.color}22; color:${shop.color}">
          <span class="material-symbols-outlined">${shop.icon}</span>
        </div>
        <div class="shop-card__info">
          <div class="shop-card__name">${escHtml(shop.name)}</div>
          <div class="shop-card__meta">
            ${rayons.length} rayon${rayons.length > 1 ? 's' : ''}
            ${isActive ? ' · <strong style="color:var(--clr-primary)">✓ Actif</strong>' : ''}
          </div>
        </div>
      </div>

      ${rayons.length > 0 ? `
        <div class="shop-card__rayon-list">
          ${rayons.slice(0, 6).map(cat => `
            <span class="shop-card__rayon-badge" style="color:${cat.color}; border-color:${cat.color}40">
              <span class="material-symbols-outlined">${cat.icon}</span>
              ${escHtml(cat.name)}
            </span>
          `).join('')}
          ${rayons.length > 6 ? `<span class="shop-card__rayon-badge">+${rayons.length - 6}</span>` : ''}
        </div>
      ` : `
        <p class="shop-card__no-rayon">Aucun rayon configuré — modifiez pour en ajouter</p>
      `}

      <div class="shop-card__actions">
        <button class="btn btn--sm ${isActive ? 'btn--primary' : 'btn--ghost'}"
          data-action="activate-shop" data-id="${shop.id}">
          <span class="material-symbols-outlined">
            ${isActive ? 'check_circle' : 'radio_button_unchecked'}
          </span>
          ${isActive ? 'Actif' : 'Activer'}
        </button>
        <button class="icon-btn" data-action="edit-shop" data-id="${shop.id}" aria-label="Modifier">
          <span class="material-symbols-outlined">edit</span>
        </button>
        <button class="icon-btn" data-action="delete-shop" data-id="${shop.id}" aria-label="Supprimer">
          <span class="material-symbols-outlined">delete</span>
        </button>
      </div>
    `;

    grid.appendChild(card);
  });
}

// Sidebar — sélecteur magasin
export function renderSidebarShopSelector() {
  const container = $('shop-selector');
  if (!container) return;

  const { shops } = store.state;
  const activeId  = store.state.ui.activeShopId;
  container.innerHTML = '';

  if (shops.length === 0) {
    container.innerHTML = `
      <p style="font-size:.75rem;color:var(--clr-text-3);padding:4px 8px;font-style:italic">
        Aucun magasin créé
      </p>`;
    return;
  }

  // Option "aucun magasin"
  const noneBtn = document.createElement('button');
  noneBtn.className = `shop-selector-item${!activeId ? ' active' : ''}`;
  noneBtn.setAttribute('data-action', 'sidebar-select-shop');
  noneBtn.setAttribute('data-id', '');
  noneBtn.innerHTML = `
    <div class="shop-selector-item__icon" style="background:var(--clr-bg-600)">
      <span class="material-symbols-outlined" style="color:var(--clr-text-3)">remove</span>
    </div>
    <span class="shop-selector-item__name">Aucun (vue générale)</span>
  `;
  container.appendChild(noneBtn);

  shops.forEach(shop => {
    const isActive = shop.id === activeId;
    const btn = document.createElement('button');
    btn.className = `shop-selector-item${isActive ? ' active' : ''}`;
    btn.setAttribute('data-action', 'sidebar-select-shop');
    btn.setAttribute('data-id', shop.id);
    btn.innerHTML = `
      <div class="shop-selector-item__icon" style="background:${shop.color}22">
        <span class="material-symbols-outlined" style="color:${shop.color}">${shop.icon}</span>
      </div>
      <span class="shop-selector-item__name">${escHtml(shop.name)}</span>
      ${isActive
        ? '<span class="material-symbols-outlined" style="font-size:16px;color:var(--clr-primary)">check</span>'
        : ''}
    `;
    container.appendChild(btn);
  });
}

// ═══════════════════════════════════════════════════════════
// RENDU CATÉGORIES
// ═══════════════════════════════════════════════════════════

export function renderCategories() {
  const { categories } = store.state;
  const list = $('cat-list');
  if (!list) return;

  list.innerHTML = '';

  if (categories.length === 0) {
    list.innerHTML = `
      <li class="empty-state">
        <span class="material-symbols-outlined empty-state__icon">category</span>
        <p class="empty-state__title">Aucune catégorie</p>
      </li>`;
    return;
  }

  categories
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .forEach(cat => {
      const count = Categories.countItems(cat.id);
      const li = document.createElement('li');
      li.className = 'cat-card';
      li.dataset.id = cat.id;
      li.innerHTML = `
        <div class="cat-card__icon-wrap" style="background:${cat.color}22; color:${cat.color}">
          <span class="material-symbols-outlined">${cat.icon}</span>
        </div>
        <div class="cat-card__info">
          <div class="cat-card__name">${escHtml(cat.name)}</div>
          <div class="cat-card__count">${count} article${count > 1 ? 's' : ''}</div>
        </div>
        <div class="cat-card__actions">
          <button class="icon-btn" data-action="edit-cat" data-id="${cat.id}" aria-label="Modifier">
            <span class="material-symbols-outlined">edit</span>
          </button>
          <button class="icon-btn" data-action="delete-cat" data-id="${cat.id}" aria-label="Supprimer">
            <span class="material-symbols-outlined">delete</span>
          </button>
        </div>
      `;
      list.appendChild(li);
    });
}

// ═══════════════════════════════════════════════════════════
// RENDU HISTORIQUE
// ═══════════════════════════════════════════════════════════

export function renderHistory() {
  const { history } = store.state;
  const list  = $('history-list');
  const empty = $('history-empty');
  if (!list) return;

  if (history.length === 0) {
    list.innerHTML = '';
    if (empty) empty.hidden = false;
    return;
  }

  if (empty) empty.hidden = true;
  list.innerHTML = '';

  history.forEach(entry => {
    const date  = new Date(entry.date).toLocaleDateString('fr-FR', {
      day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
    const count = entry.items.length;
    const li = document.createElement('li');
    li.className = 'history-card';
    li.dataset.id     = entry.id;
    li.dataset.action = 'view-history';
    li.setAttribute('tabindex', '0');
    li.setAttribute('role', 'button');
    li.innerHTML = `
      <div class="history-card__icon">
        <span class="material-symbols-outlined">receipt_long</span>
      </div>
      <div class="history-card__body">
        <div class="history-card__date">${escHtml(entry.label || date)}</div>
        <div class="history-card__info">${count} article${count > 1 ? 's' : ''} · ${date}</div>
      </div>
      <div class="history-card__price">${formatPrice(entry.total)}</div>
    `;
    list.appendChild(li);
  });
}

// ═══════════════════════════════════════════════════════════
// MODALE ARTICLE
// ═══════════════════════════════════════════════════════════

export function openItemModal(item = null) {
  const { categories } = store.state;
  $('modal-item-title').textContent = item ? 'Modifier l\'article' : 'Ajouter un article';

  const catSelect = $('item-category');
  catSelect.innerHTML = '<option value="">Sans catégorie</option>';
  categories
    .slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.name;
      if (item?.categoryId === cat.id) opt.selected = true;
      catSelect.appendChild(opt);
    });

  $('item-id').value    = item?.id    || '';
  $('item-name').value  = item?.name  || '';
  $('item-qty').value   = item?.qty   !== undefined ? item.qty : 1;
  $('item-unit').value  = item?.unit  || '';
  $('item-price').value = item?.price > 0 ? item.price : '';
  $('item-note').value  = item?.note  || '';
  $('item-name').classList.remove('error');

  openModal('modal-item');
  requestAnimationFrame(() => $('item-name').focus());
}

// ═══════════════════════════════════════════════════════════
// MODALE CATÉGORIE
// ═══════════════════════════════════════════════════════════

export function openCategoryModal(cat = null) {
  $('modal-cat-title').textContent = cat ? 'Modifier la catégorie' : 'Nouvelle catégorie';
  $('cat-id').value    = cat?.id    || '';
  $('cat-name').value  = cat?.name  || '';
  $('cat-color').value = cat?.color || CATEGORY_COLORS[3].value;
  $('cat-icon').value  = cat?.icon  || CATEGORY_ICONS[0];

  renderColorPicker('color-picker', 'cat-color', cat?.color || CATEGORY_COLORS[3].value, CATEGORY_COLORS);
  renderIconPicker('icon-picker',   'cat-icon',  cat?.icon  || CATEGORY_ICONS[0],        CATEGORY_ICONS);

  openModal('modal-category');
  requestAnimationFrame(() => $('cat-name').focus());
}

// ═══════════════════════════════════════════════════════════
// MODALE MAGASIN — REFONTE COMPLÈTE
// Pensé pour : Marché, Resto, Intermarché, Pharmacie…
// ═══════════════════════════════════════════════════════════

export function openShopModal(shop = null) {
  $('modal-shop-title').textContent = shop ? `Modifier — ${shop.name}` : 'Nouveau magasin';
  $('shop-id').value    = shop?.id    || '';
  $('shop-name').value  = shop?.name  || '';
  $('shop-color').value = shop?.color || SHOP_COLORS[0].value;
  $('shop-icon').value  = shop?.icon  || SHOP_ICONS[0];

  // Pré-remplir le type si création
  renderShopTypeSelector(shop);
  renderColorPicker('shop-color-picker', 'shop-color', shop?.color || SHOP_COLORS[0].value, SHOP_COLORS);
  renderIconPicker('shop-icon-picker',   'shop-icon',  shop?.icon  || SHOP_ICONS[0],         SHOP_ICONS);
  renderCategoryOrderList(shop?.categoryOrder || []);

  openModal('modal-shop');
  requestAnimationFrame(() => $('shop-name').focus());
}

/**
 * Sélecteur de type de magasin : raccourcis pré-configurés.
 * Cliquer remplit nom, icône, couleur et rayons recommandés.
 */
function renderShopTypeSelector(existingShop) {
  const container = $('shop-type-selector');
  if (!container) return;

  const types = getShopTypes();
  container.innerHTML = '';

  types.forEach(type => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'shop-type-btn';
    btn.innerHTML = `
      <span class="material-symbols-outlined" style="color:${type.color}">${type.icon}</span>
      <span>${type.label}</span>
    `;

    btn.addEventListener('click', () => {
      // Remplir les champs
      $('shop-name').value  = type.label;
      $('shop-color').value = type.color;
      $('shop-icon').value  = type.icon;

      // Mettre à jour les pickers visuellement
      renderColorPicker('shop-color-picker', 'shop-color', type.color, SHOP_COLORS);
      renderIconPicker('shop-icon-picker',   'shop-icon',  type.icon,  SHOP_ICONS);

      // Pré-remplir l'ordre des rayons selon le type
      renderCategoryOrderList(type.categoryOrder);

      // Marquer actif
      container.querySelectorAll('.shop-type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });

    container.appendChild(btn);
  });
}

/**
 * Types prédéfinis de magasins.
 * categoryOrder = IDs des catégories par défaut dans cet ordre.
 */
function getShopTypes() {
  const { categories } = store.state;

  // Helper : trouver l'ID de catégorie par nom partiel
  const findCat = (...keywords) => {
    const cat = categories.find(c =>
      keywords.some(kw => c.name.toLowerCase().includes(kw.toLowerCase()))
    );
    return cat?.id || null;
  };

  const fruits    = findCat('fruit', 'légume');
  const viande    = findCat('viande', 'poisson');
  const laitier   = findCat('laitier', 'lait', 'œuf');
  const epicerie  = findCat('épicerie', 'epicerie');
  const boisson   = findCat('boisson');
  const hygiene   = findCat('hygiène', 'hygiene', 'beauté');
  const entretien = findCat('entretien');
  const boulange  = findCat('boulang');

  return [
    {
      label:         'Marché',
      icon:          'storefront',
      color:         'oklch(68% 0.2 145)',
      categoryOrder: [fruits, viande, boulange, laitier].filter(Boolean),
    },
    {
      label:         'Restaurant',
      icon:          'restaurant',
      color:         'oklch(72% 0.18 50)',
      categoryOrder: [boisson, viande, fruits, epicerie].filter(Boolean),
    },
    {
      label:         'Supermarché',
      icon:          'local_grocery_store',
      color:         'oklch(65% 0.2 240)',
      categoryOrder: [fruits, viande, laitier, boulange, epicerie, boisson, hygiene, entretien].filter(Boolean),
    },
    {
      label:         'Intermarché',
      icon:          'local_grocery_store',
      color:         'oklch(62% 0.22 25)',
      categoryOrder: [fruits, viande, laitier, epicerie, boisson, boulange, hygiene, entretien].filter(Boolean),
    },
    {
      label:         'Carrefour',
      icon:          'shopping_cart',
      color:         'oklch(65% 0.2 240)',
      categoryOrder: [fruits, viande, laitier, epicerie, boulange, boisson, hygiene, entretien].filter(Boolean),
    },
    {
      label:         'Pharmacie',
      icon:          'local_pharmacy',
      color:         'oklch(68% 0.2 145)',
      categoryOrder: [hygiene, entretien, laitier].filter(Boolean),
    },
    {
      label:         'Boulangerie',
      icon:          'bakery_dining',
      color:         'oklch(78% 0.15 65)',
      categoryOrder: [boulange, epicerie].filter(Boolean),
    },
    {
      label:         'Autre',
      icon:          'store',
      color:         'oklch(68% 0.2 265)',
      categoryOrder: [],
    },
  ];
}

/**
 * Rendu de la liste ordonnée des catégories.
 * Utilise uniquement setAttribute pour éviter le bug dataset camelCase.
 */
function renderCategoryOrderList(currentOrder = []) {
  const { categories } = store.state;
  const container = $('shop-category-order');
  if (!container) return;

  // Construire l'ordre complet : sélectionnés d'abord, puis le reste
  const selectedIds = currentOrder.filter(id => categories.find(c => c.id === id));
  const restIds     = categories
    .filter(c => !selectedIds.includes(c.id))
    .map(c => c.id);

  let order = [...selectedIds, ...restIds];

  const doRender = () => {
    container.innerHTML = '';

    order.forEach((catId, idx) => {
      const cat = categories.find(c => c.id === catId);
      if (!cat) return;

      // Vérifier si cette catégorie est "active" (dans l'ordre du magasin)
      const isInShop = selectedIds.includes(catId) ||
        idx < (currentOrder.length || order.length);

      const item = document.createElement('div');
      item.className = 'category-order-item';

      // ✅ Utiliser setAttribute au lieu de dataset pour éviter le bug
      item.setAttribute('data-cat-id', catId);
      item.setAttribute('data-idx', String(idx));

      // Checkbox pour inclure/exclure du magasin
      const isChecked = idx < order.indexOf(restIds[0] ?? null) ||
        selectedIds.includes(catId) ||
        currentOrder.length === 0;

      item.innerHTML = `
        <label class="cat-order-toggle" title="Inclure dans ce magasin">
          <input type="checkbox" class="cat-order-check"
            ${selectedIds.includes(catId) || currentOrder.length === 0 ? 'checked' : ''}
            data-cat-id="${catId}" />
        </label>
        <div class="cat-order-color" style="background:${cat.color}"></div>
        <span class="material-symbols-outlined" style="font-size:16px;color:${cat.color}">${cat.icon}</span>
        <span class="cat-order-name">${escHtml(cat.name)}</span>
        <div class="cat-order-arrows">
          <button type="button" class="cat-order-btn"
            data-move="up" data-idx="${idx}"
            ${idx === 0 ? 'disabled' : ''}
            title="Monter">
            <span class="material-symbols-outlined">arrow_upward</span>
          </button>
          <button type="button" class="cat-order-btn"
            data-move="down" data-idx="${idx}"
            ${idx === order.length - 1 ? 'disabled' : ''}
            title="Descendre">
            <span class="material-symbols-outlined">arrow_downward</span>
          </button>
        </div>
      `;

      // Boutons haut/bas
      item.querySelectorAll('[data-move]').forEach(btn => {
        btn.addEventListener('click', () => {
          const i   = parseInt(btn.dataset.idx, 10);
          const dir = btn.dataset.move;
          if (dir === 'up' && i > 0) {
            [order[i - 1], order[i]] = [order[i], order[i - 1]];
          } else if (dir === 'down' && i < order.length - 1) {
            [order[i], order[i + 1]] = [order[i + 1], order[i]];
          }
          doRender();
        });
      });

      container.appendChild(item);
    });
  };

  doRender();
}

/**
 * Lire l'ordre des catégories cochées depuis la liste.
 * @returns {string[]}
 */
export function readCategoryOrder() {
  const container = $('shop-category-order');
  if (!container) return [];

  const result = [];
  container.querySelectorAll('.category-order-item').forEach(item => {
    const checkbox = item.querySelector('.cat-order-check');
    const catId    = item.getAttribute('data-cat-id'); // ✅ getAttribute, pas dataset
    if (checkbox?.checked && catId) {
      result.push(catId);
    }
  });
  return result;
}

// ═══════════════════════════════════════════════════════════
// MODALE HISTORIQUE
// ═══════════════════════════════════════════════════════════

export function openHistoryDetail(histId) {
  const entry = store.state.history.find(h => h.id === histId);
  if (!entry) return;

  $('modal-hist-title').textContent = entry.label || 'Détail';
  const body = $('modal-hist-body');
  body.innerHTML = '';

  const dateP = document.createElement('p');
  dateP.textContent = new Date(entry.date).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
  dateP.style.cssText = 'color:var(--clr-text-2);font-size:.875rem;margin-bottom:12px';
  body.appendChild(dateP);

  entry.items.forEach(item => {
    const qty = formatQty(item.qty, item.unit);
    const row = document.createElement('div');
    row.className = 'hist-detail-item';
    row.innerHTML = `
      <span class="hist-detail-item__name">${escHtml(item.name)}</span>
      <span class="hist-detail-item__meta">
        ${qty ? escHtml(qty) : ''}
        ${item.price > 0 ? ` · ${formatPrice(item.price * item.qty)}` : ''}
      </span>
    `;
    body.appendChild(row);
  });

  const totalDiv = document.createElement('div');
  totalDiv.className = 'hist-detail-total';
  totalDiv.innerHTML = `<span>Total estimé</span><span>${formatPrice(entry.total)}</span>`;
  body.appendChild(totalDiv);

  $('btn-restore-session').dataset.histId = histId;
  openModal('modal-history-detail');
}

// ═══════════════════════════════════════════════════════════
// PICKERS COULEUR / ICÔNE
// ═══════════════════════════════════════════════════════════

function renderColorPicker(containerId, hiddenId, selected, colors) {
  const container = $(containerId);
  if (!container) return;
  container.innerHTML = '';

  colors.forEach(({ name, value }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `color-swatch${value === selected ? ' selected' : ''}`;
    btn.title = name;
    btn.setAttribute('aria-label', name);
    btn.style.background = value;

    btn.addEventListener('click', () => {
      $(hiddenId).value = value;
      container.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      btn.classList.add('selected');
    });

    container.appendChild(btn);
  });
}

function renderIconPicker(containerId, hiddenId, selected, icons) {
  const container = $(containerId);
  if (!container) return;
  container.innerHTML = '';

  icons.forEach(icon => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `icon-swatch${icon === selected ? ' selected' : ''}`;
    btn.title = icon;
    btn.setAttribute('aria-label', icon);
    btn.innerHTML = `<span class="material-symbols-outlined">${icon}</span>`;

    btn.addEventListener('click', () => {
      $(hiddenId).value = icon;
      container.querySelectorAll('.icon-swatch').forEach(s => s.classList.remove('selected'));
      btn.classList.add('selected');
    });

    container.appendChild(btn);
  });
}

// ═══════════════════════════════════════════════════════════
// HEADER / FILTRES
// ═══════════════════════════════════════════════════════════

export function updateHeaderContext() {
  const shop   = Shops.getActive();
  const nameEl = $('header-shop-name');
  const iconEl = $('header-shop-icon');
  if (!nameEl || !iconEl) return;

  if (shop) {
    nameEl.textContent   = shop.name;
    iconEl.textContent   = shop.icon;
    iconEl.style.color   = shop.color;
  } else {
    nameEl.textContent   = 'APP-MAG';
    iconEl.textContent   = 'shopping_cart';
    iconEl.style.color   = 'var(--clr-primary)';
  }
}

export function renderCategoryFilter() {
  const { categories } = store.state;
  const sel     = $('filter-category');
  const current = sel?.value;
  if (!sel) return;

  sel.innerHTML = '<option value="">Toutes catégories</option>';
  categories
    .slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.name;
      if (cat.id === current) opt.selected = true;
      sel.appendChild(opt);
    });
}
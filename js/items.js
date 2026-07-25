/**
 * items.js — Logique métier des articles
 * Toutes les opérations CRUD passent par le store.
 */

import { store } from './store.js';

/**
 * Génère un ID unique.
 * @returns {string}
 */
function uid() {
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const Items = {

  /**
   * Ajouter un nouvel article.
   * @param {Partial<import('./store.js').Item>} data
   * @returns {import('./store.js').Item}
   */
  add(data) {
    const maxOrder = store.state.items.reduce((m, i) => Math.max(m, i.order ?? 0), -1);
    const item = {
      id:         uid(),
      name:       (data.name || '').trim(),
      qty:        parseFloat(data.qty) || 1,
      unit:       data.unit || '',
      price:      parseFloat(data.price) || 0,
      categoryId: data.categoryId || '',
      note:       (data.note || '').trim(),
      checked:    false,
      order:      maxOrder + 1,
      createdAt:  Date.now(),
    };

    store.commit('items:added', s => {
      s.items.push(item);
    }, ['items']);

    return item;
  },

  /**
   * Modifier un article existant.
   * @param {string} id
   * @param {Partial<import('./store.js').Item>} data
   */
  update(id, data) {
    store.commit('items:updated', s => {
      const idx = s.items.findIndex(i => i.id === id);
      if (idx === -1) return;
      s.items[idx] = {
        ...s.items[idx],
        name:       (data.name || s.items[idx].name).trim(),
        qty:        parseFloat(data.qty) ?? s.items[idx].qty,
        unit:       data.unit !== undefined ? data.unit : s.items[idx].unit,
        price:      parseFloat(data.price) ?? s.items[idx].price,
        categoryId: data.categoryId !== undefined ? data.categoryId : s.items[idx].categoryId,
        note:       data.note !== undefined ? data.note.trim() : s.items[idx].note,
      };
    }, ['items']);
  },

  /**
   * Supprimer un article.
   * @param {string} id
   */
  remove(id) {
    store.commit('items:removed', s => {
      s.items = s.items.filter(i => i.id !== id);
    }, ['items']);
  },

  /**
   * Basculer l'état coché d'un article.
   * @param {string} id
   */
  toggle(id) {
    store.commit('items:toggled', s => {
      const item = s.items.find(i => i.id === id);
      if (item) item.checked = !item.checked;
    }, ['items']);
  },

  /**
   * Supprimer tous les articles cochés.
   * @returns {number} nombre d'articles supprimés
   */
  clearChecked() {
    const count = store.state.items.filter(i => i.checked).length;
    store.commit('items:clearedChecked', s => {
      s.items = s.items.filter(i => !i.checked);
    }, ['items']);
    return count;
  },

  /**
   * Tout cocher / tout décocher.
   * @param {boolean} checked
   */
  setAllChecked(checked) {
    store.commit('items:allChecked', s => {
      s.items.forEach(i => { i.checked = checked; });
    }, ['items']);
  },

  /**
   * Calculer le sous-total des articles non cochés.
   * @returns {number}
   */
  getTotalUnchecked() {
    return store.state.items
      .filter(i => !i.checked)
      .reduce((sum, i) => sum + i.price * i.qty, 0);
  },

  /**
   * Calculer le total général.
   * @returns {number}
   */
  getTotal() {
    return store.state.items
      .reduce((sum, i) => sum + i.price * i.qty, 0);
  },

  /**
   * Archiver la liste courante dans l'historique, puis la vider.
   * @param {string} [label]
   */
  archiveToHistory(label = '') {
    const items = [...store.state.items];
    if (items.length === 0) return;

    const entry = {
      id:    `hist_${Date.now()}`,
      date:  Date.now(),
      items: JSON.parse(JSON.stringify(items)), // deep copy
      total: items.reduce((s, i) => s + i.price * i.qty, 0),
      label: label || new Date().toLocaleDateString('fr-FR', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      }),
    };

    store.commit('history:added', s => {
      s.history.unshift(entry);
      s.items = [];
    }, ['items', 'history']);
  },

  /**
   * Restaurer une session depuis l'historique.
   * @param {string} historyId
   */
  restoreFromHistory(historyId) {
    const entry = store.state.history.find(h => h.id === historyId);
    if (!entry) return;

    store.commit('items:restored', s => {
      s.items = entry.items.map(i => ({ ...i, checked: false }));
    }, ['items']);
  },
};
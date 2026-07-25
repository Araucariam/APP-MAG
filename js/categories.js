/**
 * categories.js — Logique métier des catégories
 */

import { store } from './store.js';

function uid() {
  return `cat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Couleurs oklch disponibles pour le picker */
export const CATEGORY_COLORS = [
  { name: 'Rouge',    value: 'oklch(62% 0.22 25)' },
  { name: 'Orange',  value: 'oklch(72% 0.18 50)' },
  { name: 'Jaune',   value: 'oklch(82% 0.18 90)' },
  { name: 'Vert',    value: 'oklch(68% 0.2 145)' },
  { name: 'Teal',    value: 'oklch(70% 0.18 185)' },
  { name: 'Bleu',    value: 'oklch(65% 0.2 240)' },
  { name: 'Violet',  value: 'oklch(68% 0.2 290)' },
  { name: 'Rose',    value: 'oklch(70% 0.2 340)' },
];

/** Icônes Material Symbols disponibles pour les catégories */
export const CATEGORY_ICONS = [
  'nutrition', 'kebab_dining', 'egg', 'bakery_dining',
  'local_bar', 'soap', 'cleaning_services', 'breakfast_dining',
  'local_pharmacy', 'pets', 'child_care', 'sports_soccer',
  'liquor', 'coffee', 'icecream', 'lunch_dining',
  'set_meal', 'rice_bowl', 'ramen_dining', 'tapas',
  'cake', 'cookie', 'grocery', 'store',
];

export const Categories = {

  /**
   * Ajouter une catégorie.
   * @param {{name: string, color: string, icon: string}} data
   */
  add(data) {
    const maxOrder = store.state.categories.reduce((m, c) => Math.max(m, c.order ?? 0), -1);
    const cat = {
      id:    uid(),
      name:  (data.name || '').trim(),
      color: data.color || CATEGORY_COLORS[5].value,
      icon:  data.icon  || 'category',
      order: maxOrder + 1,
    };

    store.commit('categories:added', s => {
      s.categories.push(cat);
    }, ['categories']);

    return cat;
  },

  /**
   * Modifier une catégorie.
   * @param {string} id
   * @param {{name?: string, color?: string, icon?: string}} data
   */
  update(id, data) {
    store.commit('categories:updated', s => {
      const cat = s.categories.find(c => c.id === id);
      if (!cat) return;
      if (data.name  !== undefined) cat.name  = data.name.trim();
      if (data.color !== undefined) cat.color = data.color;
      if (data.icon  !== undefined) cat.icon  = data.icon;
    }, ['categories']);
  },

  /**
   * Supprimer une catégorie (retire aussi la référence dans les articles).
   * @param {string} id
   */
  remove(id) {
    store.commit('categories:removed', s => {
      s.categories = s.categories.filter(c => c.id !== id);
      // Désassocier les articles liés
      s.items.forEach(item => {
        if (item.categoryId === id) item.categoryId = '';
      });
    }, ['categories', 'items']);
  },

  /**
   * Trouver une catégorie par ID.
   * @param {string} id
   * @returns {import('./store.js').Category|undefined}
   */
  getById(id) {
    return store.state.categories.find(c => c.id === id);
  },

  /**
   * Compter les articles d'une catégorie.
   * @param {string} catId
   * @returns {number}
   */
  countItems(catId) {
    return store.state.items.filter(i => i.categoryId === catId).length;
  },
};
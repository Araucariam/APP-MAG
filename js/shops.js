/**
 * shops.js — Logique métier des magasins
 * Un magasin définit :
 *   - un nom + icône + couleur
 *   - un ordre personnalisé des catégories (parcours en rayon)
 * Les articles sont filtrés par magasin si des catégories
 * lui sont associées.
 */

import { store } from './store.js';

function uid() {
  return `shop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const SHOP_ICONS = [
  'shopping_cart', 'storefront', 'local_grocery_store',
  'local_pharmacy', 'restaurant', 'coffee',
  'bakery_dining',  'local_mall', 'warehouse',
  'store',          'liquor',     'spa',
];

export const SHOP_COLORS = [
  { name: 'Violet',  value: 'oklch(68% 0.2 265)' },
  { name: 'Vert',    value: 'oklch(68% 0.2 145)' },
  { name: 'Rouge',   value: 'oklch(62% 0.22 25)'  },
  { name: 'Bleu',    value: 'oklch(65% 0.2 240)'  },
  { name: 'Orange',  value: 'oklch(72% 0.18 50)'  },
  { name: 'Rose',    value: 'oklch(70% 0.2 340)'  },
  { name: 'Teal',    value: 'oklch(70% 0.18 185)' },
  { name: 'Jaune',   value: 'oklch(82% 0.18 90)'  },
];

export const Shops = {

  /** Récupérer tous les magasins triés */
  getAll() {
    return [...store.state.shops].sort((a, b) =>
      (a.createdAt ?? 0) - (b.createdAt ?? 0)
    );
  },

  /** Récupérer le magasin actif */
  getActive() {
    const id = store.state.ui.activeShopId;
    return store.state.shops.find(s => s.id === id) || null;
  },

  /** Définir le magasin actif */
  setActive(shopId) {
    store.state.ui.activeShopId = shopId;
    store.emit('shop:changed', { shopId });
  },

  /** Ajouter un magasin */
  add(data) {
    const shop = {
      id:            uid(),
      name:          (data.name || '').trim(),
      icon:          data.icon  || 'shopping_cart',
      color:         data.color || SHOP_COLORS[0].value,
      categoryOrder: data.categoryOrder || [],
      createdAt:     Date.now(),
    };
    store.commit('shops:added', s => {
      s.shops.push(shop);
    }, ['shops']);
    return shop;
  },

  /** Modifier un magasin */
  update(id, data) {
    store.commit('shops:updated', s => {
      const shop = s.shops.find(sh => sh.id === id);
      if (!shop) return;
      if (data.name          !== undefined) shop.name          = data.name.trim();
      if (data.icon          !== undefined) shop.icon          = data.icon;
      if (data.color         !== undefined) shop.color         = data.color;
      if (data.categoryOrder !== undefined) shop.categoryOrder = data.categoryOrder;
    }, ['shops']);
  },

  /** Supprimer un magasin */
  remove(id) {
    store.commit('shops:removed', s => {
      s.shops = s.shops.filter(sh => sh.id !== id);
      if (s.ui.activeShopId === id) s.ui.activeShopId = '';
    }, ['shops']);
  },

  /**
   * Obtenir les articles filtrés et ordonnés pour un magasin.
   * Si le magasin a un categoryOrder défini, les articles
   * sont groupés et ordonnés selon le parcours en rayon.
   *
   * @param {string} shopId
   * @param {import('./store.js').Item[]} items
   * @returns {{ category: Object|null, items: Object[] }[]}
   */
  getItemsForShop(shopId, items) {
    const { categories } = store.state;
    const shop = store.state.shops.find(s => s.id === shopId);

    if (!shop) return [];

    // Ordre des catégories défini par le magasin
    const catOrder = shop.categoryOrder.length > 0
      ? shop.categoryOrder
      : categories.map(c => c.id);

    // Grouper les articles par catégorie
    const groups = new Map();

    // Initialiser les groupes dans l'ordre du magasin
    catOrder.forEach(catId => {
      const cat = categories.find(c => c.id === catId);
      if (cat) groups.set(catId, { category: cat, items: [] });
    });

    // Groupe "Sans catégorie"
    groups.set('__none__', { category: null, items: [] });

    // Répartir les articles
    items.forEach(item => {
      const catId = item.categoryId || '__none__';
      if (groups.has(catId)) {
        groups.get(catId).items.push(item);
      } else {
        // Catégorie pas dans l'ordre du magasin → ajouter à la fin
        const cat = categories.find(c => c.id === catId);
        groups.set(catId, { category: cat || null, items: [item] });
      }
    });

    // Retourner uniquement les groupes non vides
    return [...groups.values()].filter(g => g.items.length > 0);
  },

  /**
   * Mettre à jour l'ordre des catégories d'un magasin
   * (drag & drop ou réorganisation manuelle).
   * @param {string} shopId
   * @param {string[]} categoryIds
   */
  updateCategoryOrder(shopId, categoryIds) {
    this.update(shopId, { categoryOrder: categoryIds });
  },
};
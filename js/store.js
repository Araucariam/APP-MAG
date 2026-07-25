/**
 * store.js — État global réactif (pub/sub)
 * CORRECTIF : commit émet toujours 'change' en plus de l'event spécifique
 * AJOUT : gestion des magasins
 */

import { Storage } from './storage.js';

const KEYS = {
  ITEMS:      'items',
  CATEGORIES: 'categories',
  HISTORY:    'history',
  SHOPS:      'shops',
  SETTINGS:   'settings',
};

function createStore() {
  const listeners = new Map();

  const state = {
    items:      Storage.get(KEYS.ITEMS, []),
    categories: Storage.get(KEYS.CATEGORIES, getDefaultCategories()),
    history:    Storage.get(KEYS.HISTORY, []),
    shops:      Storage.get(KEYS.SHOPS, getDefaultShops()),
    settings:   Storage.get(KEYS.SETTINGS, {
      defaultSort:   'order',
      defaultFilter: '',
      activeShopId:  '',
    }),

    // État UI — non persisté
    ui: {
      searchQuery:   '',
      filterCategory:'',
      sortBy:        'order',
      currentRoute:  'list',
      sidebarOpen:   false,
      activeShopId:  '',
    },
  };

  function persist(...keys) {
    keys.forEach(k => {
      const storeKey = KEYS[k.toUpperCase()];
      if (storeKey) Storage.set(storeKey, state[k]);
    });
  }

  return {
    state,

    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return () => listeners.get(event)?.delete(handler);
    },

    emit(event, payload) {
      // Émettre l'event spécifique
      listeners.get(event)?.forEach(fn => fn(payload));
      // Toujours émettre 'change' — C'était le bug principal
      if (event !== 'change') {
        listeners.get('change')?.forEach(fn => fn({ event, payload }));
      }
    },

    /**
     * CORRECTIF : on émet maintenant systématiquement 'change'
     * via emit() qui le propage toujours.
     */
    commit(event, mutationFn, persistKeys = []) {
      mutationFn(state);
      if (persistKeys.length) persist(...persistKeys);
      this.emit(event, state);
      // 'change' est émis par emit() automatiquement ci-dessus
    },
  };
}

// ── Données par défaut ────────────────────────────────────

function getDefaultCategories() {
  return [
    { id: 'cat_1', name: 'Fruits & Légumes',  color: 'oklch(68% 0.2 145)',  icon: 'nutrition',            order: 0 },
    { id: 'cat_2', name: 'Viandes & Poissons', color: 'oklch(62% 0.22 25)',  icon: 'kebab_dining',         order: 1 },
    { id: 'cat_3', name: 'Produits laitiers',  color: 'oklch(82% 0.1 90)',   icon: 'egg',                  order: 2 },
    { id: 'cat_4', name: 'Épicerie',           color: 'oklch(72% 0.18 50)',  icon: 'bakery_dining',        order: 3 },
    { id: 'cat_5', name: 'Boissons',           color: 'oklch(65% 0.2 240)',  icon: 'local_bar',            order: 4 },
    { id: 'cat_6', name: 'Hygiène & Beauté',   color: 'oklch(70% 0.2 340)',  icon: 'soap',                 order: 5 },
    { id: 'cat_7', name: 'Entretien',          color: 'oklch(70% 0.18 185)', icon: 'cleaning_services',    order: 6 },
    { id: 'cat_8', name: 'Boulangerie',        color: 'oklch(78% 0.15 65)',  icon: 'breakfast_dining',     order: 7 },
  ];
}

function getDefaultShops() {
  return [
    {
      id:    'shop_1',
      name:  'Courses générales',
      icon:  'shopping_cart',
      color: 'oklch(68% 0.2 265)',
      // Ordre des catégories dans ce magasin
      categoryOrder: ['cat_1','cat_2','cat_3','cat_4','cat_5','cat_6','cat_7','cat_8'],
      createdAt: Date.now(),
    },
    {
      id:    'shop_2',
      name:  'Marché',
      icon:  'storefront',
      color: 'oklch(68% 0.2 145)',
      categoryOrder: ['cat_1','cat_2','cat_8','cat_4'],
      createdAt: Date.now(),
    },
    {
      id:    'shop_3',
      name:  'Pharmacie',
      icon:  'local_pharmacy',
      color: 'oklch(62% 0.22 25)',
      categoryOrder: ['cat_6','cat_7'],
      createdAt: Date.now(),
    },
  ];
}

export const store = createStore();
/**
 * filters.js — Recherche, tri et filtrage des articles
 * Fonctions pures : ne modifient pas l'état, retournent
 * une nouvelle liste filtrée/triée.
 */

/**
 * Filtrer et trier les articles.
 * @param {import('./store.js').Item[]} items
 * @param {Object} opts
 * @param {string} opts.query          recherche textuelle
 * @param {string} opts.categoryId     filtre catégorie ('' = toutes)
 * @param {string} opts.sortBy         champ de tri
 * @param {import('./store.js').Category[]} opts.categories
 * @returns {import('./store.js').Item[]}
 */
export function applyFilters(items, { query, categoryId, sortBy, categories }) {
  let result = [...items];

  // ── Recherche ─────────────────────────────────────────
  if (query && query.trim()) {
    const q = normalize(query);
    result = result.filter(item =>
      normalize(item.name).includes(q) ||
      normalize(item.note).includes(q) ||
      getCategoryName(item.categoryId, categories).toLowerCase().includes(q)
    );
  }

  // ── Filtre catégorie ──────────────────────────────────
  if (categoryId) {
    result = result.filter(item => item.categoryId === categoryId);
  }

  // ── Tri ───────────────────────────────────────────────
  result = sortItems(result, sortBy, categories);

  return result;
}

/**
 * Trier les articles selon un critère.
 * @param {import('./store.js').Item[]} items
 * @param {string} sortBy
 * @param {import('./store.js').Category[]} categories
 * @returns {import('./store.js').Item[]}
 */
export function sortItems(items, sortBy, categories = []) {
  const sorted = [...items];

  switch (sortBy) {
    case 'name':
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
      break;

    case 'category': {
      const getCatName = id => {
        const cat = categories.find(c => c.id === id);
        return cat ? cat.name : 'zzzz'; // sans catégorie → fin
      };
      sorted.sort((a, b) => getCatName(a.categoryId).localeCompare(getCatName(b.categoryId), 'fr'));
      break;
    }

    case 'checked':
      sorted.sort((a, b) => {
        if (a.checked === b.checked) return (a.order ?? 0) - (b.order ?? 0);
        return a.checked ? 1 : -1;
      });
      break;

    case 'price':
      sorted.sort((a, b) => (a.price * a.qty) - (b.price * b.qty));
      break;

    case 'order':
    default:
      sorted.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      break;
  }

  return sorted;
}

/**
 * Grouper les articles par catégorie.
 * @param {import('./store.js').Item[]} items
 * @param {import('./store.js').Category[]} categories
 * @returns {Map<string, {category: import('./store.js').Category|null, items: import('./store.js').Item[]}>}
 */
export function groupByCategory(items, categories) {
  const groups = new Map();

  items.forEach(item => {
    const catId = item.categoryId || '__none__';
    if (!groups.has(catId)) {
      const cat = categories.find(c => c.id === catId) || null;
      groups.set(catId, { category: cat, items: [] });
    }
    groups.get(catId).items.push(item);
  });

  // Trier les groupes : catégories définies d'abord, puis "sans catégorie"
  const sorted = new Map(
    [...groups.entries()].sort(([aId, aG], [bId, bG]) => {
      if (aId === '__none__') return 1;
      if (bId === '__none__') return -1;
      return (aG.category?.order ?? 99) - (bG.category?.order ?? 99);
    })
  );

  return sorted;
}

// ── Helpers ───────────────────────────────────────────────

/**
 * Normaliser une chaîne pour la recherche (minuscule, sans accents).
 * @param {string} str
 * @returns {string}
 */
function normalize(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Obtenir le nom d'une catégorie.
 * @param {string} id
 * @param {import('./store.js').Category[]} categories
 * @returns {string}
 */
function getCategoryName(id, categories) {
  return categories.find(c => c.id === id)?.name || '';
}
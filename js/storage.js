/**
 * storage.js — Couche de persistance LocalStorage
 * Abstraction simple qui sérialise / désérialise en JSON.
 * Toutes les clés sont préfixées "appmag_" pour éviter
 * les collisions avec d'autres apps sur le même domaine.
 */

const PREFIX = 'appmag_';

export const Storage = {
  /**
   * Lire une valeur ; retourne `defaultValue` si absente ou invalide.
   * @template T
   * @param {string} key
   * @param {T} defaultValue
   * @returns {T}
   */
  get(key, defaultValue = null) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw !== null ? JSON.parse(raw) : defaultValue;
    } catch (err) {
      console.warn(`[Storage] Lecture échouée pour "${key}"`, err);
      return defaultValue;
    }
  },

  /**
   * Écrire une valeur (sérialisée en JSON).
   * @param {string} key
   * @param {*} value
   */
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (err) {
      console.error(`[Storage] Écriture échouée pour "${key}"`, err);
      // Gestion stockage plein (quota exceeded)
      if (err.name === 'QuotaExceededError') {
        console.error('[Storage] Stockage local plein !');
      }
    }
  },

  /**
   * Supprimer une clé.
   * @param {string} key
   */
  remove(key) {
    localStorage.removeItem(PREFIX + key);
  },

  /**
   * Exporter toutes les données de l'app sous forme d'objet.
   * @returns {Object}
   */
  exportAll() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const fullKey = localStorage.key(i);
      if (fullKey.startsWith(PREFIX)) {
        const key = fullKey.slice(PREFIX.length);
        try {
          data[key] = JSON.parse(localStorage.getItem(fullKey));
        } catch {
          data[key] = localStorage.getItem(fullKey);
        }
      }
    }
    return data;
  },

  /**
   * Importer un objet complet (remplace les clés existantes).
   * @param {Object} data
   */
  importAll(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Données invalides');
    }
    Object.entries(data).forEach(([key, value]) => {
      this.set(key, value);
    });
  },
};
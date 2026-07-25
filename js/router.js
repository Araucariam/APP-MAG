/**
 * router.js — Routing par onglets + sidebar
 * CORRECTIF : navigate() synchronise sidebar ET nav-tabs
 */

import { store } from './store.js';

const routeCallbacks = new Map();

export function onRoute(route, callback) {
  routeCallbacks.set(route, callback);
}

export function navigate(route) {
  // Nav tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    const isActive = tab.dataset.route === route;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });

  // Sidebar nav items
  document.querySelectorAll('.sidebar__nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });

  // Vues
  document.querySelectorAll('.view').forEach(view => {
    const isActive = view.id === `view-${route}`;
    view.hidden = !isActive;
    view.classList.toggle('active', isActive);
  });

  store.state.ui.currentRoute = route;
  routeCallbacks.get(route)?.();

  document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
}

export function initRouter() {
  // Nav tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => navigate(tab.dataset.route));
  });

  // Escape → fermer modales
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not([hidden])').forEach(m => {
        m.hidden = true;
      });
    }
  });

  navigate('list');
}
// =============================================================================
// Public API Surface — @nalunpos/shared/ui
// Expone componentes UI compartidos, servicios de notificación y utilidades.
// =============================================================================

export * from './notification/notification.model';
export * from './notification/notification.service';
export * from './notification/toast-notification.component';

// ── Dumb Components reutilizables (Page Layout) ──
export * from './page-hero-card/page-hero-card.model';
export * from './page-hero-card/page-hero-card.component';

export * from './metrics-bento-grid/metrics-bento-grid.model';
export * from './metrics-bento-grid/metrics-bento-grid.component';

export * from './quick-filter-bar/quick-filter-bar.model';
export * from './quick-filter-bar/quick-filter-bar.component';

export * from './advanced-filter-drawer/advanced-filter-drawer.model';
export * from './advanced-filter-drawer/advanced-filter-drawer-chips';
export * from './advanced-filter-drawer/advanced-filter-drawer.component';
export * from './active-filter-chips/active-filter-chips.component';

// ── Shell Compartido de Formularios Modales ──
export * from './form-dialog/form-dialog.component';
export * from './form-dialog/open-form-dialog';

// ── Modal Global de Confirmación ──
export * from './confirmation-dialog/confirmation-dialog.model';
export * from './confirmation-dialog/confirmation-dialog.component';
export * from './confirmation-dialog/confirmation-dialog.service';

// ── Errores Compartidos (403, 404) ──
export * from './errors/forbidden.component';
export * from './errors/not-found.component';

// ── Layout Compartido y Navegación (App Shell, Header, Sidebar) ──
export * from './layout/layout.service';
export * from './layout/header/header.component';
export * from './layout/sidebar/sidebar.component';
export * from './layout/app-shell/app-shell.component';

// ── Autenticación Compartida ──
export * from './auth/base-login.component';

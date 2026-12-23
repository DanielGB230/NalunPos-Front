// =============================================================================
// Public API Surface — @nalunpos/shared/data-access
// Expone interceptores HTTP base, modelos de error y utilidades de comunicación backend.
// =============================================================================

export * from './models/app-error.model';
export * from './interfaces/paged-result.interface';
export * from './interceptors/correlation-id.interceptor';
export * from './interceptors/error.interceptor';
export * from './config/app-config.interface';
export * from './config/app-config.token';
export * from './config/validate-app-config';
export * from './config/load-app-config';

// Modelos y contratos compartidos
export * from './models/warehouse.model';
export * from './models/branch.model';
export * from './models/supplier.model';
export * from './models/tenant.model';
export * from './models/category.model';
export * from './models/product.model';
export * from './models/tenant-settings.model';
export * from './models/inventory.model';
export * from './models/stock-level.model';
export * from './models/stock-adjustment.model';
export * from './models/stock-transfer.model';

// Contratos y tipos generados desde OpenAPI v1
export * from './generated/openapi.types';

// Servicios API compartidos
export * from './services/warehouse-api.service';
export * from './services/branch-api.service';
export * from './services/supplier-api.service';
export * from './services/category-api.service';
export * from './services/product-api.service';
export * from './services/tenant-settings-api.service';
export * from './services/inventory-api.service';
export * from './services/stock-level-api.service';
export * from './services/stock-adjustment-api.service';
export * from './services/stock-transfer-api.service';

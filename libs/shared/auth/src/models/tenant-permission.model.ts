// =============================================================================
// tenant-permission.model.ts — @nalunpos/shared/auth
// Capacidades de UI derivadas exclusivamente del rol canónico de sesión
// (ADR 0023 §7 y ADR 0045 del backend). La API sigue siendo la autoridad final:
// si un permiso falta o cambia, responde 403 y el cliente traduce el código
// estable. Cualquier rol ausente o no canónico concede cero permisos.
// =============================================================================

import { isUserRole, type UserRole } from './user-role.model';

export const TENANT_PERMISSION_CODES = {
  INVENTORY_ADJUST_STOCK: 'Permissions.Inventory.AdjustStock',
} as const;

export type TenantPermissionCode =
  (typeof TENANT_PERMISSION_CODES)[keyof typeof TENANT_PERMISSION_CODES];

/**
 * Catálogo por defecto de roles de sistema de tenant
 * (DefaultTenantRoleCatalog del backend). SuperAdmin es un rol de plataforma
 * sin privilegios de tenant.
 */
const PERMISSIONS_BY_ROLE: Readonly<Record<UserRole, readonly TenantPermissionCode[]>> = {
  SuperAdmin: [],
  TenantAdmin: [TENANT_PERMISSION_CODES.INVENTORY_ADJUST_STOCK],
  Supervisor: [TENANT_PERMISSION_CODES.INVENTORY_ADJUST_STOCK],
  InventoryManager: [TENANT_PERMISSION_CODES.INVENTORY_ADJUST_STOCK],
  Cajero: [],
};

export function roleHasPermission(role: unknown, permission: TenantPermissionCode): boolean {
  if (!isUserRole(role)) {
    return false;
  }

  return PERMISSIONS_BY_ROLE[role].includes(permission);
}

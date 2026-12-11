// =============================================================================
// app-allowed-roles.token.ts — @nalunpos/shared/auth
// Roles válidos para la aplicación actual (Platform vs Tenant).
// =============================================================================

import { InjectionToken } from '@angular/core';
import type { UserRole } from '../models/user-role.model';

export const APP_ALLOWED_ROLES = new InjectionToken<readonly UserRole[]>('APP_ALLOWED_ROLES');

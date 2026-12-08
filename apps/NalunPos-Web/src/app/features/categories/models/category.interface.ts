import type { components } from '@nalunpos/shared/data-access';

export interface CategoryDto {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

// Requests derivados del contrato OpenAPI v1 (ADR 0016).
export type CreateCategoryRequest = components['schemas']['CreateCategoryRequest'];
export type UpdateCategoryRequest = components['schemas']['UpdateCategoryRequest'];

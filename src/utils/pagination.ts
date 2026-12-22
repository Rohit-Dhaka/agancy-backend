export interface PaginationInput {
  page: number;
  limit: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export function getPagination({ page, limit }: PaginationInput) {
  return { skip: (page - 1) * limit, limit };
}

export function buildMeta({ page, limit }: PaginationInput, total: number): PaginationMeta {
  return { page, limit, total };
}
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
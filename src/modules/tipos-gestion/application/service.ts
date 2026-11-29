import type { TiposGestionRepository } from './ports';

export class TiposGestionService {
  constructor(private readonly repository: TiposGestionRepository) {}
  async list(filters: { level?: number; required?: boolean } = {}) {
    const items = await this.repository.listManagementTypes();
    return items.filter(
      (item) =>
        (filters.level === undefined || item.level === filters.level) &&
        (filters.required === undefined || item.required === filters.required),
    );
  }
}

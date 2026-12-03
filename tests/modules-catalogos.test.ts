import { describe, expect, it } from 'vitest';
import { createCatalogosRouter } from '../src/modules/catalogos/http/router';
import type { CatalogRepository } from '../src/modules/catalogos/application/ports';
import type { Station } from '../src/modules/catalogos/domain/catalog';
import type { ManagementType } from '../src/modules/tipos-gestion/domain/model';
import { AppError } from '../src/shared/errors/app-error';

const station: Station = {
  id: '60001',
  address: 'Dirección de prueba',
  commune: 'Comuna de prueba',
  legalName: 'Sociedad ficticia de prueba',
  zoneManagerId: null,
  commercialManagerId: null,
  zoneManager: 'Jefatura de prueba',
  commercialManager: 'Área de prueba',
  companyRut: 'RUT-TEST-01',
  legalRepresentative: 'Representante de prueba',
  legalRepresentativeRut: null,
  estado: 'No',
};

function repository(
  initial: Station[] = [station],
  managementTypes: ManagementType[] = [],
): CatalogRepository {
  const items = [...initial];
  return {
    listStations: async () => items,
    findStationById: async (id) => items.find((item) => item.id === id) ?? null,
    saveStation: async (value) => {
      const index = items.findIndex((item) => item.id === value.id);
      if (index >= 0) items[index] = value;
      else items.push(value);
    },
    listScopes: async () => [],
    listManagementTypes: async () => managementTypes,
    listStages: async () => [],
  };
}

function app(repo: CatalogRepository) {
  const router = createCatalogosRouter({
    repository: repo,
    authorize: (request, role) => request.headers.get('x-role') === role,
  });
  router.onError((error, context) => {
    const appError =
      error instanceof AppError ? error : new AppError('INTERNAL_ERROR', 'Error', 500);
    return context.json(
      { error: { code: appError.code, message: appError.message }, meta: { requestId: 'test' } },
      appError.status,
    );
  });
  return router;
}

const auth = { 'x-role': 'indagación' };
// Los IDs y nombres del catálogo son valores sintéticos de prueba.
const managementTypes: ManagementType[] = [
  { id: '1', parentId: null, scopeId: null, name: 'Requerido N1', level: 1, required: true },
  { id: '2', parentId: '1', scopeId: null, name: 'Opcional N3', level: 3, required: false },
  { id: '3', parentId: null, scopeId: null, name: 'Opcional N1', level: 1, required: false },
];

describe('catálogos de estaciones', () => {
  it('lista estaciones con el envelope estándar', async () => {
    const response = await app(repository()).request('/items', { headers: auth });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      exito: true,
      mensaje: [{ id: '60001', legalName: station.legalName }],
      meta: {},
    });
  });

  it('crea una estación', async () => {
    const response = await app(repository([])).request('/items', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ ...station }),
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      exito: true,
      mensaje: { estado: 'No', id: '60001' },
    });
  });

  it('rechaza un body inválido y una solicitud sin autorización', async () => {
    const invalid = await app(repository([])).request('/items', {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ id: '' }),
    });
    expect(invalid.status).toBe(400);
    const unauthorized = await app(repository()).request('/items');
    expect(unauthorized.status).toBe(403);
  });

  it('devuelve no encontrado y actualiza una estación', async () => {
    const missing = await app(repository()).request('/items/missing', { headers: auth });
    expect(missing.status).toBe(404);
    const updated = await app(repository()).request('/items/60001', {
      method: 'PUT',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ ...station, id: '60001', estado: 'Operativa' }),
    });
    expect(updated.status).toBe(200);
  });
});

describe('filtros de tipos de gestión', () => {
  it('filtra por nivel y requerido, combinando ambos parámetros', async () => {
    const router = app(repository([station], managementTypes));
    const response = await router.request('/management-types?level=1&required=true', {
      headers: auth,
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { mensaje: ManagementType[] };
    expect(body.mensaje).toEqual([managementTypes[0]]);
  });

  it('devuelve el árbol completo sin filtros y acepta required=false', async () => {
    const router = app(repository([station], managementTypes));
    const complete = await router.request('/management-types', { headers: auth });
    const optional = await router.request('/management-types?level=3&required=false', {
      headers: auth,
    });
    const completeBody = (await complete.json()) as { mensaje: ManagementType[] };
    const optionalBody = (await optional.json()) as { mensaje: ManagementType[] };
    expect(completeBody.mensaje).toEqual(managementTypes);
    expect(optionalBody.mensaje).toEqual([managementTypes[1]]);
  });

  it('rechaza filtros inválidos', async () => {
    const response = await app(repository([station], managementTypes)).request(
      '/management-types?level=abc&required=yes',
      { headers: auth },
    );
    expect(response.status).toBe(400);
  });
});

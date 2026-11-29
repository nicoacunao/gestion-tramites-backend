import { describe, expect, it } from 'vitest';
import { createBitacoraRouter } from '../src/modules/bitacora/http/router';
import type { LogRepository } from '../src/modules/bitacora/application/ports';
import type { LogEntry } from '../src/modules/bitacora/domain/log-entry';
import { BitacoraService } from '../src/modules/bitacora/application/service';
import { AppError } from '../src/shared/errors/app-error';

const entry: LogEntry = {
  id: '10001',
  managementId: '20001',
  userId: '30001',
  registeredOn: '2026-01-15',
  registeredAt: '10:30:00',
  title: 'Evento de prueba',
  comment: 'Comentario ficticio para la prueba.',
  type: 'novedad',
};

function repository(initial: LogEntry[] = [entry]): LogRepository {
  const entries = [...initial];
  return {
    listByManagement: async (managementId) =>
      entries.filter((item) => item.managementId === managementId),
    findById: async (id) => entries.find((item) => item.id === id) ?? null,
    append: async (value) => {
      const created = {
        ...value,
        id: String(entries.length + 1),
        registeredOn: value.registeredOn ?? '2026-01-15',
        registeredAt: value.registeredAt ?? '10:30:00',
      };
      entries.push(created);
      return created;
    },
  };
}

function app(repo: LogRepository) {
  const router = createBitacoraRouter({ repository: repo });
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

describe('bitácora', () => {
  it('usa la hora de America/Santiago cuando la fecha y hora no vienen informadas', async () => {
    let appended: Parameters<LogRepository['append']>[0] | undefined;
    const repo: LogRepository = {
      ...repository([]),
      append: async (value) => {
        appended = value;
        return { ...entry, ...value };
      },
    };
    const service = new BitacoraService(repo, () => new Date('2026-07-15T15:30:45.000Z'));

    await service.create({
      managementId: '20001',
      userId: '30001',
      title: 'Ingreso',
      comment: 'Se registró la gestión.',
      type: 'inicio',
    });

    expect(appended).toMatchObject({ registeredOn: '2026-07-15', registeredAt: '11:30:45' });
  });

  it('lista y obtiene entradas por id_gestion e id_entrada_bitacora', async () => {
    const router = app(repository());
    const list = await router.request('/items?managementId=20001');
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      exito: true,
      mensaje: [{ id: '10001', managementId: '20001' }],
    });
    const detail = await router.request('/items/10001');
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      exito: true,
      mensaje: { id: '10001', managementId: '20001' },
    });
  });

  it('acepta una entrada con un tipo permitido', async () => {
    const response = await app(repository([])).request('/items', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        managementId: '20001',
        userId: '30001',
        registeredOn: '2026-01-15',
        registeredAt: '10:30:00',
        title: 'Ingreso',
        comment: 'Se registró la gestión.',
        type: 'inicio',
      }),
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      exito: true,
      mensaje: { id: '1', type: 'inicio' },
    });
  });

  it('rechaza un tipo no permitido', async () => {
    const response = await app(repository([])).request('/items', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        managementId: '20001',
        userId: '30001',
        title: 'Ingreso',
        comment: 'Texto',
        type: 'otro',
      }),
    });
    expect(response.status).toBe(400);
  });
});

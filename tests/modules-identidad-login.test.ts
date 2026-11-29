import { describe, expect, it } from 'vitest';
import { login } from '../src/modules/identidad/application/login';
import { createLoginRouter } from '../src/modules/identidad/http/router';
import type { LoginDependencies } from '../src/modules/identidad/application/login';
import { AppError } from '../src/shared/errors/app-error';

const dependencies: LoginDependencies = {
  users: {
    findById: async () => null,
    findByRut: async (rut) =>
      rut === 'TEST-RUT-001'
        ? {
            id: 'user-test-1',
            rut,
            passwordHash: 'hash',
            names: 'Usuario',
            firstSurname: 'Prueba',
            secondSurname: null,
            email: 'usuario@example.test',
            phone: null,
            description: null,
            role: 'analista',
            organization: null,
            active: true,
            lastSessionAt: null,
          }
        : null,
    save: async () => undefined,
    upgradePasswordHash: async () => undefined,
  },
  passwords: {
    hash: async (value) => value,
    isHash: () => true,
    verify: async (value, hash) => value === 'correcta' && hash === 'hash',
  },
  sessions: {
    issue: async (userId) => ({
      userId,
      token: 'signed-token',
      expiresAt: '2026-11-05T20:00:00.000Z',
    }),
  },
};

const app = createLoginRouter(() => dependencies);
app.onError((error, context) => {
  const appError = error instanceof AppError ? error : new AppError('INTERNAL_ERROR', 'Error', 500);
  return context.json(
    { error: { code: appError.code, message: appError.message }, meta: { requestId: 'test' } },
    appError.status,
  );
});

describe('POST /login de identidad', () => {
  it('autentica y devuelve sesión y perfil público', async () => {
    const response = await app.request('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rut: 'TEST-RUT-001', password: 'correcta' }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      exito: true,
      mensaje: { accessToken: 'signed-token', user: { id: 'user-test-1', role: 'analista' } },
    });
  });

  it('rechaza credenciales inválidas sin revelar la causa', async () => {
    const response = await app.request('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rut: 'TEST-RUT-001', password: 'incorrecta' }),
    });
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: 'INVALID_CREDENTIALS' } });
  });

  it('rechaza un body inválido', async () => {
    const response = await app.request('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rut: '', password: '' }),
    });
    expect(response.status).toBe(400);
  });
});

describe('migración de contraseñas legadas', () => {
  it('convierte una contraseña plana válida en hash después de autenticar', async () => {
    let upgrade: { id: string; hash: string } | undefined;
    const legacyUser = {
      id: 'user-legacy-test',
      rut: 'TEST-RUT-LEGACY',
      passwordHash: 'secreto-legado',
      names: 'Usuario',
      firstSurname: 'Legado',
      secondSurname: null,
      email: 'legado@example.test',
      phone: null,
      description: null,
      role: 'analista',
      organization: null,
      active: true,
      lastSessionAt: null,
    };
    const result = await login('TEST-RUT-LEGACY', 'secreto-legado', {
      users: {
        findById: async () => null,
        findByRut: async () => legacyUser,
        save: async () => undefined,
        upgradePasswordHash: async (id, hash) => {
          upgrade = { id, hash };
        },
      },
      passwords: {
        hash: async () => 'pbkdf2-sha256$310000$generated$hash',
        isHash: (value) => value.startsWith('pbkdf2-sha256$'),
        verify: async () => false,
      },
      sessions: {
        issue: async (userId) => ({
          userId,
          token: 'signed-token',
          expiresAt: '2026-11-05T20:00:00.000Z',
        }),
      },
    });

    expect(result.session.token).toBe('signed-token');
    expect(upgrade).toEqual({
      id: 'user-legacy-test',
      hash: 'pbkdf2-sha256$310000$generated$hash',
    });
  });
});

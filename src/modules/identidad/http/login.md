# POST /api/v1/identidad/login

## Qué hace

Autentica a una persona con RUT y contraseña. Si son válidos, devuelve un token bearer y los datos básicos del usuario.

## Solicitud

- Método: `POST`
- URL: `/api/v1/identidad/login`
- Autenticación: no requiere token.
- `Content-Type`: `application/json`
- Cuerpo requerido:

```json
{
  "rut": "12.345.678-9",
  "password": "contraseña"
}
```

`rut` debe tener entre 1 y 20 caracteres; `password`, entre 1 y 200. El backend normaliza el RUT a mayúsculas antes de autenticar.

## Respuesta exitosa — 200

```json
{
  "exito": true,
  "mensaje": {
    "accessToken": "<token>",
    "expiresAt": "2026-11-28T15:00:00.000Z",
    "user": {
      "id": "123",
      "rut": "12.345.678-9",
      "names": "Nombre",
      "firstSurname": "Apellido",
      "secondSurname": null,
      "email": "persona@ejemplo.cl",
      "role": "Usuario"
    }
  },
  "meta": { "requestId": "<request-id>" }
}
```

Envía `mensaje.accessToken` en las rutas protegidas mediante `Authorization: Bearer <token>`.

## Errores

Los errores incluyen `exito: false`, `mensaje`, `error.code`, `error.message` y `meta.requestId`.

- `400`: cuerpo ausente o inválido (`VALIDATION_ERROR`).
- `401`: RUT o contraseña inválidos (`INVALID_CREDENTIALS`).
- `503`: servicio de identidad no configurado o no disponible.
- `500`: error inesperado del servidor.

## Ejemplo con curl

```bash
curl -X POST http://localhost:8787/api/v1/identidad/login \
  -H 'Content-Type: application/json' \
  -d '{"rut":"12.345.678-9","password":"contraseña"}'
```

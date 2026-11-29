# GET /api/v1/identidad/users

## Qué hace

Devuelve los usuarios disponibles para seleccionar como responsables, ordenados por nombre y apellidos.

## Solicitud

- Método: `GET`
- URL: `/api/v1/identidad/users`
- Autenticación: requerida mediante `Authorization: Bearer <token>`.
- Cuerpo: no tiene.

## Respuesta exitosa — 200

`mensaje` es un arreglo de perfiles con la estructura de [`GET /profile`](./obtener-perfil.md). Si no hay usuarios, el arreglo es vacío.

```json
{
  "exito": true,
  "mensaje": [
    {
      "id": "123",
      "rut": "12.345.678-9",
      "names": "Nombre",
      "firstSurname": "Apellido",
      "secondSurname": null,
      "email": "persona@ejemplo.cl",
      "phone": null,
      "description": null,
      "role": "Usuario",
      "organization": null
    }
  ],
  "meta": { "requestId": "<request-id>" }
}
```

## Errores

- `401`: falta o no es válido el bearer token (`UNAUTHORIZED`).
- `503`: autenticación o base de datos no configurada/disponible. También ocurre si el repositorio no ofrece la operación de listado.
- `400`: solicitud inválida (`VALIDATION_ERROR`).
- `500`: error inesperado del servidor.

Los errores incluyen `exito: false`, `mensaje`, `error.code`, `error.message` y `meta.requestId`.

## Ejemplo con curl

```bash
curl http://localhost:8787/api/v1/identidad/users \
  -H 'Authorization: Bearer <token>'
```

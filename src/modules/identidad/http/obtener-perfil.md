# GET /api/v1/identidad/profile

## Qué hace

Devuelve el perfil del usuario asociado al token de la sesión.

## Solicitud

- Método: `GET`
- URL: `/api/v1/identidad/profile`
- Autenticación: requerida mediante `Authorization: Bearer <token>`.
- Cuerpo: no tiene.

## Respuesta exitosa — 200

```json
{
  "exito": true,
  "mensaje": {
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
  },
  "meta": { "requestId": "<request-id>" }
}
```

## Errores

- `401`: falta un bearer token válido, o la sesión corresponde a un usuario inexistente o inactivo (`UNAUTHORIZED`).
- `400`: solicitud inválida (`VALIDATION_ERROR`).
- `503`: autenticación o base de datos no configurada/disponible.
- `500`: error inesperado del servidor.

Los errores incluyen `exito: false`, `mensaje`, `error.code`, `error.message` y `meta.requestId`.

## Ejemplo con curl

```bash
curl http://localhost:8787/api/v1/identidad/profile \
  -H 'Authorization: Bearer <token>'
```

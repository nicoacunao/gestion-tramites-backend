# PUT /api/v1/identidad/profile

## Qué hace

Actualiza los datos editables del perfil autenticado. El usuario se determina mediante el token; no se envía su ID.

## Solicitud

- Método: `PUT`
- URL: `/api/v1/identidad/profile`
- Autenticación: requerida mediante `Authorization: Bearer <token>`.
- `Content-Type`: `application/json`
- Cuerpo requerido (se deben enviar todos los campos):

```json
{
  "names": "Nombre",
  "firstSurname": "Apellido",
  "secondSurname": null,
  "email": "persona@ejemplo.cl",
  "phone": null,
  "description": null
}
```

Límites: `names` hasta 100 caracteres, `firstSurname` hasta 80, `secondSurname` hasta 80, `email` con formato válido y hasta 254, `phone` hasta 30 y `description` hasta 500. `secondSurname`, `phone` y `description` aceptan `null`; los otros campos son obligatorios y no aceptan `null`.

## Respuesta exitosa — 200

Devuelve el perfil actualizado con la misma estructura de [`GET /profile`](./obtener-perfil.md), dentro de `mensaje`, junto con `meta.requestId`.

## Errores

- `400`: cuerpo ausente o inválido (`VALIDATION_ERROR`).
- `401`: falta o no es válido el bearer token (`UNAUTHORIZED`).
- `404`: usuario no encontrado (`RESOURCE_NOT_FOUND`).
- `409`: conflicto declarado por el contrato de la ruta.
- `503`: autenticación o base de datos no configurada/disponible.
- `500`: error inesperado del servidor.

Los errores incluyen `exito: false`, `mensaje`, `error.code`, `error.message` y `meta.requestId`.

## Ejemplo con curl

```bash
curl -X PUT http://localhost:8787/api/v1/identidad/profile \
  -H 'Authorization: Bearer <token>' \
  -H 'Content-Type: application/json' \
  -d '{"names":"Nombre","firstSurname":"Apellido","secondSurname":null,"email":"persona@ejemplo.cl","phone":null,"description":null}'
```

# Transporte HTTP

## Solicitante de una gestión

Las operaciones `POST /api/v1/gestiones/items` y `PUT /api/v1/gestiones/items/{id}`
reciben `requesterPersonId`, que debe identificar a una persona con rol `JEFE ZONA`.
No se exige que esa persona sea la jefatura actualmente asignada a la estación.

Las respuestas de listado, detalle, creación y actualización incluyen:

- `requesterPersonId`: ID de la persona solicitante.
- `requesterName`: nombre legible de la persona, para presentación en el frontend.

El frontend debe enviar el ID de la opción seleccionada y mostrar el nombre como
etiqueta. `requesterName` puede seguir enviándose por compatibilidad con adaptadores
tabulares; el repositorio PostgreSQL obtiene el nombre desde `persona`.

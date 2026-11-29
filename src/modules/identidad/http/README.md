# Endpoints de identidad

Documentación detallada de las rutas implementadas en este módulo:

- [`POST /api/v1/identidad/login`](./login.md)
- [`GET /api/v1/identidad/profile`](./obtener-perfil.md)
- [`PUT /api/v1/identidad/profile`](./actualizar-perfil.md)
- [`GET /api/v1/identidad/users`](./listar-usuarios.md)

Cada ficha describe el propósito, la solicitud, la respuesta esperada, los
errores y un ejemplo `curl`. Las rutas se implementan en
[`router.ts`](./router.ts); el health check está documentado en el inventario
general del [README del proyecto](../../../../README.md#inventario-de-endpoints).

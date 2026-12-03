# Módulo gestiones

Dueño del agregado operacional `Gestion` y de la ejecución de etapas.

- Responsable de gestión: usuario interno obligatorio.
- Solicitante: persona con rol `JEFE ZONA`, referenciada por `id_solicitante_persona`.
- Las gestiones específicas se administran en el módulo `gestiones-especificas`.
- Los archivos antecedentes se asocian mediante `gestion_especifica.url_archivo`.
- Health: `GET /api/v1/gestiones/health`.

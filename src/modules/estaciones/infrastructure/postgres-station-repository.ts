import type { PoolClient } from 'pg';
import type { SqlExecutor } from '../../../infrastructure/persistence/postgres/connection';
import { AppError } from '../../../shared/errors/app-error';
import type { StationImportSummary, StationPage, StationRepository } from '../application/ports';
import type { Station } from '../domain/station';

interface StationRow {
  id_estacion: string;
  direccion: string;
  comuna: string;
  razon_social: string;
  jefe_zona_id: string | null;
  jefe_comercial_id: string | null;
  jefe_zona_nombres: string | null;
  jefe_zona_primer_apellido: string | null;
  jefe_zona_segundo_apellido: string | null;
  jefe_comercial_nombres: string | null;
  jefe_comercial_primer_apellido: string | null;
  jefe_comercial_segundo_apellido: string | null;
  rut_sociedad: string | null;
  nombre_representante_legal: string | null;
  rut_representante_legal: string | null;
  estado: string;
}

interface PersonRow {
  id_persona: string;
  nombres: string;
  primer_apellido: string | null;
  segundo_apellido: string | null;
  rol: string;
}

function normalizePersonName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('es');
}

function fullPersonName(person: PersonRow): string {
  return [person.nombres, person.primer_apellido, person.segundo_apellido]
    .filter(Boolean)
    .join(' ');
}

async function resolveImportedManager(
  client: PoolClient,
  availablePeople: PersonRow[],
  name: string | null,
  role: 'JEFE ZONA' | 'JEFE COMERCIAL',
  stationId: string,
): Promise<string | null> {
  const normalizedName = normalizePersonName(name ?? '');
  if (!normalizedName || normalizedName === '.') return null;

  const rolePeople = availablePeople.filter((person) => person.rol === role);
  const exactMatches = rolePeople.filter(
    (person) => normalizePersonName(fullPersonName(person)) === normalizedName,
  );
  if (exactMatches.length === 1) return exactMatches[0]!.id_persona;
  if (exactMatches.length > 1)
    throw new AppError(
      'AMBIGUOUS_IMPORT_PERSON',
      `El nombre "${name}" coincide con más de una persona (${role}).`,
      422,
      {
        stationId,
        role,
        name,
      },
    );

  const displayTokens = (name ?? '').trim().replace(/\s+/g, ' ').split(' ');
  const tokens = normalizedName.split(' ');
  const firstAndLastMatches =
    tokens.length >= 2
      ? rolePeople.filter(
          (person) =>
            normalizePersonName(person.nombres) === tokens[0] &&
            normalizePersonName(person.primer_apellido ?? '') === tokens[1],
        )
      : [];
  if (firstAndLastMatches.length === 1) return firstAndLastMatches[0]!.id_persona;
  if (firstAndLastMatches.length > 1)
    throw new AppError(
      'AMBIGUOUS_IMPORT_PERSON',
      `El nombre "${name}" coincide con varias personas (${role}); no es posible distinguirlas por nombre y primer apellido.`,
      422,
      { stationId, role, name },
    );

  if (tokens.length < 2)
    throw new AppError(
      'INVALID_IMPORT_PERSON',
      `El valor "${name}" para ${role} debe incluir al menos un nombre y un apellido.`,
      422,
      { stationId, role, name },
    );

  const inserted = await client.query<{ id_persona: string }>(
    `INSERT INTO persona (nombres, primer_apellido, segundo_apellido, rol)
     VALUES ($1, $2, $3, $4)
     RETURNING id_persona::text`,
    [displayTokens[0], displayTokens[1], displayTokens.slice(2).join(' ') || null, role],
  );
  const id = inserted.rows[0]?.id_persona;
  if (!id)
    throw new AppError(
      'PERSON_SAVE_FAILED',
      'No se pudo registrar una persona detectada en la importación.',
      500,
    );
  availablePeople.push({
    id_persona: id,
    nombres: displayTokens[0]!,
    primer_apellido: displayTokens[1]!,
    segundo_apellido: displayTokens.slice(2).join(' ') || null,
    rol: role,
  });
  return id;
}

function fromRow(row: StationRow): Station {
  const personName = (names: string | null, first: string | null, second: string | null) =>
    [names, first, second].filter(Boolean).join(' ') || null;
  return {
    id: row.id_estacion,
    address: row.direccion,
    commune: row.comuna,
    legalName: row.razon_social,
    zoneManagerId: row.jefe_zona_id,
    commercialManagerId: row.jefe_comercial_id,
    zoneManager:
      row.jefe_zona_id === null
        ? null
        : personName(
            row.jefe_zona_nombres,
            row.jefe_zona_primer_apellido,
            row.jefe_zona_segundo_apellido,
          ),
    commercialManager:
      row.jefe_comercial_id === null
        ? null
        : personName(
            row.jefe_comercial_nombres,
            row.jefe_comercial_primer_apellido,
            row.jefe_comercial_segundo_apellido,
          ),
    companyRut: row.rut_sociedad,
    legalRepresentative: row.nombre_representante_legal,
    legalRepresentativeRut: row.rut_representante_legal,
    estado: row.estado,
  };
}

const STATION_COLUMNS = `
  e.id_estacion, e.direccion, e.comuna, e.razon_social,
  e.jefe_zona_id::text, e.jefe_comercial_id::text,
  jz.nombres AS jefe_zona_nombres, jz.primer_apellido AS jefe_zona_primer_apellido,
  jz.segundo_apellido AS jefe_zona_segundo_apellido,
  jc.nombres AS jefe_comercial_nombres, jc.primer_apellido AS jefe_comercial_primer_apellido,
  jc.segundo_apellido AS jefe_comercial_segundo_apellido,
  e.rut_sociedad, e.nombre_representante_legal, e.rut_representante_legal, e.estado`;
const STATION_JOINS = `
  LEFT JOIN persona jz ON jz.id_persona = e.jefe_zona_id
  LEFT JOIN persona jc ON jc.id_persona = e.jefe_comercial_id`;

export class PostgresStationRepository implements StationRepository {
  constructor(private readonly database: SqlExecutor) {}

  async listStations(): Promise<readonly Station[]> {
    const result = await this.database.query<StationRow>(
      `SELECT ${STATION_COLUMNS} FROM estacion e ${STATION_JOINS} ORDER BY e.id_estacion`,
      [],
    );
    return result.rows.map(fromRow);
  }

  async listStationsPage(page: number, pageSize: number): Promise<StationPage> {
    const offset = (page - 1) * pageSize;
    const [countResult, rowsResult] = await Promise.all([
      this.database.query<{ total: string }>('SELECT COUNT(*)::text AS total FROM estacion', []),
      this.database.query<StationRow>(
        `SELECT ${STATION_COLUMNS}
         FROM estacion e ${STATION_JOINS} ORDER BY e.id_estacion LIMIT $1 OFFSET $2`,
        [pageSize, offset],
      ),
    ]);
    const total = Number(countResult.rows[0]?.total ?? 0);
    return {
      stations: rowsResult.rows.map(fromRow),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findStationById(id: string): Promise<Station | null> {
    const result = await this.database.query<StationRow>(
      `SELECT ${STATION_COLUMNS} FROM estacion e ${STATION_JOINS} WHERE e.id_estacion = $1`,
      [id],
    );
    return result.rows[0] ? fromRow(result.rows[0]) : null;
  }

  async saveStation(station: Station): Promise<Station> {
    const invalidRole = await this.database.query<{ invalid: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM (VALUES ($1::bigint, 'JEFE ZONA'), ($2::bigint, 'JEFE COMERCIAL')) AS requested(id_persona, rol)
         LEFT JOIN persona p ON p.id_persona = requested.id_persona
         WHERE requested.id_persona IS NOT NULL AND (p.id_persona IS NULL OR p.rol <> requested.rol)
       ) AS invalid`,
      [station.zoneManagerId, station.commercialManagerId],
    );
    if (invalidRole.rows[0]?.invalid)
      throw new AppError(
        'INVALID_PERSON_ROLE',
        'El ID de persona no corresponde al rol de jefatura de la estación.',
        422,
      );
    const result = await this.database.query<StationRow>(
      `WITH saved AS (
       INSERT INTO estacion (
         id_estacion, direccion, comuna, razon_social, jefe_zona_id, jefe_comercial_id,
         rut_sociedad, nombre_representante_legal, rut_representante_legal, estado
       ) VALUES ($1, $2, $3, $4, $5::bigint, $6::bigint, $7, $8, $9, $10)
       ON CONFLICT (id_estacion) DO UPDATE SET
         direccion = EXCLUDED.direccion,
         comuna = EXCLUDED.comuna,
         razon_social = EXCLUDED.razon_social,
         jefe_zona_id = EXCLUDED.jefe_zona_id,
         jefe_comercial_id = EXCLUDED.jefe_comercial_id,
         rut_sociedad = EXCLUDED.rut_sociedad,
         nombre_representante_legal = EXCLUDED.nombre_representante_legal,
         rut_representante_legal = EXCLUDED.rut_representante_legal,
         estado = EXCLUDED.estado
       RETURNING *)
       SELECT ${STATION_COLUMNS}
       FROM saved e ${STATION_JOINS}`,
      [
        station.id,
        station.address,
        station.commune,
        station.legalName,
        station.zoneManagerId,
        station.commercialManagerId,
        station.companyRut,
        station.legalRepresentative,
        station.legalRepresentativeRut,
        station.estado,
      ],
    );
    const row = result.rows[0];
    if (!row) throw new AppError('STATION_SAVE_FAILED', 'La estación no fue persistida.', 500);
    return fromRow(row);
  }

  async importStations(stations: readonly Station[]): Promise<StationImportSummary> {
    return this.inTransaction(async (client) => {
      const peopleResult = await client.query<PersonRow>(
        `SELECT id_persona::text, nombres, primer_apellido, segundo_apellido, rol
         FROM persona`,
        [],
      );
      const availablePeople = [...peopleResult.rows];
      let created = 0;
      let updated = 0;
      for (const station of stations) {
        const zoneManagerId = await resolveImportedManager(
          client,
          availablePeople,
          station.zoneManager,
          'JEFE ZONA',
          station.id,
        );
        const commercialManagerId = await resolveImportedManager(
          client,
          availablePeople,
          station.commercialManager,
          'JEFE COMERCIAL',
          station.id,
        );
        const existing = await client.query<{ exists: boolean }>(
          'SELECT EXISTS (SELECT 1 FROM estacion WHERE id_estacion = $1) AS exists',
          [station.id],
        );
        const wasExisting = existing.rows[0]?.exists === true;
        const result = await client.query<{ id_estacion: string }>(
          `INSERT INTO estacion (
             id_estacion, direccion, comuna, razon_social, jefe_zona_id, jefe_comercial_id,
             rut_sociedad, nombre_representante_legal, rut_representante_legal, estado
           ) VALUES ($1, $2, $3, $4, $5::bigint, $6::bigint, $7, $8, $9, $10)
           ON CONFLICT (id_estacion) DO UPDATE SET
             direccion = EXCLUDED.direccion,
             comuna = EXCLUDED.comuna,
             razon_social = EXCLUDED.razon_social,
             jefe_zona_id = EXCLUDED.jefe_zona_id,
             jefe_comercial_id = EXCLUDED.jefe_comercial_id,
             rut_sociedad = EXCLUDED.rut_sociedad,
             nombre_representante_legal = EXCLUDED.nombre_representante_legal,
             rut_representante_legal = EXCLUDED.rut_representante_legal,
             estado = EXCLUDED.estado
           RETURNING id_estacion::text`,
          [
            station.id,
            station.address,
            station.commune,
            station.legalName,
            zoneManagerId,
            commercialManagerId,
            station.companyRut,
            station.legalRepresentative,
            station.legalRepresentativeRut,
            station.estado,
          ],
        );
        if (wasExisting) updated += 1;
        else created += 1;
        if (!result.rows[0])
          throw new AppError('STATION_SAVE_FAILED', 'La estación no fue persistida.', 500);
      }
      const listed = await client.query<StationRow>(
        `SELECT ${STATION_COLUMNS}
         FROM estacion e ${STATION_JOINS}
         ORDER BY e.id_estacion`,
        [],
      );
      return { created, updated, rejected: 0, stations: listed.rows.map(fromRow) };
    });
  }

  private async inTransaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
    if (!('connect' in this.database) || typeof this.database.connect !== 'function')
      throw new AppError('DATABASE_NOT_CONFIGURED', 'La conexión no admite transacciones.', 503);
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error(
          JSON.stringify({
            level: 'error',
            event: 'postgres_transaction_rollback_failed',
            originalErrorName: error instanceof Error ? error.name : typeof error,
            rollbackErrorName:
              rollbackError instanceof Error ? rollbackError.name : typeof rollbackError,
          }),
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }
}

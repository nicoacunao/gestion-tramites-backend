import { z } from '@hono/zod-openapi';
import { ApiMetaSchema } from '../../../shared/api/schemas';

export const StationSchema = z
  .object({
    id: z.string().trim().regex(/^\d+$/).max(19),
    address: z.string().trim().min(1).max(250),
    commune: z.string().trim().min(1).max(100),
    legalName: z.string().trim().min(1).max(150),
    zoneManagerId: z
      .string()
      .trim()
      .regex(/^[1-9]\d*$/)
      .nullable(),
    commercialManagerId: z
      .string()
      .trim()
      .regex(/^[1-9]\d*$/)
      .nullable(),
    zoneManager: z.string().trim().max(251).nullable(),
    commercialManager: z.string().trim().max(251).nullable(),
    companyRut: z.string().trim().max(12).nullable().optional(),
    legalRepresentative: z.string().trim().max(150).nullable().optional(),
    legalRepresentativeRut: z.string().trim().max(12).nullable().optional(),
    estado: z.string().trim().min(1).max(30),
  })
  .openapi('Station');

export const StationWriteSchema = StationSchema.omit({
  zoneManager: true,
  commercialManager: true,
}).openapi('StationWrite');
export const StationUpdateSchema = StationWriteSchema.openapi('StationUpdate');

export const StationResponseSchema = z
  .object({ exito: z.literal(true), mensaje: StationSchema, meta: ApiMetaSchema })
  .openapi('StationResponse');
export const StationListResponseSchema = z
  .object({ exito: z.literal(true), mensaje: z.array(StationSchema), meta: ApiMetaSchema })
  .openapi('StationListResponse');

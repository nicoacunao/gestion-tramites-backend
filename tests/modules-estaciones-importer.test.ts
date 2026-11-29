import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseStationImport } from '../src/modules/estaciones/application/importer';

const headers = [
  'EDS',
  'RAZON SOCIAL',
  'DIRECCION',
  'COMUNA',
  'JEFE DE ZONA',
  'JEFE COMERCIAL',
  'RUT SOCIEDAD',
  'Socio 1 Representante Legal',
  'RUT REPRESENTANTE LEGAL',
  'ESTADO',
];

function workbookFile(rows: unknown[][], name = 'stations.xlsx'): File {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'INFO PAGINA WEB');
  return new File([XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' })], name);
}

describe('parseStationImport', () => {
  it('accepts blank ESTADO and applies the default station state', async () => {
    const stations = await parseStationImport(
      workbookFile([
        [
          '60001',
          'Sociedad ficticia de prueba',
          'Dirección de prueba 1',
          'Comuna de prueba',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
      ]),
    );

    expect(stations.stations).toHaveLength(1);
    expect(stations.stations[0]?.estado).toBe('No');
  });

  it('skips incomplete rows and reports them separately', async () => {
    const result = await parseStationImport(
      workbookFile([
        [
          '60000',
          'Sociedad válida de prueba',
          'Dirección de prueba 2',
          'Comuna de prueba',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
        [
          '40525',
          'Sociedad incompleta de prueba',
          'Dirección de prueba 3',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
      ]),
    );

    expect(result.stations).toHaveLength(1);
    expect(result.errors).toEqual([
      { row: 3, message: 'RAZON SOCIAL, DIRECCION y COMUNA son obligatorios.' },
    ]);
  });

  it('accepts CSV files with the same header contract', async () => {
    const csv = `${headers.join(',')}\n60003,Sociedad CSV de prueba,Dirección de prueba,Comuna de prueba,,,,,,NO\n`;
    const stations = await parseStationImport(new File([csv], 'stations.csv'));

    expect(stations.stations[0]).toMatchObject({
      id: '60003',
      commune: 'Comuna de prueba',
      estado: 'NO',
    });
  });

  it('skips values that exceed database column limits', async () => {
    const result = await parseStationImport(
      workbookFile([
        [
          '60000',
          'Sociedad válida de prueba',
          'Dirección de prueba 2',
          'Comuna de prueba',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
        [
          '60001',
          'Sociedad con RUT extenso de prueba',
          'Dirección de prueba 1',
          'Comuna de prueba',
          '',
          '',
          'RUT-PRUEBA-EXCESIVO',
          '',
          '',
          '',
        ],
      ]),
    );

    expect(result.stations).toHaveLength(1);
    expect(result.errors).toEqual([
      { row: 3, message: 'RUT SOCIEDAD supera el máximo de 12 caracteres.' },
    ]);
  });
});

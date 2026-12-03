export interface Station {
  id: string;
  address: string;
  commune: string;
  legalName: string;
  zoneManagerId: string | null;
  commercialManagerId: string | null;
  zoneManager: string | null;
  commercialManager: string | null;
  companyRut: string | null;
  legalRepresentative: string | null;
  legalRepresentativeRut: string | null;
  estado: string;
}

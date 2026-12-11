export type TestStatus = 'ACTIVE' | 'INACTIVE';
export type ResultType = 'NUMBER' | 'TEXT' | 'POSITIVE_NEGATIVE' | 'DROPDOWN';
export type ResultFlag = 'NORMAL' | 'LOW' | 'HIGH' | 'ABNORMAL' | 'NA';

export interface TestParameterDTO {
  id: string;
  name: string;
  unit: string | null;
  referenceRange: string | null;
  refLow: number | null;
  refHigh: number | null;
  resultType: ResultType;
  options: string | null; // comma-separated, DROPDOWN only
  required: boolean;
  displayOrder: number;
}

export interface LaboratoryTestDTO {
  id: string;
  name: string;
  code: string;
  category: string | null;
  sampleType: string | null;
  description: string | null;
  status: TestStatus;
  basePrice: number | null;
  allowDiscount: boolean;
  discountRules: { id: string; percent: number; instruction: string }[];
  parameters: TestParameterDTO[];
}

export interface ResultFormValue {
  parameterId: string;
  value: string;
}

export interface ResultFormData {
  labTestRequestId: number;
  specimenId: string | null;
  status: string;
  patient: { name: string; patientId: number; age: number | string | null; gender: string | null };
  doctor: { name: string | null };
  laboratoryTest: LaboratoryTestDTO | null;
  testName: string;
  results: Record<string, string>; // parameterId -> entered value
  resultNotes: string | null;
  resultDate: string | null;
  completedAt: string | null;
  followUpDate: string | null;
  basePriceAtRequest: number | null;
  discountPercent: number | null;
  discountAmount: number | null;
  finalPrice: number | null;
}

export interface ReportRow {
  parameterName: string;
  unit: string | null;
  referenceRange: string | null;
  value: string | null;
  flag: ResultFlag | null;
}

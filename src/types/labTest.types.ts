export type LabTestKey = 'CBC' | 'GLUCOSE' | 'LFT';

export type ResultFlag = 'NORMAL' | 'LOW' | 'HIGH' | 'PENDING';

export type LabReportStatus = 'DRAFT' | 'COMPLETED';

export interface RangeContext {
  sampleType?: string;
  [key: string]: string | undefined;
}

export interface ReferenceRange {
  low: number;
  high: number;
  label: string;
}

export interface LabParameterDefinition {
  key: string;
  label: string;
  unit: string;
  decimalPlaces?: number;
  getRange: (context: RangeContext) => ReferenceRange;
}

export interface LabTestDefinition {
  key: LabTestKey;
  title: string;
  sampleTypeOptions?: string[];
  parameters: LabParameterDefinition[];
}

export interface LabPatientInfo {
  patientName: string;
  patientId: string;
  age: number | string;
  gender: string;
  doctor: string;
  testRequestId: string;
  sampleCollectionDate: string | null;
  reportDate: string | null;
}

export interface LabResultValue {
  parameterKey: string;
  value: string;
}

export interface LabTestReportData {
  labTestRequestId: string;
  testKey: LabTestKey;
  status: LabReportStatus;
  sampleType?: string;
  performedBy: string;
  comment: string;
  patient: LabPatientInfo;
  results: Record<string, string>;
}

export interface SaveLabReportPayload {
  status: LabReportStatus;
  sampleType?: string;
  performedBy: string;
  comment: string;
  results: LabResultValue[];
}

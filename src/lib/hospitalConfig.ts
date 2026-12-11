/**
 * Static hospital configuration.
 * Update these values to match the actual hospital details.
 */
export const HOSPITAL_CONFIG = {
  name: 'City General Hospital',
  tagline: 'Compassionate Care, Advanced Medicine',
  address: '123 Medical Avenue, Gulberg III, Lahore, Punjab 54000, Pakistan',
  phone: '+92-42-111-234-567',
  emergencyPhone: '+92-42-111-911-911',
  email: 'info@citygeneralhospital.pk',
  website: 'www.citygeneralhospital.pk',
  logoUrl: null as string | null, // set to '/hospital-logo.png' when available
} as const;

export type HospitalConfig = typeof HOSPITAL_CONFIG;

// Single source of truth for the company details shown on invoices and the
// legal pages. These are FICTIONAL demo values — replace them with the real
// registered business details when deploying for an actual distributor.

export const COMPANY = {
  legalName: 'DEMO PHARMA DISTRIBUTORS',
  brand: 'PHARMA B2B',
  appName: 'PHARMA B2B',
  address: '123 Demo Street, Demo City 000000, India',
  email: 'support@example.com',
  phone: '+91 00000 00000',
  gstin: 'DEMO-GSTIN-000000',
  drugLicense: 'DEMO-DL-0000 / DEMO-DL-0001',
  websiteUrl: 'https://example.com',
  // Jurisdiction for the Terms governing-law clause.
  jurisdiction: 'India',
};

// Keep this current whenever a legal page is materially changed.
export const LAST_UPDATED = '27 November 2026';

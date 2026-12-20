// LOCAL DEVELOPMENT ONLY. Sign-in values for the sample users, so the M2 manual check can be run.
// They are public in this repository and exist only in the seeded demo tenant on your own PC.
// Never seed them into a hosted or shared database.
export const DEMO_PASSWORD = 'demo-only-password';

/** PINs for the sample users (board B-08 numbers with a 9 in front). Ishara has none: new PIN needed. */
export const DEMO_PINS: Record<string, string> = {
  dilan: '9001',
  kumari: '9014',
  ruwan: '9022',
  nimal: '9031',
  sanduni: '9034',
  tharindu: '9029',
};

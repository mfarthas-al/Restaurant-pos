// Machine-readable values for the settings the next milestones use. All are doc 15
// EXAMPLES (status "example") until confirmed; code reads them from the settings
// version, never from constants (doc 22 §1). Money is in minor units (cents).
export const EXAMPLE_SETTING_VALUES = {
  'S-01': { discountApprovalLimitPct: { shift_manager: 20, branch_manager: 50, owner: 100 } },
  'S-03': { drawerCashLimitMinor: 5_000_000 },
  'S-04': { paidOutApprovalOverMinor: 200_000 },
  'S-05': { varianceNoteOverMinor: 50_000 },
  'S-07': { freeReprints: 1 },
  'S-08': { handoverUndoSeconds: 120 },
  'S-09': { openingFloatMinor: 1_000_000 },
  'S-10': { pinAttemptsBeforeLock: 5 },
  'S-11': { serviceChargePct: 10 },
  'S-12': { cardApprovalCodeRequired: true },
  'S-14': { floatKeptPerTillMinor: 1_000_000 },
  'S-20': { kdsOfflineToBackupSeconds: 30 },
  'S-26': { recallWindowMinutes: 30 },
  'S-43': { notCollectedAfterMinutes: 20 },
  'S-44': { keepExtendsMinutes: 10 },
  'S-47': { riderFloatMinor: 200_000 },
  'S-48': { riderDifferenceAllowedMinor: 20_000 },
  'S-60': { commissionRate: { pickme: '0.22', uber_eats: '0.25' } },
  'S-62': { duplicatePlatformIdDays: 7 },
  'S-63': { platformRule: { pickme: '15%', uber_eats: '18%', roundUpToMinor: 1000 } },
  'S-80': { businessDayCutoff: '04:00' },
  'S-81': { dayCloseReminder: '23:30' },
} as const;

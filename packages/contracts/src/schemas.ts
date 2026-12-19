import { z } from 'zod';
import { isUuidV7 } from './ids';
import { PERMISSION_CODES, ROLE_CODES, type PermissionCode, type RoleCode } from './permissions';

export const Uuid = z.string().refine(isUuidV7, { message: 'Must be a UUIDv7' });

/** Integer minor units (cents). */
export const MinorAmount = z
  .number()
  .int()
  .refine(Number.isSafeInteger, { message: 'Amount out of range' });

/** Business date (S-80: sales before the cut-off belong to the previous day), YYYY-MM-DD. */
export const BusinessDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) &&
      new Date(`${s}T00:00:00Z`).toISOString().startsWith(s),
    {
      message: 'Not a real date',
    },
  );

export const Timestamp = z.iso.datetime({ offset: true });

export const RoleCodeSchema = z.enum(ROLE_CODES as [RoleCode, ...RoleCode[]]);
export const PermissionCodeSchema = z.enum(
  PERMISSION_CODES as [PermissionCode, ...PermissionCode[]],
);

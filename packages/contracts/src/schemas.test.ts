import { describe, expect, it } from 'vitest';
import { uuidv7 } from './ids';
import {
  BusinessDate,
  MinorAmount,
  PermissionCodeSchema,
  RoleCodeSchema,
  Timestamp,
  Uuid,
} from './schemas';

describe('base schemas', () => {
  it('accepts UUIDv7 only', () => {
    expect(Uuid.safeParse(uuidv7()).success).toBe(true);
    expect(Uuid.safeParse('123e4567-e89b-42d3-a456-426614174000').success).toBe(false);
  });

  it('accepts whole minor units only', () => {
    expect(MinorAmount.safeParse(165000).success).toBe(true);
    expect(MinorAmount.safeParse(1650.5).success).toBe(false);
  });

  it('accepts real business dates only', () => {
    expect(BusinessDate.safeParse('2026-12-19').success).toBe(true);
    expect(BusinessDate.safeParse('2026-02-30').success).toBe(false);
    expect(BusinessDate.safeParse('19/12/2026').success).toBe(false);
  });

  it('requires a timezone on timestamps', () => {
    expect(Timestamp.safeParse('2026-12-19T23:30:00+05:30').success).toBe(true);
    expect(Timestamp.safeParse('2026-12-19T23:30:00').success).toBe(false);
  });

  it('knows the roles and permission codes', () => {
    expect(RoleCodeSchema.safeParse('shift_manager').success).toBe(true);
    expect(RoleCodeSchema.safeParse('waiter').success).toBe(false);
    expect(PermissionCodeSchema.safeParse('order.void').success).toBe(true);
    expect(PermissionCodeSchema.safeParse('drawer.move').success).toBe(false);
  });
});

import { getRandomValues } from 'node:crypto';

/**
 * UUIDv7 (RFC 9562): 48-bit Unix time in ms, version 7, 12-bit counter, variant, 62 random bits.
 * IDs are generated on the device that creates the record (DEC-010) and sort by creation time.
 * Within one millisecond the 12-bit counter keeps IDs from one generator in order.
 */
export type UuidV7Generator = (now?: number) => string;

/** A generator with its own clock state, so tests and separate processes never share it. */
export function createUuidV7Generator(): UuidV7Generator {
  let lastMs = -1;
  let counter = 0;
  return (now: number = Date.now()): string => {
    let ms = Math.max(now, lastMs);
    if (ms === lastMs) {
      counter += 1;
      if (counter > 0xfff) {
        ms += 1;
        counter = 0;
      }
    } else {
      counter = 0;
    }
    lastMs = ms;

    const bytes = new Uint8Array(16);
    getRandomValues(bytes);
    bytes[0] = Math.floor(ms / 2 ** 40) & 0xff;
    bytes[1] = Math.floor(ms / 2 ** 32) & 0xff;
    bytes[2] = (ms >>> 24) & 0xff;
    bytes[3] = (ms >>> 16) & 0xff;
    bytes[4] = (ms >>> 8) & 0xff;
    bytes[5] = ms & 0xff;
    bytes[6] = 0x70 | ((counter >>> 8) & 0x0f);
    bytes[7] = counter & 0xff;
    bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);

    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
}

/** The process-wide generator. IDs from one process never go backwards in time. */
export const uuidv7: UuidV7Generator = createUuidV7Generator();

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isUuidV7(value: string): boolean {
  return UUID_V7.test(value);
}

/** The creation time (ms since epoch) carried in a UUIDv7. */
export function uuidV7Time(id: string): number {
  if (!isUuidV7(id)) throw new TypeError(`Not a UUIDv7: ${id}`);
  return parseInt(id.replace(/-/g, '').slice(0, 12), 16);
}

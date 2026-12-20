import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../infra/tokens';

/**
 * Slows down password guessing: after 10 failed sign-ins for one email within 15 minutes,
 * further tries are refused until the window passes. In memory: one API instance (DEC-095).
 */
@Injectable()
export class LoginThrottle {
  static readonly MAX_FAILURES = 10;
  static readonly WINDOW_MS = 15 * 60_000;
  private readonly failures = new Map<string, number[]>();

  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  private recent(key: string): number[] {
    const since = this.clock().getTime() - LoginThrottle.WINDOW_MS;
    const list = (this.failures.get(key) ?? []).filter((t) => t > since);
    this.failures.set(key, list);
    return list;
  }

  blocked(key: string): boolean {
    return this.recent(key).length >= LoginThrottle.MAX_FAILURES;
  }

  fail(key: string): void {
    this.recent(key).push(this.clock().getTime());
  }

  clear(key: string): void {
    this.failures.delete(key);
  }
}

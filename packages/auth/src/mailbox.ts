import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Email = { to: string; subject: string; text: string };

/** Everything that sends email goes through this interface (DEC-095: no email service until there is a client). */
export interface Mailer {
  send(email: Email): Promise<void>;
}

/**
 * Development mailbox: each email becomes a text file in `dir` (by default data/mailbox),
 * like the virtual printer. Nothing leaves the PC.
 */
export class DevMailbox implements Mailer {
  constructor(private readonly dir: string) {}

  async send(email: Email): Promise<void> {
    mkdirSync(this.dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeTo = email.to.replace(/[^a-z0-9@._-]/gi, '_');
    const body = `To: ${email.to}\nSubject: ${email.subject}\nDate: ${new Date().toISOString()}\n\n${email.text}\n`;
    writeFileSync(join(this.dir, `${stamp}-${safeTo}.txt`), body, 'utf8');
  }
}

/** Keeps emails in memory (tests). */
export class MemoryMailbox implements Mailer {
  readonly sent: Email[] = [];
  async send(email: Email): Promise<void> {
    this.sent.push(email);
  }
  last(to?: string): Email | undefined {
    return [...this.sent].reverse().find((e) => !to || e.to === to);
  }
}

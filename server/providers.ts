import type { PayMethod } from '../shared/rules.ts';

/** The seams for live providers. Both take an idempotency key so a retry after a crash is safe. */
export interface Payments {
  charge(req: { amount: number; method: PayMethod; idem: string; simulateDecline?: boolean }): Promise<{ ok: true; ref: string } | { ok: false }>;
  /** Was this charge ever taken? Asked after a crash. */
  find(idem: string): Promise<{ ref: string } | null>;
  refund(req: { ref: string; amount: number; idem: string }): Promise<void>;
}
export interface Messaging {
  send(req: { channel: string; phone: string; body: string; idem: string }): Promise<{ delivered: boolean }>;
}

export const sandboxPayments: Payments = {
  async charge(r) { return r.simulateDecline ? { ok: false } : { ok: true, ref: `sbx_${r.idem}` }; },
  // The sandbox answers at once, so a charge that was never recorded was never taken.
  async find() { return null; },
  async refund() {},
};
/** Numbers ending 0000 fail everywhere; numbers ending 0001 have no WhatsApp but do get SMS. */
export const sandboxMessaging: Messaging = {
  async send(r) {
    if (r.phone.endsWith('0000')) return { delivered: false };
    if (r.phone.endsWith('0001') && r.channel === 'whatsapp') return { delivered: false };
    return { delivered: true };
  },
};

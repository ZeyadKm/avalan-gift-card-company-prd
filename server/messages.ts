import { type Ctx, now } from './ctx.ts';

export interface OutboxRow { id: number; gift_id: string | null; phone: string; channel: string; kind: string; body: string; link: string | null; status: string; attempts: number; at: number }
/** Messages carry private links and sign-in codes, so they are encrypted at rest and, outside the sandbox, wiped once sent. */
export function queue(c: Ctx, m: { gift_id?: string; phone: string; channel: string; kind: string; body: string; link?: string }) {
  c.db.insert('outbox', { gift_id: m.gift_id ?? null, phone: m.phone, channel: m.channel, kind: m.kind, body: c.vault.seal(m.body), link: m.link ? c.vault.seal(m.link) : null, next_at: now(c), at: now(c) });
}
const url = (c: Ctx, path: string) => `${c.baseUrl}${path}`;

export function giftMessage(c: Ctx, g: { id: string; token_enc: string; phone: string; name: string; lang: string; sender: string; expires_at: number }, kind: 'gift' | 'reminder', channel = 'whatsapp') {
  const link = `/g/${c.vault.open(g.token_enc)}`;
  const [y, m, d] = new Date(g.expires_at + 3 * 3_600_000).toISOString().slice(0, 10).split('-').map(Number), until = `${d}/${m}/${y}`;
  const body = g.lang === 'en'
    ? `${kind === 'gift' ? `Hello ${g.name}, ${g.sender} sent you a gift with Avalan.` : `${g.name}, your gift from ${g.sender} is still waiting.`}\nOpen it: ${url(c, link)}\nSpend it before ${until}.\nWe will never ask for your bank details.`
    : `${kind === 'gift' ? `السلام عليكم ${g.name}، وصلتك هدية من ${g.sender} عبر أفالان.` : `${g.name}، هديتك من ${g.sender} ما زالت بانتظارك.`}\nافتحها هنا: ${url(c, link)}\nصالحة للصرف قبل ${until}.\nلن نطلب منك أي بيانات بنكية.`;
  queue(c, { gift_id: g.id, phone: g.phone, channel, kind, body, link });
}
export function tellPayer(c: Ctx, phone: string | null, kind: string, ar: string, path: string) {
  if (phone) queue(c, { phone, channel: 'whatsapp', kind, body: `${ar}\n${url(c, path)}`, link: path });
}

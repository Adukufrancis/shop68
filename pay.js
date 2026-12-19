import crypto from 'node:crypto';

// Paystack, using each business's own keys, so money goes straight to the business.
// Docs: initialize -> customer pays on Paystack's page -> callback; verify the reference on our side,
// and accept Paystack's webhook (signed with the same secret key) in case the customer closes the page.
const API = 'https://api.paystack.co';

export const keysLookRight = (pub, sec) => /^pk_(test|live)_\w{20,}$/.test(pub) && /^sk_(test|live)_\w{20,}$/.test(sec) && pub.split('_')[1] === sec.split('_')[1];
export const isTestKey = (sec) => /^sk_test_/.test(sec);

export function paystack(fetchImpl = fetch) {
  const call = async (secret, path, body) => {
    const r = await fetchImpl(API + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.status) throw new Error(d.message || `Paystack answered ${r.status}`);
    return d.data;
  };
  return {
    /** Returns the page to send the customer to. */
    async start(secret, { email, amountKobo, reference, callbackUrl, metadata }) {
      const d = await call(secret, '/transaction/initialize', { email, amount: amountKobo, currency: 'NGN', reference, callback_url: callbackUrl, metadata });
      return d.authorization_url;
    },
    /** True only when Paystack says this reference was paid in full, in naira. */
    async paid(secret, reference, amountKobo) {
      const d = await call(secret, `/transaction/verify/${encodeURIComponent(reference)}`);
      return d.status === 'success' && d.currency === 'NGN' && Number(d.amount) >= amountKobo;
    },
    /** Paystack signs webhooks with HMAC-SHA512 of the raw body, keyed with the secret key. */
    signedBy(secret, raw, signature) {
      const want = crypto.createHmac('sha512', secret).update(raw).digest('hex');
      return typeof signature === 'string' && signature.length === want.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(want));
    },
  };
}

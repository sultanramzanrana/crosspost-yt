// CrossPost96 — public single-person core/API client contract.
// Public contract only: the protection core, its formula and all
// customer data are private and are never included or implied here.
// This client stores nothing, sends no customer content, and fails
// closed: refused, expired, offline or mismatched means no change.
// Honest status: productionReady is false (see selfCheck()).

export const PRODUCT = Object.freeze({
  "id": "crosspost96",
  "label": "CrossPost96",
  "ecosystem": "expansion",
  "frontendStatus": "live",
  "frontend": "https://crosspost96.msr4096.com/",
  "backendStatus": "live",
  "auth": "platform-connections",
  "customerData": "sealed-with-named-exception",
  "exampleAction": "disconnect",
  "productionReady": false
});
export const HEALTH_URL = "https://msr4096.com/api96/health";
export const TIER = Object.freeze({ id: "personal", label: "Personal",
  price: "FREE", people: 1, login: "one-96-login" });
export const LICENCE_TIERS = Object.freeze([
  Object.freeze({ id: "personal", price: "FREE", people: 1 }),
  Object.freeze({ id: "company", price: "$499/month" }),
  Object.freeze({ id: "enterprise", price: "from $4,999/month" }),
]);
export const PAYMENT_LIVE = false;

export class ClientError extends Error {
  constructor(code) { super(code); this.name = "ClientError"; this.code = code; }
}
function usernameOf(u) {
  const v = String(u || "").trim().toLowerCase().replace(/\s+/g, "");
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(v)) throw new ClientError("bad_username");
  return v;
}
// One-login descriptor: this product never creates its own signup
// or password; one 96 login serves every product.
export function oneLoginDescriptor({ username } = {}) {
  return Object.freeze({ mode: PRODUCT.auth, product: PRODUCT.id,
    username: usernameOf(username), perProductPassword: false,
    words: "One 96 login for every app." });
}
// Fresh-approval descriptor: bound to this exact product, action
// and opaque target reference. It carries no customer content.
export function freshApprovalDescriptor({ username, action, target } = {}) {
  const a = String(action || "");
  const t = String(target || "");
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(a)) throw new ClientError("bad_action");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,127}$/.test(t)) throw new ClientError("bad_target");
  return Object.freeze({ product: PRODUCT.id, username: usernameOf(username),
    action: a, target: t, freshConfirmationRequired: true,
    singleUse: true, carriesCustomerContent: false });
}
const FORBIDDEN = ["plaintext","content","photo","file","voice","message",
  "password","passphrase","private_key","privateKey","share","shares",
  "key","secret","token_value","filename","title","email","phone"];
const B64URL_RE = /^[A-Za-z0-9_-]+$/;
const HEX64_RE = /^[0-9a-f]{64}$/;
const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,127}$/;
export const SIZE_BUCKETS = Object.freeze([1024,4096,16384,65536,262144]);
export const SUITES = Object.freeze(["96-SYM-1","96-SIG-H1","96-KEM-H1","96-AUTH-H1"]);
// Sealed envelope validator: a device-sealed record syncs only as
// ciphertext, a wrapped key, public metadata and an opaque ref.
// Any plaintext or secret field is refused.
export function validateSealedEnvelope(env) {
  if (!env || typeof env !== "object" || Array.isArray(env))
    throw new ClientError("bad_envelope");
  for (const k of Object.keys(env))
    if (FORBIDDEN.includes(k)) throw new ClientError("forbidden_field_" + k);
  if (env.product !== undefined && env.product !== PRODUCT.id)
    throw new ClientError("wrong_product");
  if (env.version !== 1) throw new ClientError("bad_envelope_version");
  if (!REF_RE.test(String(env.ref || ""))) throw new ClientError("bad_ref");
  if (!SUITES.includes(env.suite_id)) throw new ClientError("bad_suite");
  for (const f of ["ciphertext","wrapped_key","nonce"])
    if (typeof env[f] !== "string" || !B64URL_RE.test(env[f]) || env[f].length < 16)
      throw new ClientError("bad_" + f);
  if (!SIZE_BUCKETS.includes(env.size_bucket)) throw new ClientError("bad_size_bucket");
  if (!Number.isInteger(env.epoch) || env.epoch < 1) throw new ClientError("bad_epoch");
  if (env.digest !== undefined && !HEX64_RE.test(String(env.digest)))
    throw new ClientError("bad_digest");
  return Object.freeze({ ok: true, product: PRODUCT.id, ref: env.ref,
    suite_id: env.suite_id, size_bucket: env.size_bucket, epoch: env.epoch });
}
// Self-check: reads the live 96 health endpoint and reports
// productionReady exactly as the server states it (false today).
export async function selfCheck({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== "function") throw new ClientError("no_fetch");
  const res = await fetchImpl(HEALTH_URL);
  if (!res || res.ok !== true) throw new ClientError("unhealthy");
  const body = await res.json();
  if (!body || body.ok !== true) throw new ClientError("unhealthy");
  return Object.freeze({ ok: true, product: PRODUCT.id, tier: "personal",
    healthUrl: HEALTH_URL,
    productionReady: body.productionReady === true,
    words: body.productionReady === true
      ? "Your 96 protection is on."
      : "Your 96 protection is on. Final checks are still running." });
}
export function createClient({ username } = {}) {
  const u = usernameOf(username);
  return Object.freeze({ product: PRODUCT, tier: TIER, username: u,
    oneLogin: oneLoginDescriptor({ username: u }),
    freshApproval: (args) => freshApprovalDescriptor({ ...args, username: u }),
    validateSealedEnvelope, selfCheck: (args) => selfCheck(args) });
}

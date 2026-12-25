import assert from "node:assert";
import { PRODUCT, HEALTH_URL, PAYMENT_LIVE, LICENCE_TIERS,
  oneLoginDescriptor, freshApprovalDescriptor,
  validateSealedEnvelope, selfCheck, createClient } from "./client.mjs";
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(PRODUCT.id === "crosspost96", "product id");
ok(PRODUCT.productionReady === false, "honest productionReady false");
ok(HEALTH_URL === "https://msr4096.com/api96/health", "health url");
ok(PAYMENT_LIVE === false, "payment not live");
ok(LICENCE_TIERS[0].price === "FREE" && LICENCE_TIERS[0].people === 1, "personal free 1");
ok(LICENCE_TIERS[1].price === "$499/month", "company price");
ok(LICENCE_TIERS[2].price === "from $4,999/month", "enterprise price");
const login = oneLoginDescriptor({ username: "Demo-User" });
ok(login.perProductPassword === false && login.username === "demo-user", "one login");
const appr = freshApprovalDescriptor({ username: "demo-user",
  action: "disconnect", target: "item-reference-1" });
ok(appr.product === "crosspost96" && appr.carriesCustomerContent === false, "fresh approval");
assert.throws(() => freshApprovalDescriptor({ username: "demo-user",
  action: "Bad Action", target: "x1" })); n++;
const env = { product: "crosspost96", version: 1, ref: "record-1",
  suite_id: "96-SYM-1", ciphertext: "Y2lwaGVydGV4dC1kZW1vLW9ubHk",
  wrapped_key: "d3JhcHBlZC1rZXktZGVtbw", nonce: "bm9uY2UtZGVtby1vbmx5",
  size_bucket: 1024, epoch: 1 };
ok(validateSealedEnvelope(env).ok === true, "sealed envelope ok");
for (const bad of ["plaintext", "secret", "password", "privateKey", "content"]) {
  assert.throws(() => validateSealedEnvelope({ ...env, [bad]: "x" }),
    new RegExp("forbidden_field_" + bad)); n++;
}
assert.throws(() => validateSealedEnvelope({ ...env, product: "other" })); n++;
assert.throws(() => validateSealedEnvelope({ ...env, size_bucket: 999 })); n++;
const client = createClient({ username: "demo-user" });
ok(client.oneLogin.product === "crosspost96", "createClient");
const check = await selfCheck({ fetchImpl: async (url) => {
  assert.equal(url, HEALTH_URL);
  return { ok: true, json: async () => ({ ok: true, productionReady: false }) };
}});
ok(check.ok === true && check.productionReady === false, "selfCheck honest false");
await assert.rejects(() => selfCheck({ fetchImpl: async () =>
  ({ ok: false, json: async () => ({}) }) })); n++;
console.log(`test_client crosspost96: ${n}/${n} passed`);

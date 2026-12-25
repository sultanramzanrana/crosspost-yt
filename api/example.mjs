import { createClient } from "./client.mjs";
const client = createClient({ username: "your-96-username" });
console.log(client.product);
console.log(client.oneLogin);
console.log(client.freshApproval({ action: "disconnect", target: "item-reference-1" }));
console.log(client.validateSealedEnvelope({
  product: "crosspost96", version: 1, ref: "record-1", suite_id: "96-SYM-1",
  ciphertext: "Y2lwaGVydGV4dC1kZW1vLW9ubHk", wrapped_key: "d3JhcHBlZC1rZXktZGVtbw",
  nonce: "bm9uY2UtZGVtby1vbmx5", size_bucket: 1024, epoch: 1 }));
try { console.log(await client.selfCheck()); }
catch (e) { console.log("selfCheck offline/unhealthy:", e.code || e.message); }

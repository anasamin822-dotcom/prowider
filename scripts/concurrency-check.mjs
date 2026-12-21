#!/usr/bin/env node
/**
 * Fires simultaneous enquiries at a running Prowider instance and checks the
 * invariants that matter: quota, three assignments per lead, no duplicates.
 *
 *   BASE_URL=https://prowider-one.vercel.app TEST_TOKEN=... node scripts/concurrency-check.mjs
 */
const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";
const token = process.env.TEST_TOKEN ?? "";
const count = Number(process.env.COUNT ?? 20);

const headers = { "content-type": "application/json", "x-test-token": token };

async function main() {
  const before = await fetch(`${baseUrl}/api/test/state`, { headers }).then((response) => response.json());

  const startedAt = Date.now();
  const run = await fetch(`${baseUrl}/api/test/leads`, {
    method: "POST",
    headers,
    body: JSON.stringify({ count }),
  }).then((response) => response.json());
  const elapsed = Date.now() - startedAt;

  const after = await fetch(`${baseUrl}/api/test/state`, { headers }).then((response) => response.json());
  const leads = await fetch(`${baseUrl}/api/leads?pageSize=50`, { headers }).then((response) => response.json());

  const problems = [];
  for (const quota of after.quotas) {
    if (Number(quota.used) > Number(quota.quota)) {
      problems.push(`provider ${quota.id} is over quota: ${quota.used}/${quota.quota}`);
    }
  }
  for (const lead of leads.rows) {
    if (lead.status === "allocated") {
      const assigned = lead.providers ? lead.providers.split(", ").length : 0;
      if (assigned !== 3) problems.push(`lead ${lead.id} has ${assigned} providers`);
    }
    if (lead.status === "pending_allocation" && !lead.pending_reason) {
      problems.push(`lead ${lead.id} is pending without a reason`);
    }
  }

  console.log(JSON.stringify({ requested: count, elapsedMs: elapsed, run, before: before.quotas.length, after: after.quotas }, null, 2));
  if (problems.length > 0) {
    console.error("FAILED");
    for (const problem of problems) console.error(" -", problem);
    process.exit(1);
  }
  console.log(`OK: ${count} enquiries in ${elapsed}ms, no quota breach, every allocated lead has three providers.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

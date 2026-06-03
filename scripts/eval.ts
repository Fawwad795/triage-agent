// Offline evaluation of the triage agent against a labeled golden set.
// Run: npm run eval   (loads .env.local for OPENAI_API_KEY)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runTriage } from "../lib/agents/orchestrator";
import { ACTIVE_PROVIDER, ACTIVE_KEY } from "../lib/models";
import type { ChatMessage } from "../lib/types";

type Case = {
  id: string;
  message: string;
  expectCategory: string;
  expectEscalate: boolean;
  skipCategory?: boolean;
  note?: string;
};

const goldenPath = fileURLToPath(new URL("../data/eval/golden.json", import.meta.url));
const cases: Case[] = JSON.parse(readFileSync(goldenPath, "utf8"));

const noop = () => {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!ACTIVE_KEY) {
    console.error(`No API key resolved for LLM_PROVIDER=${ACTIVE_PROVIDER}. Set the key in .env.local (see .env.example), then re-run.`);
    process.exit(1);
  }
  console.log(`Provider: ${ACTIVE_PROVIDER}\n`);

  let catTotal = 0;
  let catCorrect = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  console.log(`Running ${cases.length} cases...\n`);
  for (const c of cases) {
    const messages: ChatMessage[] = [{ role: "user", content: c.message }];
    let category = "?";
    let status = "error";
    try {
      const res = await runTriage(c.id, messages, noop, { skipResponse: true });
      category = res.analysis.category;
      status = res.ticket.status;
    } catch (e) {
      console.log(`${c.id}  ERROR  ${(e as Error).message}`);
      continue;
    }

    const predEsc = status === "escalated";
    const catOk = c.skipCategory ? null : category === c.expectCategory;
    if (catOk !== null) {
      catTotal++;
      if (catOk) catCorrect++;
    }
    if (c.expectEscalate && predEsc) tp++;
    else if (!c.expectEscalate && predEsc) fp++;
    else if (c.expectEscalate && !predEsc) fn++;
    else tn++;

    const catMark = catOk === null ? " -- " : catOk ? " ok " : "MISS";
    const escMark = c.expectEscalate === predEsc ? "ok" : "WRONG";
    console.log(
      `${c.id}  cat=${category.padEnd(15)} [${catMark}]  status=${status.padEnd(14)}  esc ${predEsc ? "Y" : "N"}/${c.expectEscalate ? "Y" : "N"} [${escMark}]`,
    );
    // Be gentle with free-tier rate limits.
    await sleep(1200);
  }

  const prec = tp + fp ? tp / (tp + fp) : 0;
  const rec = tp + fn ? tp / (tp + fn) : 0;
  const f1 = prec + rec ? (2 * prec * rec) / (prec + rec) : 0;
  const escAcc = (tp + tn) / (tp + tn + fp + fn || 1);

  console.log("\n=== Summary ===");
  console.log(
    `Classification accuracy : ${catCorrect}/${catTotal} = ${catTotal ? ((100 * catCorrect) / catTotal).toFixed(0) : 0}%`,
  );
  console.log(
    `Escalation precision    : ${(100 * prec).toFixed(0)}%   recall ${(100 * rec).toFixed(0)}%   F1 ${(100 * f1).toFixed(0)}%   accuracy ${(100 * escAcc).toFixed(0)}%`,
  );
  console.log(`Escalation confusion    : TP=${tp} FP=${fp} FN=${fn} TN=${tn}`);
}

main();

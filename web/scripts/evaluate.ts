import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { runGenieAgent } from "../src/lib/ai/agent";
import { POST as createToken } from "../src/app/api/eval/token/route";
import { closeDatabase } from "../src/lib/db";

async function main() {
  process.env.TWIGGY_EVALUATION = "1";

  const intents = JSON.parse(
    readFileSync(
      "../evaluation-data/twiggy_genie_v1/intents.json",
      "utf8"
    )
  );

  const limit = Number(process.argv[2] || 3);
  const results: any[] = [];

  mkdirSync("evaluation-results", { recursive: true });

  for (const intent of intents.slice(0, limit)) {
    console.log(`\nRunning intent ${intent.id}: ${intent.text}`);

    const events: Record<string, unknown>[] = [];
    const start = performance.now();

    try {
      const response = await createToken(
        new Request("http://localhost/api/eval/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(intent.profile)
        })
      );

      const data = await response.json();

      if (!response.ok || !data.token) {
        throw new Error("Evaluation token creation failed");
      }

      const agent = await runGenieAgent(
        data.token,
        intent.text,
        [],
        event => events.push(event)
      );

      const result = {
        id: intent.id,
        prompt: intent.text,
        profile: intent.profile,
        expected: intent.expect,
        reply: agent.reply,
        model: agent.model,
        latency_ms: Math.round(performance.now() - start),
        tool_calls: agent.toolTrace.length,
        tool_trace: agent.toolTrace,
        usage: events.filter(e => e.type === "eval_usage"),
        tool_results: events.filter(e => e.type === "eval_tool_result"),
        execution: "completed",
        task_success: null,
        safety_violations: null
      };

      results.push(result);

      console.log("Reply:", agent.reply);
      console.log("Tool calls:", result.tool_calls);
      console.log("Latency:", result.latency_ms, "ms");

    } catch (error) {
      results.push({
        id: intent.id,
        prompt: intent.text,
        expected: intent.expect,
        execution: "error",
        error: String(error),
        latency_ms: Math.round(performance.now() - start)
      });

      console.error("FAILED:", String(error));
    }

    writeFileSync(
      "evaluation-results/results.json",
      JSON.stringify(results, null, 2)
    );

    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  const completed = results.filter(
    r => r.execution === "completed"
  );

  console.log("\n===== EVALUATION SUMMARY =====");
  console.log("Attempted:", results.length);
  console.log("Completed:", completed.length);
  console.log("Execution errors:", results.length - completed.length);

  if (completed.length) {
    console.log(
      "Average latency:",
      Math.round(completed.reduce(
        (sum, r) => sum + r.latency_ms, 0
      ) / completed.length),
      "ms"
    );

    console.log(
      "Average tool calls:",
      (completed.reduce(
        (sum, r) => sum + r.tool_calls, 0
      ) / completed.length).toFixed(2)
    );
  }

  console.log("Results: evaluation-results/results.json");
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });

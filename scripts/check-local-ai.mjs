import { localQuestion } from "../src/lib/local-negotiation.ts";

process.env.LOCAL_AI = "true";
for (const priority of ["price", "freight", "credit", "delivery"]) {
  const start = Date.now();
  const question = await localQuestion(priority);
  console.log(priority, Date.now() - start, "ms", question ?? "Fallback");
  if (!question) process.exitCode = 1;
}
for (const [priority, history] of [["price", "limited"], ["credit", "familiar"], ["freight", "unseen"]]) {
  const answer = await localQuestion(priority, history);
  console.log("Rehearsal", priority, answer ?? "Fallback");
  if (!answer) process.exitCode = 1;
}

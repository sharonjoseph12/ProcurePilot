import { z } from "zod";

const priorities = {
  price: "a lower unit price for this order",
  freight: "including freight in the quoted price",
  delivery: "an earlier delivery date",
  credit: "a longer payment period",
};

const topics = {
  price: /price|discount|rate|cost/i,
  freight: /freight|shipping|transport/i,
  delivery: /delivery|deliver|lead time|dispatch/i,
  credit: /credit|payment|paying/i,
};

export async function localQuestion(priority: unknown, rehearsal?: "limited" | "familiar" | "unseen"): Promise<string | null> {
  if (process.env.LOCAL_AI !== "true") return null;
  const choice = z.enum(["price", "freight", "delivery", "credit"]).safeParse(priority);
  if (!choice.success) return null;
  const system = rehearsal
    ? "Role play a cautious supplier. Ask the buyer one short question about the requested concession. Ask for a trade-off. No numbers, greetings, promises, or explanations. Start with Could you."
    : "Write one polite short question from a buyer to a supplier. Start with Could you. No greetings, figures, promises, placeholders or explanations. Output only the question.";
  const request = rehearsal
    ? "The buyer is requesting " + priorities[choice.data] + ". " +
      (rehearsal === "familiar" ? "Ask if the buyer can place repeat orders in exchange for the concession." :
        rehearsal === "unseen" ? "Ask the buyer if they can increase the order quantity in return." : "There is little history. Ask about order size.")
    : "Ask the supplier about " + priorities[choice.data] + ".";
  try {
    const response = await fetch("http://127.0.0.1:18089/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: "procurepilot",
        messages: [
          { role: "system", content: system },
          { role: "user", content: request },
        ],
        max_tokens: 56,
        temperature: 0,
      }),
    });
    if (!response.ok) return null;
    const result = await response.json();
    const question = z.string().trim().min(18).max(200).safeParse(result?.choices?.[0]?.message?.content);
    if (!question.success || result?.choices?.[0]?.finish_reason !== "stop") return null;
    const text = question.data;
    if (!/^(Could|Would) you [a-zA-Z ,'-]+\?$/.test(text) || (!rehearsal && !topics[choice.data].test(text))) return null;
    if (/\b(accept|agree|commit|promise|guarantee|budget|maximum|minimum|percent|rupees|ceiling|approve|approved|will|shall|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand)\b/i.test(text)) return null;
    return text;
  } catch {
    return null;
  }
}

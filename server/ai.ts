import { z } from "zod";
export type AiGenerator = (
  instructions: string,
  input: unknown,
  schema: Record<string, unknown>,
) => Promise<unknown>;
export const generate: AiGenerator = async (instructions, input, schema) => {
  const key = process.env.OPENAI_API_KEY;
  if (!key)
    throw Object.assign(Error("OpenAI is not configured"), { statusCode: 503 });
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-5.6-luna",
      store: false,
      instructions,
      input: JSON.stringify(input),
      reasoning: { effort: "low" },
      max_output_tokens: 2400,
      text: {
        format: {
          type: "json_schema",
          name: "bridge_result",
          strict: true,
          schema,
        },
      },
    }),
  });
  if (!response.ok)
    throw Object.assign(
      Error(
        response.status === 429
          ? "OpenAI is busy or its budget is exhausted. Try again later."
          : "OpenAI could not complete this request.",
      ),
      { statusCode: 502 },
    );
  const data: any = await response.json();
  if (data.status !== "completed")
    throw Object.assign(
      Error("The answer did not finish. Try a narrower question."),
      { statusCode: 502 },
    );
  const output = data.output
    ?.filter((o: any) => o.type === "message")
    .flatMap((o: any) => o.content ?? [])
    .filter((c: any) => c.type === "output_text")
    .map((c: any) => c.text)
    .join("");
  try {
    return JSON.parse(output);
  } catch {
    throw Object.assign(Error("The answer was not in the expected format"), {
      statusCode: 502,
    });
  }
};
export const answerSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          text: { type: "string" },
          sourceIds: { type: "array", items: { type: "string" } },
        },
        required: ["text", "sourceIds"],
      },
    },
  },
  required: ["items"],
};
export const answerResult = z.object({
  items: z
    .array(
      z.object({
        text: z.string().max(3000),
        sourceIds: z.array(z.string()).min(1).max(12),
      }),
    )
    .max(15),
});
export const querySchema = {
  type: "object",
  additionalProperties: false,
  properties: { terms: { type: "array", items: { type: "string" } } },
  required: ["terms"],
};

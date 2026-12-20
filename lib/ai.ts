import { createOpenAI } from "@ai-sdk/openai";

export const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai",
  apiKey: process.env.OPENROUTER_API_KEY!,
});

export const embeddingModel = openrouter.embedding(
  "openai/text-embedding-3-small",
);

export const chatModel = openrouter("openai/gpt-4o-mini");

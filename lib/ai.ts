import { createOpenAI } from "@ai-sdk/openai";

export const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY!,
});

export const embeddingModel = openrouter.embedding(
  "openai/text-embedding-3-small",
);

export const chatModel = openrouter.chat("openrouter/free");

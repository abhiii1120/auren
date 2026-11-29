import { createAgent, modelFallbackMiddleware } from "langchain";
import { env } from "../../config/env.js";
import { fileTools } from "./fs.tool.js";
import { mainAgentInstruction } from "./fs.instruction.js";
import { ChatGoogle } from "@langchain/google";

const gemini = (name: string) =>
  new ChatGoogle({
    model: name,
    apiKey: env.GEMINI_API_KEY,
    maxRetries: 1,
  });

const mainAgent = createAgent({
  model: gemini("Gemini-3.6-Flash"),
  tools: [...fileTools],
  systemPrompt: mainAgentInstruction,
  middleware: [
    modelFallbackMiddleware(
      gemini("gemini-3.8-flash"),
      gemini("gemini-3.6-flash"),
      gemini("gemini-3.5-flash-lite"),
    ),
  ],
});

export { mainAgent };

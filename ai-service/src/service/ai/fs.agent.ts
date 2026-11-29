import { createAgent } from "langchain";
import { env } from "../../config/env.js";
import { fileTools } from "./fs.tool.js";
import { mainAgentInstruction } from "./fs.instruction.js";
import { ChatGoogle } from "@langchain/google";

const model = new ChatGoogle({
  model: "gemini-3.5-flash-lite",
  apiKey: env.GEMINI_API_KEY,
});

const mainAgent = createAgent({
  model,
  tools: [...fileTools],
  systemPrompt: mainAgentInstruction,
});

export { mainAgent };

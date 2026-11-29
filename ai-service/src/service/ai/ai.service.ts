import { AIMessage, AIMessageChunk, createAgent, HumanMessage, ToolMessage } from "langchain";
import * as z from 'zod';
import { env } from "../../config/env.js";
import { mainAgent } from "./fs.agent.js";
import { ChatGoogle } from "@langchain/google";
/**
 * @description accept the user first message and return the title of the conversation
 * @param message string
 * @returns string
 */
export async function getConversationTitle(message:string):Promise<string> {
    const model = new ChatGoogle({
        model:"gemini-3.5-flash-lite",
        apiKey:env.GEMINI_API_KEY,
    });

    const agent = createAgent({
        model,
        tools:[],
        systemPrompt:`
            You will be given a message from the user. Your task is to generate a concise and descriptive title for the conversation based on the content of the message.
            The title should be relevant, clear, and capture the essence of the user's message. Please provide the title in a single line without any additional commentary
            or explanation.
        `,
        responseFormat:z.object({
            title:z.string().describe("The title of the conversation based on the user's message")
        })
    })

    const response = await agent.invoke({
        messages:[
            new HumanMessage(message)
        ]
    })

    return response.structuredResponse.title
}

type MessageInConversation = HumanMessage | AIMessage | ToolMessage | AIMessageChunk

/**
 * @description accept the array of messages and return the streaming response from the AI
 * @param messages array of messages
 * @returns streaming response from the AI
 */
export async function handleUserMessage(messages:MessageInConversation[],projectId:string){
    const stream = mainAgent.stream({
        messages:messages
    },{
        recursionLimit:100,
        configurable:{
            podId:projectId
        },
        streamMode:["messages","values"],
        timeout:600000
    })

    return stream
}
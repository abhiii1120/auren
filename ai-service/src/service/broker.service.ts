import amqplib from "amqplib";
import { env } from "../config/env.js";
import { projectModel } from "../models/project.model.js";
import { ConversationModel } from "../models/conversation.model.js";
import { MessageModel } from "../models/message.model.js";

let channel: amqplib.Channel | null = null;

export async function connectToMessageBroker() {
  const connection = await amqplib.connect(env.MESSAGE_BROKER_URL);
  channel = await connection.createChannel();
  console.log("Connected to message broker");
}

export async function publicMessage(queue: string, message: string) {
  if (!channel) {
    throw new Error("Message broker channel is not initialized");
  }

  /**
   * Publishes a message to the specified queue.
   */
  await channel.assertQueue(queue, { durable: true });
  channel.sendToQueue(queue, Buffer.from(message));
}

export async function consumeMessage(
  queue: string,
  callback: (message: amqplib.ConsumeMessage | null) => void,
) {
  if (!channel) {
    throw new Error("Message broker channel is not initialized");
  }

  /**
   * Consumes messages from the specified queue.
   */
  await channel.assertQueue(queue, { durable: true });
  await channel.consume(
    queue,
    (message) => {
      if (message) {
        callback(message);
        channel!.ack(message);
      }
    },
    { noAck: false },
  );
}

export async function setupConsumers() {
  await consumeMessage("project_created", async (message) => {
    if (!message) return;

    const content = JSON.parse(message.content.toString());

    await projectModel.create({
      projectId: content.projectId,
      userId: content.userId,
      context: "",
    });
  });

  await consumeMessage("project_deleted", async (message) => {
    if (!message) return;

    const content = JSON.parse(message.content.toString());
    const aiProject = await projectModel.findOneAndDelete({
      projectId: content.projectId,
      userId: content.userId,
    });

    const projectFilter = aiProject
      ? [{ project: aiProject._id }, { project: content.projectId }]
      : [{ project: content.projectId }];

    const conversations = await ConversationModel.find({
      $or: projectFilter as any,
      user: content.userId as any,
    }).select("_id");

    const conversationIds = conversations.map((c) => c._id.toString());

    if (conversationIds.length > 0) {
      await MessageModel.deleteMany({
        conversationId: { $in: conversationIds },
      });
      await ConversationModel.deleteMany({
        _id: { $in: conversations.map((c) => c._id) },
      });
    }
  });
}
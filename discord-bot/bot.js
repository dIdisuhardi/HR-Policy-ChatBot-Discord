

require("dotenv").config();
const { Client, GatewayIntentBits, Partials } = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel],
});

const conversationStore = new Map();

client.once("ready", () => {
  console.log(`✅ Bot logged in as ${client.user.tag}`);
  console.log(`📡 Webhook endpoint: ${process.env.N8N_WEBHOOK_URL}`);
});

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;
  if (!message.mentions.has(client.user)) return;
  const userText = message.content
    .replace(/<@!?\d+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!userText) {
    await message.reply(
      "はい、何かご質問がありますか？会社のポリシーについてお気軽にお聞きください。\n*(Hi! Do you have a question? Feel free to ask about company policies.)*"
    );
    return;
  }

  await message.channel.sendTyping();

  const userId = message.author.id;
  const conversationId = conversationStore.get(userId) || "";

  try {
    const response = await fetch(process.env.N8N_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: userText,
        author_id: userId,
        author_name: message.author.username,
        channel_id: message.channel.id,
        guild_id: message.guild?.id || "DM",
        conversation_id: conversationId,
        timestamp: new Date().toISOString(),
      }),
    });

    if (!response.ok) {
      throw new Error(`n8n responded with status ${response.status}`);
    }

    const data = await response.json();

    if (data.conversation_id) {
      conversationStore.set(userId, data.conversation_id);
    }

    const replyText = data.answer || "申し訳ありません、回答を取得できませんでした。";
    const chunks = splitMessage(replyText, 1900);

    for (let i = 0; i < chunks.length; i++) {
      if (i === 0) {
        await message.reply(chunks[i]);
      } else {
        await message.channel.send(chunks[i]);
      }
    }

    if (data.escalate === true) {
      const hrChannel = message.guild?.channels.cache.find(
        (ch) => ch.name === process.env.HR_CHANNEL_NAME
      );
      if (hrChannel) {
        await hrChannel.send(
          `📋 **HR Escalation Request**\n` +
          `User: <@${userId}> (${message.author.username})\n` +
          `Channel: <#${message.channel.id}>\n` +
          `Question: ${userText.slice(0, 300)}${userText.length > 300 ? "..." : ""}\n` +
          `Time: ${new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}`
        );
      }
    }

  } catch (error) {
    console.error("Error calling n8n webhook:", error);
    await message.reply(
      "⚠️ 申し訳ありません、現在サービスに接続できません。しばらくしてから再度お試しいただくか、HRチームに直接お問い合わせください。\n" +
      "*(Sorry, I'm unable to connect to the service right now. Please try again later or contact HR directly.)*"
    );
  }
});

function splitMessage(text, maxLength) {
  if (text.length <= maxLength) return [text];
  const chunks = [];
  let current = "";
  for (const line of text.split("\n")) {
    if ((current + "\n" + line).length > maxLength) {
      if (current) chunks.push(current.trim());
      current = line;
    } else {
      current += (current ? "\n" : "") + line;
    }
  }
  if (current) chunks.push(current.trim());
  return chunks;
}

client.login(process.env.DISCORD_BOT_TOKEN);

# HR Policy Discord Bot — Setup Guide
# 人事ポリシーDiscordボット セットアップガイド

## Architecture
```
Discord user @mentions bot
    → Discord bot (Node.js) POSTs to n8n webhook
        → n8n calls Dify API (chat-messages)
            → Dify searches RAG knowledge base
            → Dify LLM generates answer (with [ESCALATE] tag if unsure)
        → n8n Code node formats response, detects escalation
        → n8n returns JSON to Discord bot
    → Bot replies in Discord channel
    → If escalate=true: bot posts in #hr-escalations, n8n notifies Slack (optional)
```

---

## Step 1 — Dify Setup

### 1a. Create the Chatbot App
1. Log in to https://cloud.dify.ai
2. **Studio** → **Create app** → **Chatbot**
3. Name: `HR Policy Assistant`

### 1b. Upload the Knowledge Base
1. Go to **Knowledge** (top nav)
2. **Create knowledge** → name it `会社ポリシー (Company Policy)`
3. Upload `dify/knowledge_base_company_policy_dummy.md`
4. Indexing settings:
   - **Indexing method**: High Quality (uses LLM for embedding)
   - **Retrieval setting**: Hybrid Search (semantic + keyword)
   - **Chunk size**: 500 tokens recommended
5. Wait for indexing to complete (green checkmark)

### 1c. Configure the Chatbot App
1. Open your Chatbot app
2. **Orchestrate** tab:
   - **System prompt**: paste the ENTIRE contents of `dify/system_prompt.txt`
   - **Context**: click **Add** → select your knowledge base
   - Retrieval settings: Top K = 5, Score threshold = 0.5
3. **Model**: select your LLM (e.g., GPT-4o, Claude 3.5 Sonnet)
4. Memory: enable **Conversation memory** (window = 10 turns)
5. Click **Publish**

### 1d. Get Your API Key
1. In your app, go to **API Access** (left sidebar)
2. Copy the **API Key** (starts with `app-`)
3. Note the base URL:
   - Cloud: `https://api.dify.ai`
   - Local Docker: `http://localhost` or `http://host.docker.internal`

---

## Step 2 — n8n Setup

### 2a. Import the Workflow
1. Open your n8n instance (https://your-instance.app.n8n.cloud)
2. **Workflows** → **Import from file** → upload `n8n/workflow.json`

### 2b. Set Up Credentials
1. Click the **"Call Dify API"** node
2. Under **Authentication** → **Generic Credential Type** → **HTTP Header Auth**
3. Create new credential:
   - Name: `Dify API Key`
   - Name: `Authorization`
   - Value: `Bearer app-YOUR_DIFY_API_KEY_HERE`

### 2c. Set Environment Variables in n8n
Go to **Settings** → **Variables** and add:

| Variable | Value |
|----------|-------|
| `DIFY_BASE_URL` | `https://api.dify.ai` (or your local URL) |
| `SLACK_HR_WEBHOOK_URL` | Your Slack incoming webhook URL (optional) |

### 2d. Activate and Get Webhook URL
1. Click **Activate** (toggle top-right)
2. Click the **Webhook Trigger** node → copy the **Production URL**
   - It looks like: `https://your-instance.app.n8n.cloud/webhook/hr-policy-query`
3. Save this URL for the Discord bot

---

## Step 3 — Discord Bot Setup

### 3a. Create Discord Application
1. Go to https://discord.com/developers/applications
2. **New Application** → name it `HR Assistant`
3. Go to **Bot** tab:
   - Click **Add Bot**
   - **Reset Token** → copy the token (save it securely)
   - Enable **Message Content Intent** (under Privileged Gateway Intents)
4. Go to **OAuth2** → **URL Generator**:
   - Scopes: `bot`
   - Bot Permissions: `Send Messages`, `Read Message History`, `View Channels`
5. Copy the generated URL and open it to invite the bot to your server

### 3b. Create HR Escalation Channel
In your Discord server, create a channel named `hr-escalations` (or set `HR_CHANNEL_NAME` to your preferred name in `.env`).

### 3c. Configure and Run the Bot
```bash
cd discord-bot
cp .env.example .env
# Edit .env and fill in:
#   DISCORD_BOT_TOKEN=   (from Step 3a)
#   N8N_WEBHOOK_URL=     (from Step 2d)
#   HR_CHANNEL_NAME=hr-escalations

npm install
npm start
```

For production, use a process manager:
```bash
npm install -g pm2
pm2 start bot.js --name hr-bot
pm2 save
pm2 startup
```

---

## Step 4 — Test the Full Flow

In your Discord server, type:
```
@HR Assistant 年次有給休暇は何日もらえますか？
```

Expected response:
> 年次有給休暇の付与日数についてご説明します。就業規則 第8条に基づき…

Test escalation:
```
@HR Assistant 私の給与が先月から下がっているのですが、なぜですか？
```

Expected: Bot explains it cannot answer, suggests contacting HR directly, and `[ESCALATE]` triggers a notification in `#hr-escalations`.

---

## Escalation Flow

When Dify includes `[ESCALATE]` in its response:

1. n8n `Format Response` node detects the tag, strips it, and sets `escalate: true`
2. Discord bot receives `escalate: true` in the JSON response
3. Bot appends escalation message to the user reply
4. Bot posts a summary in `#hr-escalations` channel
5. (Optional) n8n `Needs Escalation?` node fires and notifies the HR Slack channel

---

## Files in This Project

```
hr-bot/
├── discord-bot/
│   ├── bot.js                  ← Main Discord bot (Node.js)
│   └── .env.example            ← Copy to .env and fill in
├── n8n/
│   └── workflow.json           ← Import this into n8n
└── dify/
    ├── system_prompt.txt       ← Paste into Dify app's system prompt
    └── knowledge_base_company_policy_dummy.md  ← Upload to Dify knowledge base
```

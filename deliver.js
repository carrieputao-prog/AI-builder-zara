#!/usr/bin/env node

// ============================================================================
// Follow Builders — Delivery Script
// ============================================================================
// Sends a digest to the user via their chosen delivery method.
// Supports: Telegram bot, Email (via Resend), or stdout (default).
//
// Usage:
//   echo "digest text" | node deliver.js
//   node deliver.js --message "digest text"
//   node deliver.js --file /path/to/digest.txt
//
// The script reads delivery config from ~/.follow-builders/config.json
// and API keys from ~/.follow-builders/.env
//
// Delivery methods:
//   - "telegram": sends via Telegram Bot API (needs TELEGRAM_BOT_TOKEN + chat ID)
//   - "email": sends via Resend API (needs RESEND_API_KEY + email address)
//   - "stdout" (default): just prints to terminal
// ============================================================================

import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { config as loadEnv } from 'dotenv';

// -- Constants ---------------------------------------------------------------

const USER_DIR = join(homedir(), '.follow-builders');
const CONFIG_PATH = join(USER_DIR, 'config.json');
const ENV_PATH = join(USER_DIR, '.env');

// -- Read input --------------------------------------------------------------

// The digest text can come from stdin, --message flag, or --file flag
async function getDigestText() {
  const args = process.argv.slice(2);

  // Check --message flag
  const msgIdx = args.indexOf('--message');
  if (msgIdx !== -1 && args[msgIdx + 1]) {
    return args[msgIdx + 1];
  }

  // Check --file flag
  const fileIdx = args.indexOf('--file');
  if (fileIdx !== -1 && args[fileIdx + 1]) {
    return await readFile(args[fileIdx + 1], 'utf-8');
  }

  // Read from stdin
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

// -- Telegram Delivery -------------------------------------------------------

// Sends the digest via Telegram Bot API.
// The user creates a bot via @BotFather and provides the token.
// The chat ID is obtained when the user sends their first message to the bot.
async function sendTelegram(text, botToken, chatId) {
  // Telegram has a 4096 character limit per message.
  // If the digest is longer, we split it into chunks.
  const MAX_LEN = 4000;
  const chunks = [];
  let remaining = text;
  while (remaining.length > 0) {
    if (remaining.length <= MAX_LEN) {
      chunks.push(remaining);
      break;
    }
    // Try to split at a newline near the limit
    let splitAt = remaining.lastIndexOf('\n', MAX_LEN);
    if (splitAt < MAX_LEN * 0.5) splitAt = MAX_LEN;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt);
  }

  for (const chunk of chunks) {
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: chunk,
          parse_mode: 'Markdown',
          disable_web_page_preview: true
        })
      }
    );

    if (!res.ok) {
      const err = await res.json();
      // If Markdown parsing fails, retry without parse_mode
      if (err.description && err.description.includes("can't parse")) {
        await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: chunk,
              disable_web_page_preview: true
            })
          }
        );
      } else {
        throw new Error(`Telegram API error: ${err.description}`);
      }
    }

    // Small delay between chunks to avoid rate limiting
    if (chunks.length > 1) await new Promise(r => setTimeout(r, 500));
  }
}

// -- Email Delivery (Resend) -------------------------------------------------

// Sends the digest via Resend's email API.
// The user provides their own Resend API key and email address.
async function sendEmail(text, apiKey, toEmail) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      from: 'AI Builders Digest <digest@resend.dev>',
      to: [toEmail],
      subject: `AI Builders Digest — ${new Date().toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
      })}`,
      text: text
    })
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(`Resend API error: ${err.message || JSON.stringify(err)}`);
  }
}

// -- DingTalk Delivery -------------------------------------------------------

async function sendDingTalk(text, webhookUrl) {
  const msg = {
    msgtype: 'markdown',
    markdown: {
      title: 'AI Builders Digest (中英双语)',
      text: text
    }
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(msg)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`DingTalk API error: ${err}`);
  }
}

// -- Author Tags -----------------------------------------------------------

const authorTags = {
  'Andrej Karpathy': 'AI 研究员、特斯拉 Autopilot 负责人、斯坦福 CS231n 讲师',
  'karpathy': 'AI 研究员、特斯拉 Autopilot 负责人、斯坦福 CS231n 讲师',
  'Swyx': 'AI 产品专家、Latent Space 联合主持',
  'Josh Woodward': 'Google AI 产品负责人',
  'Boris Cherny': 'Anthropic 安全与政策负责人',
  'Thibault Sottiaux': 'OpenAI Codex & ChatGPT 产品经理',
  'Peter Yang': 'AI 教程博主、150K+ 订阅',
  'Nan Yu': 'AI 投资人',
  'Madhu Guru': 'Google Gemini / Veo 产品负责人',
  'Amanda Askell': 'Anthropic 对齐研究员',
  'Cat Wu': 'AI 产品经理',
  'Thariq': 'Google AI 产品经理',
  'Google Labs': 'Google AI 实验团队',
  'Amjad Masad': 'Replit CEO',
  'rauchg': 'Vercel CEO',
  'Alex Albert': 'Anthropic 对外事务负责人',
  'levie': 'Box CEO',
  'Ryo Lu': 'OpenAI 产品设计负责人',
  'garrytan': 'Y Combinator CEO',
  'mattturck': 'Mad Capital 创始人、AI 投资人',
  'Zara Zhang': 'AI 投资人',
  'Nikunj Kothari': 'Stripe 产品负责人',
  'Peter Steinberger': 'AI 产品专家',
  'Dan Shipper': 'AI 创业者、Newsletter 主理',
  'Aditya Agarwal': 'Dropbox CTO、Coinbase CTO',
  'sama': 'OpenAI CEO',
  'claudeai': 'Anthropic AI 助手',
};

// -- Google Translation -------------------------------------------------------

async function translateToZh(text) {
  if (!text || text.trim().length === 0) return '';
  try {
    const encoded = encodeURIComponent(text);
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=${encoded}`
    );
    const data = await res.json();
    if (data && data[0]) {
      return data[0].map(t => t[0]).join('');
    }
    return text;
  } catch (e) {
    return text;
  }
}

// -- Build Bilingual Digest -----------------------------------------------------

async function buildBilingualDigest(jsonStr) {
  let data;
  try {
    data = JSON.parse(jsonStr);
  } catch (e) {
    return jsonStr;
  }

  let digest = '# AI Builders Digest (中英双语)\n\n';

  // X/Twitter
  if (data.x && data.x.length > 0) {
    digest += '## X/Twitter\n\n';
    for (const builder of data.x.slice(0, 5)) {
      const name = builder.name || builder.handle;
      const bio = builder.bio || '';
      digest += `● ${name}\n`;
      if (builder.tweets && builder.tweets.length > 0) {
        const tweet = builder.tweets[0];
        const enText = tweet.text.slice(0, 300);
        const zhText = await translateToZh(enText);
        digest += `${enText}\n`;
        digest += `${zhText}\n`;
        digest += `🔗 ${tweet.url}\n`;
        // Author bio
        const tag = authorTags[name] || authorTags[builder.handle] || '';
        if (tag) {
          digest += `${name} - ${tag}\n\n`;
        } else {
          digest += '\n';
        }
      }
    }
  }

  // Podcasts
  if (data.podcasts && data.podcasts.length > 0) {
    const pod = data.podcasts[0];
    digest += `## 播客: ${pod.name}\n`;
    digest += `${pod.title}\n`;
    const zhTitle = await translateToZh(pod.title);
    digest += `${zhTitle}\n`;
    digest += `🔗 ${pod.url}\n`;
  }

  return digest;
}

// -- Main --------------------------------------------------------------------

async function main() {
  // Load env and config
  loadEnv({ path: ENV_PATH });

  let config = {};
  if (existsSync(CONFIG_PATH)) {
    config = JSON.parse(await readFile(CONFIG_PATH, 'utf-8'));
  }

  // Support DINGTALK_WEBHOOK env var for GitHub Actions
  if (process.env.DINGTALK_WEBHOOK) {
    config.delivery = { method: 'dingtalk', webhookUrl: process.env.DINGTALK_WEBHOOK };
  }

  const delivery = config.delivery || { method: 'stdout' };
  let digestText = await getDigestText();

  // Apply bilingual format if configured
  if (config.language === 'bilingual') {
    digestText = await buildBilingualDigest(digestText);
  }

  if (!digestText || digestText.trim().length === 0) {
    console.log(JSON.stringify({ status: 'skipped', reason: 'Empty digest text' }));
    return;
  }

  try {
    switch (delivery.method) {
      case 'dingtalk': {
        const webhookUrl = delivery.webhookUrl;
        if (!webhookUrl) throw new Error('delivery.webhookUrl not found in config.json');
        await sendDingTalk(digestText, webhookUrl);
        console.log(JSON.stringify({
          status: 'ok',
          method: 'dingtalk',
          message: 'Digest sent to DingTalk'
        }));
        break;
      }

      case 'telegram': {
        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        const chatId = delivery.chatId;
        if (!botToken) throw new Error('TELEGRAM_BOT_TOKEN not found in .env');
        if (!chatId) throw new Error('delivery.chatId not found in config.json');
        await sendTelegram(digestText, botToken, chatId);
        console.log(JSON.stringify({
          status: 'ok',
          method: 'telegram',
          message: 'Digest sent to Telegram'
        }));
        break;
      }

      case 'email': {
        const apiKey = process.env.RESEND_API_KEY;
        const toEmail = delivery.email;
        if (!apiKey) throw new Error('RESEND_API_KEY not found in .env');
        if (!toEmail) throw new Error('delivery.email not found in config.json');
        await sendEmail(digestText, apiKey, toEmail);
        console.log(JSON.stringify({
          status: 'ok',
          method: 'email',
          message: `Digest sent to ${toEmail}`
        }));
        break;
      }

      case 'stdout':
      default:
        // Just print to terminal — the agent or OpenClaw handles delivery
        console.log(digestText);
        break;
    }
  } catch (err) {
    console.log(JSON.stringify({
      status: 'error',
      method: delivery.method,
      message: err.message
    }));
    process.exit(1);
  }
}

main();

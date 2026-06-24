import fs from "fs";
import path from "path";

let tokenCache = {
  token: null,
  expiresAt: 0
};

export function getFeishuConfig(api) {
  try {
    // 从 OpenClaw config 读取飞书配置
    const configPath = path.join(process.env.HOME, ".openclaw", "openclaw.json");
    const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    const feishuConfig = config.channels?.feishu;

    if (!feishuConfig || !feishuConfig.appId || !feishuConfig.appSecret) {
      return null;
    }

    return {
      appId: feishuConfig.appId,
      appSecret: feishuConfig.appSecret,
      domain: feishuConfig.domain || "feishu"
    };
  } catch (err) {
    console.error("[feishu-auto-notify] Failed to read feishu config:", err);
    return null;
  }
}

async function getTenantAccessToken(config) {
  const now = Date.now();
  if (tokenCache.token && tokenCache.expiresAt > now) {
    return tokenCache.token;
  }

  const baseUrl = config.domain === "lark"
    ? "https://open.larksuite.com"
    : "https://open.feishu.cn";

  const response = await fetch(`${baseUrl}/open-apis/auth/v3/tenant_access_token/internal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: config.appId,
      app_secret: config.appSecret
    })
  });

  if (!response.ok) {
    throw new Error(`Failed to get tenant access token: ${response.status}`);
  }

  const data = await response.json();
  if (data.code !== 0) {
    throw new Error(`Feishu API error: ${data.msg}`);
  }

  tokenCache.token = data.tenant_access_token;
  tokenCache.expiresAt = now + (data.expire - 300) * 1000; // 提前 5 分钟过期

  return tokenCache.token;
}

export async function sendFeishuMessage(config, params) {
  const token = await getTenantAccessToken(config);
  const baseUrl = config.domain === "lark"
    ? "https://open.larksuite.com"
    : "https://open.feishu.cn";

  const response = await fetch(`${baseUrl}/open-apis/im/v1/messages`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      receive_id: params.receiveId,
      msg_type: params.msgType,
      content: params.content
    })
  });

  if (!response.ok) {
    throw new Error(`Failed to send message: ${response.status}`);
  }

  const data = await response.json();
  if (data.code !== 0) {
    throw new Error(`Feishu API error: ${data.msg}`);
  }

  return data.data;
}

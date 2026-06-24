import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { getFeishuConfig, sendFeishuMessage } from "./lib/feishu-api.js";
import { extractSessionSummary } from "./lib/session-reader.js";
import { withRetry, isRetryableError } from "./lib/retry.js";

export default definePluginEntry({
  id: "feishu-auto-notify",
  name: "Feishu Auto Notify",
  description: "自动将子代理完成结果通知到飞书 DM 通道",

  register(api) {
    const pluginConfig = api.pluginConfig || {};
    const enabled = pluginConfig.enabled !== false;
    const notifyOutcomes = pluginConfig.notifyOutcomes || ["ok", "error", "timeout", "killed"];
    const maxSummaryLength = pluginConfig.maxSummaryLength || 500;
    const wakeRequester = pluginConfig.wakeRequester !== false;

    if (!enabled) {
      console.log("[feishu-auto-notify] Plugin disabled via config");
      return;
    }

    api.on("subagent_ended", async (event, ctx) => {
      try {
        // 1. 过滤：只处理指定 outcome
        if (!notifyOutcomes.includes(event.outcome)) {
          return;
        }

        // 2. 获取 requester session 信息
        const requesterKey = ctx.requesterSessionKey;
        if (!requesterKey) {
          console.log("[feishu-auto-notify] No requester session key");
          return;
        }

        // 3. 读取 requester session entry
        const requesterEntry = await loadSessionEntry(requesterKey);
        if (!requesterEntry) {
          console.log("[feishu-auto-notify] Requester session not found:", requesterKey);
          return;
        }

        // 4. 检查是否飞书通道
        if (requesterEntry.channel !== "feishu") {
          return;
        }

        console.log("[feishu-auto-notify] Processing subagent_ended for feishu session:", requesterKey);

        // 5. 获取子代理 session 摘要
        const childKey = event.targetSessionKey || ctx.childSessionKey;
        const summary = await extractSessionSummary(childKey, maxSummaryLength);

        // 6. 获取飞书配置并发送通知
        const feishuConfig = getFeishuConfig(api);
        if (!feishuConfig) {
          console.error("[feishu-auto-notify] Feishu config not available");
          return;
        }

        const notificationText = formatNotification(event, summary, requesterEntry);
        const recipientId = requesterEntry.conversationId || requesterEntry.to;

        if (!recipientId) {
          console.error("[feishu-auto-notify] No recipient ID found in session entry");
          return;
        }

        await withRetry(
          () => sendFeishuMessage(feishuConfig, {
            receiveId: recipientId,
            receiveIdType: "open_id",
            msgType: "text",
            content: JSON.stringify({ text: notificationText })
          }),
          {
            maxAttempts: 3,
            baseDelay: 1000,
            maxDelay: 5000,
            shouldRetry: (error) => isRetryableError(error),
            onRetry: (error, attempt) => {
              console.warn(`[feishu-auto-notify] Send failed (attempt ${attempt}/3), retrying...`, error.message);
            }
          }
        );

        console.log("[feishu-auto-notify] Notification sent to:", recipientId);

        // 7. 可选：wake requester session
        if (wakeRequester) {
          try {
            await wakeSession(requesterKey);
            console.log("[feishu-auto-notify] Requester session woken");
          } catch (err) {
            console.warn("[feishu-auto-notify] Failed to wake requester:", err.message);
          }
        }
      } catch (err) {
        console.error("[feishu-auto-notify] Error in subagent_ended handler:", err);
      }
    });

    console.log("[feishu-auto-notify] Plugin registered successfully");
  }
});

async function loadSessionEntry(sessionKey) {
  try {
    // 通过 Gateway RPC 获取 session 信息
    const response = await fetch("http://localhost:18789/api/rpc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "sessions.get",
        params: { sessionKey }
      })
    });

    if (!response.ok) return null;
    const data = await response.json();
    return data.result || null;
  } catch (err) {
    console.error("[feishu-auto-notify] Failed to load session entry:", err);
    return null;
  }
}

function formatNotification(event, summary, requesterEntry) {
  const statusEmoji = {
    ok: "✅",
    error: "❌",
    timeout: "⏱️",
    killed: "🛑"
  };

  const emoji = statusEmoji[event.outcome] || "📋";
  const statusText = event.outcome === "ok" ? "完成" : event.outcome;

  let text = `${emoji} 子代理任务${statusText}\n\n`;

  if (event.error) {
    text += `错误：${event.error}\n\n`;
  }

  if (summary) {
    text += `结果摘要：\n${summary}\n\n`;
  }

  text += `Session: ${event.targetSessionKey || "unknown"}`;

  return text;
}

async function wakeSession(sessionKey) {
  return await withRetry(
    async () => {
      // 通过 Gateway RPC 唤醒 session
      const response = await fetch("http://localhost:18789/api/rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: "sessions.wake",
          params: { sessionKey }
        })
      });

      if (!response.ok) {
        const error = new Error(`Wake failed: ${response.status}`);
        error.status = response.status;
        throw error;
      }

      return true;
    },
    {
      maxAttempts: 3,
      baseDelay: 1000,
      maxDelay: 5000,
      shouldRetry: (error) => isRetryableError(error),
      onRetry: (error, attempt) => {
        console.warn(`[feishu-auto-notify] Wake failed (attempt ${attempt}/3), retrying...`, error.message);
      }
    }
  );
}

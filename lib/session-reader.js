export async function extractSessionSummary(sessionKey, maxLength = 500) {
  try {
    // 通过 Gateway RPC 获取 session history
    const response = await fetch("http://localhost:18789/api/rpc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "chat.history",
        params: {
          sessionKey,
          limit: 10
        }
      })
    });

    if (!response.ok) {
      console.warn("[feishu-auto-notify] Failed to get session history");
      return null;
    }

    const data = await response.json();
    const messages = data.result?.messages || [];

    if (messages.length === 0) {
      return null;
    }

    // 提取最后的 assistant 消息
    const lastAssistant = messages
      .filter(msg => msg.role === "assistant")
      .slice(-1)[0];

    if (!lastAssistant) {
      return null;
    }

    let text = extractMessageText(lastAssistant);
    if (!text) {
      return null;
    }

    // 截断
    if (text.length > maxLength) {
      text = text.substring(0, maxLength) + "...";
    }

    return text;
  } catch (err) {
    console.error("[feishu-auto-notify] Failed to extract session summary:", err);
    return null;
  }
}

function extractMessageText(message) {
  if (!message) return null;

  // 处理不同格式的消息
  if (typeof message.content === "string") {
    return message.content;
  }

  if (Array.isArray(message.content)) {
    return message.content
      .filter(block => block.type === "text")
      .map(block => block.text)
      .join("\n");
  }

  if (message.text) {
    return message.text;
  }

  return null;
}

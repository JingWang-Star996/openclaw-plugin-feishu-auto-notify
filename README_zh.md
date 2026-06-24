# OpenClaw Feishu Auto Notify Plugin

自动在子代理完成任务时发送飞书通知并唤醒主会话。

## 功能特性

- ✅ **自动通知**：子代理完成任务后自动发送飞书消息
- ✅ **会话唤醒**：自动唤醒主会话，支持多轮对话
- ✅ **多目标支持**：支持同时通知多个用户/群组
- ✅ **灵活配置**：可配置通知内容、目标、触发条件
- ✅ **错误处理**：内置重试机制和错误日志

## 问题背景

OpenClaw 的飞书通道存在一个问题：子代理完成任务后，announce 结果无法自动投递到飞书 DM 通道，导致对话中断。用户需要手动发送消息才能继续对话。

本插件通过监听 `subagent_ended` 事件，主动发送飞书消息并唤醒主会话，解决这一问题。

## 安装方法

### 方法一：本地安装

```bash
openclaw plugins install /path/to/feishu-auto-notify
```

### 方法二：npm 安装

```bash
npm install openclaw-plugin-feishu-auto-notify
```

## 配置说明

在 `openclaw.json` 中添加配置：

```json
{
  "plugins": {
    "entries": {
      "feishu-auto-notify": {
        "enabled": true,
        "config": {
          "notifyOnComplete": true,
          "wakeMainSession": true,
          "notifyTargets": [
            {
              "channel": "feishu",
              "userId": "ou_xxxxx"
            }
          ]
        }
      }
    }
  }
}
```

### 配置项说明

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `enabled` | boolean | true | 启用/禁用插件 |
| `notifyOnComplete` | boolean | true | 子代理完成时是否发送通知 |
| `wakeMainSession` | boolean | true | 是否唤醒主会话 |
| `notifyTargets` | array | [] | 通知目标列表 |

### notifyTargets 格式

```json
{
  "channel": "feishu",
  "userId": "ou_xxxxx",
  "chatId": "oc_xxxxx",
  "messageTemplate": "✅ 任务完成：{taskName}\n{summary}"
}
```

- `channel`: 通知渠道（feishu）
- `userId`: 用户 ID（私聊）
- `chatId`: 群组 ID（群聊，与 userId 二选一）
- `messageTemplate`: 消息模板（可选）

## 使用方法

安装并配置完成后，插件会自动：

1. **监控**所有子代理的完成事件
2. **发送**飞书通知到配置的目标
3. **唤醒**主会话，支持继续对话

无需手动干预。

## 开发说明

```bash
# 安装依赖
npm install

# 运行测试
npm test

# 本地开发链接
npm link
```

## 许可证

MIT

## 作者

王鲸

## 贡献

欢迎贡献代码！请在 GitHub 上提交 Issue 或 PR。

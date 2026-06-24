#!/usr/bin/env node

/**
 * 飞书自动通知插件测试脚本
 * 用于验证插件功能是否正常工作
 */

import { withRetry, isRetryableError } from './lib/retry.js';
import { readFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

// 加载 OpenClaw 环境变量
const openclawEnvPath = join(homedir(), '.openclaw', '.env');
try {
  const envContent = readFileSync(openclawEnvPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      process.env[match[1].trim()] = match[2].trim();
    }
  }
} catch (e) {
  // .env 文件不存在，忽略
}

console.log('🧪 飞书自动通知插件测试\n');

// 测试 1: 重试机制
console.log('📋 测试 1: 重试机制');
let attemptCount = 0;

try {
  await withRetry(
    async () => {
      attemptCount++;
      console.log(`  尝试 ${attemptCount}...`);
      if (attemptCount < 3) {
        const error = new Error('模拟失败');
        error.status = 500;
        throw error;
      }
      return '成功';
    },
    {
      maxAttempts: 3,
      baseDelay: 100,
      shouldRetry: (error) => isRetryableError(error),
      onRetry: (error, attempt) => {
        console.log(`  重试 ${attempt}/3: ${error.message}`);
      }
    }
  );
  console.log('✅ 重试机制正常（在第 3 次尝试后成功）\n');
} catch (error) {
  console.log('❌ 重试机制失败:', error.message, '\n');
}

// 测试 2: 错误判断
console.log('📋 测试 2: 可重试错误判断');
const testCases = [
  { error: Object.assign(new Error(), { code: 'ECONNREFUSED' }), expected: true, desc: '连接拒绝' },
  { error: Object.assign(new Error(), { code: 'ETIMEDOUT' }), expected: true, desc: '连接超时' },
  { error: Object.assign(new Error(), { status: 500 }), expected: true, desc: '500 错误' },
  { error: Object.assign(new Error(), { status: 429 }), expected: true, desc: '429 限流' },
  { error: Object.assign(new Error(), { status: 404 }), expected: false, desc: '404 错误' },
  { error: Object.assign(new Error(), { code: 99991672 }), expected: true, desc: '飞书 token 过期' },
  { error: Object.assign(new Error(), { code: 99991668 }), expected: true, desc: '飞书 token 无效' },
];

let passedTests = 0;
for (const { error, expected, desc } of testCases) {
  const result = isRetryableError(error);
  const status = result === expected ? '✅' : '❌';
  console.log(`  ${status} ${desc}: ${result === expected ? '通过' : '失败'}`);
  if (result === expected) passedTests++;
}
console.log(`\n测试通过: ${passedTests}/${testCases.length}\n`);

// 测试 3: 飞书配置读取
console.log('📋 测试 3: 飞书配置读取');
try {
  const { getFeishuConfig } = await import('./lib/feishu-api.js');
  const config = getFeishuConfig();
  
  if (config && config.appId && config.appSecret) {
    console.log('✅ 飞书配置读取成功');
    console.log(`  App ID: ${config.appId.substring(0, 8)}...`);
    console.log(`  Domain: ${config.domain}\n`);
  } else {
    console.log('❌ 飞书配置不完整\n');
  }
} catch (error) {
  console.log('❌ 飞书配置读取失败:', error.message, '\n');
}

// 测试 4: 百炼 API 调用
console.log('📋 测试 4: 百炼 API 调用');
try {
  // 使用正确的 API Key 和 baseUrl
  const apiKey = process.env.OPENCLAW_BAILIAN_API_KEY;
  const baseUrl = 'https://coding.dashscope.aliyuncs.com/v1';
  
  if (!apiKey) {
    console.log('❌ 百炼 API Key 未配置\n');
  } else {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'qwen3.7-plus',
        messages: [
          { role: 'user', content: '你好' }
        ],
        max_tokens: 10
      })
    });
    
    if (response.ok) {
      console.log('✅ 百炼 API 调用成功\n');
    } else {
      const error = await response.text();
      console.log(`❌ 百炼 API 调用失败: ${error}\n`);
    }
  }
} catch (error) {
  console.log('❌ 百炼 API 调用失败:', error.message, '\n');
}

// 测试 5: 插件加载状态
console.log('📋 测试 5: 插件加载状态');
try {
  const response = await fetch('http://localhost:18789/api/plugins', {
    method: 'GET'
  });
  
  if (response.ok) {
    const data = await response.json();
    const plugin = data.plugins?.find(p => p.id === 'feishu-auto-notify');
    
    if (plugin) {
      console.log('✅ 插件已加载');
      console.log(`  版本: ${plugin.version}`);
      console.log(`  状态: ${plugin.enabled ? '启用' : '禁用'}\n`);
    } else {
      console.log('❌ 插件未加载\n');
    }
  } else {
    console.log(`❌ 无法获取插件列表 (${response.status})\n`);
  }
} catch (error) {
  console.log('❌ 插件状态检查失败:', error.message, '\n');
}

console.log('🏁 测试完成');
console.log('\n💡 提示: 如需测试完整的通知流程，请触发一个子代理任务完成事件');

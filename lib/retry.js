/**
 * 重试工具函数
 * 用于处理飞书 API 和 Gateway RPC 的临时失败
 */

/**
 * 带重试的异步操作
 * @param {Function} fn - 要执行的异步函数
 * @param {Object} options - 重试配置
 * @param {number} options.maxAttempts - 最大尝试次数（默认 3）
 * @param {number} options.baseDelay - 基础延迟（毫秒，默认 1000）
 * @param {number} options.maxDelay - 最大延迟（毫秒，默认 5000）
 * @param {Function} options.shouldRetry - 判断是否应该重试的函数（可选）
 * @param {Function} options.onRetry - 重试时的回调函数（可选）
 * @returns {Promise} - 操作结果
 */
export async function withRetry(fn, options = {}) {
  const {
    maxAttempts = 3,
    baseDelay = 1000,
    maxDelay = 5000,
    shouldRetry = () => true,
    onRetry = null
  } = options;

  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;

      // 如果已经达到最大尝试次数，不再重试
      if (attempt >= maxAttempts) {
        break;
      }

      // 检查是否应该重试
      if (!shouldRetry(error, attempt)) {
        break;
      }

      // 计算延迟时间（指数退避）
      const delay = Math.min(baseDelay * Math.pow(2, attempt - 1), maxDelay);

      // 重试回调
      if (onRetry) {
        onRetry(error, attempt, delay);
      } else {
        console.log(`[retry] Attempt ${attempt}/${maxAttempts} failed, retrying in ${delay}ms...`);
      }

      // 等待
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}

/**
 * 判断是否是可重试的错误
 * @param {Error} error - 错误对象
 * @returns {boolean} - 是否应该重试
 */
export function isRetryableError(error) {
  // 网络错误
  if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
    return true;
  }

  // HTTP 状态码
  if (error.status) {
    // 5xx 服务器错误
    if (error.status >= 500 && error.status < 600) {
      return true;
    }
    // 429 限流
    if (error.status === 429) {
      return true;
    }
    // 408 请求超时
    if (error.status === 408) {
      return true;
    }
  }

  // 飞书 API 错误码
  if (error.code) {
    // 99991672: access token 过期
    // 99991668: token 无效
    // 99991663: token 过期
    const retryableCodes = [99991672, 99991668, 99991663];
    if (retryableCodes.includes(error.code)) {
      return true;
    }
  }

  return false;
}

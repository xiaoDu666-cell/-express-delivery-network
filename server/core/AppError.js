/**
 * 业务异常：携带稳定的错误码，前端据此显示友好提示。
 */
export class AppError extends Error {
  /**
   * @param {string} code 机器可读错误码
   * @param {string} message 面向用户的中文提示
   * @param {number} status HTTP 状态码
   * @param {object} [details] 附加信息
   */
  constructor(code, message, status = 400, details = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

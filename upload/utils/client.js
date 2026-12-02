/**
 * 开发者平台请求封装。查询和上传都通过这里带上 userId、xiaomiiot_ph 和 Cookie。
 */
const { USER_AGENT } = require("../const");
const { request } = require("./http");

/**
 * 拼开发者平台接口地址。xiaomiiot_ph 由 URLSearchParams 编码。
 * @param {string} base
 * @param {{ userId: string, xiaomiiotPh: string }} auth
 * @param {Record<string, string | number>} [params]
 */
function withAuthQuery(base, auth, params) {
  const url = new URL(base);
  url.searchParams.set("userId", auth.userId);
  url.searchParams.set("xiaomiiot_ph", auth.xiaomiiotPh);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

/**
 * 页面上 XHR 会带的来源信息。已知产品时，Referer 指向扩展程序配置页。
 * @param {string} productId
 * @param {string} cookie
 * @param {Record<string, string>} [extra]
 */
function buildHeaders(productId, cookie, extra) {
  const referer = productId
    ? `https://iot.mi.com/fe-op/productCenter/config/extension?productId=${productId}`
    : "https://iot.mi.com/fe-op/";
  return {
    accept: "application/json, text/plain, */*",
    "accept-language": "zh-CN,zh;q=0.9",
    origin: "https://iot.mi.com",
    referer,
    "user-agent": USER_AGENT,
    "x-requested-with": "XMLHttpRequest",
    cookie,
    ...extra
  };
}

/**
 * @param {unknown} value
 * @param {string} key
 */
function nested(value, key) {
  if (!value || typeof value !== "object") return undefined;
  return /** @type {Record<string, unknown>} */ (value)[key];
}

/**
 * 平台成功码是 0 或 200。其它 code/status 视为业务失败。
 * @param {unknown} payload
 * @param {string} action
 */
function assertOk(payload, action) {
  if (!payload || typeof payload !== "object") {
    throw new Error(`${action} 返回的不是 JSON`);
  }
  const body = /** @type {Record<string, unknown>} */ (payload);
  const code = body.code ?? body.status;
  if (code == null) return;
  if (code === 0 || code === 200) return;
  const message = body.message || body.msg || body.error || JSON.stringify(body);
  throw new Error(`${action} 失败（code=${code}）：${message}`);
}

/**
 * 读取响应正文。HTTP 失败或返回 HTML 登录页时，把片段放进错误信息。
 * @param {Response} response
 * @param {string} action
 */
async function readBody(response, action) {
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch (error) {
    const preview = text.slice(0, 300).replace(/\s+/g, " ");
    // HTML 登录页或网关错误页都不是业务 JSON，提示重新写入 Cookie。
    const expired = /<!doctype html|<html|login/i.test(text);
    const hint = expired
      ? "Cookie 可能已失效。请从浏览器已登录请求重新复制整段 Cookie，再执行 miot --set-cookie \"整段 Cookie\""
      : "请确认登录态仍有效。需要更新时执行 miot --set-cookie \"整段 Cookie\"";
    console.error(hint);
    throw new Error(`${action} 返回的不是 JSON（HTTP ${response.status}）：${preview}`);
  }
  if (!response.ok) {
    throw new Error(`${action} HTTP ${response.status}：${JSON.stringify(payload)}`);
  }
  assertOk(payload, action);
  return payload;
}

/**
 * 发送 JSON 接口。上传安装包使用 multipart，不走这个方法。
 * @param {string} action
 * @param {string} url
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 * @param {{ method?: string, productId?: string, params?: Record<string, string | number>, body?: unknown }} [requestOptions]
 */
async function requestJson(action, url, auth, requestOptions) {
  // 参数不能叫 request，否则会挡住上面引入的 request 函数。
  const options = requestOptions || {};
  const headers = buildHeaders(options.productId || "", auth.cookie);
  const init = { method: options.method || "GET", headers };
  if (options.body != null) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  const response = await request(withAuthQuery(url, auth, options.params), init);
  const payload = await readBody(response, action);
  return { payload, auth };
}

module.exports = {
  withAuthQuery,
  buildHeaders,
  nested,
  readBody,
  requestJson
};

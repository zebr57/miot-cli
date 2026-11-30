/**
 * 读取浏览器登录后的 Cookie，并解析接口需要的账号字段。
 * 文件里只需要整段 Cookie，userId 和 xiaomiiot_ph 不单独保存。
 */
const fs = require("fs");
const { AUTH_FILE } = require("../const");

/**
 * 从 Cookie 串里取某个字段。值若被 URL 编码，这里解回原文。
 * @param {string} cookie
 * @param {string} name
 */
function readCookieValue(cookie, name) {
  const prefix = `${name}=`;
  const item = String(cookie)
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  if (!item) return "";
  const raw = item.slice(prefix.length);
  try {
    return decodeURIComponent(raw);
  } catch (error) {
    return raw;
  }
}

/**
 * 读取本地登录态。支持 JSON 的 cookie 字段，也支持文件内容直接是整段 Cookie。
 * @returns {{ cookie: string, userId: string, xiaomiiotPh: string }}
 */
function loadAuth() {
  if (!fs.existsSync(AUTH_FILE)) {
    throw new Error(`缺少登录态文件 ${AUTH_FILE}。请先在浏览器登录 iot.mi.com，再写入整段 Cookie`);
  }
  const text = fs.readFileSync(AUTH_FILE, "utf8").trim();
  let cookie = text;
  if (text.startsWith("{")) {
    const saved = JSON.parse(text);
    cookie = String(saved.cookie || "").trim();
  }
  if (!cookie.includes("serviceToken=")) {
    throw new Error("cookie 里没有 serviceToken。请从浏览器已登录请求的 Cookie 请求头整段复制");
  }
  const userId = readCookieValue(cookie, "userId");
  const xiaomiiotPh = readCookieValue(cookie, "xiaomiiot_ph");
  const missing = [!userId ? "userId" : "", !xiaomiiotPh ? "xiaomiiot_ph" : ""].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`cookie 里缺少 ${missing.join("、")}`);
  }
  return { cookie, userId, xiaomiiotPh };
}

/**
 * 把整段 Cookie 写入本地登录态。只保存 cookie 字段，账号信息仍从这段里解析。
 * 写入前先检查上传接口必需的三项，避免把空登录态存下来。
 * @param {string} cookie
 * @returns {{ cookie: string, userId: string, xiaomiiotPh: string }}
 */
function saveAuthCookie(cookie) {
  const normalized = String(cookie || "").trim();
  if (!normalized.includes("serviceToken=")) {
    throw new Error("cookie 里没有 serviceToken。请从浏览器已登录请求的 Cookie 请求头整段复制");
  }
  const userId = readCookieValue(normalized, "userId");
  const xiaomiiotPh = readCookieValue(normalized, "xiaomiiot_ph");
  const missing = [!userId ? "userId" : "", !xiaomiiotPh ? "xiaomiiot_ph" : ""].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`cookie 里缺少 ${missing.join("、")}`);
  }
  fs.writeFileSync(AUTH_FILE, `${JSON.stringify({ cookie: normalized }, null, 2)}\n`, "utf8");
  return { cookie: normalized, userId, xiaomiiotPh };
}

/**
 * 替换或追加一个 Cookie。切换企业后把 Key_Org_Id 写成目标企业组。
 * @param {string} cookie
 * @param {string} name
 * @param {string | number} value
 */
function upsertCookie(cookie, name, value) {
  const parts = String(cookie)
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => item.slice(0, name.length + 1) !== `${name}=`);
  parts.push(`${name}=${value}`);
  return parts.join("; ");
}

module.exports = {
  readCookieValue,
  loadAuth,
  saveAuthCookie,
  upsertCookie
};

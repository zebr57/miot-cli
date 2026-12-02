/**
 * 不使用全局 fetch。Node 16 没有 fetch、FormData 和 Blob，Node 18 才有。
 * 查询和上传都走 http/https，两个版本行为一致。
 */
const http = require("http");
const https = require("https");

/**
 * 发送请求并读完正文。返回的对象只提供 readBody 用到的 status、ok 和 text。
 * @param {string | URL} url
 * @param {{ method?: string, headers?: Record<string, string>, body?: string | Buffer }} [init]
 */
function request(url, init) {
  const options = init || {};
  const target = typeof url === "string" ? new URL(url) : url;
  const transport = target.protocol === "https:" ? https : http;
  const headers = { ...(options.headers || {}) };
  const body = options.body == null ? null : Buffer.isBuffer(options.body) ? options.body : Buffer.from(options.body);
  if (body) headers["content-length"] = String(body.length);

  return new Promise((resolve, reject) => {
    const req = transport.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || undefined,
        path: `${target.pathname}${target.search}`,
        method: options.method || "GET",
        headers
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const status = res.statusCode || 0;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            text: async () => text
          });
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

/**
 * 拼 multipart/form-data。安装包上传不能依赖 Node 18 的 FormData 和 Blob。
 * @param {Array<{ name: string, value: string | Buffer, filename?: string, contentType?: string }>} fields
 */
function buildMultipart(fields) {
  const boundary = `miot${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  const chunks = [];
  for (const field of fields) {
    chunks.push(Buffer.from(`--${boundary}\r\n`));
    const disposition = field.filename
      ? `Content-Disposition: form-data; name="${field.name}"; filename="${field.filename}"\r\n`
      : `Content-Disposition: form-data; name="${field.name}"\r\n`;
    chunks.push(Buffer.from(disposition));
    if (field.contentType) chunks.push(Buffer.from(`Content-Type: ${field.contentType}\r\n`));
    chunks.push(Buffer.from("\r\n"));
    chunks.push(Buffer.isBuffer(field.value) ? field.value : Buffer.from(String(field.value)));
    chunks.push(Buffer.from("\r\n"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`
  };
}

module.exports = {
  request,
  buildMultipart
};

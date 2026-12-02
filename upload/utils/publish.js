/**
 * 上传 publish.mpkg，并用返回的 sources 创建自定义插件版本。
 */
const fs = require("fs");
const path = require("path");
const { API_ROOT, POST_API_ROOT } = require("../const");
const { withAuthQuery, buildHeaders, nested, readBody, requestJson } = require("./client");
const { request, buildMultipart } = require("./http");

/**
 * 从上传接口响应里取出 sources 路径。
 * 成功时一般是 "2026-11-24/1046933-xxxx-publish.mpkg"。
 * @param {unknown} payload
 * @returns {string | null}
 */
function pickSources(payload) {
  if (!payload || typeof payload !== "object") return null;
  const body = /** @type {Record<string, unknown>} */ (payload);
  const candidates = [
    body.result,
    body.data,
    body.sources,
    nested(body.result, "sources"),
    nested(body.result, "url"),
    nested(body.result, "path"),
    nested(body.data, "sources"),
    nested(body.data, "url"),
    nested(body.data, "path")
  ];
  for (const item of candidates) {
    if (typeof item !== "string") continue;
    if (item.includes(".mpkg") || /^\d{4}-\d{2}-\d{2}\//.test(item)) return item;
  }
  return null;
}

/**
 * 把安装包传到资源接口。返回值里带后续创建版本要用的 sources 路径。
 * @param {{ file: string, pluginId: number, productId: string }} options
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 */
async function uploadPackage(options, auth) {
  const bytes = fs.readFileSync(options.file);
  const filename = path.basename(options.file);
  const form = buildMultipart([
    { name: "pluginId", value: String(options.pluginId) },
    { name: "sources", value: bytes, filename, contentType: "application/octet-stream" }
  ]);

  const response = await request(withAuthQuery(`${POST_API_ROOT}/plugin/sources/upload`, auth), {
    method: "POST",
    headers: buildHeaders(options.productId, auth.cookie, {
      accept: "*/*",
      "content-type": form.contentType
    }),
    body: form.body
  });
  return readBody(response, "上传安装包");
}

/**
 * 用上传得到的 sources 创建自定义插件版本。
 * @param {{ pluginId: number, model: string, modelPluginPattern: number, changeLog: string, packType: number, productId: string }} options
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 * @param {string} sources
 */
async function createVersion(options, auth, sources) {
  const { payload } = await requestJson("提交插件版本", `${API_ROOT}/productcenter/rnPlugin/customize/create`, auth, {
    method: "POST",
    productId: options.productId,
    body: {
      pluginId: options.pluginId,
      model: options.model,
      modelPluginPattern: options.modelPluginPattern,
      sources,
      changeLog: options.changeLog,
      packType: options.packType
    }
  });
  return payload;
}

module.exports = {
  pickSources,
  uploadPackage,
  createVersion
};

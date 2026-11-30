/**
 * 上传脚本共用的路径和开发者平台地址。
 * SDK 根目录不写死，从当前项目目录向上找，或使用环境变量 IOT_SDK_ROOT。
 * 登录态用仓库根目录的 .iot-auth.local.json。默认是空 cookie，真实内容不要提交。
 */
const fs = require("fs");
const path = require("path");

/** 本仓库根目录。本文件位于 upload/ 时，这里是仓库根。 */
const SCRIPT_ROOT = path.resolve(__dirname, "..");

/** 仓库内的登录态。npm link 后仍然指向这份文件，不写到用户主目录。 */
const AUTH_FILE = path.join(SCRIPT_ROOT, ".iot-auth.local.json");

/** 查询类接口前缀，例如企业组、产品和扩展程序。 */
const API_ROOT = "https://iot.mi.com/cgi-op/api/v1";

/** 提交类接口前缀，例如切换企业和上传安装包。 */
const POST_API_ROOT = "https://iot.mi.com/cgi-op/post/api/v1";

/**
 * 从插件项目目录向上找 miot-plugin-sdk。
 * 判定是：这一层 package.json 有 publish 脚本，并且旁边有 projects 目录。
 * 环境变量 IOT_SDK_ROOT 优先，方便 SDK 不在当前目录的上级时手动指定。
 * @param {string} startDir
 */
function findSdkRoot(startDir) {
  const fromEnv = process.env.IOT_SDK_ROOT;
  if (fromEnv) {
    const root = path.resolve(fromEnv);
    if (!fs.existsSync(path.join(root, "package.json")) || !fs.existsSync(path.join(root, "projects"))) {
      throw new Error(`IOT_SDK_ROOT 不是 miot-plugin-sdk：${root}`);
    }
    return root;
  }

  let dir = path.resolve(startDir);
  while (true) {
    const pkgPath = path.join(dir, "package.json");
    if (fs.existsSync(pkgPath) && fs.existsSync(path.join(dir, "projects"))) {
      let pkg = {};
      try {
        pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      } catch (error) {
        pkg = {};
      }
      if (pkg.scripts && pkg.scripts.publish) return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`从 ${startDir} 向上找不到 miot-plugin-sdk。请在插件项目目录执行，或设置 IOT_SDK_ROOT`);
}

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";

module.exports = {
  SCRIPT_ROOT,
  AUTH_FILE,
  API_ROOT,
  POST_API_ROOT,
  findSdkRoot,
  USER_AGENT
};

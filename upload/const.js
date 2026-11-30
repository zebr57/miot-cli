/**
 * 上传脚本共用的路径和开发者平台地址。
 * 脚本位于 MIOT/script/upload，登录态放在上一级 MIOT/script，所有插件项目共用。
 * 项目目录由运行时的当前目录或 --project 决定，不写死在这里。
 */
const path = require("path");

/** 登录态所在目录。本文件位于 script/upload/ 时，这里是 MIOT/script。 */
const SCRIPT_ROOT = path.resolve(__dirname, "..");

/** 所有项目共用的登录态。只保存整段 Cookie，不要放进 git 仓库。 */
const AUTH_FILE = path.join(SCRIPT_ROOT, ".iot-auth.local.json");

/** 查询类接口前缀，例如企业组、产品和扩展程序。 */
const API_ROOT = "https://iot.mi.com/cgi-op/api/v1";

/** 提交类接口前缀，例如切换企业和上传安装包。 */
const POST_API_ROOT = "https://iot.mi.com/cgi-op/post/api/v1";

/**
 * 插件工程仓库。`npm run publish` 写在这个目录的 package.json 里。
 * projects 子目录没有自己的 package.json，所以打包命令的工作目录用这里。
 */
const SDK_ROOT = "/Users/linsen/MIOT/miot-plugin-sdk";

/** 各个插件项目所在目录。当前窗口路径的最后一段就是要打包的项目名。 */
const PROJECTS_ROOT = path.join(SDK_ROOT, "projects");

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";

module.exports = {
  SCRIPT_ROOT,
  AUTH_FILE,
  API_ROOT,
  POST_API_ROOT,
  SDK_ROOT,
  PROJECTS_ROOT,
  USER_AGENT
};

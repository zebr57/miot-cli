#!/usr/bin/env node
/**
 * 把 build/publish.mpkg 上传到小米 IoT 开发者平台，并创建一条自定义插件版本。
 *
 * 登录由人工在浏览器完成。脚本不打开登录页。
 * 凭证文件只需整段 Cookie，userId 和 xiaomiiot_ph 从 Cookie 里取。
 * 在本仓库执行时，登录态放在仓库根目录 .iot-auth.local.json。
 * npm 全局安装后改为用户目录 ~/.miot-cli/.iot-auth.local.json，不写进 node_modules。
 *
 * 打包用当前目录名。上传用 --model，不传则读该目录 README.md 的 model。
 * 安装包默认是 build/publish.mpkg。不在项目目录时，用 --project 指定项目路径。
 *
 * 目录：
 * - const.js           路径和接口前缀
 * - utils/auth.js      读取和更新 Cookie
 * - utils/client.js    平台请求
 * - utils/resolve.js   切换企业组，并按型号查找产品和扩展程序
 * - utils/pack.js       按当前项目目录名执行 npm run publish
 * - utils/publish.js   上传安装包并提交版本
 * - utils/test.js      等待打包完成后开启测试
 *
 * 用法：
 *   miot
 *   miot --changelog "修复首页文案"
 *   miot --prepare-only
 *   miot --project /path/to/project
 *   miot --set-cookie "serviceToken=...; userId=...; xiaomiiot_ph=..."
 *   miot --start-test --model xxx.xxx.xxx
 *   miot --start-test --model bull.bhf_light.yub04
 *   miot -h
 *   miot -v
 */

const fs = require("fs");
const path = require("path");
const pkg = require("../package.json");
const { loadAuth, saveAuthCookie } = require("./utils/auth");
const { switchGroup, findProduct, findPlugin } = require("./utils/resolve");
const { packProject } = require("./utils/pack");
const { pickSources, uploadPackage, createVersion } = require("./utils/publish");
const { startTestAfterUpload, startTestForModel } = require("./utils/test");

/** 帮助。同时接受 -h、-help、--help。 */
const HELP_FLAGS = new Set(["-h", "-help", "--help"]);
/** 版本。同时接受 -v、-version、--version。 */
const VERSION_FLAGS = new Set(["-v", "-version", "--version"]);

/** 打印版本号后退出，不继续打包或上传。 */
function printVersion() {
  console.log(`${pkg.name} ${pkg.version}`);
}

/** 打印全部指令说明后退出。 */
function printHelp() {
  console.log(`${pkg.name} ${pkg.version}`);
  console.log("");
  console.log("在插件项目目录执行。打包用当前目录名，上传用 --model。");
  console.log("");
  console.log("用法：");
  console.log("  miot                                      打包、上传并在 10 分钟后开启测试");
  console.log("  miot --model <型号> --changelog <说明>    指定上传型号和更新说明");
  console.log("  miot --prepare-only                       只查询企业组、产品和扩展程序");
  console.log("  miot --skip-test                          上传后不开启测试");
  console.log("  miot --test-delay <分钟>                  提交后等待多少分钟再开启测试，默认 10");
  console.log("  miot --start-test --model <型号>          只为该型号最新版本开启测试");
  console.log("  miot --set-cookie \"<整段 Cookie>\"         更新登录态后退出");
  console.log("  miot -h | -help                           显示帮助");
  console.log("  miot -v | -version                        显示版本");
  console.log("");
  console.log("参数：");
  console.log("  --model         上传或开启测试使用的型号。不传则读项目 README.md");
  console.log("  --changelog     本次版本更新说明");
  console.log("  --project       插件项目目录。不传则使用当前目录");
  console.log("  --file          安装包路径。完整上传会先打包，实际上传刚生成的包");
  console.log("  --group-id      指定企业组");
  console.log("  --product-id    指定产品 ID");
  console.log("  --plugin-id     指定扩展程序 ID");
}

/** 业务参数。产品 ID、插件 ID、企业组默认按项目 model 查询，命令行可覆盖。 */
const DEFAULTS = {
  model: "",
  productId: "",
  pluginId: null,
  groupId: null,
  modelPluginPattern: 1,
  packType: 1,
  changeLog: "问题修改",
  file: "",
  project: "",
  prepareOnly: false,
  skipTest: false,
  testDelayMinutes: 10,
  setCookie: "",
  startTest: false
};

/**
 * 解析命令行。支持 --key value；--prepare-only 不带取值。
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const options = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key.startsWith("--")) continue;
    if (key === "--prepare-only") {
      options.prepareOnly = true;
      continue;
    }
    if (key === "--skip-test") {
      options.skipTest = true;
      continue;
    }
    if (key === "--start-test") {
      options.startTest = true;
      continue;
    }
    if (key === "--set-cookie") {
      const value = argv[i + 1];
      if (value == null || value.startsWith("--")) {
        throw new Error("参数 --set-cookie 缺少整段 Cookie");
      }
      options.setCookie = value;
      i += 1;
      continue;
    }
    const value = argv[i + 1];
    if (value == null || value.startsWith("--")) {
      throw new Error(`参数 ${key} 缺少取值`);
    }
    i += 1;
    switch (key) {
      case "--product-id":
        options.productId = value;
        break;
      case "--plugin-id":
        options.pluginId = Number(value);
        break;
      case "--group-id":
        options.groupId = Number(value);
        break;
      case "--model":
        options.model = value;
        break;
      case "--changelog":
        options.changeLog = value;
        break;
      case "--file":
        options.file = value;
        break;
      case "--project":
        options.project = value;
        break;
      case "--test-delay":
        options.testDelayMinutes = Number(value);
        break;
      default:
        throw new Error(`未知参数 ${key}`);
    }
  }
  if (options.pluginId != null && !Number.isFinite(options.pluginId)) {
    throw new Error("--plugin-id 必须是数字");
  }
  if (options.groupId != null && !Number.isFinite(options.groupId)) {
    throw new Error("--group-id 必须是数字");
  }
  if (!Number.isFinite(options.testDelayMinutes) || options.testDelayMinutes < 0) {
    throw new Error("--test-delay 必须是大于等于 0 的分钟数");
  }
  // 只更新登录态或只开启测试时，不必在插件目录里打包。
  if (options.setCookie) return options;
  if (options.startTest) {
    if (!options.model) throw new Error("请用 --model 指定要开启测试的型号");
    return options;
  }
  // 当前目录决定打哪个包。上传型号单独用 --model，不传才读 README。
  options.project = path.resolve(options.project || process.cwd());
  options.file = options.file
    ? path.resolve(options.project, options.file)
    : path.join(options.project, "build/publish.mpkg");
  if (!options.model) options.model = readProjectModel(options.project);
  return options;
}

/**
 * 项目 model 写在该项目 README 的 `model:` 行，例如 carrie.airc.xiaoz1。
 * @param {string} projectRoot
 */
function readProjectModel(projectRoot) {
  const readmePath = path.join(projectRoot, "README.md");
  if (!fs.existsSync(readmePath)) {
    throw new Error(`找不到 ${readmePath}，请在插件项目目录执行，或用 --project 指定`);
  }
  const readme = fs.readFileSync(readmePath, "utf8");
  const matched = readme.match(/^model:\s*(\S+)\s*$/m);
  if (!matched) {
    throw new Error(`${readmePath} 中没有 model 字段，请用 --model 传入`);
  }
  return matched[1];
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.some((arg) => HELP_FLAGS.has(arg))) {
    printHelp();
    return;
  }
  if (argv.some((arg) => VERSION_FLAGS.has(arg))) {
    printVersion();
    return;
  }
  const options = parseArgs(argv);
  if (options.setCookie) {
    const saved = saveAuthCookie(options.setCookie);
    console.log(`已更新 Cookie：${saved.file}`);
    console.log(`userId=${saved.userId}`);
    return;
  }
  if (options.startTest) {
    console.log(`开启测试型号 ${options.model}`);
    const auth = loadAuth();
    const group = await switchGroup(options, auth);
    console.log(`已切换企业组 ${group.compName}（groupId=${group.groupId}，shortName=${group.shortName}）`);
    const product = await findProduct(options, auth);
    options.productId = String(product.pdId);
    console.log(`产品 ${product.name || options.model}（productId=${options.productId}）`);
    const plugin = await findPlugin(options, auth, options.productId);
    options.pluginId = plugin.pluginId;
    console.log(`扩展程序 ${plugin.name || options.pluginId}（pluginId=${options.pluginId}）`);
    await startTestForModel(options, auth);
    return;
  }
  console.log(`项目目录 ${options.project}`);
  console.log(`打包项目 ${path.basename(options.project)}`);
  console.log(`上传型号 ${options.model}`);

  // 只查询时不打包。真正上传前，先按当前目录名打出最新的 publish.mpkg。
  if (!options.prepareOnly) {
    await packProject(options);
  }

  const auth = loadAuth();
  const group = await switchGroup(options, auth);
  console.log(`已切换企业组 ${group.compName}（groupId=${group.groupId}，shortName=${group.shortName}）`);

  const product = await findProduct(options, auth);
  options.productId = String(product.pdId);
  console.log(`产品 ${product.name || options.model}（productId=${options.productId}）`);

  const plugin = await findPlugin(options, auth, options.productId);
  options.pluginId = plugin.pluginId;
  console.log(`扩展程序 ${plugin.name || options.pluginId}（pluginId=${options.pluginId}）`);

  if (options.prepareOnly) return;
  if (!fs.existsSync(options.file)) {
    throw new Error(`找不到安装包：${options.file}`);
  }
  const sizeMb = (fs.statSync(options.file).size / 1024 / 1024).toFixed(1);
  console.log(`安装包 ${options.file}（${sizeMb} MB），更新说明：${options.changeLog}`);
  console.log("开始上传安装包…");

  const uploaded = await uploadPackage(options, auth);
  const sources = pickSources(uploaded);
  if (!sources) {
    throw new Error(`上传成功但没有解析到 sources 路径：${JSON.stringify(uploaded)}`);
  }
  console.log(`上传完成，sources=${sources}`);
  console.log("开始提交插件版本…");

  const submittedAt = Date.now();
  const created = await createVersion(options, auth, sources);
  console.log("提交完成：");
  console.log(JSON.stringify(created, null, 2));

  if (options.skipTest) return;
  await startTestAfterUpload(options, auth, submittedAt);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

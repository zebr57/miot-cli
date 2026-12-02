/**
 * 版本提交成功后等待打包，再开启测试。
 * 平台包状态：1 打包中，2 打包失败，3 开发中，4 测试中，10 开启测试中，11 安全扫描失败。
 * 开启测试只在状态变为「开发中」后调用。测试范围用全部成员（type=2）。
 */
const { API_ROOT } = require("../const");
const { requestJson } = require("./client");

const PACKAGE_STATUS = {
  PACKING: 1,
  FAILED: 2,
  DEVELOPING: 3,
  TESTING: 4,
  STARTING_TEST: 10,
  SECURE_SCAN_FAILED: 11
};

/** 全部成员。指定企业成员是 1。 */
const TEST_TYPE_ALL_USERS = 2;

/** 满等待时间后若仍在打包，继续查询的最长时间。 */
const EXTRA_WAIT_MS = 10 * 60 * 1000;
/** 继续查询时的间隔。 */
const POLL_MS = 30 * 1000;
/** 版本列表遇到 HTTP 401 时，额外再查的次数。 */
const LIST_UNAUTHORIZED_RETRIES = 3;

/**
 * @param {number} ms
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 按分钟打印剩余时间，避免长时间等待时看起来像卡住。
 * @param {number} ms
 * @param {string} label
 */
async function sleepWithCountdown(ms, label) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const left = end - Date.now();
    console.log(`${label}还有 ${Math.max(1, Math.ceil(left / 60000))} 分钟`);
    await sleep(Math.min(left, 60 * 1000));
  }
}

/**
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 * @param {number} pluginId
 * @param {string} productId
 */
async function listPackages(auth, pluginId, productId) {
  for (let attempt = 0; attempt <= LIST_UNAUTHORIZED_RETRIES; attempt += 1) {
    try {
      const { payload } = await requestJson("获取插件版本列表", `${API_ROOT}/productcenter/rnPlugin/package/list/get`, auth, {
        productId,
        params: { pluginId }
      });
      return Array.isArray(payload.result) ? payload.result : [];
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const unauthorized = message.includes("HTTP 401");
      if (!unauthorized || attempt === LIST_UNAUTHORIZED_RETRIES) throw error;
      console.log(`获取插件版本列表 HTTP 401，30 秒后再次查询（${attempt + 1}/${LIST_UNAUTHORIZED_RETRIES}）`);
      await sleep(POLL_MS);
    }
  }
  throw new Error("获取插件版本列表 HTTP 401，重试后仍失败");
}

/**
 * 用更新说明和提交时间定位刚创建的版本。
 * @param {Array<Record<string, unknown>>} packages
 * @param {{ changeLog: string, submittedAt: number }} marker
 */
function pickUploadedPackage(packages, marker) {
  return packages
    .filter((item) => item.changeLog === marker.changeLog && Number(item.createTime) >= marker.submittedAt - 2 * 60 * 1000)
    .sort((a, b) => Number(b.createTime) - Number(a.createTime))[0];
}

/**
 * @param {number} status
 */
function statusText(status) {
  const names = {
    1: "打包中",
    2: "打包失败",
    3: "开发中",
    4: "测试中",
    10: "开启测试中",
    11: "安全扫描失败"
  };
  return names[status] || `状态 ${status}`;
}

/**
 * 调用扩展程序版本开始测试。参数与页面弹窗提交一致。
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 * @param {{ pluginId: number, version: number, status: number }} pkg
 * @param {{ model: string, productId: string }} options
 */
async function startPackageTest(auth, pkg, options) {
  const { payload } = await requestJson("开启测试", `${API_ROOT}/plugin/package/status/update`, auth, {
    productId: options.productId,
    params: {
      pluginId: pkg.pluginId,
      version: pkg.version,
      model: options.model,
      status: pkg.status,
      type: TEST_TYPE_ALL_USERS
    }
  });
  return payload;
}

/**
 * 按版本号取最新一条。版本号相同再用创建时间。
 * @param {Array<Record<string, unknown>>} packages
 */
function pickLatestPackage(packages) {
  return [...packages].sort((a, b) => {
    const versionDiff = Number(b.version) - Number(a.version);
    if (versionDiff !== 0) return versionDiff;
    return Number(b.createTime) - Number(a.createTime);
  })[0];
}

/**
 * 开发中就开启测试。已经在测试流程里则直接返回。打包中交给调用方继续等。
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 * @param {Record<string, unknown>} pkg
 * @param {{ model: string, productId: string }} options
 * @returns {Promise<{ done: boolean, result?: unknown }>}
 */
async function actOnPackage(auth, pkg, options) {
  const status = Number(pkg.status);
  console.log(`版本 ${pkg.version} 当前是${statusText(status)}`);
  if (status === PACKAGE_STATUS.DEVELOPING) {
    const started = await startPackageTest(auth, pkg, options);
    console.log(`已开启测试，版本 ${pkg.version}，测试范围为全部成员`);
    return { done: true, result: started };
  }
  if (status === PACKAGE_STATUS.TESTING || status === PACKAGE_STATUS.STARTING_TEST) {
    console.log(`版本 ${pkg.version} 已在测试流程中`);
    return { done: true, result: pkg };
  }
  if (status === PACKAGE_STATUS.FAILED || status === PACKAGE_STATUS.SECURE_SCAN_FAILED) {
    throw new Error(`版本 ${pkg.version}${statusText(status)}，不能开启测试`);
  }
  return { done: false };
}

/**
 * 不上传，直接为指定型号的最新版本开启测试。
 * 最新版本还在打包时，每 30 秒查一次，最多再等 10 分钟。
 * @param {{ pluginId: number, model: string, productId: string }} options
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 */
async function startTestForModel(options, auth) {
  const deadline = Date.now() + EXTRA_WAIT_MS;
  console.log(`按型号 ${options.model} 查找最新版本并开启测试`);
  while (true) {
    const packages = await listPackages(auth, options.pluginId, options.productId);
    const pkg = pickLatestPackage(packages);
    if (!pkg) {
      throw new Error(`型号 ${options.model} 没有可开启测试的版本`);
    }
    const acted = await actOnPackage(auth, pkg, options);
    if (acted.done) return acted.result;
    if (Date.now() >= deadline) {
      throw new Error(`版本 ${pkg.version} 等待后仍是${statusText(Number(pkg.status))}，未开启测试`);
    }
    console.log("打包尚未完成，30 秒后再次查询");
    await sleep(POLL_MS);
  }
}

/**
 * 先等待指定分钟，再查询版本列表并开启测试。
 * @param {{ pluginId: number, model: string, productId: string, changeLog: string, testDelayMinutes: number }} options
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 * @param {number} submittedAt
 */
async function startTestAfterUpload(options, auth, submittedAt) {
  const delayMs = options.testDelayMinutes * 60 * 1000;
  console.log(`版本已提交，${options.testDelayMinutes} 分钟后开启测试`);
  await sleepWithCountdown(delayMs, "距离开启测试");

  const deadline = Date.now() + EXTRA_WAIT_MS;
  while (true) {
    const packages = await listPackages(auth, options.pluginId, options.productId);
    const pkg = pickUploadedPackage(packages, { changeLog: options.changeLog, submittedAt });
    if (!pkg) {
      throw new Error(`没有找到更新说明为「${options.changeLog}」的新版本，无法开启测试`);
    }
    const acted = await actOnPackage(auth, pkg, options);
    if (acted.done) return acted.result;
    if (Date.now() >= deadline) {
      throw new Error(`版本 ${pkg.version} 等待后仍是${statusText(Number(pkg.status))}，未开启测试`);
    }
    console.log("打包尚未完成，30 秒后再次查询");
    await sleep(POLL_MS);
  }
}

module.exports = {
  startTestAfterUpload,
  startTestForModel
};

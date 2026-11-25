/**
 * 按项目型号定位企业组、产品和扩展程序。
 * 这一步会调用切换企业接口，但不会上传安装包。
 */
const { API_ROOT, POST_API_ROOT } = require("../const");
const { upsertCookie } = require("./auth");
const { requestJson } = require("./client");

/**
 * model 第一段是企业组 shortName。carrie.airc.xiaoz1 对应 shortName=carrie。
 * @param {string} model
 */
function vendorKey(model) {
  const vendor = String(model).split(".")[0];
  if (!vendor) throw new Error(`无法从 model 解析企业组：${model}`);
  return vendor;
}

/**
 * 拉取当前账号加入的企业组。这个接口只校验登录态，不需要 Key_Org_Id。
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 */
async function listGroups(auth) {
  const { payload } = await requestJson("获取企业组", `${API_ROOT}/managercenter/group/userGroupList`, auth);
  const groups = Array.isArray(payload.result) ? payload.result : [];
  if (groups.length === 0) throw new Error("企业组列表为空");
  return groups;
}

/**
 * 用 model 厂商前缀定位企业组，再调用后台的切换企业接口。
 * 传入 groupId 时按企业组 ID 精确匹配。
 * @param {{ model: string, groupId: number | null }} options
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 */
async function switchGroup(options, auth) {
  const groups = await listGroups(auth);
  const vendor = vendorKey(options.model);
  const matched = options.groupId
    ? groups.filter((group) => Number(group.groupId) === options.groupId)
    : groups.filter((group) => group.shortName === vendor);
  if (matched.length !== 1) {
    const hint = matched.map((group) => `${group.groupId}:${group.shortName}`).join(", ");
    throw new Error(
      matched.length === 0
        ? `没有 shortName=${vendor} 的企业组，可用 --group-id 指定`
        : `匹配到多个企业组（${hint}），请用 --group-id 指定`
    );
  }
  const group = matched[0];
  await requestJson("切换企业组", `${POST_API_ROOT}/personCenter/setCurrEnterprise`, auth, {
    method: "POST",
    body: {
      groupId: group.groupId,
      shortName: group.shortName,
      compName: group.compName
    }
  });
  // 后续产品查询沿用同一 serviceToken，Cookie 里的当前企业改成刚切换的组。
  auth.cookie = upsertCookie(auth.cookie, "Key_Org_Id", group.groupId);
  auth.cookie = upsertCookie(auth.cookie, "Key_Obj_Key", options.model);
  return group;
}

/**
 * 产品列表里的 shortName 就是 model。只接受完全相同的一条。
 * 已传入 productId 时不再请求产品列表。
 * @param {{ model: string, productId: string }} options
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 */
async function findProduct(options, auth) {
  if (options.productId) {
    return { pdId: options.productId, name: "", shortName: options.model };
  }
  const { payload } = await requestJson("按型号查询产品", `${API_ROOT}/product/list/get`, auth, {
    params: {
      searchWords: options.model,
      region: -1,
      productTypeId: -1,
      connectType: -1
    }
  });
  const products = (Array.isArray(payload.result) ? payload.result : []).filter((item) => item.shortName === options.model);
  if (products.length !== 1) {
    throw new Error(`型号 ${options.model} 匹配到 ${products.length} 个产品`);
  }
  return products[0];
}

/**
 * 用扩展程序关联关系里的 model 定位插件，不核对名称和 productId。
 * 已传入 pluginId 时不再请求扩展程序列表。
 * @param {{ model: string, pluginId: number | null }} options
 * @param {{ userId: string, xiaomiiotPh: string, cookie: string }} auth
 * @param {string | number} productId
 */
async function findPlugin(options, auth, productId) {
  if (options.pluginId) return { pluginId: options.pluginId, name: "" };
  const { payload } = await requestJson("获取扩展程序列表", `${API_ROOT}/plugin/list/get`, auth, {
    productId
  });
  const plugins = Array.isArray(payload.result) ? payload.result : [];
  /** @type {{ pluginId: number, name: string }[]} */
  const confirmed = [];
  for (const plugin of plugins) {
    const { payload: relationPayload } = await requestJson("核对扩展程序关联", `${API_ROOT}/plugin/relation/list/get`, auth, {
      productId,
      params: { pluginId: plugin.pluginId }
    });
    const relations = Array.isArray(relationPayload.result) ? relationPayload.result : [];
    // 只认关联上的型号，产品 ID 以产品查询结果为准。
    const linked = relations.some((item) => item.model === options.model);
    if (linked) confirmed.push(plugin);
  }
  if (confirmed.length !== 1) {
    throw new Error(`型号 ${options.model} 匹配到 ${confirmed.length} 个扩展程序，请用 --plugin-id 指定`);
  }
  return confirmed[0];
}

module.exports = {
  switchGroup,
  findProduct,
  findPlugin
};

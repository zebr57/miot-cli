# 插件上传说明

`/Users/linsen/MIOT/script/upload/index.js` 把 `build/publish.mpkg` 上传到小米 IoT 开发者平台，并创建一条自定义插件版本。脚本放在 MIOT 目录下，所有插件项目共用。登录在浏览器里完成，脚本只使用本地保存的 Cookie。

## 上传前准备

1. 在对应的插件项目目录里执行上传脚本。打包用当前目录名，上传用 `--model`。例如当前目录是 `.../projects/bull.bhf_light.yub01`、参数是 `--model bull.bhf_light.yub04` 时，先执行 `npm run publish bull.bhf_light.yub01`，再按 `bull.bhf_light.yub04` 上传，并打印新生成的 `build/publish.mpkg` 的修改时间。
2. 在浏览器登录 [iot.mi.com](https://iot.mi.com)。
3. 把已登录请求的整段 Cookie 写入 `/Users/linsen/MIOT/script/.iot-auth.local.json`。这个文件在 git 仓库外面，所有项目共用，不要提交。

## Cookie

文件只需要整段 Cookie。`userId` 和 `xiaomiiot_ph` 由脚本从 Cookie 里解析，不用单独填写。

JSON 写法：

```json
{
  "cookie": "serviceToken=...; userId=...; xiaomiiot_ph=...; xiaomiiot_slh=..."
}
```

也可以不写 JSON，把整段 Cookie 直接作为文件内容。

Cookie 里必须能看到这三项：

| 字段           | 作用                                        |
| -------------- | ------------------------------------------- |
| `serviceToken` | 登录凭证。没有它，接口会直接失败            |
| `userId`       | 当前小米账号，脚本会放到接口 URL 上         |
| `xiaomiiot_ph` | 和登录态配套的校验值，脚本会放到接口 URL 上 |

`serviceToken` 是 HttpOnly，控制台执行 `document.cookie` 看不到。复制方式：

1. 打开开发者工具的 Network。
2. 选一条发往 `iot.mi.com/cgi-op/` 的请求。
3. 复制该请求头里的整段 Cookie。

`Key_Org_Id`、`Key_Obj_Key`、`s3`、`lastOpen` 可以留在整段 Cookie 里，脚本不依赖它们判断是否已登录。浏览器退出登录不会使这份本地 Cookie 失效；只有服务端会话过期，或 Cookie 里不再包含 `serviceToken` 时，才需要重新复制。

## 脚本做了什么

打包取当前目录的最后一段。在 `bull.bhf_light.yub01` 目录执行时，打包项目是 `bull.bhf_light.yub01`。上传型号用 `--model`。

1. 读取当前项目目录名。目录必须在 `/Users/linsen/MIOT/miot-plugin-sdk/projects` 下，例如 `.../projects/axy666.curtain.axydv1` 的目录名是 `axy666.curtain.axydv1`。
2. 切换到 `/Users/linsen/MIOT/miot-plugin-sdk`，执行 `npm run publish axy666.curtain.axydv1`。打包过程会原样打印。成功后打印最新 `build/publish.mpkg` 的修改时间，再继续。
3. 调用企业组列表，用型号第一段匹配企业组 `shortName` 并切换。`carrie.airc.xiaoz1` 对应 `carrie`（开利暖通空调经营（上海）有限公司，`groupId=19832`）。
4. 在该企业下按完整型号查产品。当前产品是东芝 XIAOZHI 中央空调，`productId=84881`。
5. 在扩展程序关联关系里只按 `model` 匹配。当前扩展程序 `pluginId=1046933`。
6. 上传刚打出来的 `build/publish.mpkg`。
7. 用上传返回的 `sources` 提交自定义插件版本。更新说明默认是脚本里的 `changeLog`。
8. 默认再等 10 分钟。版本状态变成「开发中」后，调用开启测试，测试范围为全部成员。

企业组、产品、扩展程序都能自动解析。同一厂商前缀匹配到多家企业，或同一型号匹配到多个扩展程序时，脚本会停下来，再用下面的参数指定。

## 用法

在插件项目目录执行。打包取该目录名，上传用 `--model`。安装包是该目录的 `build/publish.mpkg`。

```bash
node /Users/linsen/MIOT/script/upload/index.js
```

只解析企业组、产品和扩展程序，不上传：

```bash
node /Users/linsen/MIOT/script/upload/index.js --prepare-only
```

指定更新说明和安装包：

```bash
node /Users/linsen/MIOT/script/upload/index.js --changelog "修复首页文案" --file build/publish.mpkg
```

可选参数：

| 参数             | 作用                                  |
| ---------------- | ------------------------------------- |
| `--changelog`    | 本次版本更新说明                      |
| `--file`         | 安装包路径，相对项目根目录            |
| `--model`        | 上传时使用的型号。不传则读 README.md  |
| `--group-id`     | 指定企业组                            |
| `--product-id`   | 指定产品 ID                           |
| `--plugin-id`    | 指定扩展程序 ID                       |
| `--prepare-only` | 只查询，不打包、不上传、不提交        |
| `--project`      | 插件项目目录。不传则使用当前目录      |
| `--skip-test`    | 提交版本后不开启测试                  |
| `--test-delay`   | 提交后等待多少分钟再开启测试，默认 10 |
| `--set-cookie`   | 把整段 Cookie 写入登录态文件后退出。不打包、不上传 |

更新登录态，不上传：

```bash
node /Users/linsen/MIOT/script/upload/index.js --set-cookie "serviceToken=...; userId=...; xiaomiiot_ph=..."
```

整段 Cookie 需要放在一对引号里。脚本检查 `serviceToken`、`userId`、`xiaomiiot_ph` 都在之后，覆盖 `/Users/linsen/MIOT/script/.iot-auth.local.json` 的 `cookie` 字段，然后结束。

## 每条命令的执行流程

打包用当前目录名，上传用 `--model`。当前目录是 `/Users/linsen/MIOT/miot-plugin-sdk/projects/bull.bhf_light.yub01` 且传入 `--model bull.bhf_light.yub04` 时，先打包 `bull.bhf_light.yub01`，再按 `bull.bhf_light.yub04` 查产品、扩展程序并提交。

### `node /Users/linsen/MIOT/script/upload/index.js`

完整上传。先打包，再查询、传包、提交版本。

1. 用当前目录名打包。目录 `/Users/linsen/MIOT/miot-plugin-sdk/projects/bull.bhf_light.yub01` 会在 `/Users/linsen/MIOT/miot-plugin-sdk` 执行 `npm run publish bull.bhf_light.yub01`。打包过程原样打印。成功后打印 `build/publish.mpkg` 的修改时间和大小，再继续。
2. 读取 `/Users/linsen/MIOT/script/.iot-auth.local.json` 的整段 Cookie，解析出 `userId`、`xiaomiiot_ph`。缺少 `serviceToken`、`userId` 或 `xiaomiiot_ph` 时在这里失败。
3. 请求企业组列表 `userGroupList`。用型号第一段 `carrie` 匹配 `shortName`，必须恰好一家。
4. 调用 `setCurrEnterprise`，把当前企业切到开利（`groupId=19832`）。这一步会改服务器上的当前企业。脚本再在本次请求的 Cookie 里写入 `Key_Org_Id=19832`、`Key_Obj_Key=carrie.airc.xiaoz1`。
5. 用完整型号搜索产品，只保留 `shortName` 完全等于 `carrie.airc.xiaoz1` 的一条，得到 `productId=84881`。
6. 拉取该企业的扩展程序，查关联关系。只保留 `model` 等于 `carrie.airc.xiaoz1` 的一条，当前是 `pluginId=1046933`。
7. 上传刚打出来的安装包。接口返回 `sources` 路径。
8. 用该 `sources`、`pluginId`、型号和更新说明提交自定义插件版本。成功时打印 `status: 200`。
9. 等待 10 分钟，再按 `pluginId` 拉取版本列表。用本次更新说明和提交时间找到新版本。状态是「开发中」时调用 `/plugin/package/status/update` 开启测试，`type=2` 表示全部成员。若仍在打包，每 30 秒再查一次，最多再等 10 分钟。

### `node /Users/linsen/MIOT/script/upload/index.js --prepare-only`

只核对登录态、企业组、产品和扩展程序。不打包。走到企业组、产品和扩展程序这三项并打印后结束。

不检查安装包，不调用上传接口，也不提交版本。切换企业仍会执行。正常结束时退出码为 0，输出类似：

```text
项目型号 carrie.airc.xiaoz1
已切换企业组 开利暖通空调经营（上海）有限公司（groupId=19832，shortName=carrie）
产品 东芝XIAOZHI中央空调（productId=84881）
扩展程序 东芝XIAOZHI中央空调_carrie.airc.xiaoz1_c6vGVN_x2（pluginId=1046933）
```

### `node /Users/linsen/MIOT/script/upload/index.js --changelog "修复首页文案" --file build/publish.mpkg`

流程与不带参数的完整上传相同。这两个参数不增加接口，只替换提交时用的值：

- `--changelog` 替换请求体里的 `changeLog`。不传则用脚本里的默认说明。
- 完整上传会先打包，实际上传的是刚生成的 `build/publish.mpkg`。`--file` 不会改掉这个文件。

### `node /Users/linsen/MIOT/script/upload/index.js --model carrie.airc.xiaoz1`

`--model` 只用于上传。在 `bull.bhf_light.yub01` 目录里执行 `--model bull.bhf_light.yub04` 时，打包仍是 `bull.bhf_light.yub01`，企业组、产品和扩展程序按 `bull.bhf_light.yub04` 查找。

### `node /Users/linsen/MIOT/script/upload/index.js --group-id 19832`

企业组不再按 `shortName` 猜测，改为在列表里找这个 `groupId`。找到后仍然调用 `setCurrEnterprise`。找不到，或需要区分多家企业时，用这个参数。产品和扩展程序的查询步骤不变。

### `node /Users/linsen/MIOT/script/upload/index.js --product-id 84881`

跳过产品搜索接口，直接把这个 ID 当作 `productId`。企业组切换仍会执行。扩展程序只按型号核对，不拿这个 ID 做匹配。

### `node /Users/linsen/MIOT/script/upload/index.js --plugin-id 1046933`

跳过扩展程序列表和关联关系查询，上传、提交都用这个 `pluginId`。企业组和产品查询仍会执行。ID 和当前产品不一致时，失败发生在平台的上传或提交接口，而不是本地匹配。

### 如何执行

```
linsen@LinsenMacBook-Pro bull.bhf_light.yub01 % node /Users/linsen/MIOT/script/upload/index.js --model bull.bhf_light.yub04  --changelog "问题修改"
项目目录 /Users/linsen/MIOT/miot-plugin-sdk/projects/bull.bhf_light.yub01
项目型号 bull.bhf_light.yub04
已切换企业组 公牛集团股份有限公司（groupId=3758，shortName=bull）
产品 公牛浴霸Y36A（productId=41263）
扩展程序 公牛浴霸Y36A_bull.bhf_light.yub04_l4WoYzIa7（pluginId=1046911）
安装包 /Users/linsen/MIOT/miot-plugin-sdk/projects/bull.bhf_light.yub01/build/publish.mpkg（11.0 MB），更新说明：问题修改
开始上传安装包…
上传完成，sources=2026-11-25/1046911-48347f5dc771447ec38596a38e9a87c3-publish.mpkg
开始提交插件版本…
提交完成：
{
  "status": 200,
  "message": "成功",
  "result": null,
  "timestamp": "2026-11-25 16:50:31.386",
  "requestId": "34d3a926974edefa4ea077e95f347385"
}
版本已提交，10 分钟后开启测试
距离开启测试还有 10 分钟
距离开启测试还有 9 分钟
距离开启测试还有 8 分钟
距离开启测试还有 7 分钟
距离开启测试还有 6 分钟
距离开启测试还有 5 分钟
距离开启测试还有 4 分钟
距离开启测试还有 3 分钟
距离开启测试还有 2 分钟
距离开启测试还有 1 分钟
版本 9 当前是开发中
已开启测试，版本 9，测试范围为全部成员
linsen@LinsenMacBook-Pro bull.bhf_light.yub01 %
```

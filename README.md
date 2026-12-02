# @zebr/miot-cli

把插件安装包打包并上传到小米 IoT 开发者平台。安装后的命令是 `miot`。

## 使用步骤

### 1. 安装

需要 Node.js 16 或更高版本。

```bash
npm install -g @zebr/miot-cli
```

### 2. 检查安装是否成功

```bash
miot -v
```

能打出 `@zebr/miot-cli` 和版本号，说明命令已安装成功。

### 3. 到网页复制 Cookie

用浏览器登录 [小米 IoT 开发者平台](https://iot.mi.com)。在已登录的后台页面按 F12 打开开发者工具，切到 Network。点开任意一条发往 `iot.mi.com` 的请求，在 Request Headers 里找到 `Cookie`，右键选择 Copy value，复制整段内容。

![在 Network 里复制请求的 Cookie](upload/imgs/image.png)

整段里需要能看到 `serviceToken`、`userId` 和 `xiaomiiot_ph`。

### 4. 执行设置 Cookie

把上一步复制的整段 Cookie 放进一对引号里。这条命令只写入登录态，不打包、不上传。

```bash
miot --set-cookie "这里粘贴整段 Cookie"
```

成功后会打印 `已更新 Cookie` 和 `userId`。登录态写在 `~/.miot-cli/.iot-auth.local.json`。升级命令不会清掉这份文件。

### 5. 完整上传

进入插件项目目录再执行 `miot-plugin-sdk/project/xxx.xxx.xxx` 。打包用当前目录名，上传用 `--model`。不传 `--model` 时，读取该项目 `README.md` 里的 `model:`。

```bash
miot
miot --model xxx.xxx.xxx --changelog "问题修改"
```

命令会先打包，再上传并提交版本，然后默认等待 10 分钟再开启测试。

## 常用命令

在插件项目目录执行。打包用当前目录名，上传用 `--model`。不传 `--model` 时，读取该项目 `README.md` 里的 `model:`。

登录态写在用户目录 `~/.miot-cli/.iot-auth.local.json`。这个文件不会打进 npm 包，也不会写进 `node_modules`，升级命令不会把它清掉。第一次使用前先执行 `miot --set-cookie`。

### 完整上传

打包、上传、提交版本，然后默认等待 10 分钟再开启测试。

```bash
miot
miot --model xxx.xxx.xxx --changelog "问题修改"
```

`--model` 是上传到平台时使用的型号。`--changelog` 是本次版本更新说明，不传则用脚本里的默认说明。

### 只查询

切换企业组，并查找产品和扩展程序。不打包、不上传、不开启测试。

```bash
miot --prepare-only
miot --prepare-only --model xxx.xxx.xxx
```

### 上传后不开启测试

流程与完整上传相同，提交版本后结束。

```bash
miot --skip-test --model xxx.xxx.xxx
```

### 修改开启测试前的等待时间

提交成功后先等待指定分钟数，再查版本状态。默认 10 分钟。仍在打包时，每 30 秒再查一次，最多再等 10 分钟。

```bash
miot --test-delay 10 --model xxx.xxx.xxx
```

### 只为指定型号开启测试

不打包、不上传。按 `--model` 查找最新版本，状态已是「开发中」就立刻开启测试。必须带 `--model`。

```bash
miot --start-test --model xxx.xxx.xxx
```

### 更新登录态

把整段 Cookie 写入 `~/.miot-cli/.iot-auth.local.json` 后退出。不打包、不上传。整段内容需要放在一对引号里。目录不存在时会自动创建。

```bash
miot --set-cookie "serviceToken=...; userId=...; xiaomiiot_ph=..."
```

### 参数

| 参数 | 作用 |
| --- | --- |
| `--model` | 上传或开启测试使用的型号。完整上传不传时读项目 `README.md` |
| `--changelog` | 本次版本更新说明 |
| `--project` | 插件项目目录。不传则使用当前目录 |
| `--file` | 安装包路径。完整上传会先打包，实际上传刚生成的 `build/publish.mpkg` |
| `--group-id` | 指定企业组 |
| `--product-id` | 指定产品 ID |
| `--plugin-id` | 指定扩展程序 ID |
| `--prepare-only` | 只查询，不打包、不上传、不开启测试 |
| `--skip-test` | 提交版本后不开启测试 |
| `--test-delay` | 提交后等待多少分钟再开启测试，默认 10 |
| `--start-test` | 按 `--model` 为最新版本开启测试。不打包、不上传 |
| `--set-cookie` | 写入整段 Cookie 后退出 |

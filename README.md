# miot-cli

把插件安装包打包并上传到小米 IoT 开发者平台。安装后的命令是 `miot`。

## 安装

```bash
npm install -g miot-cli
```

需要 Node.js 18 或更高版本。

## 常用命令

在插件项目目录执行。打包使用当前目录名，上传使用 `--model`。

```bash
miot --model bull.bhf_light.yub04 --changelog "问题修改"
miot --start-test --model bull.bhf_light.yub04
miot --set-cookie "serviceToken=...; userId=...; xiaomiiot_ph=..."
```

登录态写在本包目录的 `.iot-auth.local.json`，默认是空 cookie。

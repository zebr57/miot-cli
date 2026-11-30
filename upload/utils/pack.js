/**
 * 上传前先在 miot-plugin-sdk 里打开发布包。
 * 项目名取当前窗口目录的最后一段，例如
 * /Users/linsen/MIOT/miot-plugin-sdk/projects/axy666.curtain.axydv1
 * 对应命令：npm run publish axy666.curtain.axydv1
 */
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { findSdkRoot } = require("../const");

/**
 * 当前目录必须是 projects 下的某个插件项目。
 * @param {string} projectDir
 * @returns {{ packageName: string, mpkgPath: string }}
 */
function resolvePackage(projectDir) {
  const sdkRoot = findSdkRoot(projectDir);
  const projectsRoot = path.join(sdkRoot, "projects");
  const packageName = path.basename(projectDir);
  const expectedDir = path.join(projectsRoot, packageName);
  if (path.resolve(projectDir) !== path.resolve(expectedDir)) {
    throw new Error(`请在插件项目目录执行。当前目录是 ${projectDir}，需要是 ${expectedDir}`);
  }
  if (!fs.existsSync(path.join(expectedDir, "project.json"))) {
    throw new Error(`找不到项目 ${expectedDir}，无法执行 npm run publish ${packageName}`);
  }
  return {
    sdkRoot,
    packageName,
    mpkgPath: path.join(expectedDir, "build", "publish.mpkg")
  };
}

/**
 * @param {Date} date
 */
function formatTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * 在 SDK 根目录执行打包，并把 npm 的输出原样打出来。
 * @param {string} packageName
 * @param {string} sdkRoot
 * @returns {Promise<void>}
 */
function runPublish(packageName, sdkRoot) {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", "publish", "--", packageName], {
      cwd: sdkRoot,
      stdio: "inherit",
      env: process.env
    });
    child.on("error", (error) => {
      reject(new Error(`无法执行 npm run publish ${packageName}：${error.message}`));
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`打包失败，npm run publish ${packageName} 退出码 ${code}`));
    });
  });
}

/**
 * 先打包，确认 publish.mpkg 的修改时间是这次生成的，再交给后续上传。
 * @param {{ project: string, model: string, file: string }} options
 */
async function packProject(options) {
  const { sdkRoot, packageName, mpkgPath } = resolvePackage(options.project);
  // 只决定打哪个包，不改上传用的 --model。

  const startedAt = Date.now();
  console.log(`当前目录 ${options.project}`);
  console.log(`SDK 根目录 ${sdkRoot}`);
  console.log(`执行 npm run publish ${packageName}`);
  await runPublish(packageName, sdkRoot);

  if (!fs.existsSync(mpkgPath)) {
    throw new Error(`打包命令已结束，但没有生成 ${mpkgPath}`);
  }
  const stat = fs.statSync(mpkgPath);
  // 命令成功却没写出新文件时，不能拿旧包继续上传。
  if (stat.mtimeMs + 2000 < startedAt) {
    throw new Error(`安装包时间没有更新：${mpkgPath}，文件时间 ${formatTime(stat.mtime)}`);
  }
  const sizeMb = (stat.size / 1024 / 1024).toFixed(1);
  console.log(`打包完成：${mpkgPath}`);
  console.log(`最新包文件时间：${formatTime(stat.mtime)}（${sizeMb} MB）`);
  options.file = mpkgPath;
}

module.exports = {
  packProject
};

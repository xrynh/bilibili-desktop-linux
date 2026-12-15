## 改动说明 / Summary

<!-- 请简明说明本次 PR 解决的问题或新增的特性 -->

## 关联 Issue / Related Issues

<!-- 例如：Closes #12 -->

## 改动类型 / Type of Change

- [ ] Bug 修复 / Bug fix
- [ ] 新功能或体验优化 / Feature or enhancement
- [ ] 文档、官网或开源规范完善 / Documentation or repo hygiene
- [ ] 构建脚本或 CI 流程优化 / Build scripts or CI

## 自检清单 / Checklist

- [ ] 已运行 `npm run check` 且全部 7 个 JS 文件无语法错误
- [ ] 如有 Shell 脚本改动，已运行 `bash -n` 校验
- [ ] 未破坏 Electron 渲染沙盒（`sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`）
- [ ] 未在启动脚本或 `AppRun` 中默认关闭沙盒（`--no-sandbox`）
- [ ] 未包含个人路径、Cookie、登录态、二维码、缓存或 `node_modules/`
- [ ] 如有界面调整，已在无登录/匿名环境下验证并附脱敏截图

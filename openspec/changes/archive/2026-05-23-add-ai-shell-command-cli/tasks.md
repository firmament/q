## 1. 项目脚手架

- [x] 1.1 创建 Node.js + TypeScript CLI 项目结构和构建脚本
- [x] 1.2 配置测试框架、TypeScript 编译和 npm bin 入口
- [x] 1.3 编写 README，说明安装、模型配置、Shell 集成和基础用法

## 2. 模型配置与 API 调用

- [x] 2.1 实现用户配置路径、配置文件读写和 macOS/Linux `0600` 权限设置
- [x] 2.2 实现 `q --model` 交互式新增、查看、切换、删除模型配置
- [x] 2.3 实现 OpenAI-compatible Chat Completions 请求、超时处理和配置完整性校验
- [x] 2.4 实现 AI JSON 候选解析、格式校验和错误提示

## 3. 上下文采集

- [x] 3.1 实现 zsh、bash、fish、PowerShell 最近历史命令读取
- [x] 3.2 实现敏感历史命令过滤
- [x] 3.3 实现当前目录一级文件列表和项目类型识别
- [x] 3.4 实现 Git 仓库分支和简要状态采集

## 4. 命令生成、选择与安全

- [x] 4.1 实现 `q "提示词"` 主流程
- [x] 4.2 实现候选列表上下方向键选择、回车确认和 Esc 取消
- [x] 4.3 实现本地命令风险等级识别和风险原因展示
- [x] 4.4 实现高风险命令二次确认
- [x] 4.5 实现选择结果历史记录和 `q history`
- [x] 4.6 实现 `q explain "命令"`

## 5. Shell 集成

- [x] 5.1 实现 `q init zsh`
- [x] 5.2 实现 `q init bash`
- [x] 5.3 实现 `q init fish`
- [x] 5.4 实现 `q init powershell`
- [x] 5.5 实现未安装 Shell 集成时的 stdout 降级输出

## 6. 验证

- [x] 6.1 添加模型配置、AI 解析、风险识别、历史过滤、项目识别和 init 脚本单元测试
- [x] 6.2 添加 mock AI 集成测试覆盖 `q "提示词"`、`q explain`、`q history`
- [x] 6.3 运行 TypeScript 编译、测试和 OpenSpec 校验

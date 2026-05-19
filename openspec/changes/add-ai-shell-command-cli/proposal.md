## Why

当前用户在终端中需要频繁记忆和组合不同平台、不同项目类型的 Shell 命令，查文档和试错成本较高。新增 `q` CLI 可以利用 AI 基于当前目录、历史命令和项目上下文生成候选命令，并通过安全回填的方式提升日常终端操作效率。

## What Changes

- 新增跨平台 `q` 命令行工具，支持 `q "提示词"` 根据自然语言生成 Shell 命令候选。
- 新增终端候选列表交互，用户可用上下方向键选择命令，确认后默认回填到当前输入行，不自动执行。
- 新增 zsh、bash、fish、PowerShell 的 `q init <shell>` 集成脚本输出能力。
- 新增手动模型配置能力，支持 OpenAI-compatible Chat Completions API 的 API Key、Base URL、模型名、超时时间、候选数量配置。
- 新增历史命令、当前目录、项目类型的轻量上下文采集，并过滤敏感历史内容。
- 新增本地命令风险审查，高风险命令需要二次确认后才可回填。
- 新增 `q explain "命令"` 命令解释能力和 `q history` 历史候选复用能力。
- 本期不实现 Claude Code / Codex 配置自动发现，该能力保留为二期。

## Capabilities

### New Capabilities

- `ai-command-generation`: 覆盖自然语言生成候选 Shell 命令、候选选择、命令解释、历史候选复用和安全审查。
- `model-configuration`: 覆盖模型配置的创建、查看、切换、删除和 OpenAI-compatible API 调用参数管理。
- `shell-integration-context`: 覆盖 Shell 集成脚本输出、回填行为、历史命令读取、当前目录和项目上下文采集。

### Modified Capabilities

无。

## Impact

- 新增 Node.js 18+ 与 TypeScript CLI 项目结构。
- 新增 `package.json`、TypeScript 配置、源码、测试和 README。
- 新增用户本地配置文件读写，配置路径为 macOS/Linux 的 `~/.config/q/config.json` 和 Windows 的 `%APPDATA%/q/config.json`。
- 新增对用户 Shell 历史文件的只读访问。
- 新增 OpenAI-compatible Chat Completions API 的 HTTP 调用。

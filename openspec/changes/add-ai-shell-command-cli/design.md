## Context

当前仓库只有 OpenSpec 配置，没有已有 CLI 代码。该变更需要从零实现一个跨平台终端工具，面向 macOS、Linux 和 Windows 用户，在终端中根据中文或英文自然语言生成 Shell 命令候选。

核心约束是响应速度不能太慢、默认不能自动执行 AI 生成的命令、不能上传完整源码或大范围扫描项目、模型配置第一期只做手动 OpenAI-compatible API 配置。

## Goals / Non-Goals

**Goals:**

- 提供 `q "提示词"` 生成命令候选、方向键选择和命令输出能力。
- 提供 `q init <shell>` 输出 zsh、bash、fish、PowerShell 的集成脚本，使选择结果能回填到当前输入行。
- 提供 `q --model` 的交互式模型配置管理。
- 提供 `q explain "命令"` 和 `q history` 辅助能力。
- 采集轻量上下文：当前目录、平台、Shell、最近历史命令、项目类型。
- 本地复核命令风险，高风险命令回填前二次确认。

**Non-Goals:**

- 第一期不自动执行命令。
- 第一期不读取 Claude Code 或 Codex 配置。
- 第一期不调用本地 Claude Code 或 Codex CLI 作为模型后端。
- 第一期不做全项目索引、不读取大文件、不上传完整源码。
- 第一期不实现复杂终端全屏 TUI。

## Decisions

1. 使用 Node.js 18+ 与 TypeScript 实现 CLI。
   - 理由：跨平台能力成熟，开发速度快，适合第一期快速完成命令行体验。
   - 备选：Rust 启动更快、单文件发布更优，但第一期开发成本更高；若后续 Node 启动速度不满足，再规划 Rust 版本。

2. 使用轻量交互而不是大型 TUI 框架。
   - 理由：候选列表只需要上下键、回车和 Esc，Node 原生 `readline` raw mode 足够，能减少依赖和启动时间。
   - 备选：Ink/Blessed 等 TUI 框架交互更丰富，但会增加启动成本和跨平台调试复杂度。

3. 模型接口采用 OpenAI-compatible Chat Completions。
   - 理由：可兼容 OpenAI、DeepSeek、通义千问、OpenRouter 等常见服务，配置项统一。
   - 备选：每个厂商做专用适配会更精细，但第一期维护成本更高。

4. Shell 回填通过 `q init <shell>` 输出集成脚本完成。
   - 理由：普通子进程不能直接修改父 Shell 输入行，必须借助各 Shell 自身能力。
   - 备选：只复制到剪贴板或只打印 stdout 更简单，但日常体验不如回填。

5. 本地安全审查独立于模型输出。
   - 理由：模型返回的风险等级不能被完全信任，本地必须根据命令文本重新判断。
   - 备选：只依赖 prompt 约束更简单，但无法保证高风险命令被拦截。

6. 上下文采集采用硬上限和失败降级。
   - 理由：命令助手必须快速返回；历史、目录、项目识别失败不应阻塞主流程。
   - 备选：深度读取项目可提升准确性，但会带来速度和隐私风险。

## Risks / Trade-offs

- [Risk] Node.js 启动速度在部分机器上不够快 → Mitigation：控制依赖数量，使用原生能力，后续根据实测再规划 Rust 版本。
- [Risk] 各 Shell 的回填能力存在差异 → Mitigation：分别生成 shell-specific 集成脚本，并提供未集成时 stdout 输出降级。
- [Risk] AI 返回非 JSON 或候选格式异常 → Mitigation：实现 JSON 提取与校验，失败时给出可理解错误并允许重试。
- [Risk] 历史命令可能包含敏感信息 → Mitigation：只读取最近 50 条，并在进入 prompt 前按敏感关键词过滤。
- [Risk] 高风险命令仍可能误判 → Mitigation：本地风险规则保守处理，高风险默认二次确认，不自动执行。

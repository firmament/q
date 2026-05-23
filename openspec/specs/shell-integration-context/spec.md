# shell-integration-context Specification

## Purpose
TBD - created by archiving change add-ai-shell-command-cli. Update Purpose after archive.
## Requirements
### Requirement: 生成 Shell 集成脚本
系统 SHALL 提供 `q init <shell>` 输出指定 Shell 的集成脚本，支持 zsh、bash、fish 和 PowerShell。

#### Scenario: 生成 zsh 集成脚本
- **WHEN** 用户执行 `q init zsh`
- **THEN** 系统输出可加入 `~/.zshrc` 的 zsh 函数脚本

#### Scenario: 不支持的 Shell
- **WHEN** 用户执行 `q init cmd`
- **THEN** 系统提示支持的 Shell 列表且不输出无效集成脚本

### Requirement: 回填选择结果到当前输入行
系统 SHALL 通过 Shell 集成脚本将用户确认选择的命令回填到当前终端输入行。

#### Scenario: 已安装 Shell 集成
- **WHEN** 用户通过 Shell 集成函数执行 `q "查看 git 状态"` 并选择 `git status`
- **THEN** 当前终端输入行被填入 `git status` 且不会自动执行

#### Scenario: 未安装 Shell 集成
- **WHEN** 用户直接执行 CLI 并选择某条命令
- **THEN** 系统将命令打印到 stdout 作为降级输出

### Requirement: 读取最近历史命令
系统 SHALL 根据当前平台和 Shell 读取最近最多 50 条历史命令，并在发送给模型前过滤敏感内容。

#### Scenario: 读取 zsh 历史
- **WHEN** 当前 Shell 是 zsh 且 `~/.zsh_history` 存在
- **THEN** 系统读取最近最多 50 条 zsh 历史命令

#### Scenario: 过滤敏感历史
- **WHEN** 历史命令包含 `token` 或 `password`
- **THEN** 系统不会将该历史命令发送给模型

### Requirement: 采集轻量项目上下文
系统 SHALL 采集当前目录、一级文件列表和关键项目类型信息作为模型上下文。

#### Scenario: 识别 Node 项目
- **WHEN** 当前目录存在 `package.json`
- **THEN** 系统识别为 Node 项目并读取 scripts 名称

#### Scenario: 识别 Git 仓库
- **WHEN** 当前目录或父目录存在 `.git`
- **THEN** 系统识别 Git 仓库并采集分支名和简要状态

### Requirement: 限制上下文采集范围
系统 MUST NOT 递归扫描整个项目、读取大文件或上传完整源码。

#### Scenario: 当前目录包含大量子目录
- **WHEN** 系统采集上下文
- **THEN** 系统只读取当前目录一级文件列表和已知关键配置摘要


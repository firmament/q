## MODIFIED Requirements

### Requirement: 交互式配置模型
系统 SHALL 提供 `q --model` 进入类似 Codex / Claude Code 风格的终端模型配置界面，支持新增、查看、编辑、切换默认、删除和测试模型配置。

#### Scenario: 进入配置首页
- **WHEN** 用户执行 `q --model`
- **THEN** 系统展示配置首页，包含当前默认模型、已有模型列表、每个模型的完整性状态和快捷键帮助

#### Scenario: 新增模型配置
- **WHEN** 用户在配置首页按新增快捷键
- **THEN** 系统进入模型配置表单，依次编辑配置名称、API Key、Base URL、模型名、超时时间和默认候选数量

#### Scenario: 编辑模型配置
- **WHEN** 用户选中已有模型并按编辑快捷键
- **THEN** 系统进入带有当前值的模型配置表单，并允许修改后保存

#### Scenario: 切换默认模型
- **WHEN** 用户选中某个已有模型并按设为默认快捷键
- **THEN** 系统保存该模型为后续 AI 请求的默认模型，并在首页更新默认标记

#### Scenario: 删除模型配置
- **WHEN** 用户选中已有模型并按删除快捷键
- **THEN** 系统展示确认提示，用户确认后删除该模型配置

### Requirement: 校验模型配置完整性
系统 MUST 在模型配置界面中实时或提交时校验配置是否包含配置名称、Base URL、模型名和可用 API Key，并以页面状态或错误提示反馈给用户。

#### Scenario: 配置不完整
- **WHEN** 模型配置缺少 API Key 且环境变量也未提供 API Key
- **THEN** 系统在配置首页将该模型标记为不完整，并在保存或测试时提示缺失 API Key

#### Scenario: 配置完整
- **WHEN** 模型配置包含 Base URL、模型名和可用 API Key
- **THEN** 系统在配置首页将该模型标记为可用或待测试状态

## ADDED Requirements

### Requirement: 测试模型连接
系统 SHALL 在模型配置界面提供连接测试能力，使用选中模型发送最小 OpenAI-compatible Chat Completions 请求，并展示成功或失败结果。

#### Scenario: 连接测试成功
- **WHEN** 用户选中完整模型配置并触发测试连接且模型服务返回有效响应
- **THEN** 系统展示测试成功状态

#### Scenario: 连接测试失败
- **WHEN** 用户触发测试连接且服务返回错误或请求超时
- **THEN** 系统展示失败原因，并保持原配置不丢失

### Requirement: 保持配置文件兼容
系统 MUST 保持现有 `config.json` 字段结构兼容，不要求用户迁移已有模型配置。

#### Scenario: 读取旧配置
- **WHEN** 用户已有第一期生成的模型配置文件
- **THEN** 新模型配置界面可以正常读取、展示、编辑和保存该配置

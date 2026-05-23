# cli-help-and-trace Specification

## Purpose
TBD - created by archiving change add-cli-help-and-trace. Update Purpose after archive.
## Requirements
### Requirement: 无参数执行时输出帮助
系统 SHALL 在用户不传任何业务参数执行 `q` 时打印帮助文本，并以成功状态退出。

#### Scenario: 直接执行 q
- **WHEN** 用户在终端执行 `q`
- **THEN** 系统打印包含用法和可用命令的帮助文本
- **THEN** 进程以退出码 `0` 结束

### Requirement: CLI 支持按次开启请求追踪
系统 SHALL 提供 `q --trace` 调试模式，在本次命令执行期间打印模型请求与响应报文，且不改变业务结果。

#### Scenario: 追踪命令生成请求
- **WHEN** 用户执行 `q --trace "列出当前目录"`
- **THEN** 系统在发送模型请求前打印请求地址、模型名和脱敏后的请求体摘要
- **THEN** 系统在收到模型响应后打印原始响应报文或可还原的文本内容
- **THEN** 系统继续按正常流程解析候选命令并输出结果

#### Scenario: 追踪命令解释请求
- **WHEN** 用户执行 `q --trace explain "ls -la"`
- **THEN** 系统打印该次解释请求的请求报文与响应报文
- **THEN** 系统继续输出最终解释结果

### Requirement: 追踪输出必须默认关闭且脱敏
系统 SHALL 在未显式传入 `--trace` 时不打印请求追踪信息，并对追踪输出中的敏感字段进行脱敏。

#### Scenario: 普通模式无额外追踪输出
- **WHEN** 用户执行未带 `--trace` 的 `q "查看当前目录"`
- **THEN** 系统不打印调试报文

#### Scenario: 追踪输出隐藏敏感信息
- **WHEN** 用户执行带 `--trace` 的模型请求且当前模型配置包含 API Key
- **THEN** 系统不打印明文 Authorization 或完整 API Key
- **THEN** 系统仅输出脱敏后的敏感字段内容


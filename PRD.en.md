# q Product Requirements Document (PRD)

## 1. Document Info

- Product name: `q`
- Product positioning: AI Shell command assistant
- Current version: `v0.1.0`
- Document type: consolidated from the current repository implementation and OpenSpec changes
- Last updated: `2026-05-20`

## 2. Background

Terminal users often know what they want to do during development, operations, and troubleshooting, but cannot always write the exact, safe, executable Shell command quickly. General AI tools can generate commands, but they often have these problems:

- Suggestions are disconnected from the current terminal context and do not fit the current directory or project type well.
- Risky commands are not reviewed locally, so destructive suggestions may slip through.
- Results stay in a chat-like format and are not convenient to reuse directly in the terminal.
- Model switching, API configuration, and history reuse are fragmented and increase onboarding cost.

`q` aims to be a lightweight, cross-platform, safety-first CLI assistant that helps users turn natural language into selectable, explainable, and reusable Shell command candidates.

## 3. Product Goals

### 3.1 Core Goals

- Let users generate multiple Shell command candidates from a single natural-language prompt.
- Help users safely choose and insert commands without automatically executing them.
- Improve command relevance through lightweight local context collection.
- Lower the cost of connecting different OpenAI-compatible models through interactive model configuration.

### 3.2 Non-Goals

- Do not automatically execute AI-generated commands.
- Do not recursively scan the entire project or upload full source code.
- Do not automatically discover Claude Code / Codex configuration.
- Do not provide a full-screen IDE-like terminal experience.

## 4. Target Users

### 4.1 Core Users

- Developers who work in the terminal every day
- QA, operations, and SRE users who frequently write Shell commands
- Engineers who can describe tasks in natural language but do not want to memorize command flags

### 4.2 User Characteristics

- Main working environments are macOS, Linux, and Windows
- Common project types include Node, Git, Python, Java/Maven, and Docker
- Users care about speed and are cautious about accidentally running risky commands

## 5. User Pain Points

- Hard to remember complex command flag combinations such as `find`, `grep`, `tar`, `git`, and `docker`
- Easy to describe a task, but hard to write the correct command syntax
- AI responses are often too long and not terminal-friendly
- Risky commands are not clearly highlighted, making copy-paste dangerous
- Switching between models is cumbersome and configuration is inconsistent

## 6. Solution Overview

`q` is a local CLI tool. After a user enters a natural-language prompt, the system collects lightweight context, calls a configured OpenAI-compatible model to generate command candidates, and displays them in a unified terminal list UI for selection. The selected command is printed to stdout by default or inserted into the current command line through shell integration. For high-risk commands, the system performs local rule-based review and requires an extra confirmation.

The product also provides:

- `q`: print help when run without arguments
- `q --model`: interactive model configuration and connection testing
- `q --trace "prompt"`: trace request and response payloads for debugging
- `q explain "command"`: explain a command
- `q history`: reuse previously confirmed commands
- `q init <shell>`: print a shell integration script

## 7. Core Scenarios

### Scenario 1: Generate commands from natural language

User input:

```bash
q "Find the 10 largest files in the current directory"
```

The system returns multiple command candidates. The user chooses one with the arrow keys and either inserts it or prints it.

### Scenario 2: High-risk command warning

If the model suggests commands such as `rm -rf`, `git push --force`, or `truncate table`, the system detects the risk locally and asks for extra confirmation.

### Scenario 3: Model configuration management

When a user starts using the tool for the first time, they run `q --model` to add model configs, set the default model, and test whether the connection works.

### Scenario 4: Trace-based debugging

When the model times out, returns non-standard JSON, or candidate parsing fails, the user can run:

```bash
q --trace "List the current disk directory"
```

The system prints the request URL, masked request payload summary, and response payload to stderr to help locate the problem.
If a trace-mode command candidate request succeeds and the user confirms a candidate, the system keeps the current output visible so the successful trace can still be reviewed.

### Scenario 5: Command explanation

When a user sees an unfamiliar command, they can run:

```bash
q explain "find . -type f -size +100M"
```

The system returns a concise explanation to help the user understand the command.

### Scenario 6: History reuse

Users run `q history` to choose from recently confirmed commands and output them again.

## 8. Functional Requirements

### 8.1 Command Generation

- Support Chinese or English natural-language input through `q "prompt"`.
- Support trace-mode payload output through `q --trace "prompt"`.
- Generate multiple command candidates using the current default model.
- Default candidate count for new model configurations is `3`.
- Each candidate includes:
  - Command text
  - Chinese description
  - Risk level
  - Risk reason
- The system must provide a clear error when the model response format is invalid.

### 8.1.1 Help Output

- Support running `q` without arguments to print help text.
- Help output must exit successfully with status code `0`.
- Help text must include the main commands and `--trace` examples.

### 8.2 Context Collection

Before generating commands, the system collects lightweight context:

- Current working directory
- Current platform
- Current shell type
- Up to the latest 50 shell history entries
- Top-level files in the current directory
- Project type summary
- Current Git branch and brief Git status

Context collection requirements:

- Do not recursively scan the full project
- Do not read large file contents
- Filter out history entries containing sensitive content such as `password`, `token`, `secret`, `api_key`, or `authorization`

### 8.3 Candidate Selection Interaction

- Show a unified list UI in TTY environments
- Support `↑↓` to switch candidates
- Support `Enter` to confirm
- Support `Esc` to cancel
- Support `e` to expand or collapse candidate details
- In non-TTY environments, allow a readable fallback flow or direct output
- In `--trace` mode, keep the current trace output and candidate list visible after successful confirmation

### 8.4 Risk Review

- The system must locally re-check model-generated commands instead of fully trusting model labels.
- At minimum, it must detect the following high-risk or medium-risk cases:
  - Recursive force deletion
  - Disk formatting or partition operations
  - Database deletion or truncation
  - Git force push
  - `sudo`
  - Recursive permission or ownership changes
  - Bulk process termination
  - Overwriting output redirection
- High-risk commands must require an extra confirmation before final output.

### 8.5 Shell Integration

- Support `q init zsh`
- Support `q init bash`
- Support `q init fish`
- Support `q init powershell`
- Integration scripts are printed only and do not automatically modify user configuration files
- When shell integration is available, the selected result should be inserted into the current command line whenever possible
- When integration is unavailable or limited, stdout output is used as fallback

### 8.6 Model Configuration Management

- Support adding model configurations
- Support editing model configurations
- Support deleting model configurations
- Support setting the default model
- Support testing model connections
- Support compatibility with the existing config file structure

Model configuration fields include:

- Config name
- API Key
- Base URL
- Model name
- Timeout
- Default candidate count

Configuration requirements:

- Config files are stored locally on the user machine
- Config file permission must be `0600` on macOS/Linux
- API Key must be masked in the UI
- `Q_API_KEY` environment variable can override the configured API Key
- New model configurations and empty candidate-count input default to `3`

### 8.6.1 Trace and Debugging

- Support enabling trace for the current execution through `--trace`
- Trace output must include at least:
  - Request URL
  - Model name
  - Timeout
  - Masked headers and request payload summary
  - Response status and response payload
- Trace output is off by default and only enabled when `--trace` is explicitly passed
- Trace output must mask Authorization, API Key, Token, Secret, and similar sensitive fields

### 8.7 Command Explanation

- Support `q explain "command"`
- The system uses the current context and the model to produce a readable explanation

### 8.8 History

- Record commands that the user explicitly confirmed
- Support `q history` to show the history list
- Allow users to select and output commands from history again
- Limit history growth to avoid unbounded storage

## 9. Interaction and UX Requirements

### 9.1 Design Principles

- Safety by default: no automatic execution, extra confirmation for high-risk commands
- Lightweight and direct: common paths should finish quickly
- Terminal friendly: work in pure CLI environments without a GUI
- Consistent experience: command candidates, history, and model configuration should feel similar

### 9.2 Key Interaction Flow

1. User enters a natural-language prompt
2. System checks whether the default model configuration is complete
3. System collects lightweight context
4. System requests candidates from the model
5. System performs local risk review
6. System shows the candidate list
7. User confirms a candidate
8. If the command is high risk, the system asks for extra confirmation
9. System outputs or inserts the command
10. System records the command in history

## 10. Non-Functional Requirements

### 10.1 Compatibility

- Node.js `18+`
- Support macOS, Linux, and Windows
- Support zsh, bash, fish, and PowerShell

### 10.2 Security and Privacy

- Do not upload full source code
- Do not recursively index the whole project
- Filter sensitive shell history content
- Never show API Keys in plaintext
- Local config file permissions must be controlled

### 10.3 Stability

- Return clear errors when model requests time out
- Handle non-JSON or malformed responses
- Provide fallback behavior for non-interactive terminals

## 11. Acceptance Criteria

### 11.1 Core Feature Acceptance

- Running `q` without arguments prints help and exits successfully
- After model configuration is complete, users can get command candidates through `q "prompt"`
- Running `q --trace "prompt"` or `q --trace explain "command"` shows masked request and response payloads
- Running `q --trace "prompt"` and confirming a candidate keeps the trace output and candidate list visible
- Candidate lists support navigation, confirmation, cancellation, and detail expansion
- High-risk commands are detected and require extra confirmation
- `q explain` returns command explanations
- `q history` shows history and can output commands again
- `q init <shell>` prints the corresponding shell integration script

### 11.2 Configuration Acceptance

- `q --model` can add, edit, delete, and switch the default model
- Connection test results are shown clearly for both success and failure
- Config files can be read and written correctly, with backward compatibility for older structures

### 11.3 Security Acceptance

- If no default model is configured, the system prompts the user to run `q --model`
- History entries with sensitive keywords are excluded from model prompt context
- Default local config file permissions match expectations

## 12. Current Version Scope Summary

The current version includes:

- Main CLI command and help output
- Command candidate generation
- `--trace` request tracing and debugging
- Unified terminal list interaction
- Local risk review and high-risk confirmation
- Shell integration script output
- Model configuration management and connection testing
- Command explanation
- History reuse
- Context collection and sensitive-information filtering

## 13. Suggested Next Steps

- Reuse API configs from Claude Code / Codex to reduce initial setup cost
- Add `q doctor` to check shell integration, model configuration, and connectivity
- Add `q fix` to read the last failed command and error output and generate repair suggestions
- Continue improving the TUI, such as clearer status and error feedback

## 14. Suggested Success Metrics

- Average time from prompt input to a usable command
- Rate of first-choice candidates being directly usable
- High-risk secondary-confirmation trigger rate
- `q history` reuse rate
- First-time completion rate for `q --model`
- Shell integration enablement rate

## 15. Appendix

### 15.1 Current Main Commands

```bash
q
q "prompt"
q --trace "prompt"
q --print-command "prompt"
q --model
q explain "command"
q --trace explain "command"
q history
q init zsh
q init bash
q init fish
q init powershell
```

### 15.2 Current Artifact Locations

- CLI entry: `src/cli.ts`
- Model configuration: `src/config.ts`, `src/model-menu.ts`
- Context collection: `src/context.ts`
- Risk review: `src/risk.ts`
- Shell integration: `src/init.ts`
- History: `src/history.ts`
- Terminal interaction: `src/ui.ts`
- Requirements and design sources: `openspec/changes/*`

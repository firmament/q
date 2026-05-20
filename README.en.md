# q AI Shell Command Assistant

`q` is a cross-platform CLI tool that generates Shell command candidates from natural language and lets you choose one with the arrow keys. By default, it **only inserts or prints commands and never executes them automatically**.

## Install and Develop

```bash
npm install
npm run build
npm link
```

## Configure Models

Run:

```bash
q --model
```

The interface shows the current default model, existing model configs, config completeness, and keyboard shortcuts in a layout similar to Codex / Claude Code.

Common shortcuts:

- `↑↓`: select model
- `Enter` / `u`: set as default
- `a`: add
- `e`: edit
- `d`: delete
- `t`: test connection
- `Esc` / `q`: quit

When adding or editing a model, fill in:

- Config name: for example `deepseek`
- API Key: optional if you want to provide it through the `Q_API_KEY` environment variable
- Base URL: for example `https://api.openai.com/v1`
- Model name: for example `gpt-4.1-mini`
- Timeout: default `15000`
- Default candidate count: default `3`

Config file locations:

- macOS/Linux: `~/.config/q/config.json`
- Windows: `%APPDATA%/q/config.json`

## Basic Usage

```bash
q "Find the 10 largest files in the current directory"
```

Trace request and response payloads:

```bash
q --trace "Stop the ZeroTier service"
q --trace explain "ls -la"
```

When the candidate list appears:

- Use arrow keys to select
- Press `Enter` to confirm
- Press `e` to expand or collapse the full description and risk details
- Press `Esc` to cancel

If Shell integration is not installed, `q` prints the final selected command to stdout.

`--trace` prints the request URL, request payload summary, and response payload to stderr so you can diagnose timeouts, non-standard JSON responses, and compatibility issues. It is off by default, and sensitive fields are masked.
In `--trace` mode, after you successfully confirm a candidate, the current trace output and candidate list remain on screen so you can still inspect the successful response.

## Shell Integration

`q init <shell>` prints the integration script and does not modify your shell config automatically.

zsh:

```bash
q init zsh >> ~/.zshrc
source ~/.zshrc
```

fish:

```bash
q init fish >> ~/.config/fish/config.fish
```

PowerShell:

```powershell
q init powershell >> $PROFILE
```

bash:

```bash
q init bash >> ~/.bashrc
source ~/.bashrc
```

For bash, command insertion relies on a Readline binding: after loading the script, press `Ctrl-G`, enter your prompt, and the selected candidate will be inserted into the current command line. zsh, fish, and PowerShell can directly use the `q "prompt"` function form.

Note: a normal child process cannot directly change the parent shell input line, so insertion depends on shell-specific capabilities. If integration is not installed or insertion is unavailable, stdout output is used as the fallback.

## Explain Commands

```bash
q explain "find . -type f -size +100M"
```

## History

```bash
q history
```

`q history` shows recently confirmed commands and lets you choose one to output again.

The history list uses the same UI format as the normal candidate list, including arrow-key navigation, `Enter` to confirm, `e` to view details, and `Esc` to cancel.

## Context and Privacy

`q` collects lightweight context to help the model generate better commands:

- Current working directory
- Current platform and shell
- Up to the latest 50 shell history entries
- Top-level file list in the current directory
- Project type summary for Node, Maven, Gradle, Python, Go, Rust, Docker, and Git

`q` does not recursively scan the whole project and does not upload your full source code. History entries containing sensitive fragments such as `password`, `token`, `secret`, `api_key`, or `authorization` are filtered out.

## Safety Boundaries

- Commands are not executed automatically.
- High-risk commands are labeled and require an extra confirmation.
- Risk levels are recalculated locally and do not fully trust the model output.

## Next Phase Ideas

- Reuse API configs from Claude Code / Codex
- Add `q doctor` to check shell integration, model configuration, and connectivity
- Add `q fix` to read the last failed command and error output and propose a fix

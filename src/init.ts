const SHELLS = ["zsh", "bash", "fish", "powershell"] as const;
export type SupportedShell = (typeof SHELLS)[number];

export function supportedShells(): string[] {
  return [...SHELLS];
}

export function initScript(shell: string): string {
  switch (shell.toLowerCase()) {
    case "zsh":
      return `# q AI Shell 命令助手
_q_ai() {
  case "$1" in
    --model|--help|-h|init|explain|history)
      command q "$@"
      return
      ;;
  esac
  local cmd
  cmd="$(command q --print-command "$@")" || return
  print -z "$cmd"
}
alias q='_q_ai'
`;
    case "bash":
      return `# q AI Shell 命令助手
__q_ai_widget() {
  local prompt
  local cmd
  printf "\\nq> " > /dev/tty
  IFS= read -r prompt < /dev/tty
  cmd="$(command q --print-command "$prompt")" || return
  READLINE_LINE="$cmd"
  READLINE_POINT="\${#READLINE_LINE}"
}
bind -x '"\\C-g": __q_ai_widget'
# bash 需要在 Readline 绑定中回填。用法：按 Ctrl-G，输入提示词，选择后回填到当前输入行。
`;
    case "fish":
      return `# q AI Shell 命令助手
function q
  switch $argv[1]
    case --model --help -h init explain history
      command q $argv
      return
  end
  set cmd (command q --print-command $argv)
  if test $status -eq 0
    commandline --replace "$cmd"
  end
end
`;
    case "powershell":
      return `# q AI Shell 命令助手
function q {
  if ($args.Count -gt 0 -and @("--model", "--help", "-h", "init", "explain", "history").Contains($args[0])) {
    command q @args
    return
  }
  $cmd = command q --print-command @args
  if ($LASTEXITCODE -eq 0 -and $cmd) {
    [Microsoft.PowerShell.PSConsoleReadLine]::RevertLine()
    [Microsoft.PowerShell.PSConsoleReadLine]::Insert($cmd)
  }
}
`;
    default:
      throw new Error(`不支持的 Shell：${shell}。支持：${supportedShells().join(", ")}`);
  }
}

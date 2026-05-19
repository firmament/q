import type { ReviewedCandidate, RiskLevel, Candidate } from "./types.js";

interface Rule {
  level: RiskLevel;
  reason: string;
  pattern: RegExp;
}

const RULES: Rule[] = [
  { level: "high", reason: "包含递归强制删除，可能造成不可恢复的数据丢失。", pattern: /\brm\s+[^|;&]*-[^\n]*r[^\n]*f|\brm\s+[^|;&]*-[^\n]*f[^\n]*r/i },
  { level: "high", reason: "包含磁盘格式化或分区操作。", pattern: /\b(mkfs|diskpart|format\s+[a-z]:|fdisk|parted)\b/i },
  { level: "high", reason: "包含数据库删除或清空操作。", pattern: /\b(drop\s+database|drop\s+table|truncate\s+table)\b/i },
  { level: "high", reason: "包含 Git 强制推送，可能覆盖远端历史。", pattern: /\bgit\s+push\b[^\n]*(--force|-f)\b/i },
  { level: "medium", reason: "包含 sudo，需要管理员权限。", pattern: /\bsudo\b/i },
  { level: "medium", reason: "包含递归权限或属主修改。", pattern: /\b(chmod|chown)\b[^\n]*-R\b/i },
  { level: "medium", reason: "包含批量终止进程。", pattern: /\b(killall|pkill|taskkill)\b/i },
  { level: "medium", reason: "包含覆盖写入重定向。", pattern: /(^|[^>])>\s*[^>]/ }
];

export function reviewCommand(command: string): { riskLevel: RiskLevel; riskReason: string } {
  for (const rule of RULES) {
    if (rule.pattern.test(command)) {
      return { riskLevel: rule.level, riskReason: rule.reason };
    }
  }
  return { riskLevel: "low", riskReason: "未发现明显破坏性操作。" };
}

export function reviewCandidate(candidate: Candidate): ReviewedCandidate {
  const local = reviewCommand(candidate.command);
  return {
    ...candidate,
    riskLevel: local.riskLevel,
    riskReason: local.riskReason
  };
}

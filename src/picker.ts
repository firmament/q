import type { ReviewedCandidate } from "./types.js";
import { confirmPrompt, renderListScreen, selectList } from "./ui.js";
import type { HelpItem, ListItem } from "./ui.js";

const COMMAND_HELP: HelpItem[] = [
  { key: "↑↓", label: "选择" },
  { key: "Enter", label: "确认" },
  { key: "e", label: "详情" },
  { key: "Esc", label: "取消" }
];

function riskText(candidate: ReviewedCandidate): string {
  if (candidate.riskLevel === "high") return "高风险";
  if (candidate.riskLevel === "medium") return "中风险";
  return "低风险";
}

function toItems(candidates: ReviewedCandidate[]): ListItem<ReviewedCandidate>[] {
  return candidates.map((candidate) => ({
    label: candidate.command,
    badge: "●",
    badgeTone: candidate.riskLevel,
    detail: `说明：${candidate.description}\n风险：${riskText(candidate)} - ${candidate.riskReason}`,
    value: candidate
  }));
}

export interface PickCandidateOptions {
  title?: string;
  prompt?: string;
  cwd?: string;
  clearOnSuccess?: boolean;
}

export function renderCandidateScreen(candidates: ReviewedCandidate[], options: PickCandidateOptions = {}): string {
  return renderListScreen({
    title: options.title ?? "Command suggestions",
    subtitle: options.prompt ? `提示词：${options.prompt}` : undefined,
    bodyLines: options.cwd ? [`当前目录：${options.cwd}`] : undefined,
    sectionTitle: "Suggestions",
    items: toItems(candidates),
    help: COMMAND_HELP,
    detailShortcut: "e"
  });
}

export async function pickCandidate(
  candidates: ReviewedCandidate[],
  options: PickCandidateOptions = {}
): Promise<ReviewedCandidate | undefined> {
  const result = await selectList<ReviewedCandidate>({
    title: options.title ?? "Command suggestions",
    subtitle: options.prompt ? `提示词：${options.prompt}` : undefined,
    bodyLines: options.cwd ? [`当前目录：${options.cwd}`] : undefined,
    sectionTitle: "Suggestions",
    items: toItems(candidates),
    help: COMMAND_HELP,
    detailShortcut: "e",
    clearOnSuccess: options.clearOnSuccess
  });
  if (result.cancelled) return undefined;
  return result.value;
}

export async function confirmHighRisk(candidate: ReviewedCandidate): Promise<boolean> {
  if (candidate.riskLevel !== "high") return true;
  return confirmPrompt(`高风险命令：${candidate.riskReason}\n确认回填 ${candidate.command}？`, false);
}

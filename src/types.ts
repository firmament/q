export type RiskLevel = "low" | "medium" | "high";
export type ModelProvider = "openai-http" | "claude-cli" | "codex-cli" | "gemini-cli";

export interface Candidate {
  command: string;
  description: string;
  shell?: string;
  riskLevel?: RiskLevel;
  riskReason?: string;
}

export interface ReviewedCandidate extends Candidate {
  riskLevel: RiskLevel;
  riskReason: string;
}

export interface ModelConfig {
  name: string;
  provider: ModelProvider;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  timeoutMs: number;
  candidateCount: number;
}

export interface AppConfig {
  defaultModel?: string;
  models: ModelConfig[];
}

export interface ProjectInfo {
  types: string[];
  files: string[];
  packageScripts?: string[];
  git?: {
    branch?: string;
    status?: string;
  };
}

export interface ShellContext {
  cwd: string;
  platform: NodeJS.Platform;
  shell: string;
  history: string[];
  project: ProjectInfo;
}

export interface HistoryEntry {
  prompt: string;
  command: string;
  description: string;
  riskLevel: RiskLevel;
  createdAt: string;
}

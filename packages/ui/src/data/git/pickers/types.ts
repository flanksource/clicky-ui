import type { ReactNode } from "react";
import type { FormSize } from "../../../components/json-schema-form-size";

export interface GitPickerPage<T> { items: T[]; nextCursor?: string }
export interface GitPickerLoadRequest { signal: AbortSignal; cursor?: string }
export type GitPickerLoader<T> = (request: GitPickerLoadRequest) => Promise<GitPickerPage<T>>;

export interface GitPickerProps<T> {
  value: string;
  onChange: (value: string, item?: T) => void;
  items?: readonly T[];
  load?: GitPickerLoader<T>;
  scope?: string;
  label?: string;
  /** False keeps `label` for assistive technology only, for a host (a form row) that draws its own label. */
  showLabel?: boolean;
  help?: string;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  size?: FormSize;
  className?: string;
  optionTrailing?: (item: T) => ReactNode;
  /**
   * `field` (default) draws a labelled form control. `inline` draws only a compact
   * chip showing the selection — click it to search and pick another, like the
   * base/head branch chips in a pull request header. `label` names the chip for
   * assistive technology; help, status and selection details are not drawn.
   */
  variant?: "field" | "inline";
}

export interface GitConnectionOption { name: string; type: string; url?: string }
export interface GitRepositoryOption { fullName: string; name: string; defaultBranch?: string; private?: boolean; archived?: boolean }
export interface GitBranchOption { name: string; sha: string; author?: string; subject?: string; date?: string }
/** A pull request's `name` is its head branch and `sha` its head commit, which is what picking it selects. */
export interface GitPullRequestOption extends GitBranchOption { number: number; title: string; base: string }
export type GitRefOption = (GitBranchOption & { kind: "branch" | "tag" }) | (GitPullRequestOption & { kind: "pull-request" });
export interface GitCommitOption { sha: string; subject: string; author?: string; date?: string }
export interface GitPipelineOption { id: string; name: string; path?: string; url?: string; state?: string }
export interface GitPipelineExecutionOption {
  id: string;
  pipeline: string;
  number: string;
  name: string;
  branch: string;
  sha: string;
  status: string;
  result?: string;
  author?: string;
  createdAt: string;
  url?: string;
  attempt?: number;
}

export interface GitSourceValue { connection: string; repo: string; ref: string }
export interface GitFileValue extends GitSourceValue { path: string; sha: string }
export interface GitBrowseRequest {
  connection: string;
  repo?: string;
  ref?: string;
  pipeline?: string;
  branch?: string;
  cursor?: string;
  limit?: number;
  extensions?: readonly string[];
}
export interface GitPickerClient {
  connections: (signal: AbortSignal) => Promise<GitConnectionOption[]>;
  repositories: (request: GitBrowseRequest, signal: AbortSignal) => Promise<GitRepositoryOption[]>;
  refs: (request: GitBrowseRequest, signal: AbortSignal) => Promise<{ branches: GitBranchOption[]; tags: GitBranchOption[] }>;
  /** Open pull requests, newest first; a client without it offers none. */
  pullRequests?: ((request: GitBrowseRequest, signal: AbortSignal) => Promise<GitPullRequestOption[]>) | undefined;
  files: (request: GitBrowseRequest, signal: AbortSignal) => Promise<{ sha: string; paths: string[] }>;
  commits?: (request: GitBrowseRequest, signal: AbortSignal) => Promise<GitPickerPage<GitCommitOption>>;
  pipelines?: (request: GitBrowseRequest, signal: AbortSignal) => Promise<GitPickerPage<GitPipelineOption>>;
  executions?: (request: GitBrowseRequest, signal: AbortSignal) => Promise<GitPickerPage<GitPipelineExecutionOption>>;
}

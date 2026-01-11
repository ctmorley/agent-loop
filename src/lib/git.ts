import { execInContainer, ExecResult } from "./docker";

export interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: string[];
  modified: string[];
  untracked: string[];
  hasChanges: boolean;
}

export interface GitCommit {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: Date;
}

export interface GitDiff {
  files: {
    path: string;
    additions: number;
    deletions: number;
    status: "added" | "modified" | "deleted" | "renamed";
  }[];
  patch: string;
}

/**
 * Initialize a git repository in the container
 */
export async function gitInit(
  containerId: string,
  workDir: string
): Promise<ExecResult> {
  return execInContainer(containerId, ["git", "init"], workDir);
}

/**
 * Configure git user in container
 */
export async function gitConfig(
  containerId: string,
  workDir: string,
  name: string,
  email: string
): Promise<void> {
  await execInContainer(
    containerId,
    ["git", "config", "user.name", name],
    workDir
  );
  await execInContainer(
    containerId,
    ["git", "config", "user.email", email],
    workDir
  );
}

/**
 * Get git status
 */
export async function gitStatus(
  containerId: string,
  workDir: string
): Promise<GitStatus> {
  // Get branch name
  const branchResult = await execInContainer(
    containerId,
    ["git", "rev-parse", "--abbrev-ref", "HEAD"],
    workDir
  );
  const branch = branchResult.stdout.trim() || "main";

  // Get ahead/behind counts
  let ahead = 0;
  let behind = 0;
  try {
    const countResult = await execInContainer(
      containerId,
      ["git", "rev-list", "--left-right", "--count", `origin/${branch}...HEAD`],
      workDir
    );
    const parts = countResult.stdout.trim().split(/\s+/);
    if (parts.length === 2) {
      behind = parseInt(parts[0], 10) || 0;
      ahead = parseInt(parts[1], 10) || 0;
    }
  } catch {
    // No remote tracking branch
  }

  // Get staged files
  const stagedResult = await execInContainer(
    containerId,
    ["git", "diff", "--cached", "--name-only"],
    workDir
  );
  const staged = stagedResult.stdout
    .trim()
    .split("\n")
    .filter((f) => f);

  // Get modified files
  const modifiedResult = await execInContainer(
    containerId,
    ["git", "diff", "--name-only"],
    workDir
  );
  const modified = modifiedResult.stdout
    .trim()
    .split("\n")
    .filter((f) => f);

  // Get untracked files
  const untrackedResult = await execInContainer(
    containerId,
    ["git", "ls-files", "--others", "--exclude-standard"],
    workDir
  );
  const untracked = untrackedResult.stdout
    .trim()
    .split("\n")
    .filter((f) => f);

  return {
    branch,
    ahead,
    behind,
    staged,
    modified,
    untracked,
    hasChanges: staged.length > 0 || modified.length > 0 || untracked.length > 0,
  };
}

/**
 * Stage files for commit
 */
export async function gitAdd(
  containerId: string,
  workDir: string,
  files: string[] = ["."]
): Promise<ExecResult> {
  return execInContainer(containerId, ["git", "add", ...files], workDir);
}

/**
 * Create a commit
 */
export async function gitCommit(
  containerId: string,
  workDir: string,
  message: string
): Promise<ExecResult> {
  return execInContainer(
    containerId,
    ["git", "commit", "-m", message],
    workDir
  );
}

/**
 * Get diff for staged changes
 */
export async function gitDiffStaged(
  containerId: string,
  workDir: string
): Promise<GitDiff> {
  // Get file stats
  const statResult = await execInContainer(
    containerId,
    ["git", "diff", "--cached", "--numstat"],
    workDir
  );

  const files = statResult.stdout
    .trim()
    .split("\n")
    .filter((line) => line)
    .map((line) => {
      const [add, del, path] = line.split("\t");
      return {
        path,
        additions: parseInt(add, 10) || 0,
        deletions: parseInt(del, 10) || 0,
        status: "modified" as const,
      };
    });

  // Get full patch
  const patchResult = await execInContainer(
    containerId,
    ["git", "diff", "--cached"],
    workDir
  );

  return {
    files,
    patch: patchResult.stdout,
  };
}

/**
 * Get diff for unstaged changes
 */
export async function gitDiff(
  containerId: string,
  workDir: string
): Promise<GitDiff> {
  const statResult = await execInContainer(
    containerId,
    ["git", "diff", "--numstat"],
    workDir
  );

  const files = statResult.stdout
    .trim()
    .split("\n")
    .filter((line) => line)
    .map((line) => {
      const [add, del, path] = line.split("\t");
      return {
        path,
        additions: parseInt(add, 10) || 0,
        deletions: parseInt(del, 10) || 0,
        status: "modified" as const,
      };
    });

  const patchResult = await execInContainer(
    containerId,
    ["git", "diff"],
    workDir
  );

  return {
    files,
    patch: patchResult.stdout,
  };
}

/**
 * Get recent commits
 */
export async function gitLog(
  containerId: string,
  workDir: string,
  limit: number = 10
): Promise<GitCommit[]> {
  const result = await execInContainer(
    containerId,
    [
      "git",
      "log",
      `-${limit}`,
      "--format=%H|%h|%s|%an|%aI",
    ],
    workDir
  );

  if (!result.stdout.trim()) {
    return [];
  }

  return result.stdout
    .trim()
    .split("\n")
    .map((line) => {
      const [sha, shortSha, message, author, date] = line.split("|");
      return {
        sha,
        shortSha,
        message,
        author,
        date: new Date(date),
      };
    });
}

/**
 * Create a new branch
 */
export async function gitBranch(
  containerId: string,
  workDir: string,
  branchName: string
): Promise<ExecResult> {
  return execInContainer(
    containerId,
    ["git", "checkout", "-b", branchName],
    workDir
  );
}

/**
 * Switch to a branch
 */
export async function gitCheckout(
  containerId: string,
  workDir: string,
  branchName: string
): Promise<ExecResult> {
  return execInContainer(
    containerId,
    ["git", "checkout", branchName],
    workDir
  );
}

/**
 * Reset to a specific commit
 */
export async function gitReset(
  containerId: string,
  workDir: string,
  commitSha: string,
  hard: boolean = false
): Promise<ExecResult> {
  const args = ["git", "reset"];
  if (hard) {
    args.push("--hard");
  }
  args.push(commitSha);
  return execInContainer(containerId, args, workDir);
}

/**
 * Stash changes
 */
export async function gitStash(
  containerId: string,
  workDir: string
): Promise<ExecResult> {
  return execInContainer(containerId, ["git", "stash"], workDir);
}

/**
 * Pop stashed changes
 */
export async function gitStashPop(
  containerId: string,
  workDir: string
): Promise<ExecResult> {
  return execInContainer(containerId, ["git", "stash", "pop"], workDir);
}

/**
 * Check if directory is a git repository
 */
export async function isGitRepo(
  containerId: string,
  workDir: string
): Promise<boolean> {
  const result = await execInContainer(
    containerId,
    ["git", "rev-parse", "--is-inside-work-tree"],
    workDir
  );
  return result.exitCode === 0 && result.stdout.trim() === "true";
}

/**
 * Get the root directory of the git repository
 */
export async function gitRoot(
  containerId: string,
  workDir: string
): Promise<string> {
  const result = await execInContainer(
    containerId,
    ["git", "rev-parse", "--show-toplevel"],
    workDir
  );
  return result.stdout.trim();
}

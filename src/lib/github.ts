import { db } from "./db";

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  private: boolean;
  html_url: string;
  clone_url: string;
  ssh_url: string;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  updated_at: string;
}

export interface GitHubBranch {
  name: string;
  commit: {
    sha: string;
    url: string;
  };
  protected: boolean;
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  html_url: string;
  head: {
    ref: string;
    sha: string;
  };
  base: {
    ref: string;
    sha: string;
  };
  created_at: string;
  updated_at: string;
}

export interface CreatePRParams {
  owner: string;
  repo: string;
  title: string;
  body: string;
  head: string;
  base: string;
  draft?: boolean;
}

/**
 * Get GitHub access token for a user
 */
export async function getGitHubToken(userId: string): Promise<string | null> {
  const account = await db.account.findFirst({
    where: {
      userId,
      provider: "github",
    },
  });

  return account?.access_token || null;
}

/**
 * Check if user has GitHub connected
 */
export async function hasGitHubConnected(userId: string): Promise<boolean> {
  const token = await getGitHubToken(userId);
  return token !== null;
}

/**
 * Make authenticated GitHub API request
 */
async function githubFetch<T>(
  token: string,
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = endpoint.startsWith("https://")
    ? endpoint
    : `https://api.github.com${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.message || `GitHub API error: ${response.status} ${response.statusText}`
    );
  }

  return response.json();
}

/**
 * Get authenticated user info
 */
export async function getGitHubUser(token: string) {
  return githubFetch<{
    login: string;
    id: number;
    avatar_url: string;
    name: string | null;
    email: string | null;
  }>(token, "/user");
}

/**
 * List user's repositories
 */
export async function listRepositories(
  token: string,
  options: {
    type?: "all" | "owner" | "public" | "private" | "member";
    sort?: "created" | "updated" | "pushed" | "full_name";
    per_page?: number;
    page?: number;
  } = {}
): Promise<GitHubRepo[]> {
  const params = new URLSearchParams();
  if (options.type) params.set("type", options.type);
  if (options.sort) params.set("sort", options.sort);
  if (options.per_page) params.set("per_page", String(options.per_page));
  if (options.page) params.set("page", String(options.page));

  return githubFetch<GitHubRepo[]>(token, `/user/repos?${params}`);
}

/**
 * Get a specific repository
 */
export async function getRepository(
  token: string,
  owner: string,
  repo: string
): Promise<GitHubRepo> {
  return githubFetch<GitHubRepo>(token, `/repos/${owner}/${repo}`);
}

/**
 * List branches in a repository
 */
export async function listBranches(
  token: string,
  owner: string,
  repo: string
): Promise<GitHubBranch[]> {
  return githubFetch<GitHubBranch[]>(token, `/repos/${owner}/${repo}/branches`);
}

/**
 * Create a new branch
 */
export async function createBranch(
  token: string,
  owner: string,
  repo: string,
  branchName: string,
  fromSha: string
): Promise<{ ref: string; object: { sha: string } }> {
  return githubFetch(token, `/repos/${owner}/${repo}/git/refs`, {
    method: "POST",
    body: JSON.stringify({
      ref: `refs/heads/${branchName}`,
      sha: fromSha,
    }),
  });
}

/**
 * Get the default branch SHA
 */
export async function getDefaultBranchSha(
  token: string,
  owner: string,
  repo: string
): Promise<string> {
  const repoInfo = await getRepository(token, owner, repo);
  const branch = await githubFetch<GitHubBranch>(
    token,
    `/repos/${owner}/${repo}/branches/${repoInfo.default_branch}`
  );
  return branch.commit.sha;
}

/**
 * Create a pull request
 */
export async function createPullRequest(
  token: string,
  params: CreatePRParams
): Promise<GitHubPullRequest> {
  return githubFetch<GitHubPullRequest>(
    token,
    `/repos/${params.owner}/${params.repo}/pulls`,
    {
      method: "POST",
      body: JSON.stringify({
        title: params.title,
        body: params.body,
        head: params.head,
        base: params.base,
        draft: params.draft,
      }),
    }
  );
}

/**
 * List pull requests
 */
export async function listPullRequests(
  token: string,
  owner: string,
  repo: string,
  options: {
    state?: "open" | "closed" | "all";
    head?: string;
    base?: string;
  } = {}
): Promise<GitHubPullRequest[]> {
  const params = new URLSearchParams();
  if (options.state) params.set("state", options.state);
  if (options.head) params.set("head", options.head);
  if (options.base) params.set("base", options.base);

  return githubFetch<GitHubPullRequest[]>(
    token,
    `/repos/${owner}/${repo}/pulls?${params}`
  );
}

/**
 * Get repository clone URL with embedded token for HTTPS cloning
 */
export function getAuthenticatedCloneUrl(
  token: string,
  owner: string,
  repo: string
): string {
  return `https://${token}@github.com/${owner}/${repo}.git`;
}

/**
 * Parse GitHub URL to extract owner and repo
 */
export function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  // Handle various GitHub URL formats
  const patterns = [
    /github\.com\/([^/]+)\/([^/.]+)/,
    /github\.com:([^/]+)\/([^/.]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return {
        owner: match[1],
        repo: match[2].replace(/\.git$/, ""),
      };
    }
  }

  return null;
}

/**
 * Check if repository exists and user has access
 */
export async function checkRepoAccess(
  token: string,
  owner: string,
  repo: string
): Promise<{ hasAccess: boolean; canPush: boolean }> {
  try {
    const repoInfo = await getRepository(token, owner, repo);
    // If we can fetch repo info, we have read access
    // Check permissions for push access
    const response = await fetch(
      `https://api.github.com/repos/${owner}/${repo}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github.v3+json",
        },
      }
    );

    if (!response.ok) {
      return { hasAccess: false, canPush: false };
    }

    const data = await response.json();
    return {
      hasAccess: true,
      canPush: data.permissions?.push || false,
    };
  } catch {
    return { hasAccess: false, canPush: false };
  }
}

/**
 * Get repository contents (file or directory)
 */
export async function getRepoContents(
  token: string,
  owner: string,
  repo: string,
  path: string = "",
  ref?: string
): Promise<
  | { type: "file"; content: string; sha: string; path: string }
  | { type: "dir"; contents: Array<{ name: string; path: string; type: string; sha: string }> }
> {
  const params = ref ? `?ref=${ref}` : "";
  const response = await githubFetch<{
    type: "file" | "dir";
    content?: string;
    sha: string;
    path: string;
    name?: string;
  } | Array<{ name: string; path: string; type: string; sha: string }>>(
    token,
    `/repos/${owner}/${repo}/contents/${path}${params}`
  );

  if (Array.isArray(response)) {
    return { type: "dir", contents: response };
  }

  return {
    type: "file",
    content: response.content ? Buffer.from(response.content, "base64").toString() : "",
    sha: response.sha,
    path: response.path,
  };
}

/**
 * Create or update a file in the repository
 */
export async function createOrUpdateFile(
  token: string,
  owner: string,
  repo: string,
  path: string,
  content: string,
  message: string,
  branch: string,
  sha?: string
): Promise<{ commit: { sha: string } }> {
  return githubFetch(token, `/repos/${owner}/${repo}/contents/${path}`, {
    method: "PUT",
    body: JSON.stringify({
      message,
      content: Buffer.from(content).toString("base64"),
      branch,
      ...(sha && { sha }),
    }),
  });
}

/**
 * Delete a file from the repository
 */
export async function deleteFile(
  token: string,
  owner: string,
  repo: string,
  path: string,
  message: string,
  sha: string,
  branch: string
): Promise<{ commit: { sha: string } }> {
  return githubFetch(token, `/repos/${owner}/${repo}/contents/${path}`, {
    method: "DELETE",
    body: JSON.stringify({
      message,
      sha,
      branch,
    }),
  });
}

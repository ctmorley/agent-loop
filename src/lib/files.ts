import { promises as fs } from "fs";
import path from "path";

export interface FileNode {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: FileNode[];
  size?: number;
  extension?: string;
}

// Patterns to ignore when scanning directories
const IGNORE_PATTERNS = [
  "node_modules",
  ".git",
  ".next",
  ".cache",
  "dist",
  "build",
  ".DS_Store",
  "*.log",
  ".env",
  ".env.local",
  "coverage",
  "__pycache__",
  ".pytest_cache",
  "venv",
  ".venv",
];

function shouldIgnore(name: string): boolean {
  return IGNORE_PATTERNS.some((pattern) => {
    if (pattern.includes("*")) {
      const regex = new RegExp(pattern.replace("*", ".*"));
      return regex.test(name);
    }
    return name === pattern;
  });
}

/**
 * Recursively scan a directory and return file tree
 */
export async function scanDirectory(
  dirPath: string,
  maxDepth: number = 10,
  currentDepth: number = 0
): Promise<FileNode[]> {
  if (currentDepth >= maxDepth) {
    return [];
  }

  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const nodes: FileNode[] = [];

    for (const entry of entries) {
      if (shouldIgnore(entry.name)) continue;

      const fullPath = path.join(dirPath, entry.name);
      const relativePath = fullPath;

      if (entry.isDirectory()) {
        const children = await scanDirectory(fullPath, maxDepth, currentDepth + 1);
        nodes.push({
          name: entry.name,
          path: relativePath,
          type: "directory",
          children,
        });
      } else {
        const stats = await fs.stat(fullPath);
        const ext = path.extname(entry.name).slice(1);
        nodes.push({
          name: entry.name,
          path: relativePath,
          type: "file",
          size: stats.size,
          extension: ext || undefined,
        });
      }
    }

    // Sort: directories first, then alphabetically
    return nodes.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === "directory" ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
  } catch (error) {
    console.error(`Error scanning directory ${dirPath}:`, error);
    return [];
  }
}

/**
 * Read file contents
 */
export async function readFile(filePath: string): Promise<string> {
  const content = await fs.readFile(filePath, "utf-8");
  return content;
}

/**
 * Check if path exists and is accessible
 */
export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get file stats
 */
export async function getFileStats(filePath: string) {
  const stats = await fs.stat(filePath);
  return {
    size: stats.size,
    isDirectory: stats.isDirectory(),
    isFile: stats.isFile(),
    modified: stats.mtime,
    created: stats.birthtime,
  };
}

/**
 * Search for files matching a pattern
 */
export async function searchFiles(
  dirPath: string,
  query: string,
  maxResults: number = 50
): Promise<{ path: string; name: string; type: "file" | "directory" }[]> {
  const results: { path: string; name: string; type: "file" | "directory" }[] = [];
  const lowerQuery = query.toLowerCase();

  async function search(currentPath: string) {
    if (results.length >= maxResults) return;

    try {
      const entries = await fs.readdir(currentPath, { withFileTypes: true });

      for (const entry of entries) {
        if (results.length >= maxResults) break;
        if (shouldIgnore(entry.name)) continue;

        const fullPath = path.join(currentPath, entry.name);

        if (entry.name.toLowerCase().includes(lowerQuery)) {
          results.push({
            path: fullPath,
            name: entry.name,
            type: entry.isDirectory() ? "directory" : "file",
          });
        }

        if (entry.isDirectory()) {
          await search(fullPath);
        }
      }
    } catch {
      // Skip directories we can't access
    }
  }

  await search(dirPath);
  return results;
}

/**
 * Search file contents for a pattern
 */
export async function searchInFiles(
  dirPath: string,
  query: string,
  maxResults: number = 50
): Promise<{ path: string; line: number; content: string; match: string }[]> {
  const results: { path: string; line: number; content: string; match: string }[] = [];
  const lowerQuery = query.toLowerCase();

  // File extensions to search
  const searchableExtensions = [
    "js", "jsx", "ts", "tsx", "py", "rb", "go", "rs", "java", "c", "cpp", "h",
    "css", "scss", "less", "html", "json", "yaml", "yml", "md", "txt", "sql",
    "sh", "bash", "zsh", "env", "toml", "xml", "vue", "svelte",
  ];

  async function searchDir(currentPath: string) {
    if (results.length >= maxResults) return;

    try {
      const entries = await fs.readdir(currentPath, { withFileTypes: true });

      for (const entry of entries) {
        if (results.length >= maxResults) break;
        if (shouldIgnore(entry.name)) continue;

        const fullPath = path.join(currentPath, entry.name);

        if (entry.isDirectory()) {
          await searchDir(fullPath);
        } else {
          const ext = path.extname(entry.name).slice(1);
          if (!searchableExtensions.includes(ext)) continue;

          try {
            const content = await fs.readFile(fullPath, "utf-8");
            const lines = content.split("\n");

            for (let i = 0; i < lines.length && results.length < maxResults; i++) {
              const line = lines[i];
              if (line.toLowerCase().includes(lowerQuery)) {
                // Find the match context
                const matchIndex = line.toLowerCase().indexOf(lowerQuery);
                const start = Math.max(0, matchIndex - 30);
                const end = Math.min(line.length, matchIndex + query.length + 30);
                const context = line.slice(start, end);

                results.push({
                  path: fullPath,
                  line: i + 1,
                  content: context.trim(),
                  match: line.slice(matchIndex, matchIndex + query.length),
                });
              }
            }
          } catch {
            // Skip files we can't read
          }
        }
      }
    } catch {
      // Skip directories we can't access
    }
  }

  await searchDir(dirPath);
  return results;
}

/**
 * Get language identifier for syntax highlighting
 */
export function getLanguageFromExtension(extension: string): string {
  const languageMap: Record<string, string> = {
    js: "javascript",
    jsx: "jsx",
    ts: "typescript",
    tsx: "tsx",
    py: "python",
    rb: "ruby",
    go: "go",
    rs: "rust",
    java: "java",
    c: "c",
    cpp: "cpp",
    h: "c",
    hpp: "cpp",
    cs: "csharp",
    php: "php",
    swift: "swift",
    kt: "kotlin",
    scala: "scala",
    css: "css",
    scss: "scss",
    less: "less",
    html: "html",
    htm: "html",
    xml: "xml",
    json: "json",
    yaml: "yaml",
    yml: "yaml",
    md: "markdown",
    markdown: "markdown",
    sql: "sql",
    sh: "bash",
    bash: "bash",
    zsh: "bash",
    dockerfile: "dockerfile",
    toml: "toml",
    ini: "ini",
    env: "bash",
    vue: "vue",
    svelte: "svelte",
    graphql: "graphql",
    gql: "graphql",
  };

  return languageMap[extension.toLowerCase()] || "text";
}

import { execInContainer, ExecResult } from "./docker";

export interface QualityGateResult {
  name: string;
  passed: boolean;
  exitCode: number;
  output: string;
  errors: string[];
  warnings: string[];
  duration: number;
}

export interface QualityGateConfig {
  name: string;
  command: string[];
  optional?: boolean;
  timeout?: number;
}

// Default quality gates for different project types
export const DEFAULT_GATES: Record<string, QualityGateConfig[]> = {
  nodejs: [
    { name: "TypeScript Check", command: ["npx", "tsc", "--noEmit"] },
    { name: "ESLint", command: ["npx", "eslint", ".", "--ext", ".ts,.tsx,.js,.jsx"] },
    { name: "Tests", command: ["npm", "test", "--", "--passWithNoTests"] },
  ],
  python: [
    { name: "Type Check", command: ["python", "-m", "mypy", "."], optional: true },
    { name: "Lint", command: ["python", "-m", "ruff", "check", "."] },
    { name: "Tests", command: ["python", "-m", "pytest", "-v"] },
  ],
  go: [
    { name: "Build", command: ["go", "build", "./..."] },
    { name: "Vet", command: ["go", "vet", "./..."] },
    { name: "Tests", command: ["go", "test", "./..."] },
  ],
  rust: [
    { name: "Check", command: ["cargo", "check"] },
    { name: "Clippy", command: ["cargo", "clippy", "--", "-D", "warnings"], optional: true },
    { name: "Tests", command: ["cargo", "test"] },
  ],
  ruby: [
    { name: "RuboCop", command: ["bundle", "exec", "rubocop"], optional: true },
    { name: "Tests", command: ["bundle", "exec", "rspec"] },
  ],
  java: [
    { name: "Build", command: ["./gradlew", "build", "-x", "test"] },
    { name: "Tests", command: ["./gradlew", "test"] },
  ],
  generic: [],
};

/**
 * Run a single quality gate
 */
export async function runQualityGate(
  containerId: string,
  workDir: string,
  config: QualityGateConfig
): Promise<QualityGateResult> {
  const startTime = Date.now();

  try {
    const result = await execInContainer(containerId, config.command, workDir);
    const duration = Date.now() - startTime;

    const errors = parseErrors(result.stderr + result.stdout);
    const warnings = parseWarnings(result.stderr + result.stdout);

    return {
      name: config.name,
      passed: result.exitCode === 0,
      exitCode: result.exitCode,
      output: result.stdout + (result.stderr ? `\n${result.stderr}` : ""),
      errors,
      warnings,
      duration,
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    return {
      name: config.name,
      passed: false,
      exitCode: -1,
      output: (error as Error).message,
      errors: [(error as Error).message],
      warnings: [],
      duration,
    };
  }
}

/**
 * Run all quality gates for a project
 */
export async function runAllQualityGates(
  containerId: string,
  workDir: string,
  gates: QualityGateConfig[],
  onProgress?: (result: QualityGateResult, index: number, total: number) => void
): Promise<{
  results: QualityGateResult[];
  allPassed: boolean;
  requiredPassed: boolean;
}> {
  const results: QualityGateResult[] = [];

  for (let i = 0; i < gates.length; i++) {
    const gate = gates[i];
    const result = await runQualityGate(containerId, workDir, gate);
    results.push(result);

    if (onProgress) {
      onProgress(result, i, gates.length);
    }

    // Stop on required gate failure
    if (!result.passed && !gate.optional) {
      break;
    }
  }

  const allPassed = results.every((r) => r.passed);
  const requiredPassed = results.every(
    (r, i) => r.passed || gates[i].optional
  );

  return { results, allPassed, requiredPassed };
}

/**
 * Detect project type from files in container
 */
export async function detectProjectType(
  containerId: string,
  workDir: string
): Promise<string> {
  const result = await execInContainer(containerId, ["ls", "-a"], workDir);
  const files = result.stdout.split("\n").map((f) => f.trim());

  if (files.includes("package.json")) {
    return "nodejs";
  }
  if (files.includes("requirements.txt") || files.includes("pyproject.toml")) {
    return "python";
  }
  if (files.includes("go.mod")) {
    return "go";
  }
  if (files.includes("Cargo.toml")) {
    return "rust";
  }
  if (files.includes("Gemfile")) {
    return "ruby";
  }
  if (files.includes("build.gradle") || files.includes("pom.xml")) {
    return "java";
  }

  return "generic";
}

/**
 * Get quality gates for a project type
 */
export function getQualityGatesForType(projectType: string): QualityGateConfig[] {
  return DEFAULT_GATES[projectType] || DEFAULT_GATES.generic;
}

/**
 * Parse error messages from output
 */
function parseErrors(output: string): string[] {
  const errors: string[] = [];
  const lines = output.split("\n");

  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    if (
      lowerLine.includes("error") ||
      lowerLine.includes("failed") ||
      lowerLine.includes("err!")
    ) {
      errors.push(line.trim());
    }
  }

  return errors.slice(0, 20); // Limit to 20 errors
}

/**
 * Parse warning messages from output
 */
function parseWarnings(output: string): string[] {
  const warnings: string[] = [];
  const lines = output.split("\n");

  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    if (lowerLine.includes("warning") || lowerLine.includes("warn")) {
      warnings.push(line.trim());
    }
  }

  return warnings.slice(0, 20); // Limit to 20 warnings
}

/**
 * Custom quality gate builder
 */
export function createQualityGate(
  name: string,
  command: string | string[],
  options?: { optional?: boolean; timeout?: number }
): QualityGateConfig {
  return {
    name,
    command: typeof command === "string" ? command.split(" ") : command,
    ...options,
  };
}

/**
 * Run a quick lint check (fast feedback)
 */
export async function quickLint(
  containerId: string,
  workDir: string,
  projectType: string
): Promise<QualityGateResult | null> {
  const lintGates: Record<string, QualityGateConfig> = {
    nodejs: { name: "Quick Lint", command: ["npx", "eslint", ".", "--quiet"] },
    python: { name: "Quick Lint", command: ["python", "-m", "ruff", "check", "."] },
    go: { name: "Quick Lint", command: ["go", "vet", "./..."] },
    rust: { name: "Quick Lint", command: ["cargo", "check"] },
  };

  const gate = lintGates[projectType];
  if (!gate) {
    return null;
  }

  return runQualityGate(containerId, workDir, gate);
}

/**
 * Run tests only
 */
export async function runTests(
  containerId: string,
  workDir: string,
  projectType: string
): Promise<QualityGateResult | null> {
  const testGates: Record<string, QualityGateConfig> = {
    nodejs: { name: "Tests", command: ["npm", "test", "--", "--passWithNoTests"] },
    python: { name: "Tests", command: ["python", "-m", "pytest", "-v"] },
    go: { name: "Tests", command: ["go", "test", "./..."] },
    rust: { name: "Tests", command: ["cargo", "test"] },
    ruby: { name: "Tests", command: ["bundle", "exec", "rspec"] },
    java: { name: "Tests", command: ["./gradlew", "test"] },
  };

  const gate = testGates[projectType];
  if (!gate) {
    return null;
  }

  return runQualityGate(containerId, workDir, gate);
}

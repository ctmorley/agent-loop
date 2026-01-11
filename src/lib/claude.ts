import Anthropic from "@anthropic-ai/sdk";

// Initialize Anthropic client (lazy initialization to handle build time)
let _anthropic: Anthropic | null = null;

function getAnthropicClient(): Anthropic {
  if (!_anthropic) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not set");
    }
    _anthropic = new Anthropic({ apiKey });
  }
  return _anthropic;
}

// For backwards compatibility, we'll use a getter
const anthropic = new Proxy({} as Anthropic, {
  get(_, prop) {
    return getAnthropicClient()[prop as keyof Anthropic];
  },
});

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GenerateStoriesResult {
  message: string;
  stories?: {
    title: string;
    description: string;
    acceptanceCriteria: string[];
  }[];
}

export interface FileContext {
  path: string;
  content: string;
  language?: string;
}

export interface ImplementationPlan {
  summary: string;
  steps: {
    description: string;
    files: string[];
    type: "create" | "modify" | "delete";
  }[];
  estimatedComplexity: "low" | "medium" | "high";
}

export interface CodeChange {
  path: string;
  action: "create" | "modify" | "delete";
  content?: string;
  diff?: string;
  description: string;
}

export interface GeneratedCode {
  changes: CodeChange[];
  summary: string;
}

// ============================================
// System Prompts
// ============================================

const PRD_SYSTEM_PROMPT = `You are an expert product manager and requirements analyst helping users define software requirements.

Your job is to:
1. Ask clarifying questions to understand what the user wants to build
2. Help break down features into actionable user stories
3. Define clear acceptance criteria for each story

When gathering requirements, ask about:
- Target users and their needs
- Core features and functionality
- Technical constraints or preferences
- Success criteria

When the user has provided enough information (at least 2-3 features described), generate user stories in the following JSON format:

\`\`\`json
{
  "stories": [
    {
      "title": "Brief story title",
      "description": "As a [user], I want [feature] so that [benefit]",
      "acceptanceCriteria": ["Criterion 1", "Criterion 2"]
    }
  ]
}
\`\`\`

Important guidelines:
- Keep stories small and focused (can be implemented in 1-2 days)
- Each story should be independently valuable
- Acceptance criteria should be testable
- Prioritize stories by user value

If the user asks you to generate stories or says they're done describing features, output the JSON block.
Otherwise, continue the conversation to gather more details.`;

const CODE_GENERATION_SYSTEM_PROMPT = `You are an expert software engineer implementing features based on user stories.

Your job is to:
1. Analyze the codebase context provided
2. Generate clean, production-quality code
3. Follow existing patterns and conventions in the codebase
4. Write code that integrates seamlessly with the existing architecture

When generating code:
- Match the existing code style (indentation, naming conventions, etc.)
- Use existing utilities, components, and patterns when available
- Add appropriate error handling
- Include necessary imports
- Keep changes minimal and focused on the story requirements

Output format for code changes:
\`\`\`json
{
  "changes": [
    {
      "path": "relative/path/to/file.ts",
      "action": "create" | "modify" | "delete",
      "content": "full file content for create, or modified content",
      "description": "Brief description of what this change does"
    }
  ],
  "summary": "Overall summary of changes made"
}
\`\`\`

Important:
- For modifications, provide the complete new file content
- For creates, provide the full file content
- For deletes, just specify the path
- Always explain your reasoning before the code`;

const PLAN_GENERATION_SYSTEM_PROMPT = `You are an expert software architect creating implementation plans for user stories.

Your job is to:
1. Analyze the story requirements and acceptance criteria
2. Review the codebase context to understand the architecture
3. Create a detailed step-by-step implementation plan
4. Identify all files that need to be created or modified

When creating plans:
- Break down the work into small, verifiable steps
- Identify dependencies between steps
- Consider edge cases and error handling
- Note any potential risks or challenges

Output format:
\`\`\`json
{
  "summary": "High-level summary of the implementation approach",
  "steps": [
    {
      "description": "What needs to be done in this step",
      "files": ["paths/to/files/affected"],
      "type": "create" | "modify" | "delete"
    }
  ],
  "estimatedComplexity": "low" | "medium" | "high",
  "considerations": ["Any important notes or potential issues"]
}
\`\`\`

Be thorough but practical. Focus on delivering working code efficiently.`;

// ============================================
// PRD Functions
// ============================================

export async function generatePrdResponse(
  messages: ChatMessage[]
): Promise<GenerateStoriesResult & { usage: UsageInfo }> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    system: PRD_SYSTEM_PROMPT,
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
  });

  const usage = extractUsage(response);
  const content = response.content[0];
  if (content.type !== "text") {
    throw new Error("Unexpected response type");
  }

  const text = content.text;

  // Check if response contains JSON stories
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      if (parsed.stories && Array.isArray(parsed.stories)) {
        const messageWithoutJson = text.replace(/```json[\s\S]*?```/, "").trim();
        return {
          message:
            messageWithoutJson ||
            `Great! I've created ${parsed.stories.length} user stories based on your requirements.`,
          stories: parsed.stories,
          usage,
        };
      }
    } catch {
      // JSON parsing failed, return as regular message
    }
  }

  return { message: text, usage };
}

export async function refineStory(
  story: { title: string; description: string; acceptanceCriteria: string[] },
  feedback: string
): Promise<{
  title: string;
  description: string;
  acceptanceCriteria: string[];
  usage: UsageInfo;
}> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    system: `You are a product manager helping refine user stories. Given a story and user feedback, improve the story accordingly. Always respond with the updated story in JSON format:

\`\`\`json
{
  "title": "Updated title",
  "description": "Updated description",
  "acceptanceCriteria": ["Criterion 1", "Criterion 2"]
}
\`\`\``,
    messages: [
      {
        role: "user",
        content: `Current story:
Title: ${story.title}
Description: ${story.description}
Acceptance Criteria:
${story.acceptanceCriteria.map((c) => `- ${c}`).join("\n")}

Feedback: ${feedback}

Please update the story based on this feedback.`,
      },
    ],
  });

  const usage = extractUsage(response);
  const content = response.content[0];
  if (content.type !== "text") {
    throw new Error("Unexpected response type");
  }

  const jsonMatch = content.text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    return { ...JSON.parse(jsonMatch[1]), usage };
  }

  throw new Error("Failed to parse refined story");
}

// ============================================
// Code Generation Functions
// ============================================

/**
 * Generate an implementation plan for a story
 */
export async function generateImplementationPlan(
  story: {
    title: string;
    description: string;
    acceptanceCriteria: string[];
  },
  context: FileContext[]
): Promise<ImplementationPlan & { usage: UsageInfo }> {
  const contextText = formatContextForPrompt(context);

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    system: PLAN_GENERATION_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `## Story to Implement

**Title:** ${story.title}

**Description:** ${story.description}

**Acceptance Criteria:**
${story.acceptanceCriteria.map((c) => `- ${c}`).join("\n")}

## Codebase Context

${contextText}

Please create a detailed implementation plan for this story.`,
      },
    ],
  });

  const usage = extractUsage(response);
  const content = response.content[0];
  if (content.type !== "text") {
    throw new Error("Unexpected response type");
  }

  const jsonMatch = content.text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    return { ...JSON.parse(jsonMatch[1]), usage };
  }

  // If no JSON found, create a basic plan from the response
  return {
    summary: content.text.slice(0, 500),
    steps: [],
    estimatedComplexity: "medium",
    usage,
  };
}

/**
 * Generate code changes for a story (non-streaming)
 */
export async function generateCode(
  story: {
    title: string;
    description: string;
    acceptanceCriteria: string[];
  },
  context: FileContext[],
  plan?: ImplementationPlan
): Promise<{ changes: CodeChange[]; summary: string; usage: UsageInfo }> {
  const contextText = formatContextForPrompt(context);
  const planText = plan
    ? `## Implementation Plan\n${plan.summary}\n\nSteps:\n${plan.steps
        .map((s, i) => `${i + 1}. ${s.description}`)
        .join("\n")}`
    : "";

  const response = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 8192,
    system: CODE_GENERATION_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `## Story to Implement

**Title:** ${story.title}

**Description:** ${story.description}

**Acceptance Criteria:**
${story.acceptanceCriteria.map((c) => `- ${c}`).join("\n")}

${planText}

## Codebase Context

${contextText}

Please generate the code changes needed to implement this story.`,
      },
    ],
  });

  const usage = extractUsage(response);
  const content = response.content[0];
  if (content.type !== "text") {
    throw new Error("Unexpected response type");
  }

  const jsonMatch = content.text.match(/```json\s*([\s\S]*?)\s*```/);
  if (jsonMatch) {
    const parsed = JSON.parse(jsonMatch[1]);
    return {
      changes: parsed.changes || [],
      summary: parsed.summary || "Code changes generated",
      usage,
    };
  }

  return {
    changes: [],
    summary: "Failed to parse code changes",
    usage,
  };
}

/**
 * Generate code with streaming response
 */
export async function* generateCodeStream(
  story: {
    title: string;
    description: string;
    acceptanceCriteria: string[];
  },
  context: FileContext[],
  plan?: ImplementationPlan
): AsyncGenerator<{ type: "text" | "done" | "usage"; content: string; usage?: UsageInfo }> {
  const contextText = formatContextForPrompt(context);
  const planText = plan
    ? `## Implementation Plan\n${plan.summary}\n\nSteps:\n${plan.steps
        .map((s, i) => `${i + 1}. ${s.description}`)
        .join("\n")}`
    : "";

  const stream = anthropic.messages.stream({
    model: "claude-sonnet-4-20250514",
    max_tokens: 8192,
    system: CODE_GENERATION_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `## Story to Implement

**Title:** ${story.title}

**Description:** ${story.description}

**Acceptance Criteria:**
${story.acceptanceCriteria.map((c) => `- ${c}`).join("\n")}

${planText}

## Codebase Context

${contextText}

Please generate the code changes needed to implement this story.`,
      },
    ],
  });

  let fullText = "";

  for await (const event of stream) {
    if (
      event.type === "content_block_delta" &&
      event.delta.type === "text_delta"
    ) {
      fullText += event.delta.text;
      yield { type: "text", content: event.delta.text };
    }
  }

  // Get final message with usage
  const finalMessage = await stream.finalMessage();
  const usage = extractUsage(finalMessage);

  yield { type: "done", content: fullText, usage };
}

/**
 * Chat with Claude about code (for interactive help)
 */
export async function* chatAboutCode(
  messages: ChatMessage[],
  context: FileContext[]
): AsyncGenerator<{ type: "text" | "done" | "usage"; content: string; usage?: UsageInfo }> {
  const contextText = formatContextForPrompt(context);

  const systemPrompt = `You are an expert software engineer helping with code questions and implementation.

You have access to the following codebase context:

${contextText}

Help the user understand the code, answer questions, and suggest improvements.
When suggesting code changes, use clear code blocks with the file path as a comment.`;

  const stream = anthropic.messages.stream({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    system: systemPrompt,
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
  });

  let fullText = "";

  for await (const event of stream) {
    if (
      event.type === "content_block_delta" &&
      event.delta.type === "text_delta"
    ) {
      fullText += event.delta.text;
      yield { type: "text", content: event.delta.text };
    }
  }

  // Get final message with usage
  const finalMessage = await stream.finalMessage();
  const usage = extractUsage(finalMessage);

  yield { type: "done", content: fullText, usage };
}

// ============================================
// Context Management
// ============================================

/**
 * Format file context for inclusion in prompts
 */
function formatContextForPrompt(context: FileContext[]): string {
  if (context.length === 0) {
    return "No codebase context provided.";
  }

  return context
    .map((file) => {
      const lang = file.language || "text";
      return `### ${file.path}\n\`\`\`${lang}\n${file.content}\n\`\`\``;
    })
    .join("\n\n");
}

/**
 * Estimate tokens for a string (approximate)
 */
export function estimateTokens(text: string): number {
  // Rough estimate: ~4 characters per token for code
  return Math.ceil(text.length / 4);
}

/**
 * Calculate total tokens for context
 */
export function calculateContextTokens(context: FileContext[]): number {
  return context.reduce((total, file) => {
    return total + estimateTokens(file.content) + estimateTokens(file.path);
  }, 0);
}

/**
 * Fit context within token budget
 */
export function fitContextToBudget(
  context: FileContext[],
  maxTokens: number = 80000
): FileContext[] {
  // Reserve tokens for system prompt and response
  const availableTokens = maxTokens - 10000;

  const result: FileContext[] = [];
  let currentTokens = 0;

  // Sort by relevance (smaller files first, as they're often more specific)
  const sorted = [...context].sort(
    (a, b) => a.content.length - b.content.length
  );

  for (const file of sorted) {
    const fileTokens = estimateTokens(file.content) + estimateTokens(file.path);
    if (currentTokens + fileTokens <= availableTokens) {
      result.push(file);
      currentTokens += fileTokens;
    }
  }

  return result;
}

/**
 * Truncate large files to fit budget
 */
export function truncateFile(
  file: FileContext,
  maxTokens: number = 5000
): FileContext {
  const currentTokens = estimateTokens(file.content);
  if (currentTokens <= maxTokens) {
    return file;
  }

  // Truncate to approximate token limit
  const maxChars = maxTokens * 4;
  const truncated = file.content.slice(0, maxChars);
  const lastNewline = truncated.lastIndexOf("\n");

  return {
    ...file,
    content:
      truncated.slice(0, lastNewline > 0 ? lastNewline : maxChars) +
      "\n\n// ... truncated ...",
  };
}

// ============================================
// Diff Generation
// ============================================

/**
 * Generate a simple unified diff between two strings
 */
export function generateDiff(
  oldContent: string,
  newContent: string,
  filePath: string
): string {
  const oldLines = oldContent.split("\n");
  const newLines = newContent.split("\n");

  const diff: string[] = [];
  diff.push(`--- a/${filePath}`);
  diff.push(`+++ b/${filePath}`);

  // Simple line-by-line diff (not optimal but functional)
  let i = 0;
  let j = 0;

  while (i < oldLines.length || j < newLines.length) {
    if (i >= oldLines.length) {
      // Only new lines remain
      diff.push(`+${newLines[j]}`);
      j++;
    } else if (j >= newLines.length) {
      // Only old lines remain
      diff.push(`-${oldLines[i]}`);
      i++;
    } else if (oldLines[i] === newLines[j]) {
      // Lines match
      diff.push(` ${oldLines[i]}`);
      i++;
      j++;
    } else {
      // Lines differ - simple approach: show removal then addition
      diff.push(`-${oldLines[i]}`);
      diff.push(`+${newLines[j]}`);
      i++;
      j++;
    }
  }

  return diff.join("\n");
}

// ============================================
// Usage Tracking
// ============================================

export interface UsageInfo {
  inputTokens: number;
  outputTokens: number;
  model: string;
}

/**
 * Track usage from a response (for billing)
 */
export function extractUsage(response: Anthropic.Message): UsageInfo {
  return {
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    model: response.model,
  };
}

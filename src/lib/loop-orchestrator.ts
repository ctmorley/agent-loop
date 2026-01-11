import { db } from "./db";
import {
  generateImplementationPlan,
  generateCode,
  type FileContext,
  type GeneratedCode,
  type ImplementationPlan,
} from "./claude";
import {
  gitStatus,
  gitAdd,
  gitCommit,
  gitDiffStaged,
  isGitRepo,
  gitInit,
  gitConfig,
  type GitCommit,
} from "./git";
import {
  runAllQualityGates,
  detectProjectType,
  getQualityGatesForType,
  type QualityGateResult,
} from "./quality-gates";
import { getOrCreateContainer } from "./docker";

export type LoopPhase =
  | "idle"
  | "planning"
  | "generating"
  | "reviewing"
  | "quality_check"
  | "committing"
  | "completed"
  | "failed"
  | "paused";

export type InterventionType =
  | "approve_plan"
  | "approve_code"
  | "approve_commit"
  | "fix_quality"
  | "manual_edit";

export interface LoopState {
  storyId: string;
  phase: LoopPhase;
  plan?: ImplementationPlan;
  generatedCode?: GeneratedCode;
  qualityResults?: QualityGateResult[];
  error?: string;
  pendingIntervention?: InterventionType;
  commitSha?: string;
}

export interface LoopEvent {
  type: string;
  phase: LoopPhase;
  data?: unknown;
  timestamp: Date;
}

export type LoopEventHandler = (event: LoopEvent) => void;

/**
 * Implementation Loop Orchestrator
 * Manages the flow: Plan → Generate → Review → Quality Check → Commit
 */
export class LoopOrchestrator {
  private projectId: string;
  private containerId: string | null = null;
  private workDir: string;
  private state: LoopState | null = null;
  private eventHandlers: LoopEventHandler[] = [];
  private paused: boolean = false;

  constructor(projectId: string, workDir: string) {
    this.projectId = projectId;
    this.workDir = workDir;
  }

  /**
   * Subscribe to loop events
   */
  onEvent(handler: LoopEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      this.eventHandlers = this.eventHandlers.filter((h) => h !== handler);
    };
  }

  private emit(type: string, phase: LoopPhase, data?: unknown) {
    const event: LoopEvent = { type, phase, data, timestamp: new Date() };
    this.eventHandlers.forEach((handler) => handler(event));
  }

  /**
   * Initialize the orchestrator
   */
  async initialize(): Promise<void> {
    // Get or create container
    const project = await db.project.findUnique({
      where: { id: this.projectId },
    });

    if (!project) {
      throw new Error("Project not found");
    }

    this.containerId = await getOrCreateContainer({
      name: `project-${this.projectId}`,
      image: "node:20-alpine", // Default, can be overridden
      workDir: this.workDir,
      hostPath: project.containerPath || undefined,
    });

    // Ensure git is initialized
    const isRepo = await isGitRepo(this.containerId, this.workDir);
    if (!isRepo) {
      await gitInit(this.containerId, this.workDir);
      await gitConfig(this.containerId, this.workDir, "Agent Loop", "bot@agentloop.dev");
    }
  }

  /**
   * Run the implementation loop for a story
   */
  async runStory(
    storyId: string,
    contextFiles: FileContext[],
    autoApprove: boolean = false
  ): Promise<LoopState> {
    if (!this.containerId) {
      await this.initialize();
    }

    // Get story details
    const story = await db.story.findUnique({
      where: { id: storyId },
    });

    if (!story) {
      throw new Error("Story not found");
    }

    // Initialize state
    this.state = {
      storyId,
      phase: "planning",
    };

    this.emit("start", "planning", { story });

    try {
      // Phase 1: Generate implementation plan
      this.emit("phase_start", "planning");
      const plan = await generateImplementationPlan(story, contextFiles);
      this.state.plan = plan;
      this.emit("phase_complete", "planning", { plan });

      // Wait for plan approval unless auto-approve
      if (!autoApprove) {
        this.state.phase = "reviewing";
        this.state.pendingIntervention = "approve_plan";
        this.emit("intervention_required", "reviewing", { type: "approve_plan", plan });
        return this.state;
      }

      // Phase 2: Generate code
      return await this.continueFromPlanApproval(contextFiles);
    } catch (error) {
      this.state.phase = "failed";
      this.state.error = (error as Error).message;
      this.emit("error", "failed", { error: (error as Error).message });
      return this.state;
    }
  }

  /**
   * Continue after plan approval
   */
  async continueFromPlanApproval(contextFiles: FileContext[]): Promise<LoopState> {
    if (!this.state || !this.containerId) {
      throw new Error("No active loop state");
    }

    const story = await db.story.findUnique({
      where: { id: this.state.storyId },
    });

    if (!story) {
      throw new Error("Story not found");
    }

    try {
      // Phase 2: Generate code
      this.state.phase = "generating";
      this.emit("phase_start", "generating");

      const code = await generateCode(story, contextFiles, this.state.plan);
      this.state.generatedCode = code;
      this.emit("phase_complete", "generating", { code });

      // Require code review
      this.state.phase = "reviewing";
      this.state.pendingIntervention = "approve_code";
      this.emit("intervention_required", "reviewing", { type: "approve_code", code });

      return this.state;
    } catch (error) {
      this.state.phase = "failed";
      this.state.error = (error as Error).message;
      this.emit("error", "failed", { error: (error as Error).message });
      return this.state;
    }
  }

  /**
   * Continue after code approval - apply changes and run quality checks
   */
  async continueFromCodeApproval(): Promise<LoopState> {
    if (!this.state || !this.containerId || !this.state.generatedCode) {
      throw new Error("No active loop state or generated code");
    }

    try {
      // Apply the generated code changes
      await this.applyCodeChanges(this.state.generatedCode);

      // Phase 3: Run quality gates
      this.state.phase = "quality_check";
      this.emit("phase_start", "quality_check");

      const projectType = await detectProjectType(this.containerId, this.workDir);
      const gates = getQualityGatesForType(projectType);

      const { results, requiredPassed } = await runAllQualityGates(
        this.containerId,
        this.workDir,
        gates,
        (result, index, total) => {
          this.emit("quality_progress", "quality_check", { result, index, total });
        }
      );

      this.state.qualityResults = results;
      this.emit("phase_complete", "quality_check", { results, requiredPassed });

      if (!requiredPassed) {
        this.state.pendingIntervention = "fix_quality";
        this.emit("intervention_required", "quality_check", {
          type: "fix_quality",
          results,
        });
        return this.state;
      }

      // Phase 4: Prepare commit
      return await this.continueToCommit();
    } catch (error) {
      this.state.phase = "failed";
      this.state.error = (error as Error).message;
      this.emit("error", "failed", { error: (error as Error).message });
      return this.state;
    }
  }

  /**
   * Continue to commit phase
   */
  async continueToCommit(): Promise<LoopState> {
    if (!this.state || !this.containerId) {
      throw new Error("No active loop state");
    }

    const story = await db.story.findUnique({
      where: { id: this.state.storyId },
    });

    if (!story) {
      throw new Error("Story not found");
    }

    try {
      this.state.phase = "committing";
      this.emit("phase_start", "committing");

      // Stage all changes
      await gitAdd(this.containerId, this.workDir, ["."]);

      // Get diff for review
      const diff = await gitDiffStaged(this.containerId, this.workDir);
      this.emit("diff_ready", "committing", { diff });

      // Require commit approval
      this.state.pendingIntervention = "approve_commit";
      this.emit("intervention_required", "committing", {
        type: "approve_commit",
        diff,
        message: `Implement: ${story.title}`,
      });

      return this.state;
    } catch (error) {
      this.state.phase = "failed";
      this.state.error = (error as Error).message;
      this.emit("error", "failed", { error: (error as Error).message });
      return this.state;
    }
  }

  /**
   * Finalize commit after approval
   */
  async finalizeCommit(commitMessage: string): Promise<LoopState> {
    if (!this.state || !this.containerId) {
      throw new Error("No active loop state");
    }

    try {
      // Create the commit
      const commitResult = await gitCommit(this.containerId, this.workDir, commitMessage);

      if (commitResult.exitCode !== 0) {
        throw new Error(`Commit failed: ${commitResult.stderr}`);
      }

      // Extract commit SHA from output
      const shaMatch = commitResult.stdout.match(/\[[\w-]+\s+([a-f0-9]+)\]/);
      this.state.commitSha = shaMatch?.[1] || "";

      // Update story status
      await db.story.update({
        where: { id: this.state.storyId },
        data: {
          status: "COMPLETED",
          commits: {
            push: this.state.commitSha,
          },
        },
      });

      // Log progress entry
      await this.logProgress("checkpoint", `Completed story implementation`, {
        commitSha: this.state.commitSha,
        plan: this.state.plan,
        filesChanged: this.state.generatedCode?.changes.length || 0,
      });

      this.state.phase = "completed";
      this.state.pendingIntervention = undefined;
      this.emit("phase_complete", "completed", { commitSha: this.state.commitSha });

      return this.state;
    } catch (error) {
      this.state.phase = "failed";
      this.state.error = (error as Error).message;
      this.emit("error", "failed", { error: (error as Error).message });
      return this.state;
    }
  }

  /**
   * Apply generated code changes to the filesystem
   */
  private async applyCodeChanges(code: GeneratedCode): Promise<void> {
    const { promises: fs } = await import("fs");
    const path = await import("path");

    for (const change of code.changes) {
      const fullPath = path.join(this.workDir, change.path);

      switch (change.action) {
        case "create":
        case "modify":
          if (change.content) {
            const dir = path.dirname(fullPath);
            await fs.mkdir(dir, { recursive: true });
            await fs.writeFile(fullPath, change.content, "utf-8");
          }
          break;
        case "delete":
          try {
            await fs.unlink(fullPath);
          } catch {
            // File may not exist
          }
          break;
      }
    }
  }

  /**
   * Log a progress entry
   */
  private async logProgress(
    type: "learning" | "decision" | "error" | "checkpoint",
    content: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    await db.progressEntry.create({
      data: {
        projectId: this.projectId,
        storyId: this.state?.storyId,
        userId: "", // Should be set from session
        type: type.toUpperCase() as "LEARNING" | "DECISION" | "ERROR" | "CHECKPOINT",
        content: JSON.stringify({ message: content, ...metadata }),
      },
    });
  }

  /**
   * Pause the loop
   */
  pause(): void {
    this.paused = true;
    if (this.state) {
      this.state.phase = "paused";
    }
    this.emit("paused", "paused");
  }

  /**
   * Resume the loop
   */
  resume(): void {
    this.paused = false;
    this.emit("resumed", this.state?.phase || "idle");
  }

  /**
   * Skip the current story
   */
  async skip(): Promise<void> {
    if (!this.state) return;

    await db.story.update({
      where: { id: this.state.storyId },
      data: { status: "SKIPPED" },
    });

    await this.logProgress("decision", "Story skipped by user");

    this.state = null;
    this.emit("skipped", "idle");
  }

  /**
   * Get current state
   */
  getState(): LoopState | null {
    return this.state;
  }

  /**
   * Check if loop is paused
   */
  isPaused(): boolean {
    return this.paused;
  }
}

/**
 * Create a new orchestrator for a project
 */
export function createOrchestrator(
  projectId: string,
  workDir: string
): LoopOrchestrator {
  return new LoopOrchestrator(projectId, workDir);
}

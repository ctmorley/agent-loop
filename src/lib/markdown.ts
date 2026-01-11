// Markdown PRD Parser
// Converts markdown requirements into structured stories

export interface ParsedStory {
  title: string;
  description: string;
  acceptanceCriteria: string[];
  priority: number;
}

export interface ParsedPrd {
  title: string;
  overview: string;
  stories: ParsedStory[];
}

/**
 * Parse a markdown PRD document into structured stories
 *
 * Supports formats like:
 * - Headers with bullet points as criteria
 * - Numbered lists as stories
 * - User story format: "As a [user], I want [feature], so that [benefit]"
 */
export function parseMarkdownPrd(markdown: string): ParsedPrd {
  const lines = markdown.split("\n");
  const stories: ParsedStory[] = [];
  let title = "";
  let overview = "";
  let currentStory: ParsedStory | null = null;
  let inOverview = false;
  let priority = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Skip empty lines
    if (!line) {
      if (inOverview && overview) {
        inOverview = false;
      }
      continue;
    }

    // Main title (# heading)
    if (line.startsWith("# ") && !title) {
      title = line.replace(/^#\s+/, "");
      inOverview = true;
      continue;
    }

    // Overview text (after main title, before first story)
    if (inOverview && !line.startsWith("#") && !line.startsWith("-") && !line.startsWith("*")) {
      overview += (overview ? " " : "") + line;
      continue;
    }

    // Story header (## heading)
    if (line.startsWith("## ")) {
      // Save previous story
      if (currentStory) {
        stories.push(currentStory);
      }

      const storyTitle = line.replace(/^##\s+/, "");
      priority++;
      currentStory = {
        title: storyTitle,
        description: "",
        acceptanceCriteria: [],
        priority,
      };
      inOverview = false;
      continue;
    }

    // Sub-header (### heading) - treat as sub-story or section
    if (line.startsWith("### ")) {
      if (currentStory) {
        stories.push(currentStory);
      }

      const storyTitle = line.replace(/^###\s+/, "");
      priority++;
      currentStory = {
        title: storyTitle,
        description: "",
        acceptanceCriteria: [],
        priority,
      };
      continue;
    }

    // Bullet points as acceptance criteria
    if ((line.startsWith("- ") || line.startsWith("* ")) && currentStory) {
      const criterion = line.replace(/^[-*]\s+/, "");

      // Check if it's a checkbox format
      const checkboxMatch = criterion.match(/^\[[ x]\]\s*(.+)/i);
      if (checkboxMatch) {
        currentStory.acceptanceCriteria.push(checkboxMatch[1]);
      } else {
        currentStory.acceptanceCriteria.push(criterion);
      }
      continue;
    }

    // Numbered list items as separate stories
    if (/^\d+\.\s/.test(line)) {
      if (currentStory) {
        stories.push(currentStory);
      }

      const storyTitle = line.replace(/^\d+\.\s+/, "");
      priority++;
      currentStory = {
        title: storyTitle,
        description: "",
        acceptanceCriteria: [],
        priority,
      };
      continue;
    }

    // User story format detection
    if (line.toLowerCase().startsWith("as a ")) {
      if (currentStory) {
        currentStory.description = line;
      } else {
        priority++;
        // Extract title from user story
        const match = line.match(/I want\s+(.+?)(?:,\s*so that|$)/i);
        const storyTitle = match ? match[1].trim() : line.slice(0, 50);
        currentStory = {
          title: storyTitle,
          description: line,
          acceptanceCriteria: [],
          priority,
        };
      }
      continue;
    }

    // Regular text as description
    if (currentStory && !line.startsWith("#")) {
      currentStory.description += (currentStory.description ? " " : "") + line;
    }
  }

  // Don't forget the last story
  if (currentStory) {
    stories.push(currentStory);
  }

  // If no structured stories found, create one from the whole document
  if (stories.length === 0 && markdown.trim()) {
    stories.push({
      title: title || "Untitled Feature",
      description: overview || markdown.slice(0, 500),
      acceptanceCriteria: [],
      priority: 1,
    });
  }

  return {
    title: title || "Untitled PRD",
    overview,
    stories,
  };
}

/**
 * Generate a markdown template for a PRD
 */
export function generatePrdTemplate(projectName: string): string {
  return `# ${projectName} - Product Requirements

## Overview
Describe what you're building and why.

## Feature 1: [Feature Name]
As a [user type], I want [functionality], so that [benefit].

### Acceptance Criteria
- [ ] Criterion 1
- [ ] Criterion 2
- [ ] Criterion 3

## Feature 2: [Feature Name]
Description of the feature.

### Acceptance Criteria
- [ ] Criterion 1
- [ ] Criterion 2

## Technical Requirements
- Requirement 1
- Requirement 2

## Out of Scope
- Item 1
- Item 2
`;
}

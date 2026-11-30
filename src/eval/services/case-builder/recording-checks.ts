import type { EvalIssue } from "@good-ground-collective/flight-rules/review/eval";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LocalWorkspaceGit, type WorkspaceGit } from "#src/action-steps/services/context-gathering/workspace-git.js";
import type { PlantedCase } from "#src/eval/schemas/planted-case/planted-case-schema.js";
import {
  IssueAnchorOutsideDiffError,
  IssueLineBeyondFileError,
  IssuePathMissingAtHeadError,
  IssuePathUntouchedByPatchError,
  PlantMarkerInPatchError,
} from "#src/eval/services/case-builder/case-builder-errors.js";

export interface RecordingCheckRequest {
  plantedCase: PlantedCase;
  patch: string;
  /** The worktree checked out at the planted head. */
  workspace: string;
  headSha: string;
}

/** The checks a case must pass before its head is recorded. */
export interface RecordingChecks {
  /** Throws the first rejection; a case that passes is safe to record. */
  verify(request: RecordingCheckRequest): void;
}

/** Checks the planted case against the diff the reviewer will be shown. */
export class DiffRecordingChecks implements RecordingChecks {
  private static readonly plantMarker = /\b(BUG|PLANT|TODO)\b/i;
  private static readonly newSideOfHunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm;

  verify(request: RecordingCheckRequest): void {
    const caseId = request.plantedCase.eval.id;
    const git = new LocalWorkspaceGit({ cwd: request.workspace });
    const patchedPaths = new Set(git.run(["diff", "--name-only", request.plantedCase.source.commitSha, request.headSha]).split("\n"));

    this.rejectPlantMarkers(caseId, request.patch);
    for (const issue of request.plantedCase.eval.issues) {
      this.verifyIssue({ caseId, issue, git, request, patchedPaths });
    }
  }

  private rejectPlantMarkers(caseId: string, patch: string): void {
    for (const line of patch.split("\n")) {
      const marker = line.startsWith("+") && !line.startsWith("+++") ? DiffRecordingChecks.plantMarker.exec(line) : null;
      if (marker !== null) throw new PlantMarkerInPatchError({ caseId, marker: marker[1]!, line });
    }
  }

  private verifyIssue(context: { caseId: string; issue: EvalIssue; git: WorkspaceGit; request: RecordingCheckRequest; patchedPaths: Set<string> }): void {
    const { caseId, issue, git, request, patchedPaths } = context;
    const where = { caseId, issueId: issue.id, path: issue.path };

    const lineCount = this.lineCountAtHead(request.workspace, issue.path);
    if (lineCount === null) throw new IssuePathMissingAtHeadError(where);
    if (issue.line > lineCount) throw new IssueLineBeyondFileError({ ...where, line: issue.line, lineCount });

    const missingTest = issue.category === "testing";
    if (!patchedPaths.has(issue.path) && !missingTest) throw new IssuePathUntouchedByPatchError(where);

    if (issue.line > 0 && !this.changedLines(git, request, issue.path).has(issue.line)) {
      throw new IssueAnchorOutsideDiffError({ ...where, line: issue.line });
    }
  }

  private lineCountAtHead(workspace: string, path: string): number | null {
    let text: string;
    try {
      text = readFileSync(join(workspace, path), "utf8");
    } catch {
      return null;
    }
    const lines = text.split("\n");
    return text.endsWith("\n") ? lines.length - 1 : lines.length;
  }

  /** The head-side lines of base..head hunks; a pure deletion counts as the two lines around it, which survive. */
  private changedLines(git: WorkspaceGit, request: RecordingCheckRequest, path: string): Set<number> {
    const diff = git.run(["diff", "-U0", request.plantedCase.eval.base_sha, request.headSha, "--", path]);
    const changed = new Set<number>();
    for (const hunk of diff.matchAll(DiffRecordingChecks.newSideOfHunk)) {
      const start = Number(hunk[1]);
      const length = hunk[2] === undefined ? 1 : Number(hunk[2]);
      if (length === 0) {
        changed.add(start);
        changed.add(start + 1);
      }
      for (let line = start; line < start + length; line++) changed.add(line);
    }
    return changed;
  }
}

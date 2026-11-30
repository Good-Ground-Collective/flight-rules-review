import { z } from "zod";

const CloneFailedErrorPropsSchema = z.object({ repo: z.string(), detail: z.string() });
export type CloneFailedErrorProps = z.input<typeof CloneFailedErrorPropsSchema>;

/** A blobless clone of the source repository could not be made. */
export class CloneFailedError extends Error {
  constructor(props: CloneFailedErrorProps) {
    const { repo, detail } = CloneFailedErrorPropsSchema.parse(props);
    super(`could not clone ${repo}: ${detail}`);
    this.name = "CloneFailedError";
  }
}

const FetchFailedErrorPropsSchema = z.object({ repo: z.string(), detail: z.string() });
export type FetchFailedErrorProps = z.input<typeof FetchFailedErrorPropsSchema>;

/** The cached clone could not fetch from its origin. */
export class FetchFailedError extends Error {
  constructor(props: FetchFailedErrorProps) {
    const { repo, detail } = FetchFailedErrorPropsSchema.parse(props);
    super(`could not fetch ${repo}: ${detail}`);
    this.name = "FetchFailedError";
  }
}

const SourceCommitUnreachableErrorPropsSchema = z.object({ caseId: z.string(), repo: z.string(), sha: z.string() });
export type SourceCommitUnreachableErrorProps = z.input<typeof SourceCommitUnreachableErrorPropsSchema>;

/** The source commit is not in the cached clone, even after fetching. */
export class SourceCommitUnreachableError extends Error {
  constructor(props: SourceCommitUnreachableErrorProps) {
    const { caseId, repo, sha } = SourceCommitUnreachableErrorPropsSchema.parse(props);
    super(`case ${caseId}: commit ${sha} is not reachable in ${repo}`);
    this.name = "SourceCommitUnreachableError";
  }
}

const BaseShaMismatchErrorPropsSchema = z.object({ caseId: z.string(), expected: z.string(), actual: z.string() });
export type BaseShaMismatchErrorProps = z.input<typeof BaseShaMismatchErrorPropsSchema>;

/** The case's recorded base is not the first parent of its source commit. */
export class BaseShaMismatchError extends Error {
  constructor(props: BaseShaMismatchErrorProps) {
    const { caseId, expected, actual } = BaseShaMismatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: base_sha is ${expected} but the source commit's first parent is ${actual}`);
    this.name = "BaseShaMismatchError";
  }
}

const PatchDoesNotApplyErrorPropsSchema = z.object({ caseId: z.string(), detail: z.string() });
export type PatchDoesNotApplyErrorProps = z.input<typeof PatchDoesNotApplyErrorPropsSchema>;

/** The plant patch does not apply to the source commit. */
export class PatchDoesNotApplyError extends Error {
  constructor(props: PatchDoesNotApplyErrorProps) {
    const { caseId, detail } = PatchDoesNotApplyErrorPropsSchema.parse(props);
    super(`case ${caseId}: plant.patch does not apply: ${detail}`);
    this.name = "PatchDoesNotApplyError";
  }
}

const HeadShaMismatchErrorPropsSchema = z.object({ caseId: z.string(), expected: z.string(), actual: z.string() });
export type HeadShaMismatchErrorProps = z.input<typeof HeadShaMismatchErrorPropsSchema>;

/** Rebuilding the case produced a different head than the recorded one, so the case is no longer reproducible. */
export class HeadShaMismatchError extends Error {
  constructor(props: HeadShaMismatchErrorProps) {
    const { caseId, expected, actual } = HeadShaMismatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: rebuilt head ${actual} differs from the recorded head_sha ${expected}`);
    this.name = "HeadShaMismatchError";
  }
}

const PlantMarkerInPatchErrorPropsSchema = z.object({ caseId: z.string(), marker: z.string(), line: z.string() });
export type PlantMarkerInPatchErrorProps = z.input<typeof PlantMarkerInPatchErrorPropsSchema>;

/** The patch adds a line that tells the reviewer where the bug is. */
export class PlantMarkerInPatchError extends Error {
  constructor(props: PlantMarkerInPatchErrorProps) {
    const { caseId, marker, line } = PlantMarkerInPatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: plant.patch adds a line containing ${marker}: ${line}`);
    this.name = "PlantMarkerInPatchError";
  }
}

const IssuePathMissingAtHeadErrorPropsSchema = z.object({ caseId: z.string(), issueId: z.string(), path: z.string() });
export type IssuePathMissingAtHeadErrorProps = z.input<typeof IssuePathMissingAtHeadErrorPropsSchema>;

/** An issue is anchored on a file that does not exist at the case's head. */
export class IssuePathMissingAtHeadError extends Error {
  constructor(props: IssuePathMissingAtHeadErrorProps) {
    const { caseId, issueId, path } = IssuePathMissingAtHeadErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on ${path}, which does not exist at head`);
    this.name = "IssuePathMissingAtHeadError";
  }
}

const IssueLineBeyondFileErrorPropsSchema = z.object({ caseId: z.string(), issueId: z.string(), path: z.string(), line: z.number(), lineCount: z.number() });
export type IssueLineBeyondFileErrorProps = z.input<typeof IssueLineBeyondFileErrorPropsSchema>;

/** An issue is anchored on a line past the end of its file. */
export class IssueLineBeyondFileError extends Error {
  constructor(props: IssueLineBeyondFileErrorProps) {
    const { caseId, issueId, path, line, lineCount } = IssueLineBeyondFileErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on line ${line} of ${path}, which has ${lineCount} lines`);
    this.name = "IssueLineBeyondFileError";
  }
}

const IssuePathUntouchedByPatchErrorPropsSchema = z.object({ caseId: z.string(), issueId: z.string(), path: z.string() });
export type IssuePathUntouchedByPatchErrorProps = z.input<typeof IssuePathUntouchedByPatchErrorPropsSchema>;

/** An issue is anchored on a file the patch does not change and is not a missing-test issue. */
export class IssuePathUntouchedByPatchError extends Error {
  constructor(props: IssuePathUntouchedByPatchErrorProps) {
    const { caseId, issueId, path } = IssuePathUntouchedByPatchErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on ${path}, which plant.patch does not touch`);
    this.name = "IssuePathUntouchedByPatchError";
  }
}

const IssueAnchorOutsideDiffErrorPropsSchema = z.object({ caseId: z.string(), issueId: z.string(), path: z.string(), line: z.number() });
export type IssueAnchorOutsideDiffErrorProps = z.input<typeof IssueAnchorOutsideDiffErrorPropsSchema>;

/** An issue is anchored on a line the reviewed diff does not change, so the reviewer is never shown it. */
export class IssueAnchorOutsideDiffError extends Error {
  constructor(props: IssueAnchorOutsideDiffErrorProps) {
    const { caseId, issueId, path, line } = IssueAnchorOutsideDiffErrorPropsSchema.parse(props);
    super(`case ${caseId}: issue ${issueId} is anchored on line ${line} of ${path}, outside every changed hunk of base..head`);
    this.name = "IssueAnchorOutsideDiffError";
  }
}

import { z } from "zod";

const UnknownCaseErrorPropsSchema = z.object({ caseId: z.string(), directory: z.string() });
export type UnknownCaseErrorProps = z.input<typeof UnknownCaseErrorPropsSchema>;

/** No `case.json` exists for the requested case id. */
export class UnknownCaseError extends Error {
  constructor(props: UnknownCaseErrorProps) {
    const { caseId, directory } = UnknownCaseErrorPropsSchema.parse(props);
    super(`no case ${caseId} under ${directory}`);
    this.name = "UnknownCaseError";
  }
}

const CaseManifestInvalidErrorPropsSchema = z.object({ caseId: z.string(), detail: z.string() });
export type CaseManifestInvalidErrorProps = z.input<typeof CaseManifestInvalidErrorPropsSchema>;

/** A `case.json` does not parse as a planted case. */
export class CaseManifestInvalidError extends Error {
  constructor(props: CaseManifestInvalidErrorProps) {
    const { caseId, detail } = CaseManifestInvalidErrorPropsSchema.parse(props);
    super(`case ${caseId} has an invalid case.json: ${detail}`);
    this.name = "CaseManifestInvalidError";
  }
}

const CaseIdMismatchErrorPropsSchema = z.object({ directoryName: z.string(), caseId: z.string() });
export type CaseIdMismatchErrorProps = z.input<typeof CaseIdMismatchErrorPropsSchema>;

/** A case lives in a directory named for a different id than the one its manifest declares. */
export class CaseIdMismatchError extends Error {
  constructor(props: CaseIdMismatchErrorProps) {
    const { directoryName, caseId } = CaseIdMismatchErrorPropsSchema.parse(props);
    super(`case directory ${directoryName} declares the id ${caseId}`);
    this.name = "CaseIdMismatchError";
  }
}

const HeadShaFieldMissingErrorPropsSchema = z.object({ caseId: z.string() });
export type HeadShaFieldMissingErrorProps = z.input<typeof HeadShaFieldMissingErrorPropsSchema>;

/** Recording a head needs exactly one `head_sha` field in the manifest to replace. */
export class HeadShaFieldMissingError extends Error {
  constructor(props: HeadShaFieldMissingErrorProps) {
    const { caseId } = HeadShaFieldMissingErrorPropsSchema.parse(props);
    super(`case ${caseId} must contain exactly one head_sha field to record into`);
    this.name = "HeadShaFieldMissingError";
  }
}

import { z } from "zod";

const BaselineMissingErrorPropsSchema = z.object({ path: z.string() });
export type BaselineMissingErrorProps = z.input<typeof BaselineMissingErrorPropsSchema>;

/** The baseline file named by `EVAL_BASELINE_PATH` does not exist. */
export class BaselineMissingError extends Error {
  constructor(props: BaselineMissingErrorProps) {
    const { path } = BaselineMissingErrorPropsSchema.parse(props);
    super(`no baseline file at ${path}`);
    this.name = "BaselineMissingError";
  }
}

const BaselineInvalidErrorPropsSchema = z.object({ path: z.string(), detail: z.string() });
export type BaselineInvalidErrorProps = z.input<typeof BaselineInvalidErrorPropsSchema>;

/** The baseline file is not JSON, or lacks the judge or per-case recall a comparison reads. */
export class BaselineInvalidError extends Error {
  constructor(props: BaselineInvalidErrorProps) {
    const { path, detail } = BaselineInvalidErrorPropsSchema.parse(props);
    super(`the baseline file ${path} is not a metrics file: ${detail}`);
    this.name = "BaselineInvalidError";
  }
}

const BaselineUnreadableErrorPropsSchema = z.object({ path: z.string(), detail: z.string() });
export type BaselineUnreadableErrorProps = z.input<typeof BaselineUnreadableErrorPropsSchema>;

/** The baseline path exists but cannot be read, for instance because it is a directory or its permissions refuse the read. */
export class BaselineUnreadableError extends Error {
  constructor(props: BaselineUnreadableErrorProps) {
    const { path, detail } = BaselineUnreadableErrorPropsSchema.parse(props);
    super(`the baseline file ${path} cannot be read: ${detail}`);
    this.name = "BaselineUnreadableError";
  }
}

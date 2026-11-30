import { z } from "zod";

const JsonlFileMissingErrorPropsSchema = z.object({ path: z.string() });
export type JsonlFileMissingErrorProps = z.input<typeof JsonlFileMissingErrorPropsSchema>;

/** A JSON Lines file the command reads does not exist. */
export class JsonlFileMissingError extends Error {
  constructor(props: JsonlFileMissingErrorProps) {
    const { path } = JsonlFileMissingErrorPropsSchema.parse(props);
    super(`${path} does not exist`);
    this.name = "JsonlFileMissingError";
  }
}

const JsonlLineInvalidErrorPropsSchema = z.object({ path: z.string(), lineNumber: z.number().int().positive(), detail: z.string() });
export type JsonlLineInvalidErrorProps = z.input<typeof JsonlLineInvalidErrorPropsSchema>;

/** A line of a JSON Lines file does not match the shape the command expects. */
export class JsonlLineInvalidError extends Error {
  constructor(props: JsonlLineInvalidErrorProps) {
    const { path, lineNumber, detail } = JsonlLineInvalidErrorPropsSchema.parse(props);
    super(`${path} line ${lineNumber} is invalid: ${detail}`);
    this.name = "JsonlLineInvalidError";
  }
}

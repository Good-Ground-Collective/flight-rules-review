import type { PullFile } from "#src/pull-request/models/wire/pull-request-wire.js";

/** Names the files a change leaves in the repository at its head. */
export interface HeadPaths {
  /** Removed files are left out and a renamed file appears once, under its new name. */
  of(files: Pick<PullFile, "filename" | "status">[]): string[];
}

/** Head paths read from the status each changed file reports. */
export class StatusHeadPaths implements HeadPaths {
  of(files: Pick<PullFile, "filename" | "status">[]): string[] {
    return files.filter((file) => file.status !== "removed").map((file) => file.filename);
  }
}

export const headPaths: HeadPaths = new StatusHeadPaths();

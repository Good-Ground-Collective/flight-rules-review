export const BODY_BUDGET = 60_000;

/** Shapes review text for GitHub: short commit ids and bodies kept under the size limit. */
export interface ReviewBodyChunker {
  shortSha(sha: string): string;
  /** Splits rendered findings into review bodies under GitHub's size limit. */
  chunkBodies(header: string, rendered: string[]): string[];
}

export class SizedReviewBodyChunker implements ReviewBodyChunker {
  shortSha(sha: string): string {
    return sha.slice(0, 7);
  }

  chunkBodies(header: string, rendered: string[]): string[] {
    const chunks: string[] = [];
    let current: string[] = [];
    let size = header.length;
    for (const block of rendered) {
      if (current.length > 0 && size + block.length + 7 > BODY_BUDGET) {
        chunks.push([header, ...current].join("\n\n---\n\n"));
        current = [];
        size = header.length;
      }
      current.push(block);
      size += block.length + 7;
    }
    if (current.length > 0) chunks.push([header, ...current].join("\n\n---\n\n"));
    return chunks;
  }
}

export const reviewBodyChunker: ReviewBodyChunker = new SizedReviewBodyChunker();

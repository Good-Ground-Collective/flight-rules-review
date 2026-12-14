import type { OptionalNitpickBundle, OptionalNitpickEntry } from "@good-ground-collective/flight-rules/review";
import { FOLLOW_UP_MARKER } from "#src/review/publishing/models/follow-up-marker/follow-up-marker.js";

/** Writes the follow-up comment: a readable list for people and a complete JSON bundle for agents. */
export interface FollowUpRenderer {
  render(bundle: OptionalNitpickBundle): string;
}

/**
 * Entry text is partly model-written, so it is escaped before it reaches the comment: angle brackets in the
 * prose become entities and in the JSON become `<` and `>`, which means no comment marker can appear.
 * When the list would bring the body to {@link MarkdownFollowUpRenderer.maxBodyLength} characters it is cut with a note,
 * and when not even the note fits the list is left out; the JSON is never cut, so a body reaches that size only when
 * marker, intro and JSON alone do, and callers must refuse to write it.
 */
export class MarkdownFollowUpRenderer implements FollowUpRenderer {
  static readonly maxBodyLength = 60_000;
  private static readonly separator = "\n\n";
  private static readonly intro =
    "Potential follow-up issues: findings deferred from this pull request. The JSON block below is the machine-readable list.";

  render(bundle: OptionalNitpickBundle): string {
    const separator = MarkdownFollowUpRenderer.separator;
    const head = [FOLLOW_UP_MARKER, MarkdownFollowUpRenderer.intro];
    const json = this.jsonBlock(bundle);
    const fixed = [...head, json].join(separator);
    const room = MarkdownFollowUpRenderer.maxBodyLength - 1 - fixed.length - separator.length;
    const list = this.list(bundle.entries, room);

    return [...head, ...(list === "" ? [] : [list]), json].join(separator);
  }

  /** Returns the list at most `room` characters long, cut with a note when needed, or empty when not even the note fits. */
  private list(entries: OptionalNitpickEntry[], room: number): string {
    const items = entries.map((entry) => this.item(entry));
    const whole = items.join("\n");
    if (whole.length <= room) return whole;
    if (this.truncationNote(items.length).length > room) return "";

    const kept: string[] = [];
    let used = 0;
    for (const item of items) {
      const note = this.truncationNote(items.length - kept.length - 1);
      if (used + item.length + 1 + note.length > room) break;
      kept.push(item);
      used += item.length + 1;
    }
    return [...kept, this.truncationNote(items.length - kept.length)].join("\n");
  }

  private truncationNote(omitted: number): string {
    return `_The list is cut here: ${omitted} more entr${omitted === 1 ? "y is" : "ies are"} in the JSON block._`;
  }

  private item(entry: OptionalNitpickEntry): string {
    const range = entry.start_line === undefined || entry.start_line === entry.line ? `${entry.line}` : `${entry.start_line}-${entry.line}`;
    const head = `- \`${this.prose(entry.path).replaceAll("`", "'")}:${range}\` ${entry.severity ?? "unrated"}: ${this.prose(entry.subject)}`;
    if (entry.details === undefined || entry.details.trim() === "") return head;

    const details = this.escapeAngles(entry.details)
      .split(/\r?\n/)
      .map((line) => `  > ${line}`)
      .join("\n");
    return `${head}\n${details}`;
  }

  private jsonBlock(bundle: OptionalNitpickBundle): string {
    const json = JSON.stringify(bundle, null, 2).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
    const longestRun = Math.max(0, ...(json.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(Math.max(3, longestRun + 1));
    return `${fence}json\n${json}\n${fence}`;
  }

  private prose(text: string): string {
    return this.escapeAngles(text.replace(/\s+/g, " ").trim());
  }

  private escapeAngles(text: string): string {
    return text.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }
}

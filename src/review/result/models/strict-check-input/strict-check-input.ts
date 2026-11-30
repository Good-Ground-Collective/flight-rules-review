export interface StrictCheckInput {
  review: { review_complete: boolean; incomplete_reason?: string; extensions?: Record<string, unknown> };
  tierA: string[];
  charters: string[];
}

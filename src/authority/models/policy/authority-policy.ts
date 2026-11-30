export interface AuthorityPolicy {
  /** Exact `decision_owner` role → logins; `*` applies to every role without its own entry. */
  owners: Record<string, string[]>;
  requireMapping: boolean;
}

export interface CommenterAuthority {
  login: string;
  id: number;
  human: boolean;
  decides: boolean;
  basis: string;
}

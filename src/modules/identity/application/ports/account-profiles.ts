export interface AccountProfile {
  firstName: string;
  lastName: string;
  // 128 x 128 RGB pixels, encoded as base64. Never a file or URL.
  avatar: string | null;
}

export abstract class AccountProfiles {
  abstract find(userId: string): Promise<AccountProfile | null>;
  abstract save(userId: string, profile: AccountProfile): Promise<void>;
}

import type { DataSource } from 'typeorm';
import type {
  AccountProfiles,
  AccountProfile,
} from '../../application/ports/account-profiles.js';

export class TypeormAccountProfiles implements AccountProfiles {
  constructor(private readonly db: DataSource) {}

  async find(userId: string): Promise<AccountProfile | null> {
    const rows: AccountProfile[] = await this.db.query(
      `SELECT first_name AS "firstName", last_name AS "lastName",
              replace(encode(avatar, 'base64'), chr(10), '') AS avatar
       FROM identity_profiles WHERE user_id = $1`,
      [userId],
    );
    return rows[0] ?? null;
  }

  async save(userId: string, profile: AccountProfile): Promise<void> {
    await this.db.query(
      `INSERT INTO identity_profiles (user_id, first_name, last_name, avatar)
       VALUES ($1, $2, $3, decode($4, 'base64'))
       ON CONFLICT (user_id) DO UPDATE SET
         first_name = excluded.first_name,
         last_name = excluded.last_name,
         avatar = excluded.avatar`,
      [userId, profile.firstName, profile.lastName, profile.avatar],
    );
  }
}

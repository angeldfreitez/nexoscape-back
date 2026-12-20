import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountProfiles1797811200000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE identity_profiles (
        user_id uuid PRIMARY KEY REFERENCES identity_users(id) ON DELETE CASCADE,
        first_name varchar(80) NOT NULL CHECK (length(trim(first_name)) > 0),
        last_name varchar(80) NOT NULL CHECK (length(trim(last_name)) > 0),
        avatar bytea CHECK (octet_length(avatar) = 49152)
      )
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE identity_profiles');
  }
}

import type { CompanyEventActor } from '../domain/company-event.js';
import {
  type AdminInvitations,
  InvitationProblem,
  type InvitationData,
} from './admin-invitations.js';

export class CompanyAvailability {
  constructor(
    private readonly data: InvitationData,
    private readonly invitations: AdminInvitations,
  ) {}

  async set(companyId: string, active: boolean, actor: CompanyEventActor) {
    const needsInvitation = await this.data.forCompany(
      companyId,
      async (db) => {
        const company = await db.company(companyId);
        if (!company) {
          throw new InvitationProblem('company_not_found');
        }
        if (company.disabled === !active) return false;

        const revokedEmail = await db.setAvailability(companyId, active);
        await db.record({
          companyId,
          kind: active ? 'company_reactivated' : 'company_disabled',
          actor,
        });
        if (revokedEmail) {
          await db.record({
            companyId,
            kind: 'link_revoked',
            actor,
            targetEmail: revokedEmail,
          });
        }
        return active && !company.hasAdmin;
      },
    );
    const invitation = needsInvitation
      ? await this.invitations.sendInitial(companyId, actor)
      : 'skipped';
    return { invitation };
  }
}

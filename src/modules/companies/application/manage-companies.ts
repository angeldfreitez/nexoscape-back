import type {
  Company,
  CompanyDetails,
  CompanySummary,
  ManagedCompany,
} from '../domain/company.js';

import type {
  CompanyActivity,
  CompanyEventActor,
} from '../domain/company-event.js';

export interface CompanyRegistry {
  list(): Promise<CompanySummary[]>;
  find(id: string): Promise<CompanySummary | null>;
  managedBy(userId: string, companyId?: string): Promise<ManagedCompany[]>;
  activity(id: string, before: string | null): Promise<CompanyActivity>;
  create(details: CompanyDetails, actor: CompanyEventActor): Promise<Company>;
}

import type { AdminInvitations } from './admin-invitations.js';

export class ManageCompanies {
  constructor(
    private readonly registry: CompanyRegistry,
    private readonly invitations: AdminInvitations,
  ) {}

  list(): Promise<CompanySummary[]> {
    return this.registry.list();
  }

  find(id: string): Promise<CompanySummary | null> {
    return this.registry.find(id);
  }

  managedBy(userId: string, companyId?: string): Promise<ManagedCompany[]> {
    return this.registry.managedBy(userId, companyId);
  }

  activity(id: string, before: string | null): Promise<CompanyActivity> {
    return this.registry.activity(id, before);
  }

  async create(details: CompanyDetails, actor: CompanyEventActor) {
    const created = await this.registry.create(details, actor);
    const invitation = await this.invitations.sendInitial(created.id, actor);
    const company = await this.registry.find(created.id);
    if (!company) throw new Error('Registered company not found');
    return { company, invitation };
  }
}

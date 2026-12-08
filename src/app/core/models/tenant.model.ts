import { ModuleKey } from './auth.model';

export type PlanKey = 'starter' | 'business' | 'enterprise';
export type TenantStatus = 'active' | 'trial' | 'suspended';

export interface Plan {
  key: PlanKey;
  name: string;
  priceMonthlyXof: number;
  usersLimit: number;
  shipmentsLimit: number | null;
  modules: ModuleKey[];
  features: string[];
  highlighted?: boolean;
}

export interface Agency {
  id: string;
  name: string;
  type: 'siège' | 'agence' | 'site portuaire' | 'entrepôt';
  city: string;
  address: string;
  phone: string;
  managerId?: string;
}

export interface Branding {
  /** Texte affiché dans le logo (monogramme) si aucune image n'est fournie. */
  monogram: string;
  /** Image encodée en data URL (téléversée) — null si absente. */
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
}

export interface NotificationSettings {
  emailOnDelay: boolean;
  emailOnInvoiceOverdue: boolean;
  pushOnStatusChange: boolean;
  dailyDigest: boolean;
  clientNotifications: boolean;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  legalName: string;
  shortName: string;
  plan: PlanKey;
  status: TenantStatus;
  country: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  taxId: string;
  rccm: string;
  currency: 'XOF';
  branding: Branding;
  modules: ModuleKey[];
  usersLimit: number;
  notificationSettings: NotificationSettings;
  agencies: Agency[];
  createdAt: string;
  /** Prix mensuel négocié (FCFA). */
  mrrXof: number;
}

export interface PlatformActivity {
  id: string;
  at: string;
  actor: string;
  action: string;
  tenantId?: string;
  tenantName?: string;
  level: 'info' | 'success' | 'warning' | 'danger';
}

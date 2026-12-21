export type LeadStatus = "allocated" | "pending_allocation";
export type NotificationStatus = "pending" | "sent" | "failed";

export interface Service {
  id: number;
  code: string;
  name: string;
}

export interface Provider {
  id: number;
  name: string;
  email: string;
  active: boolean;
  monthlyQuota: number;
  quotaPeriodStart: string;
  notificationsBlocked: boolean;
}

export interface ProviderStats extends Provider {
  services: string[];
  totalLeadsReceived: number;
  remainingQuota: number;
}

export interface Lead {
  id: number;
  customerName: string;
  mobile: string;
  city: string;
  serviceId: number;
  serviceName: string;
  description: string;
  status: LeadStatus;
  pendingReason: string | null;
  createdAt: string;
  providers: string[];
}

export interface AllocationInput {
  mandatoryProviderIds: number[];
  poolProviderIds: number[]; // ordered by rotation position
  lastProviderId: number | null;
  providerState: Map<number, { active: boolean; remainingQuota: number }>;
  seats: number;
}

export interface AllocationPlan {
  providerIds: number[];
  pendingReason: string | null;
}

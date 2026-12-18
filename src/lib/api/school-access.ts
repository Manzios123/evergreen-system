import { api } from './api';

interface Envelope<T> { success: boolean; data: T }
export interface SchoolSetup {
  integration?:{assignment:string;reports:string;schemaReady:boolean;policyConfigurationReady:boolean;releaseReady:false;blockers:string[]};
  pilot: { id: string; name: string } | null;
  schema_ready: boolean;
  schema_known: boolean;
  schools: Array<{ id: string; name: string }>;
  can_save: boolean;
}
export interface SchoolSetupDetail {
  pilot: { id: string; name: string };
  school: { id: string; name: string };
  schema_ready: boolean;
  can_save: boolean;
  coordinators: Array<{ id: string; full_name: string }>;
  staff: Array<{ id: string; full_name: string; roles: string[]; previously_linked: boolean }>;
  existing_coordinator: { coordinator_id: string; full_name: string } | null;
  existing_staff: Array<{ user_id: string; full_name: string; duty_role: string }>;
}
export interface SchoolSetupSelection {
  pilot_id: string; school_id: string; coordinator_id: string;
  staff: Array<{ user_id: string; duty_role: string }>; reason: string;
}
export interface SchoolSetupPreview {
  pilot: { id: string; name: string };
  school: { id: string; name: string };
  coordinator: { id: string; full_name: string; action: 'add' | 'keep' | 'replace' };
  staff: Array<{ user_id: string; full_name: string; duty_role: string; action: 'add' | 'already_present'; previously_linked: boolean }>;
  can_save: boolean; reason: string; fingerprint: string; message: string;
}
export interface SchoolSetupReference { operation_id: string; pilot_id: string; school_id: string }
export interface SchoolSetupApply extends SchoolSetupSelection { operation_id: string; fingerprint: string }
export interface SchoolSetupReceipt extends SchoolSetupReference {
  coordinator_action: 'add' | 'keep' | 'replace'; staff_added: number; staff_unchanged: number;
  notification_status: 'queued' | 'not_needed'; notification_count: number; message: string; replayed: boolean;
}
export interface SchoolNoticeDeliveryState {
  pilot: {id: string; name: string} | null; available: boolean; enabled: boolean;
  status: {total: number; delivered: number; pending: number; exhausted: number; deferred: number; waiting: number; ready: number} | null;
}
export interface SchoolNoticeDeliveryResult { selected: number; delivered: number; failed: number; conflicted: number }
export const schoolAccessApi = {
  setup: async () => (await api.get<Envelope<SchoolSetup>>('/school-access/setup')).data,
  school: async (pilotId: string, schoolId: string) => (await api.get<Envelope<SchoolSetupDetail>>(`/school-access/setup/schools/${encodeURIComponent(schoolId)}`, { pilot_id: pilotId })).data,
  preview: async (selection: SchoolSetupSelection) => (await api.post<Envelope<SchoolSetupPreview>>('/school-access/setup/preview', selection)).data,
  apply: async (request: SchoolSetupApply) => (await api.post<Envelope<SchoolSetupReceipt>>('/school-access/setup/apply', request)).data,
  operation: async (reference: SchoolSetupReference) => (await api.get<Envelope<SchoolSetupReceipt>>(`/school-access/setup/operations/${encodeURIComponent(reference.operation_id)}`, { pilot_id: reference.pilot_id, school_id: reference.school_id })).data,
  deliveryStatus: async () => (await api.get<Envelope<SchoolNoticeDeliveryState>>('/school-access/deliveries/status')).data,
  deliverNotices: async (pilotId: string) => (await api.post<Envelope<SchoolNoticeDeliveryResult>>('/school-access/deliveries/process', {pilot_id: pilotId, limit: 10})).data,
};

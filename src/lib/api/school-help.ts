import { api } from './api';

export type HelpDecision='accept'|'decline'|'cancel'|'revoke';
export type HelpAction='request'|HelpDecision;
export interface HelpDuties {can_assign_activities:boolean;can_review_reports:boolean;can_manage_surveys:boolean}
export type HelpDutyValues = {[K in keyof HelpDuties]: boolean | 0 | 1};
export interface SchoolHelpOptions {
  pilot:{id:string;name:string;start_date:string;end_date:string}|null;
  available:boolean;can_request:boolean;can_accept:boolean;can_close:boolean;management_configured:boolean;max_window_days:number;
  schools:Array<{id:string;name:string;responsibility_id:string;ends_at:number|null}>;
  coordinators:Array<{id:string;full_name:string}>;
}
export interface SchoolHelpRecord extends HelpDutyValues {
  id:string;pilot_id:string;school_id:string;responsibility_id:string;requester_id:string;recipient_id:string;reason:string;
  school_name:string;requester_name:string;recipient_name:string;starts_at:number;expires_at:number;requested_at:number;
  status:'pending'|'accepted'|'declined'|'cancelled'|'revoked';display_status:'pending'|'active'|'scheduled'|'suspended'|'expired'|'declined'|'cancelled'|'revoked';
  effective:boolean;authority_valid:boolean;fingerprint:string;
}
export interface HelpRequestSelection {pilot_id:string;school_id:string;responsibility_id:string;recipient_id:string;reason:string;starts_at?:number;expires_at:number;duties:HelpDuties}
export interface HelpDecisionSelection {pilot_id:string;fingerprint:string;reason?:string}
export type HelpChange={action:'request';school_id:string;payload:HelpRequestSelection}|{action:HelpDecision;school_id:string;help_id:string;payload:HelpDecisionSelection};
export type HelpWrite=HelpChange & {payload:(HelpRequestSelection|HelpDecisionSelection)&{operation_id:string}};
export interface HelpReference {operation_id:string;pilot_id:string;school_id:string;help_id:string;action:HelpAction}
export interface HelpReceipt extends HelpReference {status:string;notification_jobs:number;management_notice_queued:boolean;replayed:boolean}
interface Envelope<T>{success:boolean;data:T}
export interface SchoolHelpList extends Envelope<SchoolHelpRecord[]>{pagination:{total:number;limit:number;offset:number}}
export const schoolHelpApi={
  options:async()=>(await api.get<Envelope<SchoolHelpOptions>>('/school-access/help/options')).data,
  list:(pilotId:string,offset=0)=>api.get<SchoolHelpList>('/school-access/help',{pilot_id:pilotId,limit:10,offset}),
  detail:async(pilotId:string,id:string)=>(await api.get<Envelope<SchoolHelpRecord>>('/school-access/help/'+encodeURIComponent(id),{pilot_id:pilotId})).data,
  operation:async(ref:HelpReference)=>(await api.get<Envelope<HelpReceipt>>('/school-access/help/operations/'+encodeURIComponent(ref.operation_id),{pilot_id:ref.pilot_id})).data,
  change:async(change:HelpWrite)=>(await api.post<Envelope<HelpReceipt>>(change.action==='request'?'/school-access/help':`/school-access/help/${encodeURIComponent(change.help_id)}/${change.action}`,change.payload)).data,
};

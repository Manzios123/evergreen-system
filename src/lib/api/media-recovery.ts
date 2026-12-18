import {apiRequest} from './api';
export type RecoveryView='open'|'review'|'all';
export type RecoveryState='reserved'|'preparing'|'prepared'|'sealed'|'purging'|'completed'|'needs_review'|'cancelled';
export interface RecoveryQueueItem{operationId:string;state:RecoveryState;revision:number;createdAt:number;updatedAt:number;lease:'none'|'active'|'expired';reviewReason:'operator_requested'|'recovery_unverified'|'technical_review'|null;requiresInspection:boolean;executionAvailable:false}
export interface RecoveryQueuePage{items:RecoveryQueueItem[];nextCursor:string|null;view:RecoveryView;limit:number;readOnly:true;executionAvailable:false}
export interface RecoveryDetail{operationId:string;state:RecoveryState;revision:number;createdAt:number;updatedAt:number;objectCount:number;lease:'none'|'active'|'expired';sealed:boolean;inspectionEnabled:boolean;environment:'preview'|'production';actions:{hold:boolean;cancel_unstarted:boolean};readOnly:true;executionAvailable:false;canResume:false;canCancel:false;canDelete:false}
export type RecoveryDecisionKind='hold'|'cancel_unstarted';
export interface RecoveryDecisionRef{operationId:string;decisionId:string;kind:RecoveryDecisionKind;expectedRevision:number;environment:'preview'|'production'}
export interface RecoveryDecisionReceipt{operationId:string;decisionId:string;kind:RecoveryDecisionKind;environment:'preview'|'production';revision:number;state:'needs_review'|'cancelled';replayed:boolean;executionAvailable:false}
export interface RecoveryInspection{operationId:string;state:RecoveryState;revision:number;lease:'none'|'active'|'expired';assessment:string;sourceSnapshotMatches:boolean;schemaMatches:boolean;sharedReferencesObserved:boolean;manifestValid:boolean|null;manualReviewRequired:boolean;objects:{index:number;slots:string;source:string;copy:string;metadata:string}[];executionAvailable:false;canResume:false;canCancel:false;canDelete:false}
export const mediaRecoveryApi={
 page:(view:RecoveryView,cursor:string|null,signal:AbortSignal):Promise<unknown>=>apiRequest('/admin/media-recovery/operations',{method:'GET',cache:'no-store',signal},{view,limit:20,cursor}),
  detail:(id:string,signal:AbortSignal):Promise<unknown>=>apiRequest('/admin/media-recovery/operations/'+encodeURIComponent(id),{method:'GET',cache:'no-store',signal}),
  inspect:(id:string,signal:AbortSignal):Promise<unknown>=>apiRequest('/admin/media-recovery/operations/'+encodeURIComponent(id)+'/inspection',{method:'GET',cache:'no-store',signal}),
  decide:(ref:RecoveryDecisionRef):Promise<unknown>=>apiRequest('/admin/media-recovery/operations/'+encodeURIComponent(ref.operationId)+'/'+(ref.kind==='hold'?'hold':'cancel-unstarted'),{method:'POST',cache:'no-store',body:JSON.stringify(ref.kind==='hold'?{expectedRevision:ref.expectedRevision,reviewId:ref.decisionId}:{expectedRevision:ref.expectedRevision,cancellationId:ref.decisionId})}),
  decision:(ref:RecoveryDecisionRef):Promise<unknown>=>apiRequest('/admin/media-recovery/operations/'+encodeURIComponent(ref.operationId)+'/decisions/'+encodeURIComponent(ref.decisionId),{method:'GET',cache:'no-store'},{kind:ref.kind,expectedRevision:ref.expectedRevision}),
};

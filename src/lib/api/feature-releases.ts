import { api } from './api';

export type FeatureKey='school_access'|'profile_photos'|'spreadsheet_imports';
export type ReleaseState='off'|'test'|'live'|'paused';
export type ReleaseEnvironment='preview'|'production';
export interface TesterAccount {id:string;full_name:string;email:string|null;is_active?:boolean;deleted?:boolean}
export interface FeatureRelease {key:FeatureKey;state:ReleaseState;ever_live:boolean;test_user_ids:string[];test_users:TesterAccount[];readiness:{ready:boolean;reason:string}}
export interface ReleaseSettings {environment:ReleaseEnvironment;revision:number;features:FeatureRelease[]}
export interface ReleaseChange {expected_revision:number;state:ReleaseState;test_user_ids:string[];reason:string}
export interface ReleaseWrite extends ReleaseChange {operation_id:string}
export interface ReleaseReceipt {operation_id:string;environment:ReleaseEnvironment;feature_key:FeatureKey;revision:number;state:ReleaseState;tester_count:number;replayed:boolean}
export interface TesterPage {success:boolean;data:TesterAccount[];pagination:{total:number;limit:number;offset:number}}
interface Envelope<T>{success:boolean;data:T}
export const featureReleaseApi={
  settings:async()=>(await api.get<Envelope<ReleaseSettings>>('/admin/feature-releases')).data,
  testers:(search:string,offset=0)=>api.get<TesterPage>('/admin/feature-releases/testers',{search,offset}),
  save:async(key:FeatureKey,change:ReleaseWrite)=>(await api.post<Envelope<ReleaseReceipt>>('/admin/feature-releases/'+key,change)).data,
  operation:async(id:string)=>(await api.get<Envelope<ReleaseReceipt>>('/admin/feature-releases/operations/'+encodeURIComponent(id))).data,
};

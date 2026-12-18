import Alert from '@/components/ui/alert';
export default function ScopedDataNotice({context,warnings}:{context?:{scope:string;pilot:{name:string}|null};warnings?:string[]}){
 if(context?.scope!=='school')return null;
 return <Alert title={context.pilot?`Active pilot: ${context.pilot.name}`:'No active pilot'}><p>{context.pilot?'Only records available through your current school duties are shown.':'Stored records are retained. An administrator must activate a pilot before operational data is available.'}</p>{warnings?.map(message=><p className="mt-2 text-sm" key={message}>{message}</p>)}</Alert>;
}

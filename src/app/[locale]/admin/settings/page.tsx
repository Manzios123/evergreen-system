'use client';

import {useEarlyAccess} from '@/components/features/early-access';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Card } from '@/components/ui/card';

export default function AdminSettingsPage(){
  const early=useEarlyAccess();
  const {locale}=useParams<{locale:string}>();
  return <div className="mx-auto min-w-0 max-w-5xl space-y-5"><h1 className="text-2xl font-semibold text-foreground">Settings</h1><div className="grid min-w-0 gap-4 md:grid-cols-2"><Card className="min-w-0 p-5"><h2 className="font-semibold">Your profile</h2><p className="mt-2 text-sm text-muted-foreground">Manage your personal account details.</p><Link className="mt-3 inline-flex min-h-11 items-center rounded-md px-2 font-medium text-green-800 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 dark:text-green-300" href={`/${locale}/admin/profile`}>Open profile</Link></Card>{early.can_manage&&process.env.NEXT_PUBLIC_FEATURE_RELEASE_SETTINGS_UI_ENABLED==='true'&&<Card className="min-w-0 p-5"><h2 className="font-semibold">Feature releases</h2><p className="mt-2 text-sm text-muted-foreground">Review feature availability and test audiences. Restricted to assigned technical administrators.</p><Link className="mt-3 inline-flex min-h-11 items-center rounded-md px-2 font-medium text-green-800 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 dark:text-green-300" href={`/${locale}/admin/settings/feature-releases`}>Open feature releases</Link></Card>}
    {early.visible&&process.env.NEXT_PUBLIC_MEDIA_RECOVERY_UI_ENABLED==='true'&&<Card className="min-w-0 p-5"><h2 className="font-semibold">Media recovery</h2><p className="mt-2 text-sm text-muted-foreground">View the status of your recovery operations in the active pilot.</p><Link className="mt-3 inline-flex min-h-11 items-center rounded-md px-2 font-medium text-green-800 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 dark:text-green-300" href={`/${locale}/admin/settings/media-recovery`}>Open recovery queue</Link></Card>}
  </div></div>;
}

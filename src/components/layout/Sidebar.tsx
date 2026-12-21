// components/layout/Sidebar.tsx
'use client';

import Link from 'next/link';
import {useEarlyAccess,earlyAccessPage} from '@/components/features/early-access';
import Image from 'next/image';
import {ProfileAvatar} from '@/components/profile/profile-avatar';
import { usePathname, useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import {
  HomeIcon,
  CalendarIcon,
  DocumentTextIcon,
  UserGroupIcon,
  FlagIcon,
  DocumentChartBarIcon,
  ChartPieIcon,
  ArrowRightOnRectangleIcon,
  PlusCircleIcon,
  ChatBubbleLeftIcon,
  AcademicCapIcon,
  CheckCircleIcon,
  ClipboardDocumentListIcon,
  ArrowDownTrayIcon,
  UsersIcon,
  BuildingLibraryIcon,
  UserCircleIcon,
  Cog6ToothIcon,
  PhotoIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  BookOpenIcon,
} from '@heroicons/react/24/outline';
import { useApiQuery } from '@/lib/hooks/use-api';
import { api } from '@/lib/api';
import { useTranslations } from 'next-intl';

interface SidebarProps {
  role: 'admin' | 'coordinator' | 'volunteer' | 'facilitator';
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

interface NavigationItem {
  name: string;
  labelKey: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  badge?: 'pending' | 'count';
}

// Avatar component — shows profile picture or initials
function UserAvatar({user,size='md'}:{user:any;size?:'sm'|'md'}){return <ProfileAvatar user={user} size={size==='sm'?28:40}/>;}

export default function Sidebar({ role, collapsed = false, onToggleCollapsed }: SidebarProps) {
  const pathname = usePathname();
  const early=useEarlyAccess();
  const params = useParams();
  const router = useRouter();
  const locale = params.locale as string;
  const { logout, user } = useAuth();
  const tNav = useTranslations('navigation');
  const tLayout = useTranslations('layout');

  const { data: pendingData } = useApiQuery<{
    pendingActivities: number;
    pendingPhotos: number;
    pendingSurveys: number;
  }>(['sidebar', 'pending-counts'], () =>
    api.get('/approvals/pending-counts'), {
    enabled: role === 'coordinator' || role === 'admin',
  });

  const { data: volunteerPendingData, isFetching:volunteerCountsFetching } = useApiQuery<{
    pendingSurveys: number;
    pendingApprovals: number;
  }>(['volunteer', 'pending-counts', user?.id], () =>
    api.get('/dashboard/volunteer/pending-counts'), {
    enabled: Boolean(user?.id) && (role === 'volunteer' || role === 'facilitator'),
    staleTime:0,refetchOnMount:'always',refetchOnWindowFocus:'always',refetchInterval:15000,
    retry: false,
  });

  const navigation: Record<string, NavigationItem[]> = {
    admin: [
      { name: 'Dashboard', labelKey: 'dashboard', href: '/admin/dashboard', icon: HomeIcon, exact: true },
      { name: 'Users', labelKey: 'users', href: '/admin/users', icon: UsersIcon },
      ...(process.env.NEXT_PUBLIC_PHONE_CONFIRMATION_UI_ENABLED==='true'?[{name:'Phone confirmations',labelKey:'phoneConfirmations',href:'/admin/phone-confirmations',icon:CheckCircleIcon}]:[]),
      { name: 'Pilots', labelKey: 'pilots', href: '/admin/pilots', icon: FlagIcon },
      { name: 'Schools', labelKey: 'schools', href: '/admin/schools', icon: BuildingLibraryIcon },
      { name: 'Activities', labelKey: 'activities', href: '/admin/activities', icon: CalendarIcon },
      { name: 'Activity library', labelKey: 'activityLibrary', href: '/admin/activity-library', icon: BookOpenIcon },
      { name: 'Import data', labelKey: 'importData', href: '/admin/imports', icon: ArrowDownTrayIcon },
      { name: 'Surveys', labelKey: 'surveys', href: '/admin/surveys', icon: ClipboardDocumentListIcon },
      ...(process.env.NEXT_PUBLIC_SURVEY_REVIEW_UI_ENABLED==='true'?[{name:'Survey English review',labelKey:'surveyReview',href:'/admin/survey-review',icon:DocumentTextIcon}]:[]),
      ...(process.env.NEXT_PUBLIC_SURVEY_OFFERS_UI_ENABLED==='true'?[{name:'School surveys',labelKey:'schoolSurveys',href:'/admin/survey-offers',icon:DocumentTextIcon}]:[]),
      { name: 'Media', labelKey: 'media', href: '/admin/media', icon: PhotoIcon },
      { name: 'Exports', labelKey: 'exports', href: '/admin/exports', icon: ArrowDownTrayIcon },
      { name: 'Reports', labelKey: 'reports', href: '/admin/reports', icon: DocumentChartBarIcon },
      { name: 'Analytics', labelKey: 'analytics', href: '/admin/analytics', icon: ChartPieIcon },
      { name:'Settings',labelKey:'settings',href:'/admin/settings',icon:Cog6ToothIcon },
    ],
    coordinator: [
      { name: 'Dashboard', labelKey: 'dashboard', href: '/coordinator/dashboard', icon: HomeIcon, exact: true },
      { name: 'Activities', labelKey: 'activities', href: '/coordinator/activities', icon: CalendarIcon },
      { name: 'Assign Activity', labelKey: 'assignActivity', href: '/coordinator/assign', icon: PlusCircleIcon },
      { name: 'Approvals', labelKey: 'approvals', href: '/coordinator/approvals', icon: CheckCircleIcon, badge: 'count' },
      { name: 'Volunteers', labelKey: 'volunteers', href: '/coordinator/volunteers', icon: UserGroupIcon },
      ...(process.env.NEXT_PUBLIC_PHONE_CONFIRMATION_UI_ENABLED==='true'?[{name:'Phone confirmations',labelKey:'phoneConfirmations',href:'/coordinator/phone-confirmations',icon:CheckCircleIcon}]:[]),
      { name: 'Schools', labelKey: 'schools', href: '/coordinator/schools', icon: AcademicCapIcon },
      { name: 'Surveys', labelKey: 'surveys', href: '/coordinator/surveys', icon: DocumentTextIcon },
      ...(process.env.NEXT_PUBLIC_SURVEY_REVIEW_UI_ENABLED==='true'?[{name:'Survey English review',labelKey:'surveyReview',href:'/coordinator/survey-review',icon:DocumentTextIcon}]:[]),
      ...(process.env.NEXT_PUBLIC_SURVEY_OFFERS_UI_ENABLED==='true'?[{name:'School surveys',labelKey:'schoolSurveys',href:'/coordinator/survey-offers',icon:DocumentTextIcon}]:[]),
      { name: 'Media', labelKey: 'media', href: '/coordinator/media', icon: PhotoIcon },
      { name: 'Exports', labelKey: 'exports', href: '/coordinator/exports', icon: ArrowDownTrayIcon },
    ],
    volunteer: [
      { name: 'Dashboard', labelKey: 'dashboard', href: '/volunteer/dashboard', icon: HomeIcon, exact: true },
      { name: 'My Activities', labelKey: 'myActivities', href: '/volunteer/activities', icon: CalendarIcon },
      { name: 'My Submissions', labelKey: 'mySubmissions', href: '/volunteer/surveys/submissions', icon: ClipboardDocumentListIcon },
      ...(process.env.NEXT_PUBLIC_SURVEY_REVIEW_UI_ENABLED==='true'?[{name:'Reviewed survey history',labelKey:'surveyReview',href:'/volunteer/survey-review',icon:DocumentTextIcon}]:[]),
      ...(process.env.NEXT_PUBLIC_SURVEY_OFFERS_UI_ENABLED==='true'?[{name:'School surveys',labelKey:'schoolSurveys',href:'/volunteer/survey-offers',icon:DocumentTextIcon}]:[]),
      { name: 'Feedback', labelKey: 'feedback', href: '/volunteer/surveys/volunteer', icon: ChatBubbleLeftIcon, badge: 'pending' },
    ],
    facilitator: [
      { name: 'Dashboard', labelKey: 'dashboard', href: '/volunteer/dashboard', icon: HomeIcon, exact: true },
      { name: 'My Activities', labelKey: 'myActivities', href: '/volunteer/activities', icon: CalendarIcon },
      { name: 'My Submissions', labelKey: 'mySubmissions', href: '/volunteer/surveys/submissions', icon: ClipboardDocumentListIcon },
      ...(process.env.NEXT_PUBLIC_SURVEY_REVIEW_UI_ENABLED==='true'?[{name:'Reviewed survey history',labelKey:'surveyReview',href:'/volunteer/survey-review',icon:DocumentTextIcon}]:[]),
      ...(process.env.NEXT_PUBLIC_SURVEY_OFFERS_UI_ENABLED==='true'?[{name:'School surveys',labelKey:'schoolSurveys',href:'/volunteer/survey-offers',icon:DocumentTextIcon}]:[]),
      { name: 'Feedback', labelKey: 'feedback', href: '/volunteer/surveys/volunteer', icon: ChatBubbleLeftIcon, badge: 'pending' },
    ],
  };

  const getBadgeCount = (item: NavigationItem) => {
    if (!item.badge) return null;
    if ((role === 'coordinator' || role === 'admin') && item.name === 'Approvals' && pendingData) {
      return (pendingData.pendingActivities || 0) + (pendingData.pendingPhotos || 0);
    }
    if ((role === 'volunteer' || role === 'facilitator') && item.name === 'Feedback' && volunteerPendingData) {
      return volunteerCountsFetching ? 0 : volunteerPendingData.pendingSurveys || 0;
    }
    return null;
  };

  const isActive = (href: string, exact?: boolean) => {
    const hrefWithLocale = `/${locale}${href}`;
    if (exact) return pathname === hrefWithLocale;
    return pathname.startsWith(hrefWithLocale);
  };

  const profileHref = `/${locale}/${role}/profile`;
  const displayName = user?.full_name || user?.name || user?.email || user?.phone || 'User';
  const secondaryText = user?.email || user?.phone || tLayout('viewProfileSettings');

  return (
    <div className="flex grow flex-col overflow-y-auto border-r border-gray-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
      {/* Logo */}
      <div className={`flex h-16 shrink-0 items-center border-b border-gray-100 dark:border-slate-800 ${collapsed ? 'justify-center px-3' : 'justify-between px-5'}`}>
        <div className="flex items-center gap-3">
          <div className="relative h-9 w-9 shrink-0">
            <Image
              src="/evergreen-mark.png"
              alt="Evergreen"
              fill
              sizes="36px"
              className="object-contain dark:brightness-150"
              priority
            />
          </div>
          {!collapsed && <span className="text-lg font-bold tracking-tight text-gray-900 dark:text-slate-100">
            Evergreen
          </span>}
        </div>
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="hidden rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-50 hover:text-green-700 lg:inline-flex dark:hover:bg-slate-900 dark:hover:text-green-400"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <span className="sr-only">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
            {collapsed ? <ChevronRightIcon className="h-5 w-5" /> : <ChevronLeftIcon className="h-5 w-5" />}
          </button>
        )}
      </div>

      {/* Role badge */}
      {!collapsed && <div className="px-5 pt-4 pb-2">
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize
          ${role === 'admin' ? 'bg-rose-50 text-rose-700' :
            role === 'coordinator' ? 'bg-blue-50 text-blue-700' :
            'bg-green-50 text-green-700'}`}>
          {role}
        </span>
      </div>}

      {/* Navigation */}
      <nav className={`flex flex-1 flex-col pb-4 ${collapsed ? 'px-2 pt-4' : 'px-3'}`}>
        <ul role="list" className="flex flex-1 flex-col gap-y-1">
          {navigation[role].filter(item=>early.visible||!earlyAccessPage(item.href)).map((item) => {
            const active = isActive(item.href, item.exact);
            const badgeCount = getBadgeCount(item);
            const hrefWithLocale = `/${locale}${item.href}`;

            return (
              <li key={item.name}>
                <Link
                  href={hrefWithLocale}
                  title={collapsed ? (tNav.has(item.labelKey) ? tNav(item.labelKey) : item.name) : undefined}
                  className={`
                    group flex items-center rounded-lg py-2.5 text-sm font-medium transition-all duration-150 ${collapsed ? 'justify-center px-2' : 'gap-x-3 px-3'}
                    ${active
                      ? 'bg-green-50 text-green-700 shadow-sm dark:bg-green-900/30 dark:text-green-300'
                      : 'text-gray-600 hover:text-green-700 hover:bg-gray-50 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-green-300'
                    }
                  `}
                >
                  <item.icon
                    className={`h-5 w-5 shrink-0 transition-colors ${
                      active ? 'text-green-600' : 'text-gray-400 group-hover:text-green-600'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="flex-1 truncate">{tNav.has(item.labelKey) ? tNav(item.labelKey) : item.name}</span>}
                  {badgeCount !== null && badgeCount > 0 && !collapsed && (
                    <span className={`
                      inline-flex items-center justify-center min-w-[20px] h-5 px-1.5
                      text-xs font-semibold rounded-full
                      ${active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}
                    `}>
                      {badgeCount}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Bottom user section */}
        <div className="mt-auto pt-4 border-t border-gray-100">
          {/* Profile and settings have separate destinations; no nested links. */}
          <div className={`flex items-center gap-1 rounded-lg px-3 py-2.5 mb-1 transition-all duration-150 group
            ${pathname === profileHref
              ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300'
              : 'text-gray-600 hover:text-green-700 hover:bg-gray-50 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-green-300'
            }`}>
            <Link href={profileHref} title={collapsed ? displayName : undefined}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600">
              <UserAvatar user={user} size="sm" />
              {!collapsed && <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate dark:text-slate-100">{displayName}</p>
                <p className="text-xs text-gray-400 truncate">{secondaryText}</p>
              </div>}
              {!collapsed && role !== 'admin' && <Cog6ToothIcon className="h-4 w-4 text-gray-300 group-hover:text-green-500 shrink-0" />}
            </Link>
            {!collapsed && role === 'admin' && <Link href={`/${locale}/admin/settings`}
              title={tNav('settings')} aria-label={tNav('settings')}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-green-100 hover:text-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-green-300">
              <Cog6ToothIcon className="h-4 w-4" />
            </Link>}
          </div>

          {/* Sign out */}
          <button
            onClick={logout}
            title={collapsed ? tNav('signOut') : undefined}
            className={`w-full flex items-center rounded-lg py-2.5 text-sm font-medium text-gray-500 hover:bg-red-50 hover:text-red-600 transition-all duration-150 dark:text-slate-400 dark:hover:bg-red-950/30 dark:hover:text-red-300 ${collapsed ? 'justify-center px-2' : 'gap-x-3 px-3'}`}
          >
            <ArrowRightOnRectangleIcon className="h-5 w-5 text-gray-400 group-hover:text-red-500" />
            {!collapsed && tNav('signOut')}
          </button>
        </div>
      </nav>
    </div>
  );
}

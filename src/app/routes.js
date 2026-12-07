import {
  ArrowLeftRight,
  CalendarCheck,
  ChartLine,
  Columns3,
  CreditCard,
  LayoutDashboard,
  Plane,
  Repeat,
  Settings,
  Target,
  TrendingUp,
} from 'lucide-react'

/** Every page of the app: where it lives and how it appears in the sidebar. */
export const navGroups = [
  {
    label: 'Overview',
    pages: [
      {
        path: '/',
        label: 'Dashboard',
        icon: LayoutDashboard,
      },
      {
        path: '/board',
        label: 'Budget board',
        icon: Columns3,
      },
      {
        path: '/review',
        label: 'Monthly review',
        icon: CalendarCheck,
      },
    ],
  },
  {
    label: 'Money',
    pages: [
      {
        path: '/transactions',
        label: 'Transactions',
        icon: ArrowLeftRight,
      },
      {
        path: '/accounts',
        label: 'Accounts & cards',
        icon: CreditCard,
      },
      {
        path: '/subscriptions',
        label: 'Subscriptions & bills',
        icon: Repeat,
      },
    ],
  },
  {
    label: 'Plans',
    pages: [
      {
        path: '/trips',
        label: 'Trips',
        icon: Plane,
      },
      {
        path: '/goals',
        label: 'Goals',
        icon: Target,
      },
      {
        path: '/investments',
        label: 'Investments',
        icon: TrendingUp,
      },
    ],
  },
  {
    label: 'Insights',
    pages: [
      {
        path: '/analytics',
        label: 'Analytics',
        icon: ChartLine,
      },
    ],
  },
]

export const settingsPage = {
  path: '/settings',
  label: 'Settings',
  icon: Settings,
}

export const allPages = [...navGroups.flatMap((g) => g.pages), settingsPage]

/** Pages that aren't in the sidebar, but still need a title in the top bar */
export const extraTitles = {
  '/transactions/import': 'Import transactions',
}

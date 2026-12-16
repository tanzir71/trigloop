import { createRoot } from 'react-dom/client'
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Outlet,
  useRouterState,
} from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { Workflow, Layers, Settings, Plug, Activity, SunMoon } from 'lucide-react'
import { Shell, Logo, SideNav, Stack, Button, Spinner, PageHeader } from '@trigloop/ui'
import '@trigloop/ui/tokens.css'

const nav = [
  { label: 'Workflows', href: '/workflows', icon: <Workflow size={17} /> },
  { label: 'Integrations', href: '/integrations', icon: <Layers size={17} /> },
  { label: 'Connections', href: '/connections', icon: <Plug size={17} /> },
  { label: 'Runs', href: '/runs', icon: <Activity size={17} /> },
  { label: 'Settings', href: '/settings', icon: <Settings size={17} /> },
  ...(import.meta.env.DEV ? [{ label: 'Gallery', href: '/__gallery' }] : []),
]
const pref = localStorage.getItem('tl-theme')
if (pref) document.documentElement.dataset.theme = pref
function App() {
  const path = useRouterState({ select: (s) => s.location.pathname })
  const [theme, setTheme] = useState(pref)
  function cycle() {
    const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light'
    if (next === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = next
    if (next === 'system') localStorage.removeItem('tl-theme')
    else localStorage.setItem('tl-theme', next)
    setTheme(next)
  }
  return (
    <Shell
      sidebar={
        <Stack gap={28}>
          <Logo mark={<img alt="" src="/mark.svg" width={32} height={32} />} />
          <SideNav items={nav} active={'/' + path.split('/')[1]} />
          <Button variant="ghost" onClick={cycle} iconLeft={<SunMoon size={16} />}>
            Theme · {theme ?? 'system'}
          </Button>
        </Stack>
      }
    >
      <Suspense fallback={<Spinner />}>
        <Outlet />
      </Suspense>
    </Shell>
  )
}
const root = createRootRoute({ component: App })
const gallery = import.meta.env.DEV ? lazy(() => import('./gallery/Gallery')) : null
const routes = nav
  .filter((n) => n.href !== '/__gallery')
  .map((n) =>
    createRoute({
      getParentRoute: () => root,
      path: n.href,
      component: () => <PageHeader title={n.label} />,
    }),
  )
const router = createRouter({
  routeTree: root.addChildren([
    ...routes,
    createRoute({
      getParentRoute: () => root,
      path: '/',
      component: () => <PageHeader title="Workflows" />,
    }),
    ...(gallery
      ? [createRoute({ getParentRoute: () => root, path: '/__gallery', component: gallery })]
      : []),
  ]),
})
const queryClient = new QueryClient()
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
)

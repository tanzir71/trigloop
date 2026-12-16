import { createRoot } from 'react-dom/client'
import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Outlet,
  useRouterState,
  useParams,
} from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useState, createContext, useContext } from 'react'
import { Workflow, Layers, Settings as SettingsIcon, Plug, Activity, SunMoon } from 'lucide-react'
import { Shell, Logo, SideNav, Stack, Button, Spinner } from '@trigloop/ui'
import '@trigloop/ui/tokens.css'
import './app.css'
import { Guard, SignIn, SignOut } from './routes/Account'
import { Workflows } from './routes/Workflows'
import { Editor } from './routes/Editor'
import { Runs, RunPage } from './routes/Runs'
import { Connections } from './routes/Connections'
import { Catalog, Integration } from './routes/Catalog'
import { ApprovalPage } from './routes/Approval'
import { Tokens, Audit } from './routes/Access'
import { Settings } from './routes/Settings'
const Theme = createContext({ theme: 'system', cycle: () => {} })

const nav = [
  { label: 'Workflows', href: '/workflows', icon: <Workflow size={17} /> },
  { label: 'Integrations', href: '/integrations', icon: <Layers size={17} /> },
  { label: 'Connections', href: '/connections', icon: <Plug size={17} /> },
  { label: 'Runs', href: '/runs', icon: <Activity size={17} /> },
  { label: 'Settings', href: '/settings', icon: <SettingsIcon size={17} /> },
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
    <Guard path={path}>
      {path === '/login' || path === '/signup' ? (
        <Outlet />
      ) : (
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
            <Theme.Provider value={{ theme: theme ?? 'system', cycle }}>
              <Outlet />
            </Theme.Provider>
          </Suspense>
        </Shell>
      )}
    </Guard>
  )
}
const root = createRootRoute({ component: App })
const gallery = import.meta.env.DEV ? lazy(() => import('./gallery/Gallery')) : null
function route(path: string, component: () => React.JSX.Element) {
  return createRoute({ getParentRoute: () => root, path, component })
}
const useRouteId = () => useParams({ strict: false }).id as string
const routes = [
  route('/login', () => <SignIn />),
  route('/signup', () => <SignIn signup />),
  route('/logout', () => <SignOut />),
  route('/workflows', Workflows),
  route('/workflows/$id', () => <Editor id={useRouteId()} />),
  route('/workflows/$id/runs', () => <Runs id={useRouteId()} />),
  route('/integrations', Catalog),
  route('/integrations/$id', () => <Integration id={useRouteId()} />),
  route('/connections', Connections),
  route('/runs', () => <Runs />),
  route('/runs/$id', () => <RunPage id={useRouteId()} />),
  route('/settings/tokens', Tokens),
  route('/settings/audit', Audit),
  route('/approve/$id', () => <ApprovalPage id={useRouteId()} />),
  route('/settings', () => <Settings {...useContext(Theme)} />),
]
const router = createRouter({
  routeTree: root.addChildren([
    ...routes,
    createRoute({
      getParentRoute: () => root,
      path: '/',
      component: Workflows,
    }),
    ...(gallery
      ? [createRoute({ getParentRoute: () => root, path: '/__gallery', component: gallery })]
      : []),
  ]),
})
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 10000 } },
})
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
)

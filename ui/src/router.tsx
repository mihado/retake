import { createHashHistory, createRootRoute, createRoute, createRouter, Outlet } from '@tanstack/react-router'
import { useLocation } from '@tanstack/react-router'
import { OldRedirect, SceneRoute } from './routes/ScenePage'
import { ItemRoute } from './routes/ItemPage'

const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: () => <OldRedirect />,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: OldRedirect,
})

function AnyRoute() {
  const loc = useLocation()
  const first = (location.hash || '').replace(/^#/, '').split('?')[0].split('/').filter(Boolean)[0] || ''
  void loc
  return first.startsWith('scene-') ? <SceneRoute /> : <ItemRoute />
}

const sceneRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$sid',
  component: AnyRoute,
})

const sceneSplatRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$sid/$',
  component: AnyRoute,
})

const catchAll = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$',
  component: OldRedirect,
})

const routeTree = rootRoute.addChildren([indexRoute, sceneRoute, sceneSplatRoute, catchAll])

export const router = createRouter({
  routeTree,
  history: createHashHistory(),
  defaultPreload: false,
})

;(window as unknown as { __router: typeof router }).__router = router

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

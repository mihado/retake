import { createHashHistory, createRootRoute, createRoute, createRouter, Outlet } from '@tanstack/react-router'
import { OldRedirect, SceneRoute } from './routes/ScenePage'

const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: () => <OldRedirect />,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: OldRedirect,
})

const sceneRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$sid',
  component: SceneRoute,
})

const sceneSplatRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$sid/$',
  component: SceneRoute,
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

import { Outlet, createRootRoute, createRoute } from "@tanstack/react-router";
import { AppShell } from "./app-shell";

const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: AppShell,
});

export const routeTree = rootRoute.addChildren([indexRoute]);

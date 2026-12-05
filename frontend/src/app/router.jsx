import { lazy, Suspense, useEffect } from "react";
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
} from "react-router";
import { useDispatch } from "react-redux";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { LoadingScreen } from "@/components/LoadingScreen";
import { bootstrapSession } from "@/features/auth/state/authThunk";

const Login = lazy(() => import("../features/auth/pages/Login"));
const Register = lazy(() => import("../features/auth/pages/Register"));
const ProjectsPage = lazy(() => import("@/features/projects/pages/ProjectsPage"));
const WorkspacePage = lazy(() => import("@/features/projects/pages/WorkspacePage"));

function withSuspense(element, label = "Loading...") {
  return (
    <Suspense fallback={<LoadingScreen label={label} />}>{element}</Suspense>
  );
}

function ProtectedRoute() {
  const { isloading, initialized, user } = useAuth();
  const location = useLocation();

  if (!initialized || isloading) {
    return <LoadingScreen label="Restoring your workspace" />;
  }

  return user ? (
    <Outlet />
  ) : (
    <Navigate to="/login" state={{ from: location }} replace />
  );
}

function GuestRoute() {
  const { isloading, initialized, user } = useAuth();
  const location = useLocation();

  if (!initialized || isloading) {
    return <LoadingScreen label="Checking your session" />;
  }

  const from = location.state?.from?.pathname || "/projects";
  return user ? <Navigate to={from} replace /> : <Outlet />;
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <GuestRoute />,
    children: [
      {
        index: true,
        path: "/login",
        element: withSuspense(<Login />, "Loading sign in"),
      },
      {
        path: "/register",
        element: withSuspense(<Register />, "Loading sign up"),
      },
    ],
  },
  {
    path: "/projects",
    element: <ProtectedRoute />,
    children: [
      {
        index: true,
        element: withSuspense(<ProjectsPage />, "Loading projects"),
      },
      {
        path: ":projectId",
        element: withSuspense(<WorkspacePage />, "Loading workspace"),
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/projects" replace />,
  },
]);

const AppRoutes = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(bootstrapSession());
  }, [dispatch]);

  return <RouterProvider router={router} />;
};

export default AppRoutes;

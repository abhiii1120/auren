import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
} from "react-router";
import Login from "../features/auth/pages/Login";
import Register from "../features/auth/pages/Register";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { LoadingScreen } from "@/components/LoadingScreen";
import ProjectsPage from "@/features/projects/pages/ProjectsPage";
import WorkspacePage from "@/features/projects/pages/WorkspacePage";
import { useDispatch } from "react-redux";
import { useEffect } from "react";
import { bootstrapSession } from "@/features/auth/state/authThunk";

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
        element: <Login />,
      },
      {
        path: "/register",
        element: <Register />,
      },
    ],
  },
  {
    path: "/projects",
    element: <ProtectedRoute />,
    children: [
      {
        index: true,
        element: <ProjectsPage />,
      },
      {
        path: ":projectId",
        element: <WorkspacePage />,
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

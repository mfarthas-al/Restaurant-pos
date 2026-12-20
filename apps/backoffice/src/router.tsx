import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router';
import { CodePage } from './pages/Code';
import { ForgotPasswordPage } from './pages/ForgotPassword';
import { ResetPasswordPage } from './pages/ResetPassword';
import { SignInPage } from './pages/SignIn';
import { WelcomePage } from './pages/Welcome';
import { session } from './session';

const root = createRootRoute({ component: () => <Outlet /> });

/** Screens for signed-in users only. */
const requireSignIn = () => {
  if (!session.me) throw redirect({ to: '/sign-in' });
};
/** Sign-in screens are skipped when already signed in. */
const skipWhenSignedIn = () => {
  if (session.me) throw redirect({ to: '/' });
};

const index = createRoute({
  getParentRoute: () => root,
  path: '/',
  beforeLoad: () => {
    requireSignIn();
    throw redirect({ to: '/welcome' }); // T8: users.manage → /users
  },
});
const signIn = createRoute({
  getParentRoute: () => root,
  path: '/sign-in',
  beforeLoad: skipWhenSignedIn,
  component: SignInPage,
});
const code = createRoute({
  getParentRoute: () => root,
  path: '/sign-in/code',
  beforeLoad: skipWhenSignedIn,
  component: CodePage,
});
const forgot = createRoute({
  getParentRoute: () => root,
  path: '/forgot-password',
  component: () => <ForgotPasswordPage />,
});
const recovery = createRoute({
  getParentRoute: () => root,
  path: '/recovery',
  component: () => <ForgotPasswordPage mode="recovery" />,
});
const reset = createRoute({
  getParentRoute: () => root,
  path: '/reset-password',
  component: ResetPasswordPage,
});
const welcome = createRoute({
  getParentRoute: () => root,
  path: '/welcome',
  beforeLoad: requireSignIn,
  component: WelcomePage,
});

export const routes = {
  root,
  index,
  signIn,
  code,
  forgot,
  recovery,
  reset,
  welcome,
  requireSignIn,
};

export function buildRouter(extra: ReturnType<typeof createRoute>[] = []) {
  const tree = root.addChildren([index, signIn, code, forgot, recovery, reset, welcome, ...extra]);
  return createRouter({ routeTree: tree, defaultPreload: false });
}

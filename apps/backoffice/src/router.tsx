import {
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  useRouterState,
} from '@tanstack/react-router';
import { CodePage } from './pages/Code';
import { ForgotPasswordPage } from './pages/ForgotPassword';
import { ResetPasswordPage } from './pages/ResetPassword';
import { SignInPage } from './pages/SignIn';
import { UsersPage } from './pages/Users';
import { WelcomePage } from './pages/Welcome';
import { session } from './session';

/** /signin/reset asks for the email; the emailed link adds #token=… and the same address sets the new password. */
function ResetRoute() {
  const hash = useRouterState({ select: (st) => st.location.hash });
  return new URLSearchParams(hash.replace(/^#/, '')).get('token') ? (
    <ResetPasswordPage key={hash} />
  ) : (
    <ForgotPasswordPage />
  );
}

const root = createRootRoute({ component: () => <Outlet /> });

/** Screens for signed-in users only. */
const requireSignIn = () => {
  if (!session.me) throw redirect({ to: '/signin' });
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
    throw redirect({ to: session.can('users.manage') ? '/users' : '/welcome' });
  },
});
const signIn = createRoute({
  getParentRoute: () => root,
  path: '/signin',
  beforeLoad: skipWhenSignedIn,
  component: SignInPage,
});
const code = createRoute({
  getParentRoute: () => root,
  path: '/signin/code',
  beforeLoad: skipWhenSignedIn,
  component: CodePage,
});
const forgot = createRoute({
  getParentRoute: () => root,
  path: '/signin/reset',
  // The emailed link carries the token in the fragment: /signin/reset#token=… (doc 18).
  component: ResetRoute,
});
const recovery = createRoute({
  getParentRoute: () => root,
  path: '/signin/recover',
  component: () => <ForgotPasswordPage mode="recovery" />,
});
const users = createRoute({
  getParentRoute: () => root,
  path: '/users',
  beforeLoad: () => {
    requireSignIn();
    if (!session.can('users.manage')) throw redirect({ to: '/welcome' });
  },
  component: UsersPage,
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
  welcome,
  requireSignIn,
};

export function buildRouter(extra: ReturnType<typeof createRoute>[] = []) {
  const tree = root.addChildren([index, signIn, code, forgot, recovery, welcome, users, ...extra]);
  return createRouter({ routeTree: tree, defaultPreload: false });
}

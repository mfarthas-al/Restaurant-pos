import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { buildRouter } from './router';
import { session } from './session';
import '@fontsource-variable/inter';
import './styles.css';

const router = buildRouter();
session.subscribe(() => void router.invalidate());

await session.load().catch(() => session.set(null));
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { queryClient } from '@/lib/queryClient';
import { routes } from '@/routes';
import { startDiscordActivityHandshake } from '@/discord/discordSdk';
import '@/styles/global.css';

const router = createBrowserRouter(routes);

// The SDK is initialized once per Activity iframe. A normal web preview has
// no Discord RPC transport, so it deliberately skips this handshake.
void startDiscordActivityHandshake();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

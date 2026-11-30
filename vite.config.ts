import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

declare const process: { env: Record<string, string | undefined> };

const [githubOwner, githubRepository] = process.env.GITHUB_REPOSITORY?.split('/') ?? [];
const isUserOrOrganizationSite =
  githubOwner &&
  githubRepository?.toLowerCase() === `${githubOwner.toLowerCase()}.github.io`;
const base =
  process.env.GITHUB_ACTIONS === 'true' && githubRepository && !isUserOrOrganizationSite
    ? `/${githubRepository}/`
    : '/';

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
  },
});

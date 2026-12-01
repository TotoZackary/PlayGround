import { defineConfig } from 'vite';

// The deployed preview is served through the OMGithub tunnel, which forwards the
// public hostname to this local server. Allow those hosts while keeping the
// default localhost access for health checks.
export default defineConfig({
  base: './',
  preview: {
    allowedHosts: ['.omgithub.com', '.ondev.store', 'localhost', '127.0.0.1'],
  },
});

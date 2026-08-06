import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
  manifest_version: 3,
  name: 'YouTube Hot Subs',
  description:
    'Abone olduğun kanalların son 1–7 günde en çok izlenen videolarını listeler. API key gerekmez.',
  version: '1.0.0',
  icons: {
    '16': 'icons/icon16.png',
    '48': 'icons/icon48.png',
    '128': 'icons/icon128.png',
  },
  action: {
    default_popup: 'src/popup/popup.html',
    default_title: 'YouTube Hot Subs',
    default_icon: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
  },
  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['https://www.youtube.com/*'],
      js: ['src/content/content.ts'],
      run_at: 'document_idle',
    },
  ],
  permissions: ['storage', 'tabs', 'scripting'],
  host_permissions: ['https://www.youtube.com/*'],
  web_accessible_resources: [
    {
      resources: ['src/dashboard/dashboard.html'],
      matches: ['https://www.youtube.com/*'],
    },
  ],
})

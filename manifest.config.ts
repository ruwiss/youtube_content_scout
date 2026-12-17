import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
  manifest_version: 3,
  default_locale: 'en',
  name: '__MSG_extName__',
  description: '__MSG_extDescription__',
  version: '1.0.0',
  icons: {
    '16': 'icons/icon16.png',
    '48': 'icons/icon48.png',
    '128': 'icons/icon128.png',
  },
  action: {
    default_title: '__MSG_extName__',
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
  // Save-thumbnail button on hovered covers. IIFE so it needs no web-accessible files.
  content_scripts: [
    {
      matches: ['https://www.youtube.com/*'],
      js: ['src/content/thumb-saver.iife.ts'],
      run_at: 'document_idle',
    },
  ],
  permissions: ['storage', 'unlimitedStorage', 'scripting', 'contextMenus'],
  host_permissions: ['https://www.youtube.com/*'],
})

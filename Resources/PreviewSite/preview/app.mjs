import {createOfflineSource} from './source.mjs';
import {startChat} from '../sea-v2/emotion-sea/visual/connected.mjs';

const originalFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.origin !== location.origin) throw new TypeError('离线预览不连接外部服务');
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({code: 'offline_preview', message: '这一版是离线预览'}),
      {status: 403, headers: {'Content-Type': 'application/json'}});
  }
  return originalFetch(input, options);
};

const badge = document.createElement('span');
badge.className = 'lynxden-offline-badge';
badge.textContent = '离线预览';
document.body.append(badge);

const app = await startChat({sending: false, editing: false, features: null, source: createOfflineSource()});
if (!app) throw new Error('离线界面未能启动');
globalThis.__lynxdenPreview = app;
await app.navigation.navigate('home');

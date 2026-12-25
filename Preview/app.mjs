import {createOfflineSource} from './source.mjs';
import {mountVisualChat} from '../sea-v2/emotion-sea/visual/chat/controller.mjs';
import {mountShell} from '../sea-v2/emotion-sea/visual/shell/shell.mjs';
import {createVisualNavigation} from '../sea-v2/emotion-sea/visual/shared/navigation.mjs';
import {preferenceState} from '../sea-v2/emotion-sea/visual/shared/preference-state.mjs';
import {restoreTheme,mountThemeHotspot} from '../sea-v2/emotion-sea/visual/chat/theme-hotspot.mjs';
import {createNotice} from '../sea-v2/emotion-sea/visual/shared/notice.mjs';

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

const root = document.documentElement;
restoreTheme();
const device = 'phone';
root.dataset.device = device;
root.dataset.depth = '1';
const state = preferenceState(), source = createOfflineSource();
const notices = createNotice(document.querySelector('.sea-v2-notice'));
const notify = text => notices.show(text);
const onTheme = () => { root.dataset.theme = root.dataset.theme === 'harbor' ? 'light' : 'harbor'; };
let navigation;
const navigate = (id, ...args) => {
  if (id === 'work') { notify('离线预览暂不连接工作窗。'); return false; }
  return navigation?.navigate(id, ...args) ?? false;
};
const shell = mountShell({host: document.querySelector('#visual-root'), device,
  theme: root.dataset.theme, state, onTheme, navigate});
const app = mountVisualChat({host: shell.chatHost, device, source, onTheme, notify, navigate});
navigation = createVisualNavigation({shell, device, source, state, notify, onTheme,
  onDraft: text => {
    const field = app.composer?.field;
    if (!field || field.value.trim()) return false;
    field.value = text;
    field.dispatchEvent(new Event('input', {bubbles: true}));
    return true;
  }});
const hotspot = mountThemeHotspot({onTheme});
globalThis.__lynxdenPreview = {...app, navigation};
await navigation.navigate('home');
app.ready.catch(error => {
  console.error('Offline sample chat failed to load', error);
  notify('示例聊天暂时没能打开，请重新打开 App。');
});
addEventListener('pagehide', event => {
  if (event.persisted) return;
  hotspot.dispose(); notices.dispose(); navigation.dispose(); app.dispose(); source.dispose(); shell.dispose();
}, {once: true});

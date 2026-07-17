const { contextBridge, ipcRenderer } = require('electron');

let pushState = {
  isNativeWrapper: true,
  platform: 'mac',
  permission: typeof Notification !== 'undefined' ? Notification.permission : 'default',
  token: null,
  apnsToken: null,
  apnsEnvironment: null,
};

const pushStateEventName = 'clickin-native-push-state';
const googleEventName = 'clickin-native-google-signin';
const openConversationEventName = 'clickin-native-open-conversation';

const dispatchPushState = (nextState = {}) => {
  pushState = {
    ...pushState,
    ...nextState,
    isNativeWrapper: true,
    platform: 'mac',
  };

  window.localStorage.setItem('clickin_native_push_state', JSON.stringify(pushState));
  window.dispatchEvent(new CustomEvent(pushStateEventName, { detail: pushState }));
};

const dispatchPendingConversation = (conversationId) => {
  if (!conversationId) return;
  try {
    window.localStorage.setItem('clickin_pending_conversation', conversationId);
  } catch (error) {
    console.warn('Failed to store pending conversation for mac wrapper', error);
  }

  window.dispatchEvent(new CustomEvent(openConversationEventName, {
    detail: { conversationId },
  }));
};

ipcRenderer.on('clickin:push-state', (_event, state) => {
  dispatchPushState(state);
});

ipcRenderer.on('clickin:open-conversation', (_event, payload) => {
  dispatchPendingConversation(payload?.conversationId || null);
});

window.addEventListener('DOMContentLoaded', () => {
  document.documentElement.classList.add('clickin-native-wrapper', 'clickin-mac-wrapper');
  dispatchPushState({
    permission: typeof Notification !== 'undefined' ? Notification.permission : 'default',
  });
  ipcRenderer.send('clickin:push-state-requested');
});

contextBridge.exposeInMainWorld('ClickinMac', {
  isNativeWrapper: () => true,
  getNotificationPermissionStatus: () => pushState.permission || 'default',
  getFcmToken: () => '',
  openExternalGoogleSignIn: () => {
    ipcRenderer.send('clickin:open-external-google-sign-in');
    return true;
  },
  requestNotificationPermission: () => {
    if (typeof Notification === 'undefined' || typeof Notification.requestPermission !== 'function') {
      dispatchPushState({ permission: 'denied' });
      return;
    }

    Notification.requestPermission().then((permission) => {
      dispatchPushState({ permission });
      ipcRenderer.send('clickin:notification-permission-changed', permission);
      if (permission === 'granted') {
        ipcRenderer.send('clickin:show-local-notification', {
          senderName: 'Clickdin',
          body: 'Notifications are now enabled for your Mac.',
          conversationId: null,
        });
      }
    }).catch((error) => {
      console.warn('Mac notification permission request failed', error);
      dispatchPushState({ permission: 'default' });
    });
  },
  showLocalNotification: (senderName, body, conversationId) => {
    ipcRenderer.send('clickin:show-local-notification', {
      senderName,
      body,
      conversationId: conversationId || null,
    });
  },
});

window.addEventListener(googleEventName, () => {
  // Native Google Sign-In is intentionally not provided on macOS.
});

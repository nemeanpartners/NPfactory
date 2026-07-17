const { app, BrowserWindow, Notification, ipcMain, shell, systemPreferences } = require('electron');
const path = require('node:path');

const APP_URL = 'https://clickin-183235851520.asia-southeast1.run.app';
const APP_NAME = 'Clickdin';
const CHROME_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';

let mainWindow;
let isQuitting = false;
let notificationPermission = 'default';
let pendingConversationId = null;

app.name = APP_NAME;
app.setName(APP_NAME);
app.userAgentFallback = CHROME_USER_AGENT;

const isAllowedPopupUrl = (urlString) => {
  if (urlString === 'about:blank') {
    return true;
  }

  try {
    const { host } = new URL(urlString);
    return [
      'accounts.google.com',
      'apis.google.com',
      'firebaseapp.com',
      'googleapis.com',
      'gstatic.com',
      'securetoken.googleapis.com',
      'identitytoolkit.googleapis.com',
      'clickin-183235851520.asia-southeast1.run.app',
      'clickdin.qld.one',
      'localhost',
    ].some((allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`));
  } catch {
    return false;
  }
};

const sendPushState = () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('clickin:push-state', {
    isNativeWrapper: true,
    platform: 'mac',
    permission: notificationPermission,
    token: null,
    apnsToken: null,
    apnsEnvironment: null,
  });
};

const dispatchPendingConversation = () => {
  if (!mainWindow || mainWindow.isDestroyed() || !pendingConversationId) return;
  mainWindow.webContents.send('clickin:open-conversation', {
    conversationId: pendingConversationId,
  });
  pendingConversationId = null;
};

const focusMainWindow = () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
};

const createMainWindow = () => {
  const preloadPath = path.join(__dirname, 'preload.js');
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 1180,
    minHeight: 760,
    title: APP_NAME,
    backgroundColor: '#070D1D',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: false,
      nodeIntegration: false,
      nativeWindowOpen: true,
      spellcheck: true,
      backgroundThrottling: false,
      partition: 'persist:clickdin',
    },
  });

  mainWindow.webContents.setUserAgent(CHROME_USER_AGENT);

  const { session } = mainWindow.webContents;
  session.setPermissionCheckHandler((_webContents, permission) => {
    if (permission === 'notifications' || permission === 'media') {
      return true;
    }
    return false;
  });

  session.setPermissionRequestHandler(async (_webContents, permission, callback, details) => {
    if (permission === 'notifications') {
      notificationPermission = 'granted';
      callback(true);
      sendPushState();
      return;
    }

    if (permission === 'media') {
      const mediaTypes = Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
      let cameraGranted = true;
      let microphoneGranted = true;

      if (mediaTypes.includes('video')) {
        cameraGranted = await systemPreferences.askForMediaAccess('camera');
      }

      if (mediaTypes.includes('audio')) {
        microphoneGranted = await systemPreferences.askForMediaAccess('microphone');
      }

      callback(cameraGranted && microphoneGranted);
      return;
    }

    callback(false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!isAllowedPopupUrl(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }

    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 520,
        height: 720,
        autoHideMenuBar: true,
        backgroundColor: '#FFFFFF',
        webPreferences: {
          preload: preloadPath,
          contextIsolation: true,
          sandbox: false,
          nodeIntegration: false,
          nativeWindowOpen: true,
          backgroundThrottling: false,
          partition: 'persist:clickdin',
        },
      },
    };
  });

  mainWindow.webContents.on('did-create-window', (childWindow) => {
    childWindow.webContents.setUserAgent(CHROME_USER_AGENT);
  });

  mainWindow.webContents.on('did-finish-load', () => {
    sendPushState();
    dispatchPendingConversation();
    if (!mainWindow.isVisible()) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error('Clickdin mac wrapper failed to load URL', {
      errorCode,
      errorDescription,
      validatedURL,
    });
  });

  mainWindow.on('close', (event) => {
    if (isQuitting) {
      return;
    }

    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.loadURL(APP_URL);
};

ipcMain.on('clickin:notification-permission-changed', (_event, permission) => {
  notificationPermission = permission || 'default';
  sendPushState();
});

ipcMain.on('clickin:open-external-google-sign-in', () => {
  const signInUrl = new URL('/login?desktopSignIn=google', APP_URL).toString();
  shell.openExternal(signInUrl);
});

ipcMain.on('clickin:push-state-requested', () => {
  sendPushState();
});

ipcMain.on('clickin:show-local-notification', (_event, payload) => {
  const senderName = payload?.senderName || APP_NAME;
  const body = payload?.body || '';
  const conversationId = payload?.conversationId || null;

  if (!Notification.isSupported()) {
    return;
  }

  const notification = new Notification({
    title: `Message from ${senderName}`,
    body,
    silent: false,
  });

  notification.on('click', () => {
    if (conversationId) {
      pendingConversationId = conversationId;
    }
    focusMainWindow();
    dispatchPendingConversation();
  });

  notification.show();
});

app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    } else {
      focusMainWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

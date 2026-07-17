export interface NativePushState {
  isNativeWrapper: boolean;
  platform?: 'android' | 'ios' | 'mac';
  permission: NotificationPermission;
  token: string | null;
  apnsToken?: string | null;
  apnsEnvironment?: 'development' | 'production' | null;
}

export interface NativeGoogleSignInResult {
  idToken: string | null;
  error: string | null;
}

interface NativeBridgeApi {
  isNativeWrapper: () => boolean;
  getNotificationPermissionStatus: () => NotificationPermission;
  getFcmToken: () => string;
  requestNotificationPermission: () => void;
  openExternalGoogleSignIn?: () => boolean | void;
  openExternalBrowser?: (url: string) => boolean | void;
  showLocalNotification: (
    senderName: string,
    body: string,
    conversationId?: string | null,
  ) => void;
  signInWithGoogle?: (forceAccountPicker?: boolean) => void;
  signInWithNativeGoogle?: (forceAccountPicker?: boolean) => Promise<NativeGoogleSignInResult>;
  signOutFromGoogle?: () => void;
  pollGoogleSignInResult?: () => void;
}

declare global {
  interface Window {
    ClickinAndroid?: NativeBridgeApi;
    ClickinIOS?: NativeBridgeApi;
    ClickinMac?: NativeBridgeApi;
  }
}

const nativePushStorageKey = 'clickin_native_push_state';
const nativePushEventName = 'clickin-native-push-state';
const nativeGoogleResultStorageKey = 'clickin_native_google_signin_result';

const getNativePlatform = (): 'android' | 'ios' | 'mac' | null => {
  if (typeof window === 'undefined') return null;

  try {
    if (window.ClickinMac?.isNativeWrapper?.()) {
      return 'mac';
    }

    if (window.ClickinIOS?.isNativeWrapper?.()) {
      return 'ios';
    }

    if (window.ClickinAndroid?.isNativeWrapper?.()) {
      return 'android';
    }
  } catch {
    return null;
  }

  return null;
};

const getNativeBridge = (): NativeBridgeApi | null => {
  const platform = getNativePlatform();
  if (platform === 'android') return window.ClickinAndroid || null;
  if (platform === 'ios') return window.ClickinIOS || null;
  if (platform === 'mac') return window.ClickinMac || null;
  return null;
};

const getStoredNativePushState = (): NativePushState => {
  if (typeof window === 'undefined') {
    return { isNativeWrapper: false, permission: 'default', token: null, apnsToken: null, apnsEnvironment: null };
  }

  const raw = localStorage.getItem(nativePushStorageKey);
  if (!raw) {
    return { isNativeWrapper: false, permission: 'default', token: null, apnsToken: null, apnsEnvironment: null };
  }

  try {
    const parsed = JSON.parse(raw) as NativePushState;
    return {
      isNativeWrapper: !!parsed.isNativeWrapper,
      platform: parsed.platform || undefined,
      permission: parsed.permission || 'default',
      token: parsed.token || null,
      apnsToken: parsed.apnsToken || null,
      apnsEnvironment: parsed.apnsEnvironment || null,
    };
  } catch {
    return { isNativeWrapper: false, permission: 'default', token: null, apnsToken: null, apnsEnvironment: null };
  }
};

export const isNativeWrapper = (): boolean => getNativePlatform() !== null;

export const isNativeAndroidWrapper = (): boolean => getNativePlatform() === 'android';

export const isNativeIOSWrapper = (): boolean => getNativePlatform() === 'ios';

export const isNativeMacWrapper = (): boolean => getNativePlatform() === 'mac';

export const getCurrentNativePlatform = (): 'android' | 'ios' | 'mac' | null => getNativePlatform();

export const supportsNativeGoogleSignIn = (): boolean => {
  const bridge = getNativeBridge();
  return !!bridge?.signInWithGoogle;
};

export const openNativeExternalBrowser = (url: string): boolean => {
  const bridge = getNativeBridge();
  if (!isNativeWrapper() || !bridge?.openExternalBrowser || !url) {
    return false;
  }

  try {
    return bridge.openExternalBrowser(url) !== false;
  } catch (error) {
    console.warn('Failed to open external browser in native wrapper:', error);
    return false;
  }
};

export const openNativeBrowserGoogleSignIn = (): boolean => {
  const bridge = getNativeBridge();
  if (!bridge?.openExternalGoogleSignIn) {
    return false;
  }

  try {
    return bridge.openExternalGoogleSignIn() !== false;
  } catch (error) {
    console.warn('Failed to open external Google sign-in in native wrapper:', error);
    return false;
  }
};

const writeNativePushState = (state: NativePushState) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(nativePushStorageKey, JSON.stringify(state));
};

const readStoredNativeGoogleResult = (): NativeGoogleSignInResult | null => {
  if (typeof window === 'undefined') return null;

  const readRaw = (raw: string | null) => {
    if (!raw) return null;
    try {
      return normalizeNativeGoogleResult(JSON.parse(raw) as NativeGoogleSignInResult);
    } catch {
      return null;
    }
  };

  const fromLocal = readRaw(window.localStorage.getItem(nativeGoogleResultStorageKey));
  if (fromLocal) return fromLocal;

  return readRaw(window.sessionStorage.getItem(nativeGoogleResultStorageKey));
};

const clearStoredNativeGoogleResult = () => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(nativeGoogleResultStorageKey);
  window.sessionStorage.removeItem(nativeGoogleResultStorageKey);
};

export const getNativePushState = (): NativePushState => {
  if (!isNativeWrapper()) {
    return getStoredNativePushState();
  }

  const bridge = getNativeBridge();
  const storedState = getStoredNativePushState();
  const permission = bridge?.getNotificationPermissionStatus?.() || storedState.permission || 'default';
  const tokenFromNative = bridge?.getFcmToken?.();
  const platform = getNativePlatform() || storedState.platform;
  const token = tokenFromNative && tokenFromNative.length > 0 ? tokenFromNative : storedState.token;
  const nativeWindow = typeof window !== 'undefined'
    ? (window as Window & {
        __clickinNativeApnsToken?: string;
        __clickinNativeApnsEnvironment?: 'development' | 'production';
      })
    : null;
  const apnsToken = nativeWindow?.__clickinNativeApnsToken || storedState.apnsToken || null;
  const apnsEnvironment = nativeWindow?.__clickinNativeApnsEnvironment || storedState.apnsEnvironment || null;

  const state = {
    isNativeWrapper: true,
    platform,
    permission,
    token,
    apnsToken,
    apnsEnvironment,
  } satisfies NativePushState;

  writeNativePushState(state);
  return state;
};

export const getNativeNotificationPermissionStatus = (): NotificationPermission => {
  return getNativePushState().permission;
};

export const getNativeFcmToken = (): string | null => {
  return getNativePushState().token;
};

export const requestNativeNotificationPermission = (): Promise<NotificationPermission> => {
  return new Promise((resolve) => {
    const bridge = getNativeBridge();
    if (!isNativeWrapper() || !bridge) {
      resolve('denied');
      return;
    }

    const onState = (event: Event) => {
      const customEvent = event as CustomEvent<NativePushState>;
      const state = customEvent.detail;
      if (state?.isNativeWrapper) {
        writeNativePushState(state);
        window.removeEventListener(nativePushEventName, onState as EventListener);
        resolve(state.permission);
      }
    };

    window.addEventListener(nativePushEventName, onState as EventListener, { once: true });
    bridge.requestNotificationPermission();

    window.setTimeout(() => {
      window.removeEventListener(nativePushEventName, onState as EventListener);
      resolve(getNativeNotificationPermissionStatus());
    }, 2500);
  });
};

export const showNativeLocalNotification = (
  senderName: string,
  body: string,
  conversationId?: string | null,
) => {
  const bridge = getNativeBridge();
  if (!isNativeWrapper() || !bridge) return;

  try {
    bridge.showLocalNotification(senderName, body, conversationId || null);
  } catch (error) {
    console.warn('Failed to trigger native local notification:', error);
  }
};

export const subscribeToNativePushState = (
  callback: (state: NativePushState) => void,
): (() => void) => {
  const listener = (event: Event) => {
    const customEvent = event as CustomEvent<NativePushState>;
    if (!customEvent.detail) return;
    writeNativePushState(customEvent.detail);
    callback(customEvent.detail);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(nativePushEventName, listener as EventListener);
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(nativePushEventName, listener as EventListener);
    }
  };
};

const normalizeNativeGoogleResult = (
  detail: NativeGoogleSignInResult | null | undefined,
): NativeGoogleSignInResult | null => {
  if (!detail || typeof detail !== 'object') {
    return null;
  }

  const idToken = typeof detail.idToken === 'string' && detail.idToken.length > 0
    ? detail.idToken
    : null;
  const error = typeof detail.error === 'string' && detail.error.length > 0
    ? detail.error
    : null;

  if (!idToken && !error) {
    return null;
  }

  return { idToken, error };
};

const readPendingNativeGoogleResult = (): NativeGoogleSignInResult | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  const windowResult = normalizeNativeGoogleResult(
    (window as Window & { __clickinNativeGoogleResult?: NativeGoogleSignInResult }).__clickinNativeGoogleResult,
  );
  if (windowResult) {
    return windowResult;
  }

  return readStoredNativeGoogleResult();
};

export const signOutFromNativeGoogle = (): void => {
  const bridge = getNativeBridge();
  if (!isNativeWrapper() || !bridge?.signOutFromGoogle) {
    return;
  }

  try {
    bridge.signOutFromGoogle();
  } catch (error) {
    console.warn('Failed to sign out from native Google session:', error);
  }

  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(nativeGoogleResultStorageKey);
    (window as Window & {
      __clickinNativeGoogleResult?: NativeGoogleSignInResult;
      __clickinNativeGoogleSignInInFlight?: boolean;
    }).__clickinNativeGoogleResult = undefined;
    (window as Window & { __clickinNativeGoogleSignInInFlight?: boolean }).__clickinNativeGoogleSignInInFlight = false;
  }
};

export const signInWithNativeGoogle = (
  options?: { forceAccountPicker?: boolean },
): Promise<NativeGoogleSignInResult> => {
  const bridge = getNativeBridge();
  const forceAccountPicker = options?.forceAccountPicker !== false;

  if (isNativeWrapper() && bridge?.signInWithNativeGoogle) {
    return bridge.signInWithNativeGoogle(forceAccountPicker);
  }

  return new Promise((resolve, reject) => {
    if (!isNativeWrapper() || !bridge?.signInWithGoogle) {
      reject(new Error('Native Google sign-in is not available.'));
      return;
    }

    let settled = false;
    let pollTimer: number | null = null;
    let timeoutTimer: number | null = null;
    let nativePollTimer: number | null = null;

    const cleanup = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (timeoutTimer !== null) {
        window.clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
      if (nativePollTimer !== null) {
        window.clearInterval(nativePollTimer);
        nativePollTimer = null;
      }
      window.removeEventListener('clickin-native-google-signin', listener as EventListener);
      if (typeof window !== 'undefined') {
        (window as Window & { __clickinNativeGoogleSignInInFlight?: boolean }).__clickinNativeGoogleSignInInFlight = false;
      }
    };

    const finish = (handler: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      handler();
    };

    const consumeResult = (
      detail: NativeGoogleSignInResult | null | undefined,
      allowEmpty = false,
    ): boolean => {
      if (settled) {
        return true;
      }

      const normalized = normalizeNativeGoogleResult(detail);
      if (!normalized) {
        return allowEmpty;
      }

      clearStoredNativeGoogleResult();

      if (normalized.error) {
        finish(() => reject(new Error(normalized.error!)));
        return true;
      }

      if (!normalized.idToken) {
        finish(() => reject(new Error('Google sign-in did not return an ID token.')));
        return true;
      }

      finish(() => resolve(normalized));
      return true;
    };

    const existingResult = readPendingNativeGoogleResult();
    if (existingResult && consumeResult(existingResult)) {
      return;
    }

    function listener(event: Event) {
      const customEvent = event as CustomEvent<NativeGoogleSignInResult>;
      consumeResult(customEvent.detail);
    }

    window.addEventListener('clickin-native-google-signin', listener as EventListener);

    try {
      bridge.signInWithGoogle(forceAccountPicker);
    } catch (error) {
      finish(() => reject(error instanceof Error ? error : new Error('Native Google sign-in failed to start.')));
      return;
    }

    pollTimer = window.setInterval(() => {
      consumeResult(readPendingNativeGoogleResult(), true);
    }, 150);

    nativePollTimer = window.setInterval(() => {
      try {
        bridge.pollGoogleSignInResult?.();
      } catch {
        // Ignore bridge polling errors and keep waiting for native delivery.
      }
    }, 500);

    timeoutTimer = window.setTimeout(() => {
      if (consumeResult(readPendingNativeGoogleResult())) {
        return;
      }
      finish(() => reject(new Error('Google sign-in timed out. Please try again.')));
    }, 90000);
  });
};

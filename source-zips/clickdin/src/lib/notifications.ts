/**
 * Browser Notifications Utility
 * Uses the Web Notification API to show local alerts when new messages arrive.
 */

import {
  getNativeNotificationPermissionStatus,
  isNativeWrapper,
  requestNativeNotificationPermission,
  showNativeLocalNotification,
} from './nativeBridge';

// Key for saving notification toggle in localStorage
const STORAGE_KEY = 'chat_notifications_enabled';

/**
 * Checks if the Web Notification API is supported by the client browser.
 */
export const isNotificationSupported = (): boolean => {
  if (isNativeWrapper()) return true;
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  
  try {
    // Access permission getter to ensure it does not throw an "Illegal constructor" or other exception
    const perm = window.Notification.permission;
    return typeof window.Notification === 'function';
  } catch (e) {
    console.warn("Notification API is present but not constructible/accessible in this environment:", e);
    return false;
  }
};

/**
 * Checks whether notifications are turned on in settings and permitted by the browser.
 */
export const areNotificationsEnabled = (): boolean => {
  if (!isNotificationSupported()) return false;
  
  // We default to 'true' if the user hasn't explicitly disabled it
  const isEnabledInStorage = localStorage.getItem(STORAGE_KEY) !== 'false';
  const isPermittedByBrowser = getNotificationPermissionStatus() === 'granted';
  
  return isEnabledInStorage && isPermittedByBrowser;
};

/**
 * Gets the raw setting value from LocalStorage.
 * Defaults to true.
 */
export const getNotificationSetting = (): boolean => {
  return localStorage.getItem(STORAGE_KEY) !== 'false';
};

export const getNotificationPermissionStatus = (): NotificationPermission => {
  if (isNativeWrapper()) {
    return getNativeNotificationPermissionStatus();
  }

  if (!isNotificationSupported()) {
    return 'default';
  }

  try {
    return Notification.permission;
  } catch (error) {
    console.warn("Failed to retrieve notification permission:", error);
    return 'default';
  }
};

/**
 * Updates the user's notification preference in settings and requests browser permission if switching on.
 */
export const setNotificationSetting = async (enabled: boolean): Promise<boolean> => {
  localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');

  if (enabled && isNotificationSupported()) {
    if (getNotificationPermissionStatus() === 'granted') {
      return true;
    }
    const permission = await requestNotificationPermission();
    return permission === 'granted';
  }

  return enabled;
};

/**
 * Triggers the browser's standard prompt for notification permission.
 */
export const requestNotificationPermission = async (): Promise<NotificationPermission> => {
  if (!isNotificationSupported()) return 'denied';

  if (isNativeWrapper()) {
    return requestNativeNotificationPermission();
  }
  
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch (error) {
    console.error("Failed to request notification permission:", error);
    return 'default';
  }
};

interface NotificationOptions {
  body?: string;
  icon?: string;
  tag?: string;
  data?: any;
}

/**
 * Plays a clean, pleasant synthetic "ding" sound using the Web Audio API.
 * This is completely self-contained and does not rely on any static files,
 * ensuring high reliability in any browser context.
 */
export const playDingSound = () => {
  if (typeof window === 'undefined') return;
  
  Promise.resolve().then(() => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (typeof AudioContextClass !== 'function') return;
      
      const ctx = new AudioContextClass();
      
      // Resume if state is suspended
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gainNode = ctx.createGain();
      
      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      // Setup soft crystal chime pitch and overtone
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, ctx.currentTime); // A5 (musical chime note)
      
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1320, ctx.currentTime); // E6 (complementary perfect fifth)
      
      // Smooth chime envelope: 10ms crisp attack, 600ms acoustic tail
      gainNode.gain.setValueAtTime(0, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      
      osc1.start(ctx.currentTime);
      osc2.start(ctx.currentTime);
      
      osc1.stop(ctx.currentTime + 0.6);
      osc2.stop(ctx.currentTime + 0.6);
    } catch (error) {
      console.warn("Failed to play notification chime sound:", error);
    }
  }).catch(e => console.warn("Unhandled audio error:", e));
};

/**
 * Fires a desktop notification with the specified title and options if enabled.
 * Also plays a sweet audio chime/ding if notifications are permitted and enabled.
 */
export const triggerNotification = (title: string, options: NotificationOptions = {}) => {
  if (!areNotificationsEnabled()) return;
  
  Promise.resolve().then(() => {
    try {
      if (isNativeWrapper()) {
        showNativeLocalNotification(
          title,
          options.body || '',
          options.data?.conversationId || null,
        );
        return;
      }

      // Play the sweet chime ding
      playDingSound();

      const defaultIcon = '/logo.svg'; // fallback app icon or logo
      
      // Create notification
      if (isNotificationSupported() && typeof Notification === 'function') {
        try {
          const notification = new Notification(title, {
            body: options.body,
            icon: options.icon || defaultIcon,
            tag: options.tag || 'new-message',
            ...options,
          } as any);
          
          // Focus tab on notification click
          notification.onclick = (e) => {
            e.preventDefault();
            window.focus();
            notification.close();
          };
        } catch (innerError) {
          console.warn("Notification constructor threw an error:", innerError);
        }
      }
    } catch (e) {
      console.warn("Failed to trigger browser Notification instance:", e);
    }
  }).catch(e => console.warn("Unhandled notification error:", e));
};

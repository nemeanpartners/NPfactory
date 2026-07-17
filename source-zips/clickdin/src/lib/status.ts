import { UserProfile } from '../types';

/**
 * Checks if a user is online.
 * Considers them online only if their status is 'online' AND they have been active in the last 5 minutes.
 * This handles cases where they closed the app unexpectedly (e.g. crash, tab close without unload).
 */
export const isUserOnline = (user?: UserProfile | null): boolean => {
  if (!user || user.status !== 'online') return false;
  if (!user.lastActive) return false;
  
  try {
    let date: Date;
    if (typeof user.lastActive.toDate === 'function') {
      date = user.lastActive.toDate();
    } else if (user.lastActive instanceof Date) {
      date = user.lastActive;
    } else if (user.lastActive.seconds) {
      date = new Date(user.lastActive.seconds * 1000);
    } else {
      date = new Date(user.lastActive);
    }
    
    // 5 minutes = 300,000 ms
    return (Date.now() - date.getTime()) < 300000;
  } catch (e) {
    console.error("Error evaluating online status:", e);
    return false;
  }
};

/**
 * Formats the user's last active time into a detailed "last seen X mins/hours ago" description.
 */
export const getLastSeenText = (user?: UserProfile | null): string => {
  if (!user) return 'Offline';
  if (isUserOnline(user)) return 'Active Now';
  if (!user.lastActive) return 'Offline';
  
  try {
    let date: Date;
    if (typeof user.lastActive.toDate === 'function') {
      date = user.lastActive.toDate();
    } else if (user.lastActive instanceof Date) {
      date = user.lastActive;
    } else if (user.lastActive.seconds) {
      date = new Date(user.lastActive.seconds * 1000);
    } else {
      date = new Date(user.lastActive);
    }

    const diffMs = Date.now() - date.getTime();
    if (diffMs < 0) return 'Just now'; // handle potential minor future clock skew

    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) {
      return 'Last seen just now';
    }
    if (diffMins < 60) {
      return `Last seen ${diffMins} ${diffMins === 1 ? 'min' : 'mins'} ago`;
    }

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) {
      return `Last seen ${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
    }

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) {
      return 'Last seen yesterday';
    }
    if (diffDays < 7) {
      return `Last seen ${diffDays} days ago`;
    }

    return `Last seen on ${date.toLocaleDateString()}`;
  } catch (e) {
    console.error("Error formatting last seen text:", e);
    return 'Offline';
  }
};

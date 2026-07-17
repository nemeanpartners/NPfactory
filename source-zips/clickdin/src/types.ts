export interface UserSubscription {
  status: 'active' | 'inactive';
  paymentDate: number;
  renewalDate: number;
  sessionId?: string;
}

export interface UserProfile {
  uid?: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  lastNameEditAt?: any; // Firestore Timestamp
  email: string;
  photoURL: string;
  status?: 'online' | 'offline';
  lastActive?: any;
  subscription?: UserSubscription;
  isPro?: boolean;
}

export interface FriendRequest {
  id?: string;
  from: string;
  to: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: any;
}

export interface Conversation {
  id?: string;
  participants: string[];
  updatedAt: any;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageStatus?: 'sent' | 'read';
  lastMessageMediaData?: boolean;
  lastMessageAudioData?: boolean;
}

export interface Message {
  id?: string;
  senderId: string;
  text?: string;
  audioData?: string;
  mediaData?: string;
  stickerId?: string;
  stickerData?: string;
  reactions?: Record<string, string>;
  status: 'sent' | 'read';
  createdAt: any;
  replyToText?: string;
  replyToSenderName?: string;
  replyToId?: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
  };
}

export type EventStatus = 'draft' | 'active' | 'archived';

export type CaptureVisualState =
  | 'disconnected'
  | 'connected'
  | 'waiting'
  | 'receiving'
  | 'uploading'
  | 'synced'
  | 'paused'
  | 'ended'
  | 'error';

export type UploadStatus = 'queued' | 'uploading' | 'completed' | 'failed';
export type QueueStatus = 'pending' | 'uploading' | 'completed' | 'failed';

export interface Profile {
  id: string;
  fullName: string;
  email: string;
  studioName?: string;
  avatarUrl?: string;
  defaultCameraModel?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface EventRecord {
  id: string;
  photographerId: string;
  name: string;
  description?: string;
  eventDate: string;
  location?: string;
  photographerName: string;
  coverImage?: string;
  status: EventStatus;
  slug: string;
  isPublic: boolean;
  isDemo: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface GalleryRecord {
  id: string;
  photographerId: string;
  eventId: string;
  title: string;
  slug: string;
  description?: string;
  eventDate: string;
  coverImage?: string;
  isPublic: boolean;
  isPublished: boolean;
  hasPassword: boolean;
  downloadsEnabled: boolean;
  isArchived: boolean;
  photoCount: number;
  accentTone?: string;
  isDemo: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PhotoRecord {
  id: string;
  photographerId: string;
  eventId: string;
  galleryId: string;
  originalFilename: string;
  internalFilename: string;
  storagePath: string;
  thumbnailPath: string;
  fileSize: number;
  mimeType: string;
  uploadStatus: UploadStatus;
  isGalleryPublic: boolean;
  isDemo: boolean;
  capturedAt: string;
  createdAt: unknown;
}

export interface CaptureSessionRecord {
  id: string;
  photographerId: string;
  galleryId: string;
  deviceName: string;
  cameraModel: string;
  status: CaptureVisualState;
  receivedCount: number;
  uploadedCount: number;
  failedCount: number;
  startedAt: unknown;
  endedAt?: string;
  updatedAt: unknown;
}

export interface UploadQueueRecord {
  id: string;
  photographerId: string;
  galleryId: string;
  eventId: string;
  photoId: string;
  filename: string;
  fileSize: number;
  mimeType: string;
  status: QueueStatus;
  attempts: number;
  errorMessage?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface GalleryAnalyticRecord {
  id: string;
  photographerId: string;
  galleryId: string;
  eventType: 'view' | 'download' | 'share';
  photoId?: string;
  createdAt: unknown;
}

export interface CompanionKey {
  id: string;
  label: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface CompanionIngestEvent {
  id: string;
  photographerId: string;
  galleryId: string;
  photoId: string;
  filename: string;
  cameraModel: string;
  deviceName: string;
  fileSize: number;
  mimeType: string;
  storagePath: string;
  thumbnailPath: string;
  capturedAt: string;
  receivedAt: string;
  status: 'received' | 'duplicate';
}

export type AdminSection =
  | 'overview'
  | 'events'
  | 'galleries'
  | 'capture'
  | 'transfers'
  | 'settings';

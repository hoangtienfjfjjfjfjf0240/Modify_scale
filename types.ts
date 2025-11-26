export enum AppMode {
  BATCH_STUDIO = 'BATCH_STUDIO',
  IMAGE_EDIT = 'IMAGE_EDIT',
  SEARCH_GROUNDING = 'SEARCH_GROUNDING',
  THINKING = 'THINKING',
  CHAT_BOT = 'CHAT_BOT'
}

export enum Sender {
  USER = 'USER',
  AI = 'AI'
}

export interface Message {
  id: string;
  sender: Sender;
  text: string;
  imageUrl?: string;
  groundingChunks?: any[];
  isError?: boolean;
  timestamp: number;
}

export type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
export type BatchModel = 'gemini-3-pro-image-preview' | 'gemini-2.5-flash-image';
export type BatchSubMode = 'VARIATION' | 'MOCKUP' | 'HISTORY';
export type MockupType = 'SCREENSHOT' | 'ICON';

export interface BatchItem {
  id: string;
  prompt: string;
  status: 'pending' | 'generating' | 'completed' | 'error';
  imageUrl?: string;
}

export interface HistoryItem {
  id: string;
  prompt: string;
  image_data: string;
  mode: string;
  ratio: string;
  created_at: string;
}

export type ImageSize = '1K' | '2K' | '4K';
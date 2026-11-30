export type Group = {
  cursor?: number;
  unread?: number;
  lastIncoming?: number;
  lastRead?: number;
  id: string;
  name: string;
  avatar?: string;
  allowed?: boolean;
  preview?: string | null;
  updated?: number | null;
  kind?: "group" | "direct";
};
export type Member = {
  id: string;
  name: string;
  number?: string;
  avatar?: string;
};
export type Mention = {
  start: number;
  length: number;
  recipient: string;
  name?: string;
};
export type Upload = { id: string; name: string; mime: string; size: number };
export type SendOptions = {
  replyTo?: string;
  uploads?: string[];
  mentions?: Mention[];
  preview?: { url: string; title: string; description?: string };
};
export type SharedFile = {
  id: string;
  name: string;
  mime: string;
  size: number;
  url: string;
  photoId?: string;
};
export type Message = {
  groupId?: string;
  saved?: boolean;
  quote?: {
    id: string | null;
    author: string;
    name: string;
    body: string;
    timestamp: number;
  } | null;
  reactions?: {
    emoji: string;
    count: number;
    mine: boolean;
    people: string[];
  }[];
  id: string;
  sender: string;
  senderName?: string;
  senderAvatar?: string;
  body: string;
  timestamp: number;
  outgoing: number;
  expires: number | null;
  photos?: {
    id: string;
    url: string;
    thumbnailUrl?: string;
    originalUrl?: string;
    originalMime?: string;
    width: number;
    height: number;
  }[];
  mentions?: Mention[];
  textStyles?: { start: number; length: number; style: string }[];
  previews?: {
    url: string;
    title: string;
    description?: string;
    image?: string;
  }[];
  files?: SharedFile[];
};

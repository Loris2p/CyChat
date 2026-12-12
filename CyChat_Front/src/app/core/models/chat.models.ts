export type Role = 'ADMIN' | 'MEMBER';

export interface User {
  id: string;
  pseudo: string;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface Server {
  id: string;
  name: string;
  myRole: Role;
  createdAt: string;
}

export interface Channel {
  id: string;
  serverId: string;
  name: string;
  createdAt: string;
}

export interface Member {
  user: User;
  role: Role;
  joinedAt: string;
}

export interface Message {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  createdAt: string;
}

export interface MessagePage {
  items: Message[];
  nextCursor?: string | null;
}
export interface InviteCode {
  code: string;
}

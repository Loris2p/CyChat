import { Observable } from 'rxjs';
import { Channel, InviteCode, Member, Message, MessagePage, Role, Server, User } from '../models/chat.models';

export abstract class ChatDataService {
  //GET /users/me
  abstract getCurrentUser(): Observable<User>;

  //GET /servers
  abstract getMyServers(): Observable<Server[]>;

  //GET /servers/{serverId}/channels
  abstract getChannels(serverId: string): Observable<Channel[]>;

  //GET /servers/{serverId}/members
  abstract getMembers(serverId: string): Observable<Member[]>;

  //GET /channels/{channelId}/messages
  abstract getMessages(
    channelId: string,
    before?: string | null,
    limit?: number,
  ): Observable<MessagePage>;

  //GET /users?ids=...
  abstract getUsersByIds(ids: string[]): Observable<User[]>;

  //GET /presence/servers/{serverId}
  abstract getOnlineUserIds(serverId: string): Observable<string[]>;

  //POST /servers
  abstract createServer(name: string): Observable<Server>;

  //POST /servers/join
  abstract joinServer(inviteCode: string): Observable<Server>;

  //GET /servers/{serverId}/invite
  abstract getServerInvite(serverId: string): Observable<InviteCode>;

  //POST /servers/{serverId}/invite
  abstract regenerateServerInvite(serverId: string): Observable<InviteCode>;

  //POST /channels/{channelId}/messages
  abstract sendMessage(channelId: string, content: string): Observable<Message>;
  //PATCH /messages/{messageId}
  abstract updateMessage(messageId: string, content: string): Observable<Message>;

  //DELETE /messages/{messageId}
  abstract deleteMessage(messageId: string): Observable<void>;

  //POST /servers/{serverId}/channels
  abstract createChannel(serverId: string, name: string): Observable<Channel>;

  //PATCH /channels/{channelId}
  abstract renameChannel(channelId: string, name: string): Observable<Channel>;

  //DELETE /channels/{channelId}
  abstract deleteChannel(channelId: string): Observable<void>;

  //POST /servers/{serverId}/leave
  abstract leaveServer(serverId: string): Observable<void>;

  //PATCH /users/me
  abstract updateProfile(payload: { pseudo?: string; avatarUrl?: string | null }): Observable<User>;

  //PATCH /servers/{serverId}/members/{userId}
  abstract updateMemberRole(serverId: string, userId: string, role: Role): Observable<Member>;

  //DELETE /servers/{serverId}/members/{userId}
  abstract removeMember(serverId: string, userId: string): Observable<void>;
}

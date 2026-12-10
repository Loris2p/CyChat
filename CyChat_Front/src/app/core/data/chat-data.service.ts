import { Observable } from 'rxjs';
import { Channel, Member, Message, MessagePage, Server, User } from '../models/chat.models';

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
  abstract getMessages(channelId: string, before?: string | null, limit?: number): Observable<MessagePage>;

  //GET /users?ids=... 
  abstract getUsersByIds(ids: string[]): Observable<User[]>;

  //GET /presence/servers/{serverId}
  abstract getOnlineUserIds(serverId: string): Observable<string[]>;

  //POST /servers 
  abstract createServer(name: string): Observable<Server>;

  //POST /servers/join 
  abstract joinServer(inviteCode: string): Observable<Server>;

  //POST /channels/{channelId}/messages
  abstract sendMessage(channelId: string, content: string): Observable<Message>;
}
import { Component, computed, input } from '@angular/core';
import { Member, Role } from '../core/models/chat.models';
import { Avatar } from '../avatar/avatar';

interface MemberView {
  member: Member;
  online: boolean;
  isMe: boolean;
}

interface MemberGroup {
  role: Role;
  label: string;
  items: MemberView[];
}

const GROUPS: { role: Role; label: string }[] = [
  { role: 'ADMIN', label: 'Administrateurs' },
  { role: 'MEMBER', label: 'Membres' },
];


@Component({
  selector: 'member-list',
  imports: [Avatar],
  templateUrl: './member-list.html',
  styleUrl: './member-list.css',
  host: {
    role: 'complementary',
    'aria-label': 'Membres',
  },
})
export class MemberList {
  readonly members = input.required<Member[]>();
  readonly onlineUserIds = input<string[]>([]);
  readonly currentUserId = input<string | null>(null);
  readonly loading = input(false);
  readonly failed = input(false);

  protected readonly groups = computed<MemberGroup[]>(() => {
    const online = new Set(this.onlineUserIds());
    const me = this.currentUserId();

    return GROUPS.map(({ role, label }) => ({
      role,
      label,
      items: this.members()
        .filter((member) => member.role === role)
        .map((member): MemberView => ({
          member,
          online: online.has(member.user.id),
          isMe: member.user.id === me,
        }))
        .sort(
          (a, b) =>
            Number(b.online) - Number(a.online) ||
            a.member.user.pseudo.localeCompare(b.member.user.pseudo, 'fr', { sensitivity: 'base' }),
        ),
    })).filter((group) => group.items.length > 0);
  });
}
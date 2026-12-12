import { Component, computed, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroShieldCheck, heroShieldExclamation, heroUserMinus } from '@ng-icons/heroicons/outline';
import { Member, Role } from '../core/models/chat.models';
import { Avatar } from '../avatar/avatar';

interface MemberView {
  member: Member;
  online: boolean;
  isMe: boolean;
  canManage: boolean;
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
  imports: [Avatar, NgIcon],
  providers: [provideIcons({ heroShieldCheck, heroShieldExclamation, heroUserMinus })],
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
  readonly isAdmin = input(false);

  readonly roleChangeRequested = output<{ userId: string; role: Role }>();
  readonly removeRequested = output<string>();

  protected readonly groups = computed<MemberGroup[]>(() => {
    const online = new Set(this.onlineUserIds());
    const me = this.currentUserId();
    const admin = this.isAdmin();

    return GROUPS.map(({ role, label }) => ({
      role,
      label,
      items: this.members()
        .filter((member) => member.role === role)
        .map((member): MemberView => ({
          member,
          online: online.has(member.user.id),
          isMe: member.user.id === me,
          canManage: admin && member.user.id !== me,
        }))
        .sort(
          (a, b) =>
            Number(b.online) - Number(a.online) ||
            a.member.user.pseudo.localeCompare(b.member.user.pseudo, 'fr', { sensitivity: 'base' }),
        ),
    })).filter((group) => group.items.length > 0);
  });
}
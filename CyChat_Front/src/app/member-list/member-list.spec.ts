import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Member } from '../core/models/chat.models';
import { MemberList } from './member-list';

describe('MemberList', () => {
  let component: MemberList;
  let fixture: ComponentFixture<MemberList>;

  const members: Member[] = [
    {
      user: { id: 'u1', pseudo: 'Alice', createdAt: '2026-12-10T00:00:00Z' },
      role: 'ADMIN',
      joinedAt: '2026-12-10T00:00:00Z',
    },
    {
      user: { id: 'u2', pseudo: 'Bob', createdAt: '2026-12-10T00:00:00Z' },
      role: 'MEMBER',
      joinedAt: '2026-12-10T00:00:00Z',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MemberList],
    }).compileComponents();

    fixture = TestBed.createComponent(MemberList);
    fixture.componentRef.setInput('members', []);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('hides management actions when not admin', () => {
    fixture.componentRef.setInput('members', members);
    fixture.componentRef.setInput('currentUserId', 'u2');
    fixture.componentRef.setInput('isAdmin', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.action-btn').length).toBe(0);
  });

  it('shows promote and kick actions for other members when admin and emits events', () => {
    const roleSpy = vi.fn();
    const removeSpy = vi.fn();
    component.roleChangeRequested.subscribe(roleSpy);
    component.removeRequested.subscribe(removeSpy);

    fixture.componentRef.setInput('members', members);
    fixture.componentRef.setInput('currentUserId', 'u1');
    fixture.componentRef.setInput('isAdmin', true);
    fixture.detectChanges();

    const promoteBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Promouvoir Bob administrateur"]',
    ) as HTMLButtonElement | null;
    const kickBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Exclure Bob"]',
    ) as HTMLButtonElement | null;
    const selfBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Exclure Alice"]',
    ) as HTMLButtonElement | null;

    expect(promoteBtn).toBeTruthy();
    expect(kickBtn).toBeTruthy();
    expect(selfBtn).toBeNull();

    promoteBtn!.click();
    kickBtn!.click();

    expect(roleSpy).toHaveBeenCalledWith({ userId: 'u2', role: 'ADMIN' });
    expect(removeSpy).toHaveBeenCalledWith('u2');
  });
});

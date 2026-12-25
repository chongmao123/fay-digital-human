import type { UserAccount } from '@/types/auth';
import type { ScopeOwner } from '@/types/digitalHuman';
import { loadAuthSession } from './storage';

interface OwnedItem {
  ownerType: ScopeOwner;
  ownerUserId?: string;
}

export function canEditItem(user: UserAccount | null | undefined, item: OwnedItem) {
  return !!user && (user.role === 'admin' || (item.ownerType === 'user' && item.ownerUserId === user.id));
}

/** 限制“我的”列表和关联选择器的显示范围。接口仍需自行校验读写权限。 */
export function visibleItems<T extends OwnedItem>(items: T[]): T[] {
  const user = loadAuthSession()?.user;
  return items.filter((item) => item.ownerType === 'system' || canEditItem(user, item));
}

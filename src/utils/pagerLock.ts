import type PagerView from 'react-native-pager-view';

let activePager: PagerView | null = null;
let modalBlocked = false;

export function registerTabPager(pager: PagerView | null): void {
  activePager = pager;
}

export function setTabPagerModalBlocked(blocked: boolean): void {
  modalBlocked = blocked;
  activePager?.setScrollEnabled(!blocked);
}

/**
 * Non-blocking Directional Lock: called from native ScrollView's onScrollBeginDrag
 * so vertical scrolling is NEVER intercepted, while horizontal tab paging stays locked
 * until the finger lifts.
 */
export function lockTabPagerDuringVerticalScroll(): void {
  if (!modalBlocked) {
    activePager?.setScrollEnabled(false);
  }
}

export function unlockTabPagerAfterVerticalScroll(): void {
  activePager?.setScrollEnabled(!modalBlocked);
}

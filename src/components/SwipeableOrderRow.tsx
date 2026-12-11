import {Check, Trash2} from 'lucide-react';
import {type ReactNode, useRef, useState} from 'react';
import {
  clampSwipeOffset,
  detectSwipeDirectionLock,
  isInteractiveSwipeElement,
  resolveSwipeOutcome,
  SWIPE_CHECK_THRESHOLD_PX,
  SWIPE_REMOVE_THRESHOLD_PX,
  type SwipeAxisLock,
} from '../lib/swipeGesture';

interface SwipeableOrderRowProps {
  children: ReactNode;
  isChecked: boolean;
  itemName: string;
  onToggleCheck: () => void;
  onRemove: () => void;
  testId?: string;
  className?: string;
}

interface ActiveSwipeSession {
  pointerId: number;
  startX: number;
  startY: number;
  lock: SwipeAxisLock;
}

export function SwipeableOrderRow({
  children,
  isChecked,
  itemName,
  onToggleCheck,
  onRemove,
  testId,
  className = '',
}: SwipeableOrderRowProps) {
  const sessionRef = useRef<ActiveSwipeSession | null>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const resetGesture = (target?: EventTarget | null, pointerId?: number) => {
    sessionRef.current = null;
    setIsDragging(false);
    setOffsetX(0);
    if (
      target &&
      typeof pointerId === 'number' &&
      'releasePointerCapture' in target &&
      typeof (target as HTMLElement).releasePointerCapture === 'function'
    ) {
      try {
        (target as HTMLElement).releasePointerCapture(pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractiveSwipeElement(e.target)) return;
    sessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lock: 'pending',
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const dx = e.clientX - session.startX;
    const dy = e.clientY - session.startY;

    if (session.lock === 'pending') {
      const nextLock = detectSwipeDirectionLock(dx, dy);
      if (nextLock === 'vertical') {
        sessionRef.current = null;
        return;
      }
      if (nextLock === 'pending') return;
      session.lock = 'horizontal';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Synthetic pointer events in tests may not support capture
      }
    }

    if (session.lock === 'horizontal') {
      setOffsetX(clampSwipeOffset(dx));
    }
  };

  const handlePointerFinish = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const finalDx =
      session.lock === 'horizontal'
        ? clampSwipeOffset(e.clientX - session.startX)
        : 0;
    const outcome =
      session.lock === 'horizontal' ? resolveSwipeOutcome(finalDx) : 'none';

    resetGesture(e.currentTarget, e.pointerId);

    if (outcome === 'check') {
      onToggleCheck();
    } else if (outcome === 'remove') {
      onRemove();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    resetGesture(e.currentTarget, e.pointerId);
  };

  const showRightAction = offsetX > 6;
  const showLeftAction = offsetX < -6;
  const checkReady = offsetX >= SWIPE_CHECK_THRESHOLD_PX;
  const removeReady = offsetX <= -SWIPE_REMOVE_THRESHOLD_PX;

  return (
    <div
      data-testid={testId}
      data-swipe-state={
        checkReady ? 'check-ready' : removeReady ? 'remove-ready' : 'idle'
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerFinish}
      onPointerCancel={handlePointerCancel}
      style={{touchAction: 'pan-y'}}
      aria-label={`${itemName} row — swipe right to check, swipe left to remove`}
      className={`relative overflow-hidden rounded-xl select-none ${className}`}
    >
      {/* Left-side emerald check reveal (visible when swiping right) */}
      {showRightAction && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center justify-start gap-2 rounded-xl px-4 text-xs font-bold text-white transition-opacity duration-150 ${
            checkReady ? 'bg-emerald-600 opacity-100' : 'bg-emerald-500/85 opacity-85'
          }`}
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{isChecked ? 'Uncheck' : 'In trolley'}</span>
        </div>
      )}

      {/* Right-side red remove reveal (visible when swiping left) */}
      {showLeftAction && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center justify-end gap-2 rounded-xl px-4 text-xs font-bold text-white transition-opacity duration-150 ${
            removeReady ? 'bg-red-600 opacity-100' : 'bg-red-500/85 opacity-85'
          }`}
        >
          <span>Remove</span>
          <Trash2 className="h-4 w-4 shrink-0" />
        </div>
      )}

      <div
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
        }}
        className={`relative z-10 ${
          isDragging ? '' : 'transition-transform duration-200 ease-out'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

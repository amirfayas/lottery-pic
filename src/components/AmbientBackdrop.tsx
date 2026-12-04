import { useEffect, useRef } from 'react';

interface AmbientBackdropProps {
  workflowState: 'idle' | 'consent' | 'analyzing' | 'ready' | 'error';
  reducedMotion: boolean;
  theme: 'light' | 'dark';
}

export function AmbientBackdrop({ workflowState, reducedMotion, theme }: AmbientBackdropProps) {
  const primaryGlowRef = useRef<HTMLDivElement>(null);
  const secondaryGlowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion) return;

    let targetX = 0.5;
    let targetY = 0.35;
    let currentX = 0.5;
    let currentY = 0.35;
    let rafId = 0;

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX / Math.max(1, window.innerWidth);
      targetY = e.clientY / Math.max(1, window.innerHeight);
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.065;
      currentY += (targetY - currentY) * 0.065;

      if (primaryGlowRef.current) {
        const px = (currentX - 0.5) * 140;
        const py = (currentY - 0.5) * 110;
        primaryGlowRef.current.style.transform = `translate3d(${px}px, ${py}px, 0)`;
      }
      if (secondaryGlowRef.current) {
        const sx = (0.5 - currentX) * 90;
        const sy = (0.5 - currentY) * 80;
        secondaryGlowRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  const isFocused = workflowState === 'analyzing' || workflowState === 'ready';
  const isDark = theme === 'dark';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Subtle architectural coordinate grid */}
      <div
        className={isDark ? 'absolute inset-0 opacity-[0.03]' : 'absolute inset-0 opacity-[0.04]'}
        style={{
          backgroundImage: isDark
            ? 'linear-gradient(to right, rgba(148,163,184,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.6) 1px, transparent 1px)'
            : 'linear-gradient(to right, rgba(100,116,139,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.45) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Primary cyan/blue cursor-reactive ambient wash */}
      <div
        ref={primaryGlowRef}
        className="absolute -top-48 left-1/4 h-[620px] w-[620px] rounded-full transition-opacity duration-500 will-change-transform"
        style={{
          opacity: isFocused ? 0.35 : 0.8,
          background: isDark
            ? 'radial-gradient(circle, rgba(56, 189, 248, 0.14) 0%, rgba(37, 99, 235, 0.06) 42%, transparent 72%)'
            : 'radial-gradient(circle, rgba(14, 165, 233, 0.12) 0%, rgba(59, 130, 246, 0.05) 42%, transparent 72%)',
        }}
      />

      {/* Secondary controlled violet ambient lighting */}
      <div
        ref={secondaryGlowRef}
        className="absolute -bottom-48 right-1/5 h-[560px] w-[560px] rounded-full transition-opacity duration-500 will-change-transform"
        style={{
          opacity: isFocused ? 0.25 : 0.7,
          background: isDark
            ? 'radial-gradient(circle, rgba(139, 92, 246, 0.11) 0%, rgba(59, 130, 246, 0.04) 48%, transparent 74%)'
            : 'radial-gradient(circle, rgba(139, 92, 246, 0.09) 0%, rgba(56, 189, 248, 0.04) 48%, transparent 74%)',
        }}
      />
    </div>
  );
}

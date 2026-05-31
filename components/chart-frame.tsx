'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ResponsiveContainer } from 'recharts';

const initialChartDimension = { width: 1, height: 1 };

type ChartFrameProps = {
  children: ReactNode;
  className: string;
  placeholder?: ReactNode;
};

type StableResponsiveContainerProps = {
  children: ReactNode;
};

export function StableResponsiveContainer({ children }: StableResponsiveContainerProps) {
  return (
    <ResponsiveContainer
      width="100%"
      height="100%"
      minWidth={0}
      initialDimension={initialChartDimension}
    >
      {children}
    </ResponsiveContainer>
  );
}

export function ChartFrame({ children, className, placeholder }: ChartFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const frame = frameRef.current;

    if (!frame) {
      return;
    }

    const updateReadiness = () => {
      const { height, width } = frame.getBoundingClientRect();
      setIsReady(width > 0 && height > 0);
    };

    updateReadiness();

    const observer = new ResizeObserver(updateReadiness);
    observer.observe(frame);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frameRef} className={`min-w-0 ${className}`}>
      {isReady
        ? children
        : (placeholder ?? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Graphique en chargement...
            </div>
          ))}
    </div>
  );
}

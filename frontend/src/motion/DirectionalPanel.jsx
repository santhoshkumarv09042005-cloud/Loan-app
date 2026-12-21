import React from 'react';
import { AnimatePresence, m } from 'motion/react';
import { directionVariants } from './config';

/**
 * Keeps the incoming panel in normal flow and overlays the outgoing panel
 * briefly, so height does not collapse during a tab change.
 */
export default function DirectionalPanel({
  panelKey,
  direction = 1,
  className = '',
  innerClassName = '',
  children,
}) {
  return (
    <div className={`tab-panel-stage ${className}`.trim()}>
      <AnimatePresence initial={false} custom={direction} mode="popLayout">
        <m.div
          key={panelKey}
          custom={direction}
          variants={directionVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className={`page-transition-layer page-transition-layer--enter ${innerClassName}`.trim()}
        >
          {children}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

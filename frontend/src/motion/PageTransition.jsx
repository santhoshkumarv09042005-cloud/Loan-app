import React from 'react';
import { AnimatePresence, m } from 'motion/react';
import { pageVariants } from './config';

/** Direction-aware transition for top-level workspace pages. */
export default function PageTransition({ pageKey, direction = 1, children }) {
  return (
    <div className="page-transition-host">
      <AnimatePresence initial={false} custom={direction} mode="popLayout">
        <m.div
          key={pageKey}
          custom={direction}
          variants={pageVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className="page-transition-layer page-transition-layer--enter"
        >
          {children}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

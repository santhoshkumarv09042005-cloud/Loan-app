import React from 'react';
import { createPortal } from 'react-dom';

/**
 * Dialogs rendered inside a transformed page transition layer lose their
 * fixed positioning. Portaling them to <body> keeps them viewport-anchored.
 */
export default function ModalPortal({ children }) {
  if (typeof document === 'undefined') return children;
  return createPortal(children, document.body);
}

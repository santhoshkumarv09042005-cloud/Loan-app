import React, { useRef, useState } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { GripVertical } from 'lucide-react';
import { springs } from './config';

function ReorderRow({ id, index, total, item, onMove, getId, renderItem, label }) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const movedRef = useRef(false);

  function onHandleKeyDown(event) {
    let nextIndex = null;
    if (event.key === 'ArrowUp') nextIndex = index - 1;
    else if (event.key === 'ArrowDown') nextIndex = index + 1;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = total - 1;
    if (nextIndex === null || nextIndex === index || nextIndex < 0 || nextIndex >= total) return;
    event.preventDefault();
    onMove(index, nextIndex);
  }

  return (
    <Reorder.Item
      as="div"
      value={id}
      dragListener={false}
      dragControls={controls}
      dragElastic={0}
      dragMomentum={false}
      onDragStart={() => {
        movedRef.current = true;
        setDragging(true);
      }}
      onDragEnd={() => setDragging(false)}
      data-dragging={dragging ? 'true' : 'false'}
      transition={springs.list}
      className="reorder-item"
    >
      <div className="row row-gap-2" style={{ alignItems: 'flex-start' }}>
        <button
          type="button"
          className="reorder-handle"
          aria-label={`${label}: ${index + 1} / ${total}. Arrow keys move the item.`}
          title="Drag to reorder, or use Arrow Up / Arrow Down"
          onPointerDown={(event) => {
            if (event.pointerType === 'mouse' && event.button !== 0) return;
            movedRef.current = false;
            controls.start(event);
          }}
          onKeyDown={onHandleKeyDown}
          onClick={(event) => {
            // Pointer drags can emit a click on release; never treat that as an action.
            if (movedRef.current) {
              event.preventDefault();
              movedRef.current = false;
            }
          }}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>{renderItem(item)}</div>
      </div>
    </Reorder.Item>
  );
}

export default function ReorderList({ ids, itemsById, onReorder, renderItem, label = 'Reorder item' }) {
  const [announcement, setAnnouncement] = useState('');

  function move(from, to) {
    const next = ids.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onReorder(next);
    setAnnouncement(`${label} moved to position ${to + 1} of ${next.length}`);
  }

  return (
    <>
      <Reorder.Group
        as="div"
        axis="y"
        values={ids}
        onReorder={onReorder}
        className="reorder-list"
      >
        {ids.map((id, index) => (
          <ReorderRow
            key={id}
            id={id}
            index={index}
            total={ids.length}
            item={itemsById.get(id)}
            onMove={move}
            renderItem={renderItem}
            label={label}
          />
        ))}
      </Reorder.Group>
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </>
  );
}

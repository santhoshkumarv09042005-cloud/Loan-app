export function nextSort(current, key, firstDirection = 'asc') {
  if (current?.key === key) {
    return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  }
  return { key, dir: firstDirection };
}

function normalize(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  const asNumber = typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))
    ? Number(value)
    : null;
  return asNumber ?? String(value).toLocaleLowerCase();
}

/** Pure, null-last sort. Ties always preserve the server's original order. */
export function sortRows(rows, sort, accessors) {
  if (!sort?.key || !accessors?.[sort.key]) return rows;
  const read = accessors[sort.key];
  const factor = sort.dir === 'desc' ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index, value: normalize(read(row)) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      let comparison;
      if (typeof a.value === 'number' && typeof b.value === 'number') comparison = a.value - b.value;
      else comparison = String(a.value).localeCompare(String(b.value), undefined, { numeric: true, sensitivity: 'base' });
      return comparison === 0 ? a.index - b.index : comparison * factor;
    })
    .map((entry) => entry.row);
}

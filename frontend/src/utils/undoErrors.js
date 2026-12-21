/** Map an undo restore failure to a safe, localized message. */
export function formatUndoError(lang, err) {
  const code = err?.data?.code || '';
  if (err?.status === 410 || code === 'UNDO_EXPIRED') {
    return lang === 'ta'
      ? 'செயல்தவிர்ப்பு காலம் முடிந்துவிட்டது. பதிவு மீட்டெடுக்கப்படவில்லை.'
      : 'The undo window has expired. The record was not restored.';
  }
  if (code === 'RESTORE_CONFLICT') {
    return lang === 'ta'
      ? 'அதே விவரங்களுடன் புதிய பதிவு உள்ளது. பாதுகாப்பாக மீட்டெடுக்க முடியாது.'
      : 'A newer record now uses the same details. It cannot be restored safely.';
  }
  if (code === 'RESTORE_DEPENDENCY_MISSING') {
    return lang === 'ta'
      ? 'தொடர்புடைய தரவு மாறியுள்ளதால் இந்தப் பதிவை மீட்டெடுக்க முடியாது.'
      : 'Related data changed after deletion, so this record cannot be restored.';
  }
  if (code === 'UNDO_USED') {
    return lang === 'ta'
      ? 'இந்த நீக்கல் ஏற்கனவே மீட்டெடுக்கப்பட்டது.'
      : 'This deletion has already been undone.';
  }
  if (code === 'UNDO_FORBIDDEN') {
    return lang === 'ta'
      ? 'இந்தப் பதிவை நீக்கிய பயனரால் மட்டுமே மீட்டெடுக்க முடியும்.'
      : 'Only the user who deleted this record can restore it.';
  }
  if (err?.status === 404 || code === 'UNDO_NOT_FOUND') {
    return lang === 'ta'
      ? 'இந்தச் செயல்தவிர்ப்பு இனி கிடைக்காது.'
      : 'This undo action is no longer available.';
  }
  return err?.message || (lang === 'ta' ? 'மீட்டெடுக்க முடியவில்லை.' : 'Restore failed.');
}

/** Preserve HTTP status/code while localizing the user-facing message. */
export function toUndoError(lang, err) {
  const wrapped = new Error(formatUndoError(lang, err));
  wrapped.status = err?.status;
  wrapped.data = err?.data;
  return wrapped;
}

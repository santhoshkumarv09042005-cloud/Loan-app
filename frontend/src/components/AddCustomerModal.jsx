import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { apiFetch } from '../api/client';
import { translations } from '../i18n/translations';

const INITIAL_FORM = {
  full_name: '',
  tamil_name: '',
  phone: '',
  whatsapp_number: '',
  city: 'Chennai',
  address: '',
  kyc_type: 'Aadhaar',
  kyc_number: '',
  kyc_verified: true,
  preferred_language: 'ta',
  notes: '',
};

export default function AddCustomerModal({ lang, onClose, onCreated }) {
  const t = translations[lang];
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiFetch('/customers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err.message || (lang === 'ta' ? 'சேமிக்க முடியவில்லை' : 'Failed to save customer'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <UserPlus size={20} style={{ color: 'var(--primary)', verticalAlign: '-4px', marginRight: 6 }} />
              {t.actions.addCustomer}
            </h2>
          </div>
          <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 12 }}>
              <span>{error}</span>
            </div>
          )}
          <div className="grid-12" style={{ gap: 12 }}>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'பெயர் (ஆங்கிலம்) *' : 'Full Name (English) *'}</label>
              <input
                className="input"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
            <div className="col-6 form-group">
              <label className="form-label tamil-text">பெயர் (Tamil Name)</label>
              <input
                className="input tamil-text"
                value={form.tamil_name}
                onChange={(e) => setForm({ ...form, tamil_name: e.target.value })}
              />
            </div>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'தொலைபேசி எண் *' : 'Phone Number *'}</label>
              <input
                className="input"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'WhatsApp எண்' : 'WhatsApp Number'}</label>
              <input
                className="input"
                value={form.whatsapp_number}
                onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
                placeholder={lang === 'ta' ? 'காலியாக இருந்தால் தொலைபேசி எண்' : 'Same as phone if blank'}
              />
            </div>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'நகரம்' : 'City'}</label>
              <input
                className="input"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'விருப்ப மொழி' : 'Preferred Language'}</label>
              <select
                className="select"
                value={form.preferred_language}
                onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}
              >
                <option value="ta">Tamil (தமிழ்)</option>
                <option value="en">English</option>
                <option value="bilingual">Bilingual (EN + TA)</option>
              </select>
            </div>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'KYC வகை' : 'KYC Type'}</label>
              <select
                className="select"
                value={form.kyc_type}
                onChange={(e) => setForm({ ...form, kyc_type: e.target.value })}
              >
                <option value="Aadhaar">Aadhaar</option>
                <option value="PAN">PAN</option>
                <option value="Voter ID">Voter ID</option>
              </select>
            </div>
            <div className="col-6 form-group">
              <label className="form-label">{lang === 'ta' ? 'KYC எண்' : 'KYC Number'}</label>
              <input
                className="input"
                value={form.kyc_number}
                onChange={(e) => setForm({ ...form, kyc_number: e.target.value })}
              />
            </div>
            <div className="col-12 form-group">
              <label className="form-label">{lang === 'ta' ? 'முகவரி' : 'Address'}</label>
              <input
                className="input"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              {lang === 'ta' ? 'ரத்து' : 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (lang === 'ta' ? 'சேமிக்கிறது...' : 'Saving...') : lang === 'ta' ? 'சேமி' : 'Save Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

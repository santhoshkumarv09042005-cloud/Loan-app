import express from 'express';
import { query } from '../db/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { requirePermission } from '../middleware/authz.js';
import { writeAuditLog } from '../utils/audit.js';

const router = express.Router();

const NAVIGATION_CATALOG = [
  { id: 'dashboard', label: 'Dashboard', path: '/', module: 'dashboard', permission: 'dashboard:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
  { id: 'customers', label: 'Customers', path: '/customers', module: 'customers', permission: 'customers:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
  { id: 'loans', label: 'Loans', path: '/loans', module: 'loans', permission: 'loans:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
  { id: 'payments', label: 'Payments & Receipts', path: '/payments', module: 'payments', permission: 'payments:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
  { id: 'calculator', label: 'EMI Calculator', path: '/calculator', module: 'calculator', permission: 'loans:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
  { id: 'communications', label: 'Communications', path: '/communications', module: 'communications', permission: 'communications:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
  { id: 'reports', label: 'Reports & Analytics', path: '/reports', module: 'reports', permission: 'reports:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
  { id: 'branches', label: 'Branches & Teams', path: '/branches', module: 'branches', permission: 'settings:view', defaultModes: ['medium', 'enterprise'] },
  { id: 'audit', label: 'Audit Logs', path: '/audit', module: 'audit', permission: 'audit:view', defaultModes: ['small', 'medium', 'enterprise'] },
  { id: 'settings', label: 'Settings', path: '/settings', module: 'settings', permission: 'settings:view', defaultModes: ['solo', 'small', 'medium', 'enterprise'] },
];

const MODE_DEFAULT_MODULES = {
  solo: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'settings'],
  small: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'audit', 'settings'],
  medium: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'branches', 'audit', 'settings'],
  enterprise: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'branches', 'audit', 'settings'],
};

function buildFilteredNavigation({ operatingMode, enabledModules, permissionsSet }) {
  const activeModules = new Set(
    Array.isArray(enabledModules) && enabledModules.length > 0
      ? enabledModules
      : MODE_DEFAULT_MODULES[operatingMode] || MODE_DEFAULT_MODULES.small
  );

  return NAVIGATION_CATALOG.filter((item) => {
    if (!permissionsSet.has(item.permission)) return false;
    if (!activeModules.has(item.module)) return false;
    // In solo mode, hide branch/team complexity unless explicitly included in enabledModules
    if (operatingMode === 'solo' && !item.defaultModes.includes('solo') && !enabledModules?.includes(item.module)) {
      return false;
    }
    return true;
  }).map(({ id, label, path, module }) => ({ id, label, path, module }));
}

router.get('/workspace', authenticateToken, async (req, res) => {
  try {
    const orgRes = await query(
      `SELECT id, name, slug, operating_mode, enabled_modules, currency, locale, settings
       FROM organizations
       WHERE id = $1`,
      [req.auth.organizationId]
    );
    const organization = orgRes.rows[0];
    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const enabledModules = Array.isArray(organization.enabled_modules)
      ? organization.enabled_modules
      : MODE_DEFAULT_MODULES[organization.operating_mode] || MODE_DEFAULT_MODULES.small;

    const navigation = buildFilteredNavigation({
      operatingMode: organization.operating_mode,
      enabledModules,
      permissionsSet: req.auth.permissions,
    });

    const isSuper =
      ['platform_super_admin', 'super_admin'].includes(req.auth.user.role) ||
      ['platform_super_admin', 'super_admin'].includes(req.auth.roleSlug);

    res.json({
      user: {
        id: req.auth.userId,
        name: req.auth.user.name,
        email: req.auth.user.email,
        role: isSuper ? req.auth.user.role : req.auth.roleSlug || req.auth.user.role,
        is_super_admin: isSuper,
        branch_id: req.auth.branchId,
        branch_name: req.auth.user.branch_name,
        preferred_lang: req.auth.user.preferred_lang,
      },
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        operating_mode: organization.operating_mode,
        enabled_modules: enabledModules,
        currency: organization.currency,
        locale: organization.locale,
        settings: organization.settings || {},
      },
      permissions: req.auth.permissionList,
      record_scope: req.auth.recordScope,
      approval_limit: req.auth.approvalLimit,
      navigation,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/workspace/settings', authenticateToken, requirePermission('settings', 'configure'), async (req, res) => {
  try {
    const { operating_mode, enabled_modules, reason = 'Workspace mode/module update' } = req.body;
    const validModes = ['solo', 'small', 'medium', 'enterprise'];

    if (operating_mode !== undefined && !validModes.includes(operating_mode)) {
      return res.status(400).json({ error: 'Invalid operating_mode' });
    }
    if (enabled_modules !== undefined && !Array.isArray(enabled_modules)) {
      return res.status(400).json({ error: 'enabled_modules must be an array' });
    }

    const beforeRes = await query(
      `SELECT id, operating_mode, enabled_modules, currency, locale
       FROM organizations WHERE id = $1`,
      [req.auth.organizationId]
    );
    const beforeState = beforeRes.rows[0];
    if (!beforeState) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const nextMode = operating_mode ?? beforeState.operating_mode;
    const nextModules =
      enabled_modules !== undefined
        ? enabled_modules
        : operating_mode !== undefined
          ? MODE_DEFAULT_MODULES[nextMode]
          : beforeState.enabled_modules;

    const updatedRes = await query(
      `UPDATE organizations
       SET operating_mode = $1,
           enabled_modules = $2::jsonb,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING id, name, slug, operating_mode, enabled_modules, currency, locale`,
      [nextMode, JSON.stringify(nextModules), req.auth.organizationId]
    );
    const updated = updatedRes.rows[0];

    await writeAuditLog(null, {
      organizationId: req.auth.organizationId,
      actorUserId: req.auth.userId,
      action: 'organization.settings.updated',
      resourceType: 'organization',
      resourceId: req.auth.organizationId,
      reason,
      beforeState,
      afterState: updated,
      req,
    });

    res.json({
      organization: updated,
      navigation: buildFilteredNavigation({
        operatingMode: updated.operating_mode,
        enabledModules: updated.enabled_modules,
        permissionsSet: req.auth.permissions,
      }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

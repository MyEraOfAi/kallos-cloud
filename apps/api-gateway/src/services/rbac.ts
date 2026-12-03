export type OrgRole = 'OWNER' | 'ADMIN' | 'OPERATOR' | 'VIEWER';

export type Permission =
  | 'org:read'
  | 'org:update'
  | 'org:delete'
  | 'members:read'
  | 'members:invite'
  | 'members:update_role'
  | 'members:remove'
  | 'agents:read'
  | 'agents:write'
  | 'agents:delete'
  | 'leads:read'
  | 'leads:write'
  | 'leads:delete'
  | 'calls:read'
  | 'calls:trigger'
  | 'calls:finalize'
  | 'campaigns:read'
  | 'campaigns:write'
  | 'campaigns:delete'
  | 'settings:read'
  | 'settings:write'
  | 'settings:delete'
  | 'billing:read'
  | 'billing:write'
  | 'voice:synthesize'
  | 'voice:respond'
  | 'admin:claim_legacy';

const ROLE_PERMISSIONS: Record<OrgRole, ReadonlySet<Permission>> = {
  OWNER: new Set<Permission>([
    'org:read',
    'org:update',
    'org:delete',
    'members:read',
    'members:invite',
    'members:update_role',
    'members:remove',
    'agents:read',
    'agents:write',
    'agents:delete',
    'leads:read',
    'leads:write',
    'leads:delete',
    'calls:read',
    'calls:trigger',
    'calls:finalize',
    'campaigns:read',
    'campaigns:write',
    'campaigns:delete',
    'settings:read',
    'settings:write',
    'settings:delete',
    'billing:read',
    'billing:write',
    'voice:synthesize',
    'voice:respond',
    'admin:claim_legacy',
  ]),
  ADMIN: new Set<Permission>([
    'org:read',
    'org:update',
    'members:read',
    'members:invite',
    'members:update_role',
    'members:remove',
    'agents:read',
    'agents:write',
    'agents:delete',
    'leads:read',
    'leads:write',
    'leads:delete',
    'calls:read',
    'calls:trigger',
    'calls:finalize',
    'campaigns:read',
    'campaigns:write',
    'campaigns:delete',
    'settings:read',
    'settings:write',
    'settings:delete',
    'billing:read',
    'voice:synthesize',
    'voice:respond',
  ]),
  OPERATOR: new Set<Permission>([
    'org:read',
    'agents:read',
    'leads:read',
    'leads:write',
    'calls:read',
    'calls:trigger',
    'calls:finalize',
    'campaigns:read',
    'campaigns:write',
    'voice:synthesize',
    'voice:respond',
  ]),
  VIEWER: new Set<Permission>([
    'org:read',
    'agents:read',
    'leads:read',
    'calls:read',
    'campaigns:read',
    'billing:read',
  ]),
};

export function hasPermission(role: OrgRole, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role];
  return perms ? perms.has(permission) : false;
}

export function getPermissionsForRole(role: OrgRole): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role] || []);
}

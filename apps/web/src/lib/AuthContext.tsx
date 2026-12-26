import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { api, setApiAuthContext } from './api';

export type OrgRole = 'OWNER' | 'ADMIN' | 'OPERATOR' | 'VIEWER';

export interface OrganizationItem {
  id: string;
  name: string;
  slug: string;
  role: OrgRole;
  created_at: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  organizations: OrganizationItem[];
  activeOrg: OrganizationItem | null;
  orgsLoading: boolean;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  signOut: () => Promise<void>;
  refreshOrganizations: () => Promise<void>;
  switchOrganization: (orgId: string) => void;
  createOrganization: (name: string) => Promise<OrganizationItem>;
  acceptInvitation: (token: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [organizations, setOrganizations] = useState<OrganizationItem[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string>('');
  const [orgsLoading, setOrgsLoading] = useState<boolean>(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.search.includes('auth=reset') ||
      window.location.hash.includes('type=recovery') ||
      window.location.hash === '#reset'
    );
  });

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
    if (typeof window !== 'undefined') {
      const cleanUrl = `${window.location.origin}/`;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  }, []);

  const loadOrganizations = useCallback(async (accessToken: string) => {
    setOrgsLoading(true);
    setApiAuthContext(accessToken, '');
    try {
      const orgs = await api.listOrganizations();
      setOrganizations(orgs);
      if (orgs.length > 0) {
        const saved = localStorage.getItem('kallos_active_org_id');
        const matched = orgs.find((o: OrganizationItem) => o.id === saved) || orgs[0];
        setActiveOrgId(matched.id);
        setApiAuthContext(accessToken, matched.id);
        localStorage.setItem('kallos_active_org_id', matched.id);
      } else {
        setActiveOrgId('');
        setApiAuthContext(accessToken, '');
      }
    } catch {
      setOrganizations([]);
    } finally {
      setOrgsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.access_token) {
        loadOrganizations(data.session.access_token);
      }
      setLoading(false);
    }).catch(() => {
      setSession(null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      setSession(nextSession);
      if (nextSession?.access_token) {
        loadOrganizations(nextSession.access_token);
      } else {
        setOrganizations([]);
        setActiveOrgId('');
        setApiAuthContext('', '');
        localStorage.removeItem('kallos_active_org_id');
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [loadOrganizations]);

  const activeOrg = organizations.find((o) => o.id === activeOrgId) || null;

  const switchOrganization = (orgId: string) => {
    if (!session?.access_token) return;
    setActiveOrgId(orgId);
    setApiAuthContext(session.access_token, orgId);
    localStorage.setItem('kallos_active_org_id', orgId);
  };

  const refreshOrganizations = async () => {
    if (session?.access_token) {
      await loadOrganizations(session.access_token);
    }
  };

  const createOrganization = async (name: string): Promise<OrganizationItem> => {
    const res = await api.createOrganization(name);
    await refreshOrganizations();
    if (res?.organization?.id && session?.access_token) {
      setActiveOrgId(res.organization.id);
      setApiAuthContext(session.access_token, res.organization.id);
      localStorage.setItem('kallos_active_org_id', res.organization.id);
    }
    return { ...res.organization, role: 'OWNER' };
  };

  const acceptInvitation = async (token: string) => {
    await api.acceptOrganizationInvitation(token);
    await refreshOrganizations();
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setOrganizations([]);
    setActiveOrgId('');
    setApiAuthContext('', '');
    localStorage.removeItem('kallos_active_org_id');
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        organizations,
        activeOrg,
        orgsLoading,
        isPasswordRecovery,
        clearPasswordRecovery,
        signOut,
        refreshOrganizations,
        switchOrganization,
        createOrganization,
        acceptInvitation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

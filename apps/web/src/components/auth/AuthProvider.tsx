"use client";

import * as React from "react";
import type { Session, User } from "@supabase/supabase-js";
import type { UserRole } from "@hopp/shared";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { getApiUrl } from "@/lib/api";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  role: UserRole;
  warehouseId: string | null;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  loading: boolean;
  configured: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  switchDemoRole: (role: UserRole) => Promise<{ error?: string }>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined
);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [configured] = React.useState(() => isSupabaseConfigured());
  const [user, setUser] = React.useState<User | null>(null);
  const [session, setSession] = React.useState<Session | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [loading, setLoading] = React.useState<boolean>(configured);

  const loadProfile = React.useCallback(async (userId: string) => {
    const supabase = createClient();
    const { data } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, role, warehouse_id")
      .eq("id", userId)
      .maybeSingle();

    if (data) {
      setProfile({
        id: data.id,
        email: data.email,
        fullName: data.full_name,
        avatarUrl: data.avatar_url,
        role: data.role as UserRole,
        warehouseId: data.warehouse_id,
      });
    } else {
      setProfile(null);
    }
  }, []);

  const refreshProfile = React.useCallback(async () => {
    if (!configured || !user) return;
    await loadProfile(user.id);
  }, [configured, user, loadProfile]);

  React.useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    const supabase = createClient();
    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      async (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        if (nextSession?.user) {
          await loadProfile(nextSession.user.id);
        } else {
          setProfile(null);
        }
        setLoading(false);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [configured, loadProfile]);

  const signOut = React.useCallback(async () => {
    if (!configured) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
  }, [configured]);

  const switchDemoRole = React.useCallback(
    async (role: UserRole): Promise<{ error?: string }> => {
      if (!session?.access_token) {
        return { error: "Sign in first to switch roles." };
      }
      const apiUrl = getApiUrl();
      try {
        const res = await fetch(`${apiUrl}/api/auth/demo-role`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ role }),
        });
        const body = (await res.json()) as {
          user?: UserProfile;
          error?: string;
        };
        if (!res.ok || !body.user) {
          return { error: body.error ?? "Failed to switch role." };
        }
        setProfile(body.user);
        return {};
      } catch {
        return { error: "Unable to reach API server." };
      }
    },
    [session?.access_token]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        loading,
        configured,
        refreshProfile,
        signOut,
        switchDemoRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

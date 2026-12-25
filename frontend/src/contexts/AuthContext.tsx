import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { currentSession, setSession, subscribe, type Session } from '../services/session';
import type { User } from '../types';

interface AuthContextProps {
  user: User | null;
  login: (session: Session) => void;
  logout: () => void;
  updateUser: (updates: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextProps | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(subscribe, currentSession);
  function updateUser(updates: Partial<User>) {
    const current = currentSession();
    if (current) setSession({ ...current, user: { ...current.user, ...updates } });
  }
  return (
    <AuthContext.Provider value={{ user: session?.user ?? null, login: setSession, logout: () => setSession(null), updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

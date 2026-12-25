import type { User } from '../types';

export interface Session {
  user: User;
  token: string;
}

export function restoreSession(): Session | null {
  try {
    const token = sessionStorage.getItem('token');
    const user = JSON.parse(sessionStorage.getItem('user') ?? 'null');
    if (!token || !user?.id || typeof user.name !== 'string') return null;
    const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!['student', 'teacher', 'hod', 'principal', 'dean', 'admin'].includes(user.role)) return null;
    if (claims.id !== user.id || claims.role !== user.role || !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) return null;
    return { user, token };
  } catch {
    return null;
  }
}

let session = restoreSession();
const listeners = new Set<() => void>();

export const currentSession = () => session;
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setSession(next: Session | null) {
  session = next;
  try {
    if (next) {
      sessionStorage.setItem('user', JSON.stringify(next.user));
      sessionStorage.setItem('token', next.token);
    } else {
      sessionStorage.removeItem('user');
      sessionStorage.removeItem('token');
    }
  } catch {
    // Private browsing can disable storage. Keep the in-memory session usable.
  }
  listeners.forEach(listener => listener());
}

if (!session) setSession(null);

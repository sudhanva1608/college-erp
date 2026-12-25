import axios from 'axios';
import { currentSession, setSession, type Session } from './session';
import { notify } from './notifications';

export function apiMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError<{ error?: string; message?: string }>(error)) return fallback;
  const data = error.response?.data;
  return data?.error || data?.message || fallback;
}

export async function signIn(credentials: { email: string; password: string } | { username: string; password: string }) {
  const { data } = await API.post<Session>('username' in credentials ? '/admin/login' : '/auth/login', credentials);
  if (!data?.token || !data.user?.id) throw new Error('Invalid sign-in response');
  return data;
}

const API = axios.create({
  // Use relative /api — Vite dev proxy forwards to backend:5001.
  baseURL: '/api',
});

API.interceptors.request.use(
  (config) => {
    const token = currentSession()?.token;
    if (token && !config.url?.endsWith('/login')) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  error => Promise.reject(error),
);

API.interceptors.response.use(
  response => response,
  error => {
    const status = error.response?.status;
    const session = currentSession();
    if (session && error.config?.headers?.Authorization === `Bearer ${session.token}`) {
      if (status === 401) {
        setSession(null);
        notify('Your session expired. Please sign in again.', 'error');
      } else if (status === 403) {
        notify(apiMessage(error, 'You do not have permission for this action.'), 'error');
      }
    }
    return Promise.reject(error);
  },
);

// Faculty timetable API methods (for HOD/Dean/Principal)
export const getAnyFacultyTimetable = async (teacherId: string, semesterId?: string) => {
  const params = semesterId ? { semesterId } : {};
  const response = await API.get(`/timetable/faculty/${teacherId}`, { params });
  return response.data;
};

// Faculty status API method (for HOD/Dean/Principal)
export const getCurrentFacultyStatus = async () => {
  const response = await API.get('/timetable/faculty-status');
  return response.data;
};

export default API;

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError, type AxiosAdapter } from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';
import { AuthProvider } from './contexts/AuthContext';
import { Feedback } from './components/Feedback';
import API from './services/api';
import { setSession, restoreSession } from './services/session';
import type { Role } from './types';
import { exportRows } from './utils/reportExport';

const originalAdapter = API.defaults.adapter;
const user = { id: '123', name: 'Asha', role: 'student' as Role };
const session = { user, token: 'test-token' };

it('uses the same report columns for PDF and Word and preserves zero marks', () => {
  expect(exportRows({
    title: 'Marks', filename: 'marks', headers: ['Name', 'CIE 1', 'CIE 2'],
    rows: [['Asha', 0, undefined]],
  })).toEqual([['Name', 'CIE 1', 'CIE 2'], ['Asha', 0, '-']]);
});

it.each([['student', 60], ['teacher', 60], ['student', -60]] as const)(
  'restores a session only for matching identity and valid expiry (%s, %s)',
  async (role, seconds) => {
    const exp = Math.floor(Date.now() / 1000) + seconds;
    sessionStorage.setItem('user', JSON.stringify(user));
    sessionStorage.setItem('token', 'header.' + btoa(JSON.stringify({ ...user, role, exp })) + '.signature');
    expect(restoreSession()?.user ?? null).toEqual(role === 'student' && seconds > 0 ? user : null);
  },
);

function portal(path: string) {
  return render(<AuthProvider><MemoryRouter initialEntries={[path]}><AppRoutes /><Feedback /></MemoryRouter></AuthProvider>);
}

function respond(data: unknown): AxiosAdapter {
  return async config => ({ config, status: 200, statusText: 'OK', headers: {}, data });
}

function reject(status: number, message: string): AxiosAdapter {
  return async config => {
    throw new AxiosError(message, undefined, config, undefined, {
      status, config, statusText: message, headers: {}, data: { error: message },
    });
  };
}

beforeEach(() => {
  API.defaults.adapter = respond([]);
});

afterEach(() => {
  cleanup();
  setSession(null);
  API.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

it.each(['student', 'teacher', 'supervisor', 'admin'])('redirects a wrong role away from %s', async portalName => {
  setSession({ ...session, user: { ...user, role: portalName === 'student' ? 'teacher' : 'student' } });
  portal('/' + portalName + '/dashboard');
  expect(await screen.findByRole('button', { name: /sign in/i })).toBeTruthy();
  expect(screen.queryByRole('navigation')).toBeNull();
});

it.each(['dean', 'hod', 'principal'] as const)('shows the supervisor navigation for %s', async role => {
  setSession({ ...session, user: { ...user, role } });
  portal('/supervisor/dashboard');
  expect((await screen.findAllByText('Faculty & Access')).length).toBeGreaterThan(0);
});

it('shows a login error, disables submission while pending, and lets the user retry', async () => {
  API.defaults.adapter = reject(401, 'Incorrect password');
  portal('/login');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'student' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect((screen.getByRole('button', { name: /signing in/i }) as HTMLButtonElement).disabled).toBe(true);
  expect(await screen.findByText('Incorrect password')).toBeTruthy();
  API.defaults.adapter = config => respond(config.url === '/auth/login' ? session : [])(config);
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect((await screen.findAllByText('Attendance')).length).toBeGreaterThan(0);
  expect(sessionStorage.getItem('token')).toBe(session.token);
});

it('clears the session and returns to sign in when the API rejects an expired token', async () => {
  setSession(session);
  API.defaults.adapter = reject(401, 'Expired');
  portal('/student/attendance');
  expect(await screen.findByText(/session expired/i)).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  expect(sessionStorage.getItem('user')).toBeNull();
});

it('navigates from marks to attendance and retries a failed request', async () => {
  setSession(session);
  API.defaults.adapter = config => config.url === '/marks/student'
    ? respond([{ code: 'CS', name: 'Computing', assessments: [{ name: 'CIE1', marks: 40, max: 50 }, { name: 'CIE2', marks: 30, max: 50 }] }])(config)
    : reject(500, 'Attendance unavailable')(config);
  portal('/student/marks');
  expect(await screen.findByText('35.0/50')).toBeTruthy();
  fireEvent.click(screen.getAllByText('Attendance')[0]);
  expect(await screen.findByText(/Attendance unavailable/)).toBeTruthy();
  API.defaults.adapter = respond([{ code: 'CS', name: 'Computing', faculty: 'Pat', present: 8, total: 10, absent: 2, sessions: [] }]);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Computing')).toBeTruthy();
  expect(screen.getAllByText('80%').length).toBeGreaterThan(0);
});

it('shows an empty timetable and signs out via the sidebar', async () => {
  setSession(session);
  portal('/student/schedule');
  expect(await screen.findByText('No timetable schedule loaded.')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: /log out|sign out/i })[0]);
  await waitFor(() => expect(sessionStorage.getItem('token')).toBeNull());
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
});

it.each(['attendance', 'marks'])('saves a teacher %s entry for the selected class', async feature => {
  setSession({ ...session, user: { ...user, role: 'teacher' } });
  const subject = { code: 'CS', name: 'Computing', classGroup: 'A' };
  const student = { roll: '01', name: 'Asha', status: 'present', score: null };
  const save = vi.fn();
  API.defaults.adapter = config => {
    if (config.method === 'post') save(JSON.parse(config.data));
    if (config.url === '/timetable/teacher-subjects') return respond([subject])(config);
    if (config.url?.startsWith('/attendance/teacher-classes')) {
      return respond([{ ...subject, id: 'class', subjectCode: 'CS', subjectName: 'Computing', startTime: '08:30', endTime: '09:30' }])(config);
    }
    return respond({ students: [student] })(config);
  };
  portal('/teacher/' + feature);
  if (feature === 'attendance') {
    fireEvent.click(await screen.findByRole('button', { name: /Asha/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Attendance' }));
  } else {
    fireEvent.change(await screen.findByRole('spinbutton', { name: /Asha/ }), { target: { value: '32' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Marks' }));
  }
  expect(await screen.findByText('Saved!')).toBeTruthy();
  expect(save).toHaveBeenCalledWith(expect.objectContaining({
    subjectCode: 'CS', classGroup: 'A',
    records: [feature === 'attendance' ? { studentId: '01', status: 'absent' } : { studentId: '01', score: 32 }],
  }));
});


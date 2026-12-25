import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Download, LogOut, Upload, FileText, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import API, { signIn, apiMessage } from '../services/api';
import type { Session } from '../services/session';
const StudentManagement = React.lazy(() => import('./supervisor/StudentManagement').then(m => ({ default: m.StudentManagement })));
const FacultyManagement = React.lazy(() => import('./supervisor/FacultyManagement').then(m => ({ default: m.FacultyManagement })));
const BacklogsManagement = React.lazy(() => import('./supervisor/BacklogsManagement').then(m => ({ default: m.BacklogsManagement })));

type AdminSection = 'uploads' | 'logs' | 'backlogs';

export const AdminLoginPage: React.FC<{ onLogin: (session: Session) => void }> = ({ onLogin }) => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      onLogin(await signIn({ username: username.trim(), password }));
      navigate('/admin/uploads', { replace: true });
    } catch (err) {
      setError(apiMessage(err, 'Unable to sign in'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="content" tabIndex={-1} className="login-shell flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-700 p-3 text-white"><Activity size={22} /></div>
            <div>
              <p className="text-xl font-bold text-gray-900">Admin Portal</p>
              <p className="text-sm text-gray-500">HNNCE system administration</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft size={14} /> Back
          </button>
        </div>
        <form onSubmit={submit} className="space-y-5">
          <label className="block text-sm font-medium text-gray-700">
            Username
            <input
              id="login-id" autoComplete="username" type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="e.g. adminHNNCE"
              className="mt-2 h-12 w-full rounded-xl border border-gray-200 px-4 text-sm outline-none transition-shadow focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              required
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Password
            <div className="relative mt-2">
              <input
                id="login-password" autoComplete="current-password" type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="h-12 w-full rounded-xl border border-gray-200 px-4 pr-12 text-sm outline-none transition-shadow focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                required
              />
              <button
                type="button"
                onClick={() => setShowPwd(!showPwd)}
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <button disabled={loading} className="h-12 w-full rounded-xl bg-blue-700 font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors">
            {loading ? 'Signing in...' : 'Sign in to admin portal'}
          </button>
        </form>
      </div>
    </div>
  );
};

const AdminLogs: React.FC = () => {
  const [lines, setLines] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = async () => {
    setLoading(true);
    try {
      const response = await API.get('/admin/logs');
      setLines(response.data.lines || []);
      setError('');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Unable to load logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadLogs(); }, []);

  const hasErrors = lines.some(line => line.includes('[ERROR]'));
  const hasWarnings = lines.some(line => line.includes('[WARN]'));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">System logs</h1>
          <p className="mt-1 text-sm text-gray-500">The latest 100 application log lines.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={loadLogs} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Refresh</button>
          <button onClick={async () => {
            const response = await API.get('/admin/logs/download', { responseType: 'blob' });
            const url = URL.createObjectURL(response.data);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'application.log';
            link.click();
            URL.revokeObjectURL(url);
          }} className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"><Download size={16} /> Download</button>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className={`rounded-2xl border p-5 ${hasErrors ? 'border-red-200 bg-red-50' : 'border-green-200 bg-green-50'}`}>
          {hasErrors ? <AlertTriangle className="text-red-600" /> : <CheckCircle2 className="text-green-600" />}
          <p className="mt-3 text-sm font-semibold text-gray-700">Errors</p>
          <p className="text-2xl font-bold">{hasErrors ? 'Found' : 'None'}</p>
        </div>
        <div className={`rounded-2xl border p-5 ${hasWarnings ? 'border-amber-200 bg-amber-50' : 'border-green-200 bg-green-50'}`}>
          {hasWarnings ? <AlertTriangle className="text-amber-600" /> : <CheckCircle2 className="text-green-600" />}
          <p className="mt-3 text-sm font-semibold text-gray-700">Warnings</p>
          <p className="text-2xl font-bold">{hasWarnings ? 'Found' : 'None'}</p>
        </div>
        <div className="rounded-2xl border border-green-200 bg-green-50 p-5">
          <CheckCircle2 className="text-green-600" />
          <p className="mt-3 text-sm font-semibold text-gray-700">Log service</p>
          <p className="text-2xl font-bold text-green-700">Working</p>
        </div>
      </div>
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <pre className="max-h-[32rem] overflow-auto rounded-2xl bg-slate-950 p-5 text-xs leading-6 text-slate-200 shadow-inner">{loading ? 'Loading logs...' : lines.length ? lines.join('\n') : 'No log entries yet.'}</pre>
    </div>
  );
};

export const AdminPortal: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const section: AdminSection = pathname.includes('/logs') ? 'logs' :
                               pathname.includes('/backlogs') ? 'backlogs' : 'uploads';
  const [uploadType, setUploadType] = useState<'students' | 'faculty'>('students');

  const logout = () => {
    onLogout();
    navigate('/adminLogin', { replace: true });
  };

  return (
    <div className="min-h-dvh bg-gray-50/50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3"><Activity className="text-blue-700" /><span className="font-bold text-gray-900">HNNCE Admin</span></div>
          <button onClick={logout} className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-red-600"><LogOut size={16} /> Sign out</button>
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-3 py-3 sm:px-6 sm:py-6 md:flex-row md:gap-8 md:px-10 md:pt-8">
      <aside className="w-full shrink-0 md:w-48">
        <nav className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
          <button onClick={() => navigate('/admin/uploads')} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold sm:gap-3 sm:px-4 md:w-full ${section === 'uploads' ? 'bg-blue-700 text-white' : 'text-gray-600 hover:bg-white'}`}><Upload size={17} /> Uploads</button>
          <button onClick={() => navigate('/admin/backlogs')} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold sm:gap-3 sm:px-4 md:w-full ${section === 'backlogs' ? 'bg-blue-700 text-white' : 'text-gray-600 hover:bg-white'}`}><FileText size={17} /> Backlogs</button>
          <button onClick={() => navigate('/admin/logs')} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold sm:gap-3 sm:px-4 md:w-full ${section === 'logs' ? 'bg-blue-700 text-white' : 'text-gray-600 hover:bg-white'}`}><FileText size={17} /> Logs</button>
          </nav>
        </aside>
        <main id="content" tabIndex={-1} className="min-w-0 flex-1">
          {section === 'logs' ? <AdminLogs /> : (
            section === 'backlogs' ? <BacklogsManagement /> : (
              <div className="space-y-5">
                <div><h1 className="text-2xl font-bold text-gray-900">Uploads</h1><p className="mt-1 text-sm text-gray-500">Import records using the existing supervisor management workflows.</p></div>
                <div className="flex gap-2 rounded-2xl border border-gray-200 bg-white p-2">
                  <button onClick={() => setUploadType('students')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${uploadType === 'students' ? 'bg-blue-50 text-blue-700' : 'text-gray-600'}`}>Students</button>
                  <button onClick={() => setUploadType('faculty')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${uploadType === 'faculty' ? 'bg-blue-50 text-blue-700' : 'text-gray-600'}`}>Faculty</button>
                </div>
                {uploadType === 'students' ? <StudentManagement /> : <FacultyManagement />}
              </div>
            )
          )}
        </main>
      </div>
    </div>
  );
};

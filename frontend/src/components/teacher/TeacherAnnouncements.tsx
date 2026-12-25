import { teachingSubjects, type TeachingSubject } from '../../services/resources';
import { announcements as loadAnnouncements, type Announcement } from '../../services/resources';
import { notify, confirmAction } from '../../services/notifications';
import * as React from 'react';
import { Save, Calendar, Info, MessageCircle, User, FileText, Trash2 } from 'lucide-react';
import API from '../../services/api';
import { sortAnnouncements } from '../../utils/announcements';
import { DropdownSelect } from '../ui/DropdownSelect';



export const TeacherAnnouncements: React.FC = () => {
  const [announcements, setAnnouncements] = React.useState<Array<Announcement>>([]);
  const [subjects, setSubjects] = React.useState<Array<TeachingSubject>>([]);
  const [newAnnouncement, setNewAnnouncement] = React.useState({
    title: '',
    body: '',
    category: 'info',
    target: 'all'
  });
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  // Fetch announcements and subjects on mount
  React.useEffect(() => {
    const fetchData = async () => {
      try {
        const [annRes, subjRes] = await Promise.all([
          loadAnnouncements(),
          teachingSubjects()
        ]);
        setAnnouncements(sortAnnouncements(annRes));
        setSubjects(subjRes);
      } catch {
        notify('Unable to load announcements or assigned subjects.', 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    if (!newAnnouncement.title.trim() || !newAnnouncement.body.trim()) {
      notify('Enter an announcement title and message.');
      return;
    }

    setSaving(true);
    try {
      const res = await API.post('/announcements', newAnnouncement);
      setAnnouncements(prev => [res.data, ...prev]);
      setNewAnnouncement({
        title: '',
        body: '',
        category: 'info',
        target: 'all'
      });
    } catch (err) {
      console.error('Error creating announcement:', err);
      notify('Failed to publish announcement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!await confirmAction('Delete this announcement?')) return;
    try {
      await API.delete(`/announcements/${id}`);
      setAnnouncements(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      console.error('Error deleting announcement:', err);
      notify('Failed to delete announcement.', 'error');
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'exam': return <FileText />;
      case 'info': return <Info />;
      case 'event': return <Calendar />;
      default: return <MessageCircle />;
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-gray-500 font-medium">Loading announcements...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Announcements</h1>
        <p className="text-gray-500 text-sm mt-1">Create and manage announcements for your classes</p>
      </div>

      {/* Create announcement */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="border-b border-gray-100 bg-gray-50/50 px-6 py-4">
          <h2 className="font-bold text-gray-800 text-base">Create New Announcement</h2>
        </div>
        <div className="p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Title</label>
              <input
                type="text"
                value={newAnnouncement.title}
                onChange={(e) => setNewAnnouncement(prev => ({ ...prev, title: e.target.value }))}
                placeholder="Enter announcement title"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all bg-gray-50/50 hover:bg-gray-50"
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Category</label>
                <div className="flex flex-wrap gap-2.5">
                  {[
                    { id: 'info', label: 'Information', icon: <Info size={16} />, activeBg: 'bg-blue-50 border-blue-300 text-blue-700 ring-2 ring-blue-500/10', inactiveBg: 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100' },
                    { id: 'exam', label: 'Exam Related', icon: <FileText size={16} />, activeBg: 'bg-red-50 border-red-300 text-red-700 ring-2 ring-red-500/10', inactiveBg: 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100' },
                    { id: 'event', label: 'Event/Activity', icon: <Calendar size={16} />, activeBg: 'bg-emerald-50 border-emerald-300 text-emerald-700 ring-2 ring-emerald-500/10', inactiveBg: 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100' },
                  ].map((cat) => {
                    const isActive = newAnnouncement.category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setNewAnnouncement(prev => ({ ...prev, category: cat.id }))}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all ${
                          isActive ? cat.activeBg : cat.inactiveBg
                        }`}
                      >
                        {cat.icon}
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Target Audience</label>
                <DropdownSelect
                  value={newAnnouncement.target}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setNewAnnouncement(prev => ({ ...prev, target: e.target.value }))}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all bg-gray-50/50 hover:bg-gray-50 cursor-pointer"
                >
                  <option value="all">All Students</option>
                  {subjects.map(cls => (
                    <option key={cls.code} value={cls.code}>{cls.code} — {cls.name} ({cls.classGroup})</option>
                  ))}
                </DropdownSelect>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Description</label>
              <textarea
                value={newAnnouncement.body}
                onChange={(e) => setNewAnnouncement(prev => ({ ...prev, body: e.target.value }))}
                placeholder="Enter detailed announcement..."
                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all bg-gray-50/50 hover:bg-gray-50 h-32 resize-y"
                required
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className={`w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm shadow-sm transition-all duration-200 ${
                  saving 
                    ? 'border border-gray-200 bg-gray-100 text-gray-500 cursor-not-allowed' 
                    : 'border border-blue-200 bg-blue-100 text-blue-800 hover:bg-blue-200 disabled:opacity-60 active:scale-[0.98]'
                }`}
              >
                <Save size={16} />
                {saving ? 'Publishing...' : 'Post Announcement'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Existing announcements */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="border-b border-gray-100">
          <h2 className="font-semibold text-gray-900 px-4 sm:px-6 py-4">Announcements</h2>
        </div>
        <div className="divide-y divide-gray-100">
          {announcements.map((announcement) => (
            <div key={announcement.id} className="px-4 sm:px-6 py-4 flex items-start gap-3 sm:gap-4 relative group">
              <div className="flex-shrink-0 mt-1">
                {getCategoryIcon(announcement.category)}
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-start gap-2 sm:gap-3">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    announcement.category === 'exam' ? 'bg-red-100 text-red-700' :
                    announcement.category === 'info' ? 'bg-blue-100 text-blue-700' :
                    announcement.category === 'event' ? 'bg-green-100 text-green-700' :
                    'bg-gray-100 text-gray-700'
                  }`}
                  >
                    {announcement.category.toUpperCase()}
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-gray-900">{announcement.title}</h3>
                <p className="text-gray-700 text-sm leading-relaxed">{announcement.body}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 mt-2">
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={13} /> {announcement.date}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <User size={13} /> {announcement.author}
                  </span>
                </div>
              </div>
              {announcement.canDelete && (
                <div className="absolute right-4 top-4 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => handleDelete(announcement.id)}
                    className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-gray-50 transition"
                    title="Delete Notice"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

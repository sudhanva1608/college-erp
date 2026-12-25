import { semesters as loadSemesters, type Semester } from '../../services/resources';
import { confirmAction } from '../../services/notifications';
import React, { useState, useEffect } from 'react';
import { Plus, Copy, Calendar, ShieldAlert, Edit2, ArrowUpCircle, User, AlertTriangle } from 'lucide-react';
import API, { apiMessage } from '../../services/api';
import { DropdownSelect } from '../ui/DropdownSelect';

export const SemesterManagement: React.FC = () => {
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [promotingSemesterId, setPromotingSemesterId] = useState<string | null>(null);

  // Promotion modal state
  const [showPromoteModal, setShowPromoteModal] = useState(false);
  const [promoteSourceId, setPromoteSourceId] = useState<string>('');
  const [promoteTargetId, setPromoteTargetId] = useState<string>('');
  const [promotionPreview, setPromotionPreview] = useState<{
    source: Semester;
    target: Semester;
    totalStudents: number;
    willPromote: number;
    willGraduate: number;
    bySection: Array<{ classGroup: string; promote: number; graduate: number }>;
  } | null>(null);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // Form states
  const [newSemester, setNewSemester] = useState({
    name: '',
    startDate: '',
    endDate: '',
    status: 'ACTIVE'
  });

  const [copySemesterData, setCopySemesterData] = useState({
    sourceSemesterId: '',
    name: '',
    startDate: '',
    endDate: '',
    status: 'ACTIVE'
  });

  const [editingSemester, setEditingSemester] = useState({
    id: '',
    name: '',
    startDate: '',
    endDate: '',
    status: 'ACTIVE'
  });

  useEffect(() => {
    fetchSemesters();
  }, []);

  const fetchSemesters = async () => {
    try {
      setLoading(true);
      const response = await loadSemesters();
      setSemesters(response || []);
    } catch (err) {
      console.error('Failed to fetch semesters:', err);
      setError('Failed to load semesters');
    } finally {
      setLoading(false);
    }
  };

  const fetchPromotionPreview = async (sourceId: string, targetId: string) => {
    try {
      // Get enrollments grouped by section from source semester
      const [enrollRes, targetRes] = await Promise.all([
        API.get(`/semesters/${sourceId}/student-enrollments-preview`),
        API.get(`/semesters/${targetId}`),
      ]);
      const enrollments = enrollRes.data?.enrollments || [];
      const targetSemester = targetRes.data;

      const bySectionMap = new Map<string, { promote: number; graduate: number }>();
      let willPromote = 0;
      let willGraduate = 0;

      for (const e of enrollments) {
        const nextSem = e.semesterNumber + 1;
        const key = e.classGroup;
        if (!bySectionMap.has(key)) bySectionMap.set(key, { promote: 0, graduate: 0 });
        const bucket = bySectionMap.get(key)!;
        if (nextSem > 8) {
          bucket.graduate += 1;
          willGraduate += 1;
        } else {
          bucket.promote += 1;
          willPromote += 1;
        }
      }

      const source = semesters.find(s => s.id === sourceId);
      if (!source || !targetSemester) {
        setError('Select valid source and target semesters.');
        return;
      }
      setPromotionPreview({
        source,
        target: targetSemester,
        totalStudents: enrollments.length,
        willPromote,
        willGraduate,
        bySection: Array.from(bySectionMap.entries()).map(([classGroup, b]) => ({
          classGroup,
          promote: b.promote,
          graduate: b.graduate,
        })),
      });
    } catch (err) {
      setError(apiMessage(err, 'Failed to load promotion preview'));
      setTimeout(() => setError(null), 5000);
    }
  };

  const handlePromoteExecute = async () => {
    if (!promoteSourceId || !promoteTargetId) return;
    if (!await confirmAction(
      `WARNING: This will promote all students from "${promotionPreview?.source?.name}" to "${promotionPreview?.target?.name}".\n\n` +
      `${promotionPreview?.willPromote} students will advance one semester.\n` +
      `${promotionPreview?.willGraduate} students (semester 8) will be graduated/deactivated.\n\n` +
      `The source semester will be archived. This action cannot be easily undone.`
    )) {
      return;
    }
    try {
      setPromotingSemesterId(promoteTargetId);
      const response = await API.post(`/semesters/${promoteTargetId}/promote-students`, {
        sourceSemesterId: promoteSourceId,
      });
      setSuccess(response.data.message || 'Students promoted successfully!');
      setTimeout(() => setSuccess(null), 5000);
      setShowPromoteModal(false);
      setPromoteSourceId('');
      setPromoteTargetId('');
      setPromotionPreview(null);
      await fetchSemesters();
    } catch (err) {
      console.error('Failed to promote students:', err);
      setError(apiMessage(err, 'Failed to promote students'));
      setTimeout(() => setError(null), 5000);
    } finally {
      setPromotingSemesterId(null);
    }
  };

  const handleCreateSemester = async () => {
    if (loading) return;
    const form = newSemester;
    if (!form.name.trim() || !form.startDate || !form.endDate || form.endDate < form.startDate) {
      setError('Enter a semester name and a valid date range.');
      return;
    }
    try {
      setLoading(true);
      await API.post('/semesters', newSemester);
      setSuccess('Semester created successfully!');
      setShowCreateModal(false);
      await fetchSemesters();
      setNewSemester({
        name: '', startDate: '', endDate: '', status: 'ACTIVE'
      });
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Failed to create semester:', err);
      setError('Failed to create semester');
      setTimeout(() => setError(null), 3000);
    } finally {
      setLoading(false);
    }
  };

  const handleCopySemester = async () => {
    if (loading) return;
    const form = copySemesterData;
    if (!form.name.trim() || !form.startDate || !form.endDate || form.endDate < form.startDate) {
      setError('Enter a semester name and a valid date range.');
      return;
    }
    try {
      setLoading(true);
      await API.post(`/semesters/${copySemesterData.sourceSemesterId}/copy`, {
        name: copySemesterData.name,
        startDate: copySemesterData.startDate,
        endDate: copySemesterData.endDate,
        status: copySemesterData.status
      });
      setSuccess('Semester structure copied successfully!');
      setShowCopyModal(false);
      await fetchSemesters();
      setCopySemesterData({
        sourceSemesterId: '', name: '', startDate: '', endDate: '', status: 'ACTIVE'
      });
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Failed to copy semester:', err);
      setError('Failed to copy semester');
      setTimeout(() => setError(null), 3000);
    } finally {
      setLoading(false);
    }
  };

  const handleEditSemester = async () => {
    if (loading) return;
    const form = editingSemester;
    if (!form.name.trim() || !form.startDate || !form.endDate || form.endDate < form.startDate) {
      setError('Enter a semester name and a valid date range.');
      return;
    }
    try {
      setLoading(true);
      await API.patch(`/semesters/${editingSemester.id}`, {
        name: editingSemester.name,
        startDate: editingSemester.startDate,
        endDate: editingSemester.endDate,
        status: editingSemester.status
      });
      setSuccess('Semester updated successfully!');
      setShowEditModal(false);
      await fetchSemesters();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Failed to update semester:', err);
      setError('Failed to update semester');
      setTimeout(() => setError(null), 3000);
    } finally {
      setLoading(false);
    }
  };

  const openPromoteModal = (sourceId: string) => {
    setPromoteSourceId(sourceId);
    setPromoteTargetId('');
    setPromotionPreview(null);
    setShowPromoteModal(true);
  };

  const openEditModal = (sem: Semester) => {
    setEditingSemester({
      id: sem.id,
      name: sem.name,
      startDate: sem.startDate || '',
      endDate: sem.endDate || '',
      status: sem.status
    });
    setShowEditModal(true);
  };

  if (loading && semesters.length === 0) {
    return <div className="text-center py-12 text-gray-500 font-medium animate-pulse">Loading semesters...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Semester Management</h1>
          <p className="text-gray-500 text-sm mt-1">Configure academic semesters, start/end dates, and statuses.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 border border-blue-200 bg-blue-100 hover:bg-blue-200 text-blue-800 font-semibold py-2.5 px-4 rounded-2xl transition-colors"
          >
            <Plus size={18} />
            <span>New Semester</span>
          </button>
          <button
            onClick={() => setShowCopyModal(true)}
            className="flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold py-2.5 px-4 rounded-xl shadow-sm transition-colors"
          >
            <Copy size={16} />
            <span>Copy Semester</span>
          </button>
        </div>
      </div>

      {success && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-xl text-sm font-medium text-green-700 flex items-center gap-2">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          {success}
        </div>
      )}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm font-medium text-red-700 flex items-center gap-2">
          <ShieldAlert size={16} className="text-red-500" />
          {error}
        </div>
      )}

      {/* Create Semester Modal */}
      <div className={`fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 transition-opacity ${showCreateModal ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className={`bg-white rounded-2xl w-[420px] max-w-[95%] p-6 shadow-xl transition-transform ${showCreateModal ? 'scale-100' : 'scale-95'}`}>
          <h2 className="text-xl font-bold text-gray-900 mb-1">Create New Semester</h2>
          <p className="text-sm text-gray-500 mb-6">Initialize a fresh academic term.</p>
          
          <form onSubmit={(e) => { e.preventDefault(); handleCreateSemester(); }}>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Semester Name</label>
                <input
                  type="text"
                  value={newSemester.name}
                  onChange={(e) => setNewSemester({...newSemester, name: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                  placeholder="e.g., Fall 2024"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Start Date</label>
                <input
                  type="date"
                  value={newSemester.startDate}
                  onChange={(e) => setNewSemester({...newSemester, startDate: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">End Date</label>
                <input
                  type="date"
                  value={newSemester.endDate}
                  onChange={(e) => setNewSemester({...newSemester, endDate: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Status</label>
                <DropdownSelect
                  value={newSemester.status}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setNewSemester({...newSemester, status: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="UPCOMING">Upcoming</option>
                  <option value="ARCHIVED">Archived</option>
                </DropdownSelect>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-8">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors disabled:opacity-50"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Copy Semester Modal */}
      <div className={`fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 transition-opacity ${showCopyModal ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className={`bg-white rounded-2xl w-[420px] max-w-[95%] p-6 shadow-xl transition-transform ${showCopyModal ? 'scale-100' : 'scale-95'}`}>
          <h2 className="text-xl font-bold text-gray-900 mb-1">Copy Semester Structure</h2>
          <p className="text-sm text-gray-500 mb-6">Create a new semester replicating structural details and courses.</p>
          
          <form onSubmit={(e) => { e.preventDefault(); handleCopySemester(); }}>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Source Semester</label>
                <DropdownSelect
                  value={copySemesterData.sourceSemesterId}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCopySemesterData({...copySemesterData, sourceSemesterId: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                >
                  <option value="">Select source semester...</option>
                  {semesters.map((sem: Semester) => (
                    <option key={sem.id} value={sem.id}>
                      {sem.name} ({sem.status})
                    </option>
                  ))}
                </DropdownSelect>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">New Semester Name</label>
                <input
                  type="text"
                  value={copySemesterData.name}
                  onChange={(e) => setCopySemesterData({...copySemesterData, name: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                  placeholder="e.g., Spring 2025"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Start Date</label>
                <input
                  type="date"
                  value={copySemesterData.startDate}
                  onChange={(e) => setCopySemesterData({...copySemesterData, startDate: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">End Date</label>
                <input
                  type="date"
                  value={copySemesterData.endDate}
                  onChange={(e) => setCopySemesterData({...copySemesterData, endDate: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Status</label>
                <DropdownSelect
                  value={copySemesterData.status}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setCopySemesterData({...copySemesterData, status: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="UPCOMING">Upcoming</option>
                  <option value="ARCHIVED">Archived</option>
                </DropdownSelect>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-8">
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors disabled:opacity-50"
              >
                Copy
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Edit Semester Modal */}
      <div className={`fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 transition-opacity ${showEditModal ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className={`bg-white rounded-2xl w-[420px] max-w-[95%] p-6 shadow-xl transition-transform ${showEditModal ? 'scale-100' : 'scale-95'}`}>
          <h2 className="text-xl font-bold text-gray-900 mb-1">Edit Semester</h2>
          <p className="text-sm text-gray-500 mb-6">Modify term configuration details.</p>
          
          <form onSubmit={(e) => { e.preventDefault(); handleEditSemester(); }}>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Semester Name</label>
                <input
                  type="text"
                  value={editingSemester.name}
                  onChange={(e) => setEditingSemester({...editingSemester, name: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Start Date</label>
                <input
                  type="date"
                  value={editingSemester.startDate}
                  onChange={(e) => setEditingSemester({...editingSemester, startDate: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">End Date</label>
                <input
                  type="date"
                  value={editingSemester.endDate}
                  onChange={(e) => setEditingSemester({...editingSemester, endDate: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Status</label>
                <DropdownSelect
                  value={editingSemester.status}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setEditingSemester({...editingSemester, status: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm bg-gray-50 focus:bg-white transition-colors"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="UPCOMING">Upcoming</option>
                  <option value="ARCHIVED">Archived</option>
                </DropdownSelect>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-8">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Promotion Modal */}
      <div className={`fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 transition-opacity ${showPromoteModal ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="bg-white rounded-2xl w-[480px] max-w-[95%] p-6 shadow-xl">
          <h2 className="text-xl font-bold text-gray-900 mb-1">Promote Students to Next Semester</h2>
          <p className="text-sm text-gray-500 mb-6">
            Move all students from the active semester into the target semester. Semester 8 students will be graduated (deactivated).
          </p>

          {promotionPreview ? (
            <div className="space-y-5 mb-6">
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <User size={18} className="text-blue-700" />
                  <span className="font-semibold text-blue-800">Promotion Summary</span>
                </div>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div className="bg-white p-3 rounded-lg border border-gray-100">
                    <div className="text-xs text-gray-500 uppercase">Source Semester</div>
                    <div className="font-semibold text-gray-900">{promotionPreview.source.name}</div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-gray-100">
                    <div className="text-xs text-gray-500 uppercase">Target Semester</div>
                    <div className="font-semibold text-gray-900">{promotionPreview.target.name}</div>
                  </div>
                  <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100">
                    <div className="text-xs text-emerald-500 uppercase">Students Promoted</div>
                    <div className="font-semibold text-emerald-700">{promotionPreview.willPromote}</div>
                  </div>
                  <div className="bg-amber-50 p-3 rounded-lg border border-amber-100">
                    <div className="text-xs text-amber-500 uppercase">Students Graduated (Sem 8)</div>
                    <div className="font-semibold text-amber-700">{promotionPreview.willGraduate}</div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase mb-2">Students by Section</label>
                <div className="space-y-2">
                  {promotionPreview.bySection.map((section) => (
                    <div key={section.classGroup} className="flex items-center justify-between text-sm p-2 rounded-lg bg-gray-50">
                      <span className="font-medium text-gray-700">{section.classGroup}</span>
                      <span className="flex gap-3 text-xs">
                        {section.promote > 0 && (
                          <span className="text-emerald-600 font-semibold">{section.promote} promote</span>
                        )}
                        {section.graduate > 0 && (
                          <span className="text-amber-600 font-semibold">{section.graduate} graduate</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-100 rounded-lg p-3">
                <p className="text-xs text-amber-700">
                  <AlertTriangle size={14} className="mr-1" /> The source semester will be archived. Timetables and faculty assignments for the target semester must be set up separately afterward.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase mb-2">From Semester (ACTIVE)</label>
                <DropdownSelect
                  value={promoteSourceId}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                    setPromoteSourceId(e.target.value);
                    setPromotionPreview(null);
                  }}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm"
                >
                  <option value="">Select active semester...</option>
                  {semesters.filter(s => s.status === 'ACTIVE').map((sem) => (
                    <option key={sem.id} value={sem.id}>{sem.name}</option>
                  ))}
                </DropdownSelect>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase mb-2">To Semester (UPCOMING)</label>
                <DropdownSelect
                  value={promoteTargetId}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                    setPromoteTargetId(e.target.value);
                    if (e.target.value) {
                      fetchPromotionPreview(promoteSourceId, e.target.value);
                    } else {
                      setPromotionPreview(null);
                    }
                  }}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-sm"
                >
                  <option value="">Select upcoming semester...</option>
                  {semesters.filter(s => s.status === 'UPCOMING').map((sem) => (
                    <option key={sem.id} value={sem.id}>{sem.name}</option>
                  ))}
                </DropdownSelect>
              </div>

              {!promoteSourceId && (
                <p className="text-xs text-amber-600">Please select an active semester first.</p>
              )}
              {promoteSourceId && !promoteTargetId && (
                <p className="text-xs text-amber-600">Please select an upcoming semester to promote into.</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 mt-8">
            <button
              type="button"
              onClick={() => {
                setShowPromoteModal(false);
                setPromoteSourceId('');
                setPromoteTargetId('');
                setPromotionPreview(null);
              }}
              className="px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handlePromoteExecute}
              disabled={!promotionPreview || promotingSemesterId === promoteTargetId}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50"
            >
              {promotingSemesterId === promoteTargetId ? 'Promoting...' : 'Confirm Promotion'}
            </button>
          </div>
        </div>
      </div>

      {/* Semesters list */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        <div className="p-4 sm:p-5 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Current Semesters</h2>
        </div>
        {semesters.length > 0 ? (
          <>
          <div className="grid gap-3 p-4 md:hidden">
            {semesters.map((sem: Semester) => (
              <div key={sem.id} className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 break-words">{sem.name}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      {sem.startDate || 'No start date'} - {sem.endDate || 'No end date'}
                    </p>
                  </div>
                  <span className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold
                    ${sem.status === 'ACTIVE' ? 'bg-green-50 text-green-700 border border-green-100' :
                      sem.status === 'UPCOMING' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                      'bg-gray-50 text-gray-700 border border-gray-200'}`}
                  >
                    {sem.status}
                  </span>
                </div>
                <button
                  onClick={() => openEditModal(sem)}
                  className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"
                >
                  <Edit2 size={13} />
                  Configure semester
                </button>
                <button
                  onClick={() => openPromoteModal(sem.id)}
                  disabled={promotingSemesterId === sem.id}
                  className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 disabled:opacity-50"
                >
                  <ArrowUpCircle size={13} />
                  {promotingSemesterId === sem.id ? 'Promoting...' : 'Promote Students Here'}
                </button>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead className="bg-gray-50/50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Semester Name</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Start Date</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">End Date</th>
                  <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {semesters.map((sem: Semester) => (
                  <tr key={sem.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{sem.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold
                        ${sem.status === 'ACTIVE' ? 'bg-green-50 text-green-700 border border-green-100' :
                          sem.status === 'UPCOMING' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                          'bg-gray-50 text-gray-700 border border-gray-200'}`}
                      >
                        {sem.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{sem.startDate}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{sem.endDate}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button
                        onClick={() => openEditModal(sem)}
                        className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-800 transition-colors bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        <Edit2 size={12} />
                        <span>Configure</span>
                      </button>
                      <button
                        onClick={() => openPromoteModal(sem.id)}
                        disabled={promotingSemesterId === sem.id}
                        className="ml-2 inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                      >
                        <ArrowUpCircle size={12} />
                        {promotingSemesterId === sem.id ? 'Promoting...' : 'Promote'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <div className="text-center py-12 px-4">
            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Calendar size={24} className="text-gray-400" />
            </div>
            <p className="text-gray-900 font-medium">No semesters found</p>
            <p className="mt-1 text-sm text-gray-500 max-w-sm mx-auto">
              Add a new semester or copy from an existing one to initialize structural timetables.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

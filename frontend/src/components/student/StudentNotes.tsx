import { ErrorState } from '../Feedback';
import { notes as loadNotes, type Note } from '../../services/resources';
import { notify, confirmAction } from '../../services/notifications';
import React, { useState, useEffect } from 'react';
import type { User } from '../../types';
import API from '../../services/api';

export const StudentNotes: React.FC<{ user: User }> = ({ user }) => {
  const [notes, setNotes] = useState<Note[]>([]); // Note shape
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Load notes from backend on mount
  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    const fetchNotes = async () => {
      try {
        const res = await loadNotes();
        if (active) setNotes(res);
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchNotes();
    return () => { active = false; };
  }, [attempt]);

  // Helper to download file
  const downloadFile = (base64: string, filename: string) => {
    const byteCharacters = atob(base64.split(',')[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (failed) return <ErrorState message="Unable to load notes." retry={() => setAttempt(n => n + 1)} />;
  if (loading) {
    return <div className="p-6 text-center">Loading notes...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Notes & Study Materials</h1>
        {/* Teacher upload button only visible to teachers */}
        {user.role === 'teacher' && (
          <button
            onClick={() => {
              // Navigate to teacher notes upload page via context? For simplicity, we could open a modal.
              // Here we just alert that they need to go to teacher dashboard.
              notify('Please go to Teacher Dashboard to upload notes.', 'warning');
            }}
            className="w-full sm:w-auto min-h-11 px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition"
          >
            Upload New Note
          </button>
        )}
      </div>

      {notes.length === 0 ? (
        <p className="text-gray-500 text-center py-12">
          No notes available yet.
        </p>
      ) : (
        <div className="space-y-4">
          {notes.map(note => (
            <div key={note.id} className="border rounded-xl p-4 bg-white shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-semibold text-gray-800">{note.title}</h3>
                  <p className="text-sm text-gray-500 mt-1">
                    Uploaded by <span className="font-medium">{note.uploadedBy}</span>{' '}
                    <span className="text-gray-400">
                      {new Date(note.timestamp).toLocaleString()}
                    </span>
                  </p>
                  {note.description && (
                    <p className="mt-2 text-gray-700">{note.description}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 sm:ml-4 sm:justify-end">
                  {note.fileName && (
                    <button
                      onClick={() => downloadFile(note.fileBase64, note.fileName || 'note')}
                      className="min-h-10 px-3 py-2 bg-green-600 text-xs text-white rounded hover:bg-green-700 transition"
                    >
                      Download
                    </button>
                  )}
                  {/* Optionally allow teacher to delete their own notes */}
                  {user.role === 'teacher' && note.uploadedBy === user.name && (
                    <button
                      onClick={async () => {
                        if (await confirmAction('Delete this note?')) {
                          try {
                            await API.delete(`/notes/${note.id}`);
                            setNotes((prev) => prev.filter((n) => n.id !== note.id));
                          } catch (err) {
                            console.error(err);
                            notify('Failed to delete note.', 'error');
                          }
                        }
                      }}
                      className="min-h-10 px-3 py-2 bg-red-600 text-xs text-white rounded hover:bg-red-700 transition"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

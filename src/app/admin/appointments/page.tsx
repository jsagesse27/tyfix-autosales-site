'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Search, Trash2, Calendar, Clock, CheckCircle, XCircle, Phone } from 'lucide-react';
import { timeAgo } from '@/lib/utils';

interface Appointment {
  id: string;
  name: string;
  phone: string;
  email: string;
  instagram: string | null;
  preferred_date: string;
  preferred_time: string;
  vehicle_interest: string | null;
  notes: string | null;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  created_at: string;
}

const STATUS_STYLES: Record<string, string> = {
  pending:   'bg-blue-100 text-blue-700',
  confirmed: 'bg-green-100 text-green-700',
  completed: 'bg-slate-100 text-slate-600',
  cancelled: 'bg-red-100 text-red-600',
};

const STATUS_EMOJI: Record<string, string> = {
  pending:   '🔵',
  confirmed: '✅',
  completed: '✔️',
  cancelled: '❌',
};

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function AdminAppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const supabase = createClient();

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('appointments')
      .select('*')
      .order('preferred_date', { ascending: true })
      .order('preferred_time', { ascending: true })
      .limit(500);
    setAppointments((data as Appointment[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const updateStatus = async (id: string, status: string) => {
    await supabase.from('appointments').update({ status }).eq('id', id);
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: status as Appointment['status'] } : a))
    );
  };

  const deleteAppt = async (id: string) => {
    if (!confirm('Delete this appointment? This cannot be undone.')) return;
    await supabase.from('appointments').delete().eq('id', id);
    setAppointments((prev) => prev.filter((a) => a.id !== id));
  };

  const today = todayStr();
  const todaysAppts = appointments.filter(
    (a) => a.preferred_date === today && a.status !== 'cancelled'
  );

  const filtered = appointments.filter((a) => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return `${a.name} ${a.phone} ${a.email} ${a.vehicle_interest}`.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">

      {/* Today's Schedule */}
      <div className="admin-card">
        <div className="flex items-center gap-2 mb-4">
          <Calendar size={18} className="text-primary" />
          <h2 className="text-lg font-bold text-gray-900">Today's Schedule</h2>
          {todaysAppts.length > 0 && (
            <span className="ml-auto px-2.5 py-0.5 bg-primary/10 text-primary rounded-full text-xs font-black">
              {todaysAppts.length} appointment{todaysAppts.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        {loading ? (
          <div className="text-gray-400 text-sm py-4 text-center">Loading…</div>
        ) : todaysAppts.length === 0 ? (
          <p className="text-gray-400 text-sm py-4 text-center">No appointments scheduled for today.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {todaysAppts
              .sort((a, b) => a.preferred_time.localeCompare(b.preferred_time))
              .map((appt) => (
              <div
                key={appt.id}
                className={`rounded-2xl border-2 p-4 ${
                  appt.status === 'confirmed' ? 'border-green-200 bg-green-50' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Clock size={13} className="text-slate-400" />
                      <span className="font-black text-slate-900">{appt.preferred_time}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${STATUS_STYLES[appt.status]}`}>
                        {STATUS_EMOJI[appt.status]} {appt.status}
                      </span>
                    </div>
                    <p className="font-bold text-slate-900 text-sm">{appt.name}</p>
                    <a href={`tel:${appt.phone}`} className="flex items-center gap-1 text-xs text-slate-500 hover:text-primary mt-0.5">
                      <Phone size={11} /> {appt.phone}
                    </a>
                    {appt.vehicle_interest && (
                      <p className="text-xs text-slate-400 mt-1 truncate max-w-[200px]">🚗 {appt.vehicle_interest}</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {appt.status === 'pending' && (
                      <button
                        onClick={() => updateStatus(appt.id, 'confirmed')}
                        className="flex items-center gap-1 px-2.5 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold transition-colors"
                      >
                        <CheckCircle size={12} /> Confirm
                      </button>
                    )}
                    {appt.status !== 'cancelled' && (
                      <button
                        onClick={() => updateStatus(appt.id, 'cancelled')}
                        className="flex items-center gap-1 px-2.5 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-xs font-bold transition-colors"
                      >
                        <XCircle size={12} /> Cancel
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            placeholder="Search appointments…"
            className="input-field pl-9 text-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input-field w-auto text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Status</option>
          <option value="pending">🔵 Pending</option>
          <option value="confirmed">✅ Confirmed</option>
          <option value="completed">✔️ Completed</option>
          <option value="cancelled">❌ Cancelled</option>
        </select>
      </div>

      {/* All Appointments Table */}
      <div className="admin-card !p-0 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-400">Loading appointments…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            {search || statusFilter !== 'all' ? 'No appointments match your filters.' : 'No appointments yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-sans">
              <thead>
                <tr className="text-left text-xs text-gray-400 uppercase border-b border-gray-100 bg-gray-50/50">
                  <th className="p-4 font-bold">Date & Time</th>
                  <th className="p-4 font-bold">Name</th>
                  <th className="p-4 font-bold">Contact</th>
                  <th className="p-4 font-bold">Vehicle</th>
                  <th className="p-4 font-bold">Status</th>
                  <th className="p-4 font-bold">Booked</th>
                  <th className="p-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((appt) => {
                  const isToday = appt.preferred_date === today;
                  return (
                    <tr
                      key={appt.id}
                      className={`hover:bg-slate-50/80 transition-colors group ${isToday ? 'bg-blue-50/30' : ''}`}
                    >
                      <td className="p-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className={`font-black text-sm ${isToday ? 'text-primary' : 'text-slate-900'}`}>
                            {isToday ? '📅 Today' : appt.preferred_date}
                          </span>
                          <span className="text-slate-500 text-xs font-bold">{appt.preferred_time}</span>
                        </div>
                      </td>
                      <td className="p-4 font-black text-slate-900">{appt.name}</td>
                      <td className="p-4">
                        <div className="flex flex-col gap-0.5">
                          <a href={`tel:${appt.phone}`} className="font-bold text-slate-700 hover:text-primary text-sm">{appt.phone}</a>
                          <span className="text-xs text-slate-400">{appt.email}</span>
                          {appt.instagram && (
                            <span className="text-xs text-pink-500 font-bold">@{appt.instagram}</span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <p className="text-slate-700 text-sm max-w-[200px] truncate font-medium">{appt.vehicle_interest || '—'}</p>
                      </td>
                      <td className="p-4">
                        <select
                          className={`text-xs font-bold rounded-full px-2.5 py-1 border cursor-pointer ${STATUS_STYLES[appt.status]} border-current/20`}
                          value={appt.status}
                          onChange={(e) => updateStatus(appt.id, e.target.value)}
                        >
                          <option value="pending">🔵 Pending</option>
                          <option value="confirmed">✅ Confirmed</option>
                          <option value="completed">✔️ Completed</option>
                          <option value="cancelled">❌ Cancelled</option>
                        </select>
                      </td>
                      <td className="p-4 text-slate-400 whitespace-nowrap text-xs">{timeAgo(appt.created_at)}</td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => deleteAppt(appt.id)}
                          title="Delete appointment"
                          className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-gray-400 text-center font-bold uppercase tracking-widest">
        {filtered.length} appointment{filtered.length !== 1 ? 's' : ''} total
      </p>
    </div>
  );
}

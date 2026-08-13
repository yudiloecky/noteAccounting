'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';

const MONTH_NAMES = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

function fmtRp(n) { return 'Rp ' + Math.round(n || 0).toLocaleString('id-ID'); }
function pad(n) { return n.toString().padStart(2, '0'); }
function toLocalInput(iso) {
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
}
function localDateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function localMonthKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
function fmtDateHeader(d) { return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }); }
function fmtClockTime(d) { return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); }
function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function sumTotals(list) {
  let pendapatan = 0, pengeluaran = 0;
  list.forEach((t) => {
    if (t.mode === 'pendapatan') pendapatan += Number(t.nominal);
    else pengeluaran += Number(t.nominal);
  });
  return { pendapatan, pengeluaran, saldo: pendapatan - pengeluaran };
}

export default function Home() {
  const [activeTab, setActiveTab] = useState('input');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [, setTick] = useState(0);

  const fetchAll = useCallback(async () => {
    const { data } = await supabase.from('transactions').select('*').order('trans_datetime', { ascending: false });
    if (data) setTransactions(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
    const channel = supabase
      .channel('transactions-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, fetchAll)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [fetchAll]);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);

  async function addTransaction(payload) {
    const { error } = await supabase.from('transactions').insert(payload);
    fetchAll();
    return error;
  }
  async function updateTransaction(id, payload) {
    await supabase.from('transactions').update(payload).eq('id', id);
    fetchAll();
  }
  async function deleteTransaction(id) {
    if (!confirm('Hapus data transaksi ini secara permanen?')) return;
    await supabase.from('transactions').delete().eq('id', id);
    fetchAll();
  }

  if (loading) {
    return <div className="app" style={{ padding: '40px 16px', color: 'var(--text-muted)' }}>Memuat data dari Supabase...</div>;
  }

  return (
    <div className="app">
      <header>
        <div className="brand">
          <div className="brand-dot"></div>
          <div>
            <h1>noteAccounting</h1>
            <span>Pencatatan pengeluaran &amp; pendapatan harian</span>
          </div>
        </div>
        <div className="clock">{new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
      </header>

      <nav>
        <button className={activeTab === 'input' ? 'active' : ''} onClick={() => setActiveTab('input')}>Input</button>
        <button className={activeTab === 'history' ? 'active' : ''} onClick={() => setActiveTab('history')}>Riwayat</button>
        <button className={activeTab === 'report' ? 'active' : ''} onClick={() => setActiveTab('report')}>Laporan</button>
      </nav>

      {activeTab === 'input' && <InputTab addTransaction={addTransaction} />}
      {activeTab === 'history' && <HistoryTab transactions={transactions} updateTransaction={updateTransaction} deleteTransaction={deleteTransaction} />}
      {activeTab === 'report' && <ReportTab transactions={transactions} />}
    </div>
  );
}

function InputTab({ addTransaction }) {
  const [mode, setMode] = useState('pendapatan');
  const [userName, setUserName] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [nominal, setNominal] = useState('');
  const [datetime, setDatetime] = useState(toLocalInput(new Date().toISOString()));
  const [msg, setMsg] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg(null);
    if (!userName.trim()) return setMsg({ type: 'err', text: 'Nama user wajib diisi.' });
    const nominalNum = parseFloat(nominal);
    if (isNaN(nominalNum) || nominalNum <= 0) return setMsg({ type: 'err', text: 'Nominal harus lebih dari 0.' });
    if (!datetime) return setMsg({ type: 'err', text: 'Tanggal & jam wajib diisi.' });

    const error = await addTransaction({
      mode,
      user_name: userName.trim(),
      keterangan: keterangan.trim(),
      nominal: nominalNum,
      trans_datetime: new Date(datetime).toISOString(),
    });
    if (error) {
      setMsg({ type: 'err', text: 'Gagal menyimpan data. Coba lagi.' });
    } else {
      setMsg({ type: 'ok', text: `Berhasil dicatat sebagai ${mode === 'pendapatan' ? 'pendapatan' : 'pengeluaran'}.` });
      setKeterangan('');
      setNominal('');
      setDatetime(toLocalInput(new Date().toISOString()));
    }
  }

  return (
    <div>
      <div className="row-between"><h2>Input Transaksi</h2></div>
      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field">
              <label>Mode</label>
              <div className="mode-toggle">
                <button type="button" className={`income ${mode === 'pendapatan' ? 'active' : ''}`} onClick={() => setMode('pendapatan')}>Pendapatan</button>
                <button type="button" className={`expense ${mode === 'pengeluaran' ? 'active' : ''}`} onClick={() => setMode('pengeluaran')}>Pengeluaran</button>
              </div>
            </div>
            <div className="field">
              <label>User</label>
              <input type="text" value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="Nama kamu" />
            </div>
            <div className="field">
              <label>Keterangan</label>
              <input type="text" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder="Contoh: Beli kertas struk" />
            </div>
            <div className="field">
              <label>Nominal (Rp)</label>
              <input type="number" value={nominal} onChange={(e) => setNominal(e.target.value)} placeholder="50000" min="0" />
            </div>
            <div className="field">
              <label>Tanggal &amp; Jam</label>
              <input type="datetime-local" value={datetime} onChange={(e) => setDatetime(e.target.value)} />
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <button type="submit" className="btn btn-teal">Simpan Transaksi</button>
          </div>
          {msg && <div className={`msg ${msg.type === 'ok' ? 'ok' : 'err'}`}>{msg.text}</div>}
        </form>
      </div>
      <p className="note">Data langsung tersimpan ke database dan tersinkron real-time ke semua device yang membuka aplikasi ini.</p>
    </div>
  );
}

function HistoryTab({ transactions, updateTransaction, deleteTransaction }) {
  const [editing, setEditing] = useState(null);

  if (transactions.length === 0) {
    return <div><div className="row-between"><h2>Riwayat Transaksi</h2></div><div className="empty">Belum ada transaksi yang dicatat.</div></div>;
  }

  const sorted = [...transactions].sort((a, b) => new Date(b.trans_datetime) - new Date(a.trans_datetime));
  let lastDate = null;
  const rows = [];
  sorted.forEach((t) => {
    const d = new Date(t.trans_datetime);
    if (!lastDate || !sameDay(lastDate, d)) {
      rows.push(<div className="date-label" key={'d-' + t.id}>{fmtDateHeader(d)}</div>);
      lastDate = d;
    }
    const isIncome = t.mode === 'pendapatan';
    rows.push(
      <div className="log-item" key={t.id}>
        <span className={`log-dot ${isIncome ? 'income' : 'expense'}`}></span>
        <div className="log-main">
          <div className="log-title">{t.keterangan || (isIncome ? 'Pendapatan' : 'Pengeluaran')}</div>
          <div className="log-sub">{fmtClockTime(d)} &middot; {t.user_name}</div>
        </div>
        <div className={`log-amount ${isIncome ? 'income' : 'expense'}`}>{isIncome ? '+' : '-'}{fmtRp(t.nominal)}</div>
        <div className="log-actions">
          <button className="icon-btn" onClick={() => setEditing(t)}>Edit</button>
          <button className="icon-btn" onClick={() => deleteTransaction(t.id)}>Hapus</button>
        </div>
      </div>
    );
  });

  return (
    <div>
      <div className="row-between"><h2>Riwayat Transaksi</h2></div>
      <div>{rows}</div>
      {editing && (
        <EditModal transaction={editing} onClose={() => setEditing(null)}
          onSave={(payload) => { updateTransaction(editing.id, payload); setEditing(null); }} />
      )}
    </div>
  );
}

function EditModal({ transaction, onClose, onSave }) {
  const [mode, setMode] = useState(transaction.mode);
  const [userName, setUserName] = useState(transaction.user_name);
  const [keterangan, setKeterangan] = useState(transaction.keterangan || '');
  const [nominal, setNominal] = useState(transaction.nominal);
  const [datetime, setDatetime] = useState(toLocalInput(transaction.trans_datetime));

  function handleSave() {
    const nominalNum = parseFloat(nominal);
    if (!userName.trim() || isNaN(nominalNum) || nominalNum <= 0 || !datetime) {
      alert('Isi semua data dengan benar.');
      return;
    }
    onSave({
      mode, user_name: userName.trim(), keterangan: keterangan.trim(),
      nominal: nominalNum, trans_datetime: new Date(datetime).toISOString(),
    });
  }

  return (
    <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={(e) => e.currentTarget === e.target && onClose()}>
      <div className="card" style={{ width: '100%', maxWidth: 360, maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 style={{ marginBottom: 14 }}>Edit Transaksi</h2>
        <div className="field" style={{ marginBottom: 12 }}>
          <label>Mode</label>
          <div className="mode-toggle">
            <button type="button" className={`income ${mode === 'pendapatan' ? 'active' : ''}`} onClick={() => setMode('pendapatan')}>Pendapatan</button>
            <button type="button" className={`expense ${mode === 'pengeluaran' ? 'active' : ''}`} onClick={() => setMode('pengeluaran')}>Pengeluaran</button>
          </div>
        </div>
        <div className="field" style={{ marginBottom: 12 }}><label>User</label><input type="text" value={userName} onChange={(e) => setUserName(e.target.value)} /></div>
        <div className="field" style={{ marginBottom: 12 }}><label>Keterangan</label><input type="text" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} /></div>
        <div className="field" style={{ marginBottom: 12 }}><label>Nominal (Rp)</label><input type="number" value={nominal} onChange={(e) => setNominal(e.target.value)} /></div>
        <div className="field" style={{ marginBottom: 12 }}><label>Tanggal &amp; Jam</label><input type="datetime-local" value={datetime} onChange={(e) => setDatetime(e.target.value)} /></div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="btn btn-ghost" onClick={onClose}>Batal</button>
          <button className="btn btn-teal" onClick={handleSave}>Simpan</button>
        </div>
      </div>
    </div>
  );
}

function ReportTab({ transactions }) {
  const [sub, setSub] = useState('harian');
  return (
    <div>
      <div className="row-between"><h2>Laporan</h2></div>
      <div className="subnav">
        <button className={sub === 'harian' ? 'active' : ''} onClick={() => setSub('harian')}>Harian</button>
        <button className={sub === 'bulanan' ? 'active' : ''} onClick={() => setSub('bulanan')}>Bulanan</button>
        <button className={sub === 'tahunan' ? 'active' : ''} onClick={() => setSub('tahunan')}>Tahunan</button>
      </div>
      {sub === 'harian' && <ReportHarian transactions={transactions} />}
      {sub === 'bulanan' && <ReportBulanan transactions={transactions} />}
      {sub === 'tahunan' && <ReportTahunan transactions={transactions} />}
    </div>
  );
}

function ReportHarian({ transactions }) {
  const [date, setDate] = useState(localDateKey(new Date()));
  const dayList = useMemo(() => transactions.filter((t) => localDateKey(new Date(t.trans_datetime)) === date)
    .sort((a, b) => new Date(b.trans_datetime) - new Date(a.trans_datetime)), [transactions, date]);
  const totals = sumTotals(dayList);

  return (
    <div>
      <div className="filter-row">
        <span>Tanggal</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div className="stat-grid">
        <div className="stat-card"><div className="stat-label">Total Pendapatan</div><div className="stat-value">{fmtRp(totals.pendapatan)}</div></div>
        <div className="stat-card coral"><div className="stat-label">Total Pengeluaran</div><div className="stat-value">{fmtRp(totals.pengeluaran)}</div></div>
        <div className="stat-card amber"><div className="stat-label">Saldo Bersih</div><div className="stat-value">{fmtRp(totals.saldo)}</div></div>
      </div>
      {dayList.length === 0 ? <div className="empty">Tidak ada transaksi pada tanggal ini.</div> : (
        <div>
          {dayList.map((t) => {
            const isIncome = t.mode === 'pendapatan';
            const d = new Date(t.trans_datetime);
            return (
              <div className="log-item" key={t.id}>
                <span className={`log-dot ${isIncome ? 'income' : 'expense'}`}></span>
                <div className="log-main">
                  <div className="log-title">{t.keterangan || (isIncome ? 'Pendapatan' : 'Pengeluaran')}</div>
                  <div className="log-sub">{fmtClockTime(d)} &middot; {t.user_name}</div>
                </div>
                <div className={`log-amount ${isIncome ? 'income' : 'expense'}`}>{isIncome ? '+' : '-'}{fmtRp(t.nominal)}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ReportBulanan({ transactions }) {
  const [month, setMonth] = useState(localMonthKey(new Date()));
  const monthList = useMemo(() => transactions.filter((t) => localMonthKey(new Date(t.trans_datetime)) === month), [transactions, month]);
  const totals = sumTotals(monthList);

  const perDay = {};
  monthList.forEach((t) => {
    const key = localDateKey(new Date(t.trans_datetime));
    if (!perDay[key]) perDay[key] = [];
    perDay[key].push(t);
  });
  const dayRows = Object.keys(perDay).sort().map((key) => {
    const s = sumTotals(perDay[key]);
    const d = new Date(key + 'T00:00:00');
    return { label: d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }), ...s };
  });

  return (
    <div>
      <div className="filter-row">
        <span>Bulan</span>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      </div>
      <div className="stat-grid">
        <div className="stat-card"><div className="stat-label">Total Pendapatan</div><div className="stat-value">{fmtRp(totals.pendapatan)}</div></div>
        <div className="stat-card coral"><div className="stat-label">Total Pengeluaran</div><div className="stat-value">{fmtRp(totals.pengeluaran)}</div></div>
        <div className="stat-card amber"><div className="stat-label">Saldo Bersih</div><div className="stat-value">{fmtRp(totals.saldo)}</div></div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead><tr><th>Tanggal</th><th style={{ textAlign: 'right' }}>Pendapatan</th><th style={{ textAlign: 'right' }}>Pengeluaran</th><th style={{ textAlign: 'right' }}>Saldo</th></tr></thead>
          <tbody>
            {dayRows.length === 0
              ? <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>Tidak ada transaksi pada bulan ini.</td></tr>
              : dayRows.map((r, i) => (
                <tr key={i}><td>{r.label}</td><td className="num pos">{fmtRp(r.pendapatan)}</td><td className="num neg">{fmtRp(r.pengeluaran)}</td><td className="num">{fmtRp(r.saldo)}</td></tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ReportTahunan({ transactions }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const yearList = useMemo(() => transactions.filter((t) => new Date(t.trans_datetime).getFullYear() === Number(year)), [transactions, year]);
  const totals = sumTotals(yearList);

  const perMonth = Array.from({ length: 12 }, () => []);
  yearList.forEach((t) => { perMonth[new Date(t.trans_datetime).getMonth()].push(t); });
  const monthRows = perMonth.map((list, i) => ({ label: MONTH_NAMES[i], ...sumTotals(list) }));

  return (
    <div>
      <div className="filter-row">
        <span>Tahun</span>
        <input type="number" value={year} onChange={(e) => setYear(e.target.value)} style={{ width: 100 }} />
      </div>
      <div className="stat-grid">
        <div className="stat-card"><div className="stat-label">Total Pendapatan</div><div className="stat-value">{fmtRp(totals.pendapatan)}</div></div>
        <div className="stat-card coral"><div className="stat-label">Total Pengeluaran</div><div className="stat-value">{fmtRp(totals.pengeluaran)}</div></div>
        <div className="stat-card amber"><div className="stat-label">Saldo Bersih</div><div className="stat-value">{fmtRp(totals.saldo)}</div></div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead><tr><th>Bulan</th><th style={{ textAlign: 'right' }}>Pendapatan</th><th style={{ textAlign: 'right' }}>Pengeluaran</th><th style={{ textAlign: 'right' }}>Saldo</th></tr></thead>
          <tbody>
            {monthRows.map((r, i) => (
              <tr key={i}><td>{r.label}</td><td className="num pos">{fmtRp(r.pendapatan)}</td><td className="num neg">{fmtRp(r.pengeluaran)}</td><td className="num">{fmtRp(r.saldo)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

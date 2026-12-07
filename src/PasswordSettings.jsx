import React, { useCallback, useEffect, useState } from 'react';

export default function PasswordSettings({ api, isAdmin }) {
  const [status, setStatus] = useState(null);
  const [requests, setRequests] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const [state, pending] = await Promise.all([
      api('/account/password'),
      isAdmin ? api('/account/password-requests') : Promise.resolve([])
    ]);
    setStatus(state.status);
    setRequests(pending);
  }, [api, isAdmin]);

  useEffect(() => {
    refresh().catch(problem => setError(problem.message));
  }, [refresh]);

  async function perform(work) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const currentPassword = fields.get('currentPassword');
    const newPassword = fields.get('newPassword');
    if (newPassword !== fields.get('confirmPassword')) {
      setMessage('');
      setError('The new passwords don’t match.');
      return;
    }
    await perform(async () => {
      await api('/account/password', {
        method: 'POST', body: JSON.stringify({ currentPassword, newPassword })
      });
      form.reset();
      setStatus(isAdmin ? 'direct' : 'none');
      setMessage('Password updated.');
    });
  }

  return (
    <div className="people-grid">
      <section className="panel">
        <h3>Change your password</h3>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="notice" role="status">{message}</p>}
        {status === null && !error && <p className="muted" role="status">Loading password settings…</p>}
        {status === 'none' && (
          <>
            <p className="muted">Ask an admin to approve your password change.</p>
            <button className="primary" disabled={busy} onClick={() => perform(async () => {
              const result = await api('/account/password/request', { method: 'POST' });
              setStatus(result.status);
            })}>Request approval</button>
          </>
        )}
        {status === 'pending' && <p className="muted" role="status">Waiting for admin approval.</p>}
        {(status === null && error || status === 'pending') && (
          <button className="secondary" disabled={busy} onClick={() => perform(refresh)}>Refresh status</button>
        )}
        {(status === 'approved' || status === 'direct') && (
          <form onSubmit={changePassword}>
            {status === 'approved' && <p className="muted">Your request was approved.</p>}
            <label>Current password<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
            <label>New password<input name="newPassword" type="password" autoComplete="new-password" minLength={8} required /></label>
            <label>Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required /></label>
            <button className="primary" disabled={busy}>Save password</button>
          </form>
        )}
      </section>
      {isAdmin && (
        <section className="panel">
          <div className="panel-head">
            <h3>Password requests</h3>
            <button className="secondary" disabled={busy} onClick={() => perform(refresh)}>Refresh</button>
          </div>
          {!requests.length && status !== null && <p className="muted">No pending requests.</p>}
          {requests.map(request => (
            <div className="person" key={request.employee_id}>
              <div><strong>{request.full_name}</strong><small>{request.email}</small></div>
              <button className="secondary" disabled={busy} onClick={() => perform(async () => {
                await api(`/account/password-requests/${request.employee_id}/approve`, { method: 'POST' });
                setRequests(items => items.filter(item => item.employee_id !== request.employee_id));
                setMessage('Password change approved.');
              })}>Approve</button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

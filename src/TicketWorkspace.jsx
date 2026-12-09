import React, { useEffect, useRef, useState } from 'react';

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short'
});

export function useLiveApi(api, path, refresh) {
  const [result, setResult] = useState({ path: null, value: null, error: '' });

  useEffect(() => {
    if (!path) return;
    let active = true;
    let pending = false;
    const load = async () => {
      if (pending) return;
      pending = true;
      try {
        const value = await api(path);
        if (active) setResult({ path, value, error: '' });
      } catch (error) {
        if (active) {
          setResult(previous => ({
            path,
            value: previous.path === path ? previous.value : null,
            error: error.message
          }));
        }
      } finally {
        pending = false;
      }
    };
    load();
    const interval = window.setInterval(load, 10000);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', load);
    };
  }, [api, path, refresh]);

  return result.path === path ? result : { value: null, error: '' };
}

function TicketStatus({ ticket }) {
  const status = ticket.status_name === 'Assigned' && ticket.assigned_to === null ? 'Accepted' : ticket.status_name;
  return <span className="status" style={{ '--status': ticket.status_color }}>{status}</span>;
}

export function TicketTable({ tickets, onOpen }) {
  return <div className="table-wrap">
    <table>
      <thead>
        <tr><th>Ticket</th><th>Department</th><th>Priority</th><th>Status</th><th>Created by</th><th>Assignee</th></tr>
      </thead>
      <tbody>
        {tickets.map(ticket => <tr key={ticket.id}>
          <td>
            <button className="ticket-link" onClick={() => onOpen(ticket.id)} aria-label={`Open ${ticket.ticket_number} history and details`}>
              {ticket.ticket_number}
            </button>
            <div>{ticket.title}</div>
          </td>
          <td>{ticket.department_name}</td>
          <td><span className={`priority p-${ticket.priority_name.toLowerCase()}`}>{ticket.priority_name}</span></td>
          <td><TicketStatus ticket={ticket}/></td>
          <td>{ticket.creator_name}</td>
          <td>{ticket.assignee_name || 'Unassigned'}</td>
        </tr>)}
        {!tickets.length && <tr><td colSpan="6" className="empty">No tickets yet.</td></tr>}
      </tbody>
    </table>
  </div>;
}

export function Tickets({ feed, selectedId, onOpen, onClose, api, action, refresh }) {
  return <>
    {selectedId !== null && <TicketDetail key={selectedId} id={selectedId} onClose={onClose} api={api} action={action} refresh={refresh}/>}
    <div className="panel">
      <div className="panel-head"><h3>All tickets</h3></div>
      {feed.error && <p className="error" role="alert">{feed.error}</p>}
      {feed.value
        ? <TicketTable tickets={feed.value} onOpen={onOpen}/>
        : !feed.error && <p className="muted">Loading tickets…</p>}
    </div>
  </>;
}

const statusButtons = [
  { action: 'approve', status: 'Accepted', label: 'Accept ticket' },
  { action: 'start', status: 'In Progress', label: 'Start work' },
  { action: 'resolve', status: 'Resolved', label: 'Resolve ticket' },
  { action: 'reject', status: 'Rejected', label: 'Reject ticket' },
  { action: 'reopen', status: 'Pending', label: 'Reopen ticket' }
];

function TicketDetail({ id, onClose, api, action, refresh }) {
  const { value, error } = useLiveApi(api, `/tickets/${id}`, refresh);
  const [busy, setBusy] = useState(false);
  const panel = useRef(null);

  useEffect(() => { panel.current?.focus(); }, []);

  async function change(endpoint, body, method = 'PATCH') {
    setBusy(true);
    try {
      await action(() => api(`/tickets/${id}/${endpoint}`, {
        method,
        body: body && JSON.stringify(body)
      }));
    } finally {
      setBusy(false);
    }
  }

  return <section ref={panel} tabIndex={-1} className="panel ticket-detail" aria-label="Ticket details">
    <div className="panel-head">
      <div>
        {value && <p className="eyebrow">{value.ticket.ticket_number}</p>}
        <h3>{value?.ticket.title || 'Ticket details'}</h3>
      </div>
      <button className="secondary ticket-button" onClick={onClose}>Close details</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {!value && !error && <p className="muted">Loading ticket…</p>}
    {value && <>
      <p className="ticket-description">{value.ticket.description}</p>
      <dl className="ticket-facts">
        <div><dt>Status</dt><dd><TicketStatus ticket={value.ticket}/></dd></div>
        <div><dt>Assignee</dt><dd>{value.ticket.assignee_name || 'Unassigned'}</dd></div>
        <div><dt>Department</dt><dd>{value.ticket.department_name}</dd></div>
        <div><dt>Priority</dt><dd>{value.ticket.priority_name}</dd></div>
      </dl>
      <div className="ticket-actions">
        {value.actions.includes('claim') && <button className="secondary ticket-button" disabled={busy} onClick={() => change('claim')}>Take ticket</button>}
        {value.actions.includes('request_transfer') &&
          <button className="secondary ticket-button" disabled={busy}
            onClick={() => change('transfer-requests', { assignee_id: value.ticket.assigned_to }, 'POST')}>
            Request to take over
          </button>}
        {statusButtons.filter(button => value.actions.includes(button.action)).map(button =>
          <button key={button.action} className="secondary ticket-button" disabled={busy} onClick={() => change('status', { status: button.status })}>
            {button.label}
          </button>
        )}
      </div>
      {value.transfer && <section className="ticket-transfer" aria-label="Pending takeover request">
        <p><strong>{value.transfer.requester_name || 'A teammate'}</strong> requested to take over this ticket.</p>
        {value.actions.includes('respond_transfer')
          ? <div className="ticket-actions">
              <button className="primary ticket-button" disabled={busy}
                onClick={() => change(`transfer-requests/${value.transfer.id}`, { decision: 'accept' })}>
                Stop work and accept
              </button>
              <button className="secondary ticket-button" disabled={busy}
                onClick={() => change(`transfer-requests/${value.transfer.id}`, { decision: 'decline' })}>
                Decline request
              </button>
            </div>
          : <p className="muted">Waiting for {value.ticket.assignee_name} to respond.</p>}
      </section>}
      {value.actions.includes('assign') &&
        <AssigneeForm label="Assign ticket" teammates={value.teammates} busy={busy} onSubmit={employee_id => change('assign', { employee_id })}/>}
      {value.actions.includes('handoff') &&
        <AssigneeForm label="Hand off ticket" teammates={value.teammates} busy={busy} onSubmit={employee_id => change('handoff', { employee_id })}/>}
      <TicketHistory history={value.history}/>
    </>}
  </section>;
}

function AssigneeForm({ label, teammates, busy, onSubmit }) {
  const [selected, setSelected] = useState('');
  const assignee = teammates.some(teammate => String(teammate.id) === selected) ? selected : '';
  if (!teammates.length) return <p className="muted">There are no eligible teammates in this department.</p>;

  return <form className="ticket-assignee-form" onSubmit={event => {
    event.preventDefault();
    if (assignee) onSubmit(assignee);
  }}>
    <label>Employee
      <select required value={assignee} disabled={busy} onChange={event => setSelected(event.target.value)}>
        <option value="">Select an employee</option>
        {teammates.map(teammate => <option key={teammate.id} value={teammate.id}>{teammate.full_name}</option>)}
      </select>
    </label>
    <button className="primary" disabled={busy || !assignee}>{label}</button>
  </form>;
}

function eventDescription(event) {
  const actor = event.actor_name || 'A team member';
  const assignee = event.assignee_name || 'an employee';
  switch (event.kind) {
    case 'created': return `${actor} created the ticket`;
    case 'previous': return event.assignee_name ? `Previous recorded assignee: ${event.assignee_name}` : 'Previous recorded state';
    case 'approved': return `${actor} accepted the ticket for the department`;
    case 'assigned': return `${actor} assigned the ticket to ${assignee}`;
    case 'claimed': return `${actor} took the ticket`;
    case 'started': return `${actor} started work`;
    case 'handed_off': return `${actor} handed off the ticket to ${assignee}`;
    case 'transfer_requested': return `${actor} asked ${assignee} to hand over the ticket`;
    case 'transfer_accepted': return `${actor} accepted the takeover and handed the ticket to ${assignee}`;
    case 'transfer_declined': return `${actor} declined ${assignee}’s takeover request`;
    case 'resolved': return `${actor} resolved the ticket`;
    case 'rejected': return `${actor} rejected the ticket`;
    case 'reopened': return `${actor} reopened the ticket`;
    default: return 'Ticket updated';
  }
}

function TicketHistory({ history }) {
  return <div className="ticket-history">
    <h4>Ticket history</h4>
    <ol>
      {history.map(event => <li key={event.id}>
        <strong>{eventDescription(event)}</strong>
        <div className="muted"><time dateTime={event.created_at}>{dateFormatter.format(new Date(event.created_at))}</time> · {event.kind === 'approved' ? 'Accepted' : event.status_name}</div>
      </li>)}
    </ol>
  </div>;
}

function notificationDescription(notification) {
  if (notification.kind === 'claimed') return 'You took this ticket';
  const actor = notification.actor_name || 'A team member';
  if (notification.kind === 'handed_off') return `${actor} handed off this ticket to you`;
  if (notification.kind === 'transfer_requested') return `${actor} asked to take over this ticket`;
  if (notification.kind === 'transfer_accepted') return `${actor} accepted your takeover request`;
  if (notification.kind === 'transfer_declined') return `${actor} declined your takeover request`;
  return `${actor} assigned this ticket to you`;
}

export function NotificationInbox({ feed, onOpen }) {
  return <div className="panel">
    {feed.error && <p className="error" role="alert">{feed.error}</p>}
    {!feed.value && !feed.error && <p className="muted">Loading notifications…</p>}
    {feed.value?.length === 0 && <p className="muted">No notifications yet.</p>}
    {!!feed.value?.length && <ul className="assignment-inbox">
      {feed.value.map(notification => <li key={notification.id}>
        <button className={notification.read_at ? 'assignment-item' : 'assignment-item unread'} onClick={() => onOpen(notification)}>
          <strong>{notification.ticket_number} · {notification.title}</strong>
          <span>{notificationDescription(notification)}</span>
          <span className="muted">
            {!notification.read_at && <strong className="inbox-unread">Unread · </strong>}
            <time dateTime={notification.created_at}>{dateFormatter.format(new Date(notification.created_at))}</time>
          </span>
        </button>
      </li>)}
    </ul>}
  </div>;
}

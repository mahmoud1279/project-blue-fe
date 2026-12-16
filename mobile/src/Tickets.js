import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDate, useResource } from './api';
import { Button, colors, Copy, Feedback, Field, Heading, Panel, Select, styles } from './ui';

function status(ticket) {
  return ticket.status_name === 'Assigned' && ticket.assigned_to == null ? 'Accepted' : ticket.status_name;
}

export function TicketList({ feed, openTicket }) {
  return <>
    <Feedback error>{feed.error}</Feedback>
    {!feed.data && !feed.error && <Copy muted>Loading tickets…</Copy>}
    {feed.data?.length === 0 && <Copy muted>No tickets yet.</Copy>}
    {feed.data?.map(ticket => <Pressable key={ticket.id} accessibilityRole="button"
      accessibilityLabel={`${ticket.ticket_number}, ${ticket.title}, ${status(ticket)}`}
      style={({ pressed }) => [styles.panel, pressed && styles.dim]} onPress={() => openTicket(ticket.id)}>
      <View style={styles.row}>
        <Text style={local.reference}>{ticket.ticket_number}</Text>
        <Text style={local.tag}>{status(ticket)}</Text>
      </View>
      <Heading>{ticket.title}</Heading>
      <Copy muted>{ticket.department_name} · {ticket.priority_name}</Copy>
      <Copy muted>{ticket.assignee_name || 'Unassigned'}</Copy>
    </Pressable>)}
  </>;
}

const statusActions = [
  ['approve', 'Accepted', 'Accept ticket'],
  ['start', 'In Progress', 'Start work'],
  ['resolve', 'Resolved', 'Resolve ticket'],
  ['reject', 'Rejected', 'Reject ticket'],
  ['reopen', 'Pending', 'Reopen ticket']
];

export function TicketDetail({ id, api, revision, perform, busy }) {
  const feed = useResource(api, `/tickets/${id}`, revision, true);
  const [assignee, setAssignee] = useState(null);
  if (!feed.data) return feed.error ? <Feedback error>{feed.error}</Feedback> : <Copy muted>Loading ticket…</Copy>;
  const { ticket, actions, teammates, transfer, history } = feed.data;
  function change(endpoint, body, method = 'PATCH') {
    return perform(() => api(`/tickets/${id}/${endpoint}`, { method, body }));
  }
  const answer = decision => change(`transfer-requests/${transfer.id}`, { decision });
  return <>
    <Feedback error>{feed.error}</Feedback>
    <Panel>
      <Text style={local.reference}>{ticket.ticket_number}</Text>
      <Heading>{ticket.title}</Heading>
      <Copy>{ticket.description}</Copy>
      <View style={styles.row}><Text style={local.tag}>{status(ticket)}</Text><Copy muted>{ticket.priority_name} · {ticket.department_name}</Copy></View>
      <Copy>Assignee · {ticket.assignee_name || 'Unassigned'}</Copy>
      {actions.includes('claim') && <Button disabled={busy} onPress={() => change('claim')}>Take ticket</Button>}
      {actions.includes('request_transfer') && <Button secondary disabled={busy}
        onPress={() => change('transfer-requests', { assignee_id: ticket.assigned_to }, 'POST')}>Request to take over</Button>}
      {statusActions.filter(([action]) => actions.includes(action)).map(([action, nextStatus, label]) =>
        <Button key={action} secondary={action !== 'start' && action !== 'approve'} disabled={busy}
          onPress={() => change('status', { status: nextStatus })}>{label}</Button>
      )}
      {actions.includes('assign') && teammates.length > 0 && <>
        <Select label="Employee" options={teammates.map(employee => ({ id: employee.id, name: employee.full_name }))}
          value={assignee} onChange={setAssignee} disabled={busy}/>
        <Button disabled={busy || !teammates.some(employee => employee.id === assignee)}
          onPress={() => change('assign', { employee_id: assignee })}>Assign ticket</Button>
      </>}
    </Panel>
    {transfer && <Panel>
      <Heading>Takeover request</Heading>
      <Copy>{transfer.requester_name || 'A teammate'} requested to take over this ticket.</Copy>
      {actions.includes('respond_transfer') ? <>
        <Button disabled={busy} onPress={() => answer('accept')}>Stop work and accept</Button>
        <Button secondary disabled={busy} onPress={() => answer('decline')}>Decline request</Button>
      </> : <Copy muted>Waiting for {ticket.assignee_name} to respond.</Copy>}
    </Panel>}
    <Panel>
      <Heading>Ticket history</Heading>
      {history.map(event => <View key={event.id} style={local.event}>
        <Copy>{describeEvent(event)}</Copy>
        <Copy muted>{formatDate(event.created_at)} · {event.kind === 'approved' ? 'Accepted' : event.status_name}</Copy>
      </View>)}
    </Panel>
  </>;
}

function describeEvent(event) {
  const actor = event.actor_name || 'A team member';
  const assignee = event.assignee_name || 'a teammate';
  switch (event.kind) {
    case 'created': return `${actor} created the ticket`;
    case 'previous': return event.assignee_name ? `Previous assignee · ${assignee}` : 'Previous recorded state';
    case 'approved': return `${actor} accepted the ticket for the department`;
    case 'assigned': return `${actor} assigned the ticket to ${assignee}`;
    case 'claimed': return `${actor} took the ticket`;
    case 'started': return `${actor} started work`;
    case 'handed_off': return `${actor} handed the ticket to ${assignee}`;
    case 'transfer_requested': return `${actor} asked ${assignee} to hand over the ticket`;
    case 'transfer_accepted': return `${actor} accepted the takeover and handed the ticket to ${assignee}`;
    case 'transfer_declined': return `${actor} declined the takeover request from ${assignee}`;
    case 'resolved': return `${actor} resolved the ticket`;
    case 'rejected': return `${actor} rejected the ticket`;
    case 'reopened': return `${actor} reopened the ticket`;
    default: return 'Ticket updated';
  }
}

export function NewTicket({ user, options, api, perform, busy, done }) {
  const [form, setForm] = useState({
    department_id: user.department_id, priority_id: null, type_id: null, title: '', description: ''
  });
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  async function submit() {
    const result = await perform(() => api('/tickets', {
      method: 'POST',
      body: { ...form, title: form.title.trim(), description: form.description.trim() }
    }));
    if (result) done();
  }
  const ready = form.department_id && form.priority_id && form.type_id && form.title.trim() && form.description.trim();
  return <Panel>
    <Field label="Title" value={form.title} onChangeText={value => set('title', value)} maxLength={180}/>
    <Field label="Details" value={form.description} onChangeText={value => set('description', value)} multiline/>
    <Select label="Department" value={form.department_id} options={options.departments} onChange={value => set('department_id', value)}/>
    <Select label="Priority" value={form.priority_id} options={options.priorities} onChange={value => set('priority_id', value)}/>
    <Select label="Type" value={form.type_id} options={options.types} onChange={value => set('type_id', value)}/>
    <Button disabled={!ready || busy} onPress={submit}>{busy ? 'Submitting…' : 'Submit ticket'}</Button>
  </Panel>;
}

const labels = {
  assigned: 'assigned this ticket to you',
  handed_off: 'handed off this ticket to you',
  transfer_requested: 'asked to take over this ticket',
  transfer_accepted: 'accepted your takeover request',
  transfer_declined: 'declined your takeover request'
};

export function Notifications({ feed, open }) {
  return <>
    <Feedback error>{feed.error}</Feedback>
    {!feed.data && !feed.error && <Copy muted>Loading notifications…</Copy>}
    {feed.data?.length === 0 && <Copy muted>No notifications yet.</Copy>}
    {feed.data?.map(item => <Pressable key={item.id} accessibilityRole="button" onPress={() => open(item)}
      style={({ pressed }) => [styles.panel, !item.read_at && local.unread, pressed && styles.dim]}>
      <Text style={local.reference}>{item.ticket_number}{!item.read_at && ' · Unread'}</Text>
      <Heading>{item.title}</Heading>
      <Copy>{item.kind === 'claimed' ? 'You took this ticket' : `${item.actor_name || 'A team member'} ${labels[item.kind] || 'updated this ticket'}`}</Copy>
      <Copy muted>{formatDate(item.created_at)}</Copy>
    </Pressable>)}
  </>;
}

const local = StyleSheet.create({
  reference: { fontWeight: '700', fontSize: 13, color: '#164cae' },
  tag: { backgroundColor: colors.sky, color: '#164cae', borderRadius: 20, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 3, fontSize: 13, fontWeight: '600' },
  event: { gap: 4, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: '#b7caef' },
  unread: { backgroundColor: colors.sky }
});

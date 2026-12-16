import React, { useState } from 'react';
import { View } from 'react-native';
import { formatDate, useResource } from './api';
import { Button, Copy, Feedback, Field, Heading, Panel, Select, styles } from './ui';

const roles = [{ id: 'employee', name: 'Employee' }, { id: 'department_head', name: 'Department head' }];

export function People({ user, options, api, revision, perform, busy }) {
  const feed = useResource(api, '/employees', revision);
  const isAdmin = user.role === 'super_admin';
  const empty = { full_name: '', email: '', password: '', role: 'employee', department_id: user.department_id };
  const [form, setForm] = useState(empty);
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  async function addEmployee() {
    const result = await perform(() => api('/employees', {
      method: 'POST', body: { ...form, full_name: form.full_name.trim(), email: form.email.trim() }
    }));
    if (result) setForm(empty);
  }
  return <>
    <Panel>
      <Heading>Team members</Heading>
      <Feedback error>{feed.error}</Feedback>
      {!feed.data && !feed.error && <Copy muted>Loading employees…</Copy>}
      {feed.data?.length === 0 && <Copy muted>No employees yet.</Copy>}
      {feed.data?.map(employee => <View key={employee.id}>
        <Copy>{employee.full_name}</Copy>
        <Copy muted>{employee.email} · {employee.department_name || 'Unassigned'}</Copy>
      </View>)}
    </Panel>
    <Panel>
      <Heading>Add employee</Heading>
      <Field label="Full name" value={form.full_name} onChangeText={value => set('full_name', value)} maxLength={150}/>
      <Field label="Work email" value={form.email} onChangeText={value => set('email', value)} autoCapitalize="none" keyboardType="email-address" maxLength={190}/>
      <Field label="Temporary password" value={form.password} onChangeText={value => set('password', value)} secureTextEntry/>
      {isAdmin && <>
        <Select label="Role" options={roles} value={form.role} onChange={value => set('role', value)}/>
        <Select label="Department" options={options.departments} value={form.department_id} onChange={value => set('department_id', value)}/>
      </>}
      <Button disabled={busy || !form.full_name.trim() || !form.email.trim() || !form.password || !form.department_id}
        onPress={addEmployee}>Create employee</Button>
    </Panel>
    {isAdmin && <TicketOptions api={api} perform={perform} busy={busy}/>}
  </>;
}

function TicketOptions({ api, perform, busy }) {
  const [priority, setPriority] = useState('');
  const [level, setLevel] = useState('');
  const [type, setType] = useState('');
  async function addPriority() {
    const saved = await perform(() => api('/options/priorities', { method: 'POST', body: { name: priority.trim(), level: Number(level) } }));
    if (saved) { setPriority(''); setLevel(''); }
  }
  async function addType() {
    const saved = await perform(() => api('/options/types', { method: 'POST', body: { name: type.trim() } }));
    if (saved) setType('');
  }
  return <Panel>
    <Heading>Ticket settings</Heading>
    <Field label="Priority name" value={priority} onChangeText={setPriority} maxLength={40}/>
    <Field label="Level" value={level} onChangeText={setLevel} keyboardType="number-pad" maxLength={3}/>
    <Button disabled={busy || !priority.trim() || !/^\d+$/.test(level) || Number(level) < 1 || Number(level) > 255}
      onPress={addPriority}>Add priority</Button>
    <Field label="Ticket type" value={type} onChangeText={setType} maxLength={80}/>
    <Button disabled={busy || !type.trim()} onPress={addType}>Add type</Button>
  </Panel>;
}

export function PasswordSettings({ user, api, revision, perform, busy }) {
  const isAdmin = user.role === 'super_admin';
  const feed = useResource(api, '/account/password', revision, true);
  const approvals = useResource(api, isAdmin ? '/account/password-requests' : null, revision, true);
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const different = confirmation && newPassword !== confirmation;
  const status = feed.data?.status;
  async function changePassword() {
    const result = await perform(() => api('/account/password', { method: 'POST', body: { currentPassword, newPassword } }));
    if (result) { setCurrent(''); setNew(''); setConfirmation(''); }
  }
  return <>
    <Panel>
      <Heading>Change password</Heading>
      <Feedback error>{feed.error}</Feedback>
      {!status && !feed.error && <Copy muted>Loading password settings…</Copy>}
      {status === 'none' && <Button disabled={busy} onPress={() => perform(() => api('/account/password/request', { method: 'POST' }))}>Request approval</Button>}
      {status === 'pending' && <Copy muted>Waiting for an administrator to approve your request.</Copy>}
      {(status === 'approved' || status === 'direct') && <>
        <Field label="Current password" value={currentPassword} onChangeText={setCurrent} secureTextEntry autoComplete="current-password"/>
        <Field label="New password" value={newPassword} onChangeText={setNew} secureTextEntry autoComplete="new-password"/>
        <Field label="Confirm new password" value={confirmation} onChangeText={setConfirmation} secureTextEntry autoComplete="new-password"/>
        <Feedback error>{different ? 'The new passwords must match.' : ''}</Feedback>
        <Button disabled={busy || !currentPassword || [...newPassword].length < 8 || !confirmation || !!different}
          onPress={changePassword}>Update password</Button>
      </>}
    </Panel>
    {isAdmin && <Panel>
      <Heading>Password approvals</Heading>
      <Feedback error>{approvals.error}</Feedback>
      {!approvals.data && !approvals.error && <Copy muted>Loading requests…</Copy>}
      {approvals.data?.length === 0 && <Copy muted>No pending requests.</Copy>}
      {approvals.data?.map(item => <View key={item.employee_id} style={styles.field}>
        <Copy>{item.full_name}</Copy>
        <Copy muted>{item.email} · {formatDate(item.requested_at)}</Copy>
        <Button secondary disabled={busy} onPress={() => perform(() => api(`/account/password-requests/${item.employee_id}/approve`, { method: 'POST' }))}>Approve request</Button>
      </View>)}
    </Panel>}
  </>;
}

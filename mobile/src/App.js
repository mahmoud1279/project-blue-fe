import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { request, useResource } from './api';
import { NewTicket, Notifications, TicketDetail, TicketList } from './Tickets';
import { People, PasswordSettings } from './Settings';
import { Button, colors, Copy, Feedback, Field, Heading, Panel } from './ui';

const storageKey = 'priority-desk-session';
const secureOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signIn() {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      const session = await request('/auth/login', { method: 'POST', body: { email: email.trim(), password } });
      await onLogin(session);
    } catch (problem) {
      setError(problem.message === 'Network request failed' ? 'Check your internet connection and try again.' : problem.message);
    } finally {
      setBusy(false);
    }
  }
  return <ScrollView contentContainerStyle={local.login} keyboardShouldPersistTaps="handled">
    <View style={local.mark}><Text style={local.markText}>P</Text></View>
    <Heading>Priority Desk</Heading>
    <Panel>
      <Heading>Sign in</Heading>
      <Field label="Work email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
        keyboardType="email-address" autoComplete="email" returnKeyType="next"/>
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry
        autoComplete="current-password" onSubmitEditing={signIn}/>
      <Feedback error>{error}</Feedback>
      <Button disabled={busy || !email.trim() || !password} onPress={signIn}>{busy ? 'Signing in…' : 'Sign in'}</Button>
    </Panel>
  </ScrollView>;
}

function Session() {
  const [session, setSession] = useState(null);
  const [starting, setStarting] = useState(true);
  const [problem, setProblem] = useState('');
  const activeToken = useRef(null);
  const restore = useCallback(async () => {
    setStarting(true);
    setProblem('');
    try {
      const token = await SecureStore.getItemAsync(storageKey, secureOptions);
      if (!token) return;
      try {
        const { user } = await request('/auth/me', { token });
        activeToken.current = token;
        setSession({ user, token });
      } catch (error) {
        if (error.status === 401) await SecureStore.deleteItemAsync(storageKey, secureOptions);
        else throw error;
      }
    } catch {
      setProblem('Could not restore your session. Check your connection and try again.');
    } finally {
      setStarting(false);
    }
  }, []);
  useEffect(() => { restore(); }, [restore]);

  async function signIn(next) {
    await SecureStore.setItemAsync(storageKey, next.token, secureOptions);
    activeToken.current = next.token;
    setSession(next);
  }

  const signOut = useCallback(async token => {
    if (activeToken.current !== token) return;
    activeToken.current = null;
    try {
      await SecureStore.deleteItemAsync(storageKey, secureOptions);
      setSession(null);
    } catch {
      activeToken.current = token;
      throw new Error('Could not clear your saved sign-in. Please try again.');
    }
  }, []);

  if (starting || problem) return <View style={local.login}>
    <Heading>Priority Desk</Heading>
    {starting ? <Copy muted>Connecting…</Copy> : <><Feedback error>{problem}</Feedback><Button onPress={restore}>Try again</Button></>}
  </View>;
  if (!session) return <Login onLogin={signIn}/>;
  return <Workspace key={session.token} session={session} signOut={signOut}/>;
}

const labels = { overview: 'Overview', tickets: 'Tickets', inbox: 'Inbox', account: 'Account', people: 'People', new: 'New ticket', detail: 'Ticket details' };

function Workspace({ session, signOut }) {
  const { token, user } = session;
  const [page, setPage] = useState('overview');
  const [selected, setSelected] = useState(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const performing = useRef(false);
  const canCreate = user.role === 'employee';
  const api = useCallback(async (path, options) => {
    try {
      return await request(path, { ...options, token });
    } catch (error) {
      if (error.status === 401) await signOut(token);
      throw error;
    }
  }, [signOut, token]);
  const ticketFeed = useResource(api, '/tickets', revision, true);
  const inbox = useResource(api, '/notifications', revision, true);
  const dashboard = useResource(api, page === 'overview' ? '/dashboard' : null, revision);
  const options = useResource(api, page === 'new' || page === 'people' ? '/options' : null, revision);
  const unread = inbox.data?.filter(item => !item.read_at).length || 0;
  const tabs = canCreate ? ['overview', 'tickets', 'inbox', 'account'] : ['overview', 'tickets', 'inbox', 'people', 'account'];

  const go = useCallback(next => {
    setNotice(null);
    setPage(next);
  }, []);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page === 'overview') return false;
      go(page === 'detail' || page === 'new' ? 'tickets' : 'overview');
      return true;
    });
    return () => listener.remove();
  }, [go, page]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') setRevision(value => value + 1); });
    return () => listener.remove();
  }, []);

  async function perform(work) {
    if (performing.current) return null;
    performing.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await work();
      if (result?.message) setNotice({ message: result.message });
      return result;
    } catch (error) {
      setNotice({ message: error.message, error: true });
      return null;
    } finally {
      performing.current = false;
      setBusy(false);
      setRevision(value => value + 1);
    }
  }
  function openTicket(id) {
    setSelected(id);
    go('detail');
  }
  function openNotification(item) {
    openTicket(item.ticket_id);
    if (!item.read_at) {
      api(`/notifications/${item.id}/read`, { method: 'PATCH' })
        .then(() => setRevision(value => value + 1))
        .catch(error => setNotice({ message: error.message, error: true }));
    }
  }
  const selectedTab = page === 'detail' || page === 'new' ? 'tickets' : page;
  return <>
    <View style={local.header}>
      <Text style={local.department}>{user.department_name || 'Priority Desk'}</Text>
      <Text accessibilityRole="header" style={local.title}>{labels[page]}</Text>
    </View>
    <ScrollView key={page} contentContainerStyle={local.content} keyboardShouldPersistTaps="handled">
      {notice && <Feedback error={notice.error}>{notice.message}</Feedback>}
      {page === 'overview' && <>
        <Feedback error>{dashboard.error}</Feedback>
        {dashboard.data && <Panel>
          <Copy>{dashboard.data.tickets} tickets · {dashboard.data.pending} awaiting review</Copy>
          <Copy muted>{dashboard.data.employees} team members</Copy>
        </Panel>}
        <Heading>Recent tickets</Heading>
        <TicketList feed={{ ...ticketFeed, data: ticketFeed.data?.slice(0, 5) }} openTicket={openTicket}/>
      </>}
      {page === 'tickets' && <>
        {canCreate && <Button onPress={() => go('new')}>New ticket</Button>}
        <TicketList feed={ticketFeed} openTicket={openTicket}/>
      </>}
      {page === 'detail' && <>
        <Button secondary onPress={() => go('tickets')}>Back to tickets</Button>
        <TicketDetail key={selected} id={selected} api={api} revision={revision} perform={perform} busy={busy}/>
      </>}
      {page === 'new' && canCreate && <>
        <Button secondary onPress={() => go('tickets')}>Back to tickets</Button>
        <Feedback error>{options.error}</Feedback>
        {!options.data && !options.error && <Copy muted>Loading options…</Copy>}
        {options.data && <NewTicket user={user} options={options.data} api={api} perform={perform} busy={busy} done={() => setPage('tickets')}/>}
      </>}
      {page === 'inbox' && <Notifications feed={inbox} open={openNotification}/>}
      {page === 'people' && <People user={user} options={options.data || {}} api={api} revision={revision} perform={perform} busy={busy}/>}
      {page === 'account' && <>
        <Panel><Heading>{user.full_name}</Heading><Copy>{user.email}</Copy><Copy muted>{user.role.replaceAll('_', ' ')}</Copy></Panel>
        <PasswordSettings user={user} api={api} revision={revision} perform={perform} busy={busy}/>
        <Button secondary disabled={busy} onPress={() => perform(() => signOut(token))}>Sign out</Button>
      </>}
    </ScrollView>
    <View style={local.tabs}>
      {tabs.map(tab => <Pressable key={tab} accessibilityRole="tab"
        accessibilityState={{ selected: selectedTab === tab }} onPress={() => go(tab)} style={local.tab}>
        <Text style={[local.tabText, selectedTab === tab && local.active]}>{labels[tab]}{tab === 'inbox' && unread > 0 ? ` ${unread}` : ''}</Text>
      </Pressable>)}
    </View>
  </>;
}

export default function App() {
  return <SafeAreaProvider>
    <SafeAreaView style={local.root}>
      <StatusBar barStyle="dark-content"/>
      <KeyboardAvoidingView style={local.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Session/>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </SafeAreaProvider>;
}

const local = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  login: { flexGrow: 1, justifyContent: 'center', padding: 22, gap: 16, width: '100%', maxWidth: 520, alignSelf: 'center' },
  mark: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.blue, justifyContent: 'center', alignItems: 'center' },
  markText: { fontSize: 28, color: colors.white, fontWeight: '800' },
  header: { paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border },
  department: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  title: { fontSize: 29, fontWeight: '800', color: colors.text },
  content: { width: '100%', maxWidth: 800, alignSelf: 'center', padding: 16, gap: 12 },
  tabs: { flexDirection: 'row', backgroundColor: colors.white, borderTopWidth: 1, borderColor: colors.border, paddingHorizontal: 4 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
  tabText: { color: colors.muted, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  active: { color: '#164cae', fontWeight: '800' }
});

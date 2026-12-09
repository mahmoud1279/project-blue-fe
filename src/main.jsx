import React,{useEffect,useState} from 'react'; import {createRoot} from 'react-dom/client'; import {Ticket,Users,LayoutDashboard,LogOut,Plus,ShieldCheck,Clock3,LockKeyhole,Bell} from 'lucide-react'; import './styles.css';
import PasswordSettings from './PasswordSettings.jsx';
import { NotificationInbox, TicketTable, Tickets, useLiveApi } from './TicketWorkspace.jsx';
const API=(import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');
async function api(path,opts={}){const r=await fetch(API+path,{...opts,headers:{'Content-Type':'application/json',Authorization:`Bearer ${localStorage.getItem('token')||''}`,...opts.headers}}); const d=await r.json(); if(!r.ok) throw Error(d.message||'Something went wrong'); return d}
function Login({onLogin}){const [form,setForm]=useState({email:'',password:''}),[error,setError]=useState(''); return <main className="login"><div className="login-card"><div className="brand-mark">P</div><p className="eyebrow">PRIORITY DESK</p><h1>Welcome back</h1><p className="muted">Sign in to manage your support workspace.</p><form onSubmit={async e=>{e.preventDefault();try{const d=await api('/auth/login',{method:'POST',body:JSON.stringify(form)});localStorage.setItem('token',d.token);onLogin(d.user)}catch(x){setError(x.message)}}}><label>Work email<input type="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label><label>Password<input type="password" required value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>{error&&<div className="error">{error}</div>}<button className="primary wide">Sign in <span>→</span></button></form></div></main>}
function App(){const [user,setUser]=useState(null); useEffect(()=>{if(localStorage.getItem('token'))api('/auth/me').then(x=>setUser(x.user)).catch(()=>localStorage.removeItem('token'))},[]); if(!user)return <Login onLogin={setUser}/>; return <Dashboard user={user} logout={()=>{localStorage.clear();setUser(null)}}/>}
function Dashboard({ user, logout }) {
  const [tab, setTab] = useState('overview');
  const [selectedId, setSelectedId] = useState(null);
  const [data, setData] = useState({});
  const [options, setOptions] = useState({});
  const [refresh, setRefresh] = useState(0);
  const [notice, setNotice] = useState('');
  const canManage = user.role !== 'employee';
  const canCreate = user.role === 'employee';
  const tickets = useLiveApi(api, '/tickets', refresh);
  const notifications = useLiveApi(api, '/notifications', refresh);
  const unread = notifications.value?.filter(item => !item.read_at).length || 0;

  useEffect(() => {
    let active = true;
    Promise.all([api('/dashboard'), api('/options'), canManage ? api('/employees') : []])
      .then(([dash, opts, emps]) => {
        if (!active) return;
        setData({ dash, emps });
        setOptions(opts);
      })
      .catch(error => { if (active) setNotice(error.message); });
    return () => { active = false; };
  }, [canManage, refresh]);

  async function action(work) {
    try {
      const result = await work();
      setNotice(result?.message || 'Saved successfully.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setRefresh(value => value + 1);
    }
  }

  function openTicket(id) {
    setSelectedId(id);
    setTab('tickets');
  }

  async function openNotification(notification) {
    openTicket(notification.ticket_id);
    if (notification.read_at) return;
    try {
      await api(`/notifications/${notification.id}/read`, { method: 'PATCH' });
      setRefresh(value => value + 1);
    } catch (error) {
      setNotice(error.message);
    }
  }

  const headings = {
    overview: 'Overview', tickets: 'Tickets', people: 'People',
    notifications: 'Notifications', password: 'Password', new: 'New ticket'
  };

  return <div className="app">
    <aside>
      <div className="logo"><div className="brand-mark small">P</div><span>Priority Desk</span></div>
      <div className="workspace">WORKSPACE</div>
      <nav>
        <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}><LayoutDashboard/>Overview</button>
        <button className={tab === 'tickets' ? 'active' : ''} onClick={() => setTab('tickets')}><Ticket/>Tickets <b>{data.dash?.pending || 0}</b></button>
        <button className={`notification-nav ${tab === 'notifications' ? 'active' : ''}`} onClick={() => setTab('notifications')}
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell/><span>Notifications</span>{unread > 0 && <b aria-hidden="true">{unread}</b>}
        </button>
        {canManage && <button className={tab === 'people' ? 'active' : ''} onClick={() => setTab('people')}><Users/>People</button>}
        <button className={tab === 'password' ? 'active' : ''} onClick={() => setTab('password')}><LockKeyhole/>Password</button>
      </nav>
      <span className="notification-announcement" role="status">{unread > 0 ? `${unread} unread assignment notification${unread === 1 ? '' : 's'}` : ''}</span>
      <div className="side-bottom">
        <div className="profile"><div className="avatar">{user.full_name[0]}</div><div><strong>{user.full_name}</strong><small>{user.role.replace('_', ' ')}</small></div></div>
        <button className="logout" onClick={logout}><LogOut/>Log out</button>
      </div>
    </aside>
    <section className="content">
      <header>
        <div><p className="eyebrow">{user.department_name || 'ALL DEPARTMENTS'}</p><h2>{headings[tab]}</h2></div>
        {canCreate && tab !== 'new' && <button className="primary" onClick={() => setTab('new')}><Plus size={18}/>New ticket</button>}
      </header>
      {notice && <div className="notice" role="status" onClick={() => setNotice('')}>{notice}</div>}
      {tab === 'overview' && <Overview data={{ ...data, tickets: tickets.value }} onOpen={openTicket} onNew={canCreate ? () => setTab('new') : null}/>}
      {tab === 'tickets' && <Tickets feed={tickets} selectedId={selectedId} onOpen={openTicket} onClose={() => setSelectedId(null)} api={api} action={action} refresh={refresh}/>}
      {tab === 'notifications' && <NotificationInbox feed={notifications} onOpen={openNotification}/>}
      {tab === 'people' && <People employees={data.emps || []} options={options} action={action} user={user}/>}
      {tab === 'password' && <PasswordSettings api={api} isAdmin={user.role === 'super_admin'}/>}
      {tab === 'new' && canCreate && <NewTicket options={options} user={user} action={action} done={() => setTab('tickets')}/>}
    </section>
  </div>;
}
function Overview({data,onNew,onOpen}){return <><div className="stats"><Stat label="Total tickets" value={data.dash?.tickets||0} icon={<Ticket/>}/><Stat label="Awaiting review" value={data.dash?.pending||0} icon={<Clock3/>} accent/><Stat label="Team members" value={data.dash?.employees||0} icon={<Users/>}/></div><div className="panel welcome"><div><p className="eyebrow">SUPPORT CONTROL CENTER</p><h3>Keep every request moving.</h3><p className="muted">Create a ticket, route it to the right department, and keep your team aligned from one calm workspace.</p>{onNew&&<button className="secondary" onClick={onNew}>Create a ticket <span>→</span></button>}</div><div className="illustration"><ShieldCheck size={70}/></div></div><div className="panel"><div className="panel-head"><h3>Recent tickets</h3><span className="muted">Latest activity</span></div><TicketTable tickets={(data.tickets||[]).slice(0,5)} onOpen={onOpen}/></div></>}
function Stat({label,value,icon,accent}){return <div className="stat"><div className={accent?'stat-icon orange':'stat-icon'}>{icon}</div><div><span>{label}</span><strong>{value}</strong></div></div>}
function NewTicket({options,user,action,done}){const [form,setForm]=useState({department_id:user.department_id||'',priority_id:'',type_id:'',title:'',description:''}); const set=(k,v)=>setForm({...form,[k]:v}); return <div className="panel form-panel"><p className="eyebrow">NEW REQUEST</p><h3>What can we help with?</h3><p className="muted">Your department is selected by default, and you can route the ticket to another department if needed.</p><form onSubmit={e=>{e.preventDefault();action(()=>api('/tickets',{method:'POST',body:JSON.stringify(form)}).then(done))}}><div className="form-grid"><label>Department<select required value={form.department_id} onChange={e=>set('department_id',e.target.value)}><option value="">Select department</option>{options.departments?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Priority<select required value={form.priority_id} onChange={e=>set('priority_id',e.target.value)}><option value="">Select priority</option>{options.priorities?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>Type<select required value={form.type_id} onChange={e=>set('type_id',e.target.value)}><option value="">Select type</option>{options.types?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div><label>Short title<input required value={form.title} onChange={e=>set('title',e.target.value)} placeholder="e.g. Laptop cannot connect to VPN"/></label><label>Details<textarea required rows="6" value={form.description} onChange={e=>set('description',e.target.value)} placeholder="Describe the issue, impact, and anything already tried."/></label><button className="primary">Submit ticket <span>→</span></button></form></div>}
function People({employees,options,action,user}){const [form,setForm]=useState({full_name:'',email:'',password:'',role:'employee',department_id:''}); const [priority,setPriority]=useState({name:'',level:''}); const [type,setType]=useState(''); const update=(k,v)=>setForm({...form,[k]:v}); return <div className="people-grid"><div className="panel"><div className="panel-head"><h3>Team members</h3><span className="muted">{employees.length} people</span></div>{employees.map(e=><div className="person" key={e.id}><div className="avatar">{e.full_name[0]}</div><div><strong>{e.full_name}</strong><small>{e.email} · {e.department_name||'Unassigned'}</small></div><span className="role">{e.role.replace('_',' ')}</span></div>)}</div><div className="panel"><p className="eyebrow">{user.role==='super_admin'?'SUPER ADMIN':'DEPARTMENT HEAD'}</p><h3>Add employee</h3><p className="muted">{user.role==='super_admin'?'Create an employee or department head.':'Add an employee to your department.'}</p><form onSubmit={e=>{e.preventDefault();action(()=>api('/employees',{method:'POST',body:JSON.stringify(form)}))}}><label>Full name<input required value={form.full_name} onChange={e=>update('full_name',e.target.value)}/></label><label>Work email<input required type="email" value={form.email} onChange={e=>update('email',e.target.value)}/></label><label>Temporary password<input required type="password" value={form.password} onChange={e=>update('password',e.target.value)}/></label>{user.role==='super_admin'&&<><label>Role<select value={form.role} onChange={e=>update('role',e.target.value)}><option value="employee">Employee</option><option value="department_head">Department head</option></select></label><label>Department<select required value={form.department_id} onChange={e=>update('department_id',e.target.value)}><option value="">Select department</option>{options.departments?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></>}<button className="primary wide">Create employee</button></form>{user.role==='super_admin'&&<div className="config-box"><p className="eyebrow">TICKET SETTINGS</p><h3>Add priority</h3><form onSubmit={e=>{e.preventDefault();action(()=>api('/options/priorities',{method:'POST',body:JSON.stringify(priority)}))}}><input required placeholder="Priority name" value={priority.name} onChange={e=>setPriority({...priority,name:e.target.value})}/><input required type="number" min="1" placeholder="Level" value={priority.level} onChange={e=>setPriority({...priority,level:e.target.value})}/><button className="secondary wide">Add priority</button></form><h3>Add ticket type</h3><form onSubmit={e=>{e.preventDefault();action(()=>api('/options/types',{method:'POST',body:JSON.stringify({name:type})}))}}><input required placeholder="Type name" value={type} onChange={e=>setType(e.target.value)}/><button className="secondary wide">Add type</button></form></div>}</div></div>}
createRoot(document.getElementById('root')).render(<App/>);

import { BookOpen, CalendarDays, Goal, LayoutDashboard, Wallet, Wind } from 'lucide-react'

export function OverviewPage() {
  return <div className="page-stack"><section className="welcome-panel"><div><p className="eyebrow">YOUR PERSONAL WORKSPACE</p><h2>Make room for what matters.</h2><p>A calm place to understand your plans, finances, learning, and goals.</p></div><div className="welcome-mark"><LayoutDashboard aria-hidden="true" /></div></section><div className="section-heading"><div><p className="eyebrow">YOUR LIFE AT A GLANCE</p><h2>Overview</h2></div><p className="muted">Your dashboard will grow as you add information.</p></div><div className="overview-grid"><EmptyCard icon={<CalendarDays />} title="Today" text="No plans for today yet." /><EmptyCard icon={<Wallet />} title="Finance" text="Your financial summary will appear here." /><EmptyCard icon={<BookOpen />} title="Learning" text="Study progress appears after you log a session." /><EmptyCard icon={<Goal />} title="Goals" text="Your goals will be ready when you add them." /></div></div>
}

function EmptyCard({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <section className="surface-card empty-card"><div className="icon-well">{icon}</div><div><h3>{title}</h3><p>{text}</p></div></section>
}

const placeholders = {
  planning: { icon: CalendarDays, title: 'Planning', subtitle: 'Plan your days with space for focus and rest.', body: 'Tasks, routines, and calendar views arrive in Milestone 2.' },
  finance: { icon: Wallet, title: 'Finance', subtitle: 'A clear, honest view of your money.', body: 'Transactions, envelopes, and budgets arrive in Milestone 3.' },
  learning: { icon: BookOpen, title: 'Learning', subtitle: 'Build skills at a pace that works for you.', body: 'Learning sessions and resources arrive in Milestone 4.' },
  goals: { icon: Goal, title: 'Goals', subtitle: 'Turn meaningful outcomes into manageable steps.', body: 'Goals and milestones arrive in Milestone 5.' },
  freedom: { icon: Wind, title: 'Freedom Planner', subtitle: 'Explore a future break with transparent estimates.', body: 'Freedom planning arrives in Milestone 6.' },
}

export function PlaceholderPage({ module }: { module: keyof typeof placeholders }) {
  const item = placeholders[module]
  const Icon = item.icon
  return <div className="page-stack"><div className="section-heading"><div><p className="eyebrow">LIFEOS MODULE</p><h2>{item.title}</h2><p className="muted">{item.subtitle}</p></div></div><section className="surface-card coming-card"><div className="icon-well large"><Icon /></div><div><span className="status-pill">FOUNDATION READY</span><h3>{item.title} workspace</h3><p>{item.body}</p><p className="muted">Your personal data stays on this device. Nothing has been filled in for you.</p></div></section></div>
}

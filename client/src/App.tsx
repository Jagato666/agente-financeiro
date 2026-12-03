
import { useEffect, useState, type FormEvent } from 'react'
import './App.css'
import './Auth.css'

type AuthUser = {
  id: string
  name: string
  email: string
  createdAt: string
}

type AuthResponse = {
  success: boolean
  message?: string
  user?: AuthUser
}

const menuItems = [
  { icon: '⌂', label: 'Dashboard', active: true },
  { icon: '⇄', label: 'Movimentações' },
  { icon: '▣', label: 'Contas' },
  { icon: '▤', label: 'Cartões' },
  { icon: '◎', label: 'Orçamentos' },
  { icon: '◇', label: 'Metas' },
  { icon: '↗', label: 'Investimentos' },
  { icon: '▥', label: 'Relatórios' },
  { icon: '◷', label: 'Histórico' },
]

function App() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [mode, setMode] = useState<'login' | 'register'>('login')

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Verifica se já existe uma sessão ativa
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me', {
          credentials: 'include',
        })

        if (response.status === 401) {
          setUser(null)
          return
        }

        const data = (await response.json()) as AuthResponse

        if (!response.ok) {
          throw new Error(data.message || 'Erro ao verificar sessão.')
        }

        setUser(data.user ?? null)
      } catch {
        setError('Não foi possível conectar ao servidor. Verifique se o backend está iniciado.')
      } finally {
        setCheckingSession(false)
      }
    }

    void checkSession()
  }, [])

  // Login e cadastro
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setLoading(true)
    setError('')

    const endpoint =
      mode === 'login' ? '/api/auth/login' : '/api/auth/register'

    const body =
      mode === 'login'
        ? { email, password }
        : { name, email, password }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(body),
      })

      const data = (await response.json()) as AuthResponse

      if (!response.ok || !data.user) {
        throw new Error(data.message || 'Não foi possível realizar a operação.')
      }

      setUser(data.user)
      setName('')
      setEmail('')
      setPassword('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ocorreu um erro inesperado.',
      )
    } finally {
      setLoading(false)
    }
  }

  // Encerrar sessão
  async function handleLogout() {
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      })

      if (!response.ok) {
        throw new Error('Não foi possível encerrar a sessão.')
      }

      setUser(null)
      setPassword('')
      setError('')
      setMode('login')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao sair da conta.',
      )
    }
  }

  if (checkingSession) {
    return (
      <div className="auth-loading">
        <div className="loading-spinner" />
        <span>Verificando sua sessão...</span>
      </div>
    )
  }

  if (!user) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <div className="auth-brand">
            <div className="brand-icon">A</div>
            <div>
              <strong>Agente Financeiro</strong>
              <span>Controle inteligente</span>
            </div>
          </div>

          <div className="auth-heading">
            <p className="greeting">
              {mode === 'login' ? 'BEM-VINDO DE VOLTA' : 'CRIE SUA CONTA'}
            </p>

            <h1>
              {mode === 'login'
                ? 'Entre na sua conta.'
                : 'Comece sua jornada financeira.'}
            </h1>

            <p>
              {mode === 'login'
                ? 'Acesse seu espaço para acompanhar suas finanças.'
                : 'Cadastre-se para organizar seu dinheiro em um só lugar.'}
            </p>
          </div>

          <div className="auth-tabs">
            <button
              type="button"
              className={mode === 'login' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => {
                setMode('login')
                setError('')
              }}
            >
              Entrar
            </button>

            <button
              type="button"
              className={mode === 'register' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => {
                setMode('register')
                setError('')
              }}
            >
              Criar conta
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <label>
                Nome completo
                <input
                  type="text"
                  placeholder="Seu nome"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  minLength={2}
                  maxLength={80}
                  required
                />
              </label>
            )}

            <label>
              E-mail
              <input
                type="email"
                placeholder="seuemail@exemplo.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </label>

            <label>
              Senha
              <input
                type="password"
                placeholder="Digite sua senha"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                minLength={mode === 'register' ? 8 : undefined}
                maxLength={72}
                required
              />
            </label>

            {error && <div className="auth-error">{error}</div>}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading
                ? 'Aguarde...'
                : mode === 'login'
                  ? 'Entrar na minha conta'
                  : 'Criar minha conta'}
            </button>
          </form>

          <p className="auth-footer">
            Seus dados financeiros são privados e protegidos.
          </p>
        </section>
      </main>
    )
  }

  return <Dashboard user={user} onLogout={handleLogout} />
}

function Dashboard({
  user,
  onLogout,
}: {
  user: AuthUser
  onLogout: () => void
}) {
  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">A</div>
          <div>
            <strong>Agente Financeiro</strong>
            <span>Controle inteligente</span>
          </div>
        </div>

        <div className="menu-label">MENU PRINCIPAL</div>

        <nav className="navigation">
          {menuItems.map((item) => (
            <a
              key={item.label}
              href="#"
              className={`nav-item ${item.active ? 'active' : ''}`}
              onClick={(event) => event.preventDefault()}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar">
            {user.name.charAt(0).toUpperCase()}
          </div>

          <div className="user-info">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>

          <button
            type="button"
            className="logout-button"
            onClick={onLogout}
            title="Sair da conta"
          >
            ↪
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Página inicial /</span>
            <strong>Dashboard</strong>
          </div>

          <div className="topbar-right">
            <span className="status-indicator"></span>
            <span>Visão geral</span>
          </div>
        </header>

        <section className="dashboard">
          <div className="welcome-section">
            <div>
              <p className="greeting">VISÃO GERAL</p>
              <h1>Olá, {user.name.split(' ')[0]}!</h1>
              <p className="welcome-description">
                Acompanhe suas finanças e tenha mais controle sobre seu dinheiro.
              </p>
            </div>

            <div className="date-display">
              <span>HOJE</span>
              <strong>{new Date().toLocaleDateString('pt-BR')}</strong>
            </div>
          </div>

          <section className="summary-grid">
            <article className="summary-card">
              <div className="card-heading">
                <span>Saldo total</span>
                <span className="card-icon purple">R$</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Saldo das suas contas</span>
            </article>

            <article className="summary-card">
              <div className="card-heading">
                <span>Receitas do mês</span>
                <span className="card-icon green">↗</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Total recebido no mês</span>
            </article>

            <article className="summary-card">
              <div className="card-heading">
                <span>Despesas do mês</span>
                <span className="card-icon red">↘</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Total gasto no mês</span>
            </article>

            <article className="summary-card">
              <div className="card-heading">
                <span>Investimentos</span>
                <span className="card-icon blue">◇</span>
              </div>
              <strong className="summary-value">—</strong>
              <span className="card-description">Patrimônio investido</span>
            </article>
          </section>

          <section className="content-grid">
            <article className="panel transactions-panel">
              <div className="panel-header">
                <div>
                  <h2>Movimentações recentes</h2>
                  <p>Suas últimas receitas e despesas</p>
                </div>
                <a href="#movimentacoes">Ver todas</a>
              </div>

              <div className="empty-state">
                <div className="empty-icon">⇄</div>
                <strong>Nenhuma movimentação por enquanto</strong>
                <span>
                  Quando você registrar movimentações, elas aparecerão aqui.
                </span>
              </div>
            </article>

            <article className="panel accounts-panel">
              <div className="panel-header">
                <div>
                  <h2>Minhas contas</h2>
                  <p>Resumo das suas contas bancárias</p>
                </div>
                <a href="#contas">Ver todas</a>
              </div>

              <div className="empty-state">
                <div className="empty-icon">▣</div>
                <strong>Nenhuma conta cadastrada</strong>
                <span>Cadastre uma conta para acompanhar seus saldos.</span>
              </div>
            </article>
          </section>

          <section className="bottom-grid">
            <article className="panel">
              <div className="panel-header">
                <div>
                  <h2>Orçamentos</h2>
                  <p>Acompanhe seus limites de gastos</p>
                </div>
                <a href="#orcamentos">Ver todos</a>
              </div>

              <div className="simple-empty">
                Seus orçamentos aparecerão aqui.
              </div>
            </article>

            <article className="panel">
              <div className="panel-header">
                <div>
                  <h2>Metas financeiras</h2>
                  <p>Acompanhe seu progresso</p>
                </div>
                <a href="#metas">Ver todas</a>
              </div>

              <div className="simple-empty">
                Suas metas aparecerão aqui.
              </div>
            </article>
          </section>

          <footer className="footer">
            Agente Financeiro · Controle suas finanças com inteligência.
          </footer>
        </section>
      </main>
    </div>
  )
}

export default App

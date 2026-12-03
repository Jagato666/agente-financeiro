
import { useEffect, useState, type FormEvent } from 'react'
import './App.css'
import './Auth.css'
import './Accounts.css'
import TransactionsPage from './TransactionsPage'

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

type Account = {
  id: string
  name: string
  type: 'CHECKING' | 'SAVINGS' | 'CASH' | 'INVESTMENT'
  balance: string | number
  isActive: boolean
  createdAt: string
}

type Transaction = {
  id: string
  description: string
  amount: string | number
  type: 'INCOME' | 'EXPENSE'
  status: 'PENDING' | 'PAID' | 'CANCELLED'
  paidAt: string | null
}

type AccountsResponse = {
  success: boolean
  message?: string
  accounts: Account[]
}

type CreateAccountResponse = {
  success: boolean
  message?: string
  account?: Account
}

type TransactionsResponse = {
  success: boolean
  message?: string
  transactions: Transaction[]
}

type DashboardData = {
  totalBalance: number
  monthlyIncome: number
  monthlyExpense: number
  accounts: Account[]
}

const menuItems = [
  { icon: '⌂', label: 'Dashboard' },
  { icon: '⇄', label: 'Movimentações' },
  { icon: '▣', label: 'Contas' },
  { icon: '▤', label: 'Cartões' },
  { icon: '◎', label: 'Orçamentos' },
  { icon: '◇', label: 'Metas' },
  { icon: '↗', label: 'Investimentos' },
  { icon: '▥', label: 'Relatórios' },
  { icon: '◷', label: 'Histórico' },
]

const accountTypeLabels: Record<Account['type'], string> = {
  CHECKING: 'Conta corrente',
  SAVINGS: 'Poupança',
  CASH: 'Dinheiro',
  INVESTMENT: 'Investimento',
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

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
        setError(
          'Não foi possível conectar ao servidor. Verifique se o backend está iniciado.',
        )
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
  const [activePage, setActivePage] = useState('Dashboard')
  const [refreshKey, setRefreshKey] = useState(0)

  const [dashboardData, setDashboardData] = useState<DashboardData>({
    totalBalance: 0,
    monthlyIncome: 0,
    monthlyExpense: 0,
    accounts: [],
  })

  const [dashboardLoading, setDashboardLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')

  // Buscar dados financeiros do usuário
  useEffect(() => {
    async function loadDashboard() {
      try {
        setDashboardLoading(true)
        setDashboardError('')

        const [accountsResponse, transactionsResponse] = await Promise.all([
          fetch('/api/accounts', {
            credentials: 'include',
          }),
          fetch('/api/transactions', {
            credentials: 'include',
          }),
        ])

        const accountsData =
          (await accountsResponse.json()) as AccountsResponse

        const transactionsData =
          (await transactionsResponse.json()) as TransactionsResponse

        if (!accountsResponse.ok || !accountsData.success) {
          throw new Error(
            accountsData.message || 'Não foi possível carregar as contas.',
          )
        }

        if (!transactionsResponse.ok || !transactionsData.success) {
          throw new Error(
            transactionsData.message ||
              'Não foi possível carregar as movimentações.',
          )
        }

        const totalBalance = accountsData.accounts.reduce(
          (total, account) => total + Number(account.balance || 0),
          0,
        )

        const now = new Date()
        const currentMonth = now.getMonth()
        const currentYear = now.getFullYear()

        let monthlyIncome = 0
        let monthlyExpense = 0

        for (const transaction of transactionsData.transactions) {
          if (transaction.status !== 'PAID' || !transaction.paidAt) {
            continue
          }

          const paymentDate = new Date(transaction.paidAt)

          if (
            paymentDate.getMonth() !== currentMonth ||
            paymentDate.getFullYear() !== currentYear
          ) {
            continue
          }

          const amount = Number(transaction.amount || 0)

          if (transaction.type === 'INCOME') {
            monthlyIncome += amount
          }

          if (transaction.type === 'EXPENSE') {
            monthlyExpense += amount
          }
        }

        setDashboardData({
          totalBalance,
          monthlyIncome,
          monthlyExpense,
          accounts: accountsData.accounts,
        })
      } catch (err) {
        setDashboardError(
          err instanceof Error
            ? err.message
            : 'Erro ao carregar os dados financeiros.',
        )
      } finally {
        setDashboardLoading(false)
      }
    }

    void loadDashboard()
  }, [refreshKey])

  const totalBalance = dashboardLoading
    ? 'Carregando...'
    : dashboardError
      ? '—'
      : formatCurrency(dashboardData.totalBalance)

  const monthlyIncome = dashboardLoading
    ? 'Carregando...'
    : dashboardError
      ? '—'
      : formatCurrency(dashboardData.monthlyIncome)

  const monthlyExpense = dashboardLoading
    ? 'Carregando...'
    : dashboardError
      ? '—'
      : formatCurrency(dashboardData.monthlyExpense)

  function handleAccountCreated() {
    setRefreshKey((current) => current + 1)
  }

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
              className={`nav-item ${activePage === item.label ? 'active' : ''}`}
              onClick={(event) => {
                event.preventDefault()

                if (
                  item.label === 'Dashboard' ||
                  item.label === 'Contas' ||
                  item.label === 'Movimentações'
                ) {
                  setActivePage(item.label)
                }
              }}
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
            <strong>{activePage}</strong>
          </div>

          <div className="topbar-right">
            <span className="status-indicator"></span>
            <span>
              {activePage === 'Dashboard'
                ? 'Visão geral'
                : activePage === 'Contas'
                  ? 'Gerenciar contas'
                  : 'Controle financeiro'}
            </span>
          </div>
        </header>

        {activePage === 'Dashboard' ? (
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

            {dashboardError && (
              <div className="auth-error">{dashboardError}</div>
            )}

            <section className="summary-grid">
              <article className="summary-card">
                <div className="card-heading">
                  <span>Saldo total</span>
                  <span className="card-icon purple">R$</span>
                </div>

                <strong className="summary-value">{totalBalance}</strong>
                <span className="card-description">Saldo das suas contas</span>
              </article>

              <article className="summary-card">
                <div className="card-heading">
                  <span>Receitas do mês</span>
                  <span className="card-icon green">↗</span>
                </div>

                <strong className="summary-value">{monthlyIncome}</strong>
                <span className="card-description">Total recebido no mês</span>
              </article>

              <article className="summary-card">
                <div className="card-heading">
                  <span>Despesas do mês</span>
                  <span className="card-icon red">↘</span>
                </div>

                <strong className="summary-value">{monthlyExpense}</strong>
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

                  <a
                    href="#movimentacoes"
                    onClick={(event) => {
                      event.preventDefault()
                      setActivePage('Movimentações')
                    }}
                  >
                    Ver todas
                  </a>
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

                  <a
                    href="#contas"
                    onClick={(event) => {
                      event.preventDefault()
                      setActivePage('Contas')
                    }}
                  >
                    Ver todas
                  </a>
                </div>

                {dashboardLoading ? (
                  <div className="simple-empty">Carregando contas...</div>
                ) : dashboardData.accounts.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">▣</div>
                    <strong>Nenhuma conta cadastrada</strong>
                    <span>
                      Cadastre uma conta para acompanhar seus saldos.
                    </span>
                  </div>
                ) : (
                  <div className="dashboard-account-list">
                    {dashboardData.accounts
                      .filter((account) => account.isActive)
                      .slice(0, 4)
                      .map((account) => (
                        <div className="dashboard-account-item" key={account.id}>
                          <div>
                            <strong>{account.name}</strong>
                            <span>{accountTypeLabels[account.type]}</span>
                          </div>

                          <strong>
                            {formatCurrency(Number(account.balance))}
                          </strong>
                        </div>
                      ))}
                  </div>
                )}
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
        ) : activePage === 'Contas' ? (
          <AccountsPage onAccountCreated={handleAccountCreated} />
        ) : (
          <TransactionsPage
            onTransactionCreated={handleAccountCreated}
          />
        )}
      </main>
    </div>
  )
}

function AccountsPage({
  onAccountCreated,
}: {
  onAccountCreated: () => void
}) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  const [saving, setSaving] = useState(false)

  const [name, setName] = useState('')
  const [type, setType] = useState<Account['type']>('CHECKING')
  const [openingBalance, setOpeningBalance] = useState('0')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function loadAccounts() {
    try {
      setLoadingAccounts(true)
      setError('')

      const response = await fetch('/api/accounts', {
        credentials: 'include',
      })

      const data = (await response.json()) as AccountsResponse

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível carregar as contas.')
      }

      setAccounts(data.accounts)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar as contas.',
      )
    } finally {
      setLoadingAccounts(false)
    }
  }

  useEffect(() => {
    void loadAccounts()
  }, [])

  async function handleCreateAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          name,
          type,
          openingBalance: Number(openingBalance),
        }),
      })

      const data = (await response.json()) as CreateAccountResponse

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível criar a conta.')
      }

      setName('')
      setType('CHECKING')
      setOpeningBalance('0')
      setSuccess(data.message || 'Conta criada com sucesso!')

      await loadAccounts()
      onAccountCreated()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao cadastrar a conta.',
      )
    } finally {
      setSaving(false)
    }
  }

  const activeAccounts = accounts.filter((account) => account.isActive)

  const totalBalance = activeAccounts.reduce(
    (total, account) => total + Number(account.balance || 0),
    0,
  )

  return (
    <section className="dashboard accounts-page">
      <div className="welcome-section">
        <div>
          <p className="greeting">GERENCIAMENTO FINANCEIRO</p>
          <h1>Minhas contas</h1>
          <p className="welcome-description">
            Cadastre e acompanhe suas contas em um só lugar.
          </p>
        </div>

        <div className="accounts-total">
          <span>SALDO TOTAL</span>
          <strong>{formatCurrency(totalBalance)}</strong>
        </div>
      </div>

      <div className="accounts-layout">
        <article className="panel account-form-panel">
          <div className="panel-header">
            <div>
              <h2>Adicionar conta</h2>
              <p>Preencha os dados da sua conta financeira</p>
            </div>
            <span className="card-icon purple">+</span>
          </div>

          <form className="account-form" onSubmit={handleCreateAccount}>
            <label>
              Nome da conta
              <input
                type="text"
                placeholder="Ex.: Nubank, Banco do Brasil..."
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={60}
                required
              />
            </label>

            <label>
              Tipo de conta
              <select
                value={type}
                onChange={(event) =>
                  setType(event.target.value as Account['type'])
                }
                required
              >
                <option value="CHECKING">Conta corrente</option>
                <option value="SAVINGS">Poupança</option>
                <option value="CASH">Dinheiro</option>
                <option value="INVESTMENT">Investimento</option>
              </select>
            </label>

            <label>
              Saldo inicial (R$)
              <input
                type="number"
                min="0"
                max="999999999999"
                step="0.01"
                placeholder="0.00"
                value={openingBalance}
                onChange={(event) => setOpeningBalance(event.target.value)}
                required
              />
            </label>

            {error && <div className="auth-error">{error}</div>}
            {success && <div className="account-success">{success}</div>}

            <button
              type="submit"
              className="account-submit"
              disabled={saving}
            >
              {saving ? 'Salvando...' : 'Cadastrar conta'}
            </button>
          </form>
        </article>

        <article className="panel account-list-panel">
          <div className="panel-header">
            <div>
              <h2>Contas cadastradas</h2>
              <p>
                {activeAccounts.length}{' '}
                {activeAccounts.length === 1 ? 'conta ativa' : 'contas ativas'}
              </p>
            </div>

            <span className="account-count">{accounts.length}</span>
          </div>

          {loadingAccounts ? (
            <div className="simple-empty">Carregando contas...</div>
          ) : accounts.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">▣</div>
              <strong>Você ainda não tem contas</strong>
              <span>
                Use o formulário ao lado para cadastrar sua primeira conta.
              </span>
            </div>
          ) : (
            <div className="account-list">
              {accounts.map((account) => (
                <div className="account-list-item" key={account.id}>
                  <div className="account-list-icon">▣</div>

                  <div className="account-list-info">
                    <strong>{account.name}</strong>
                    <span>{accountTypeLabels[account.type]}</span>
                  </div>

                  <div className="account-list-balance">
                    <strong>
                      {formatCurrency(Number(account.balance || 0))}
                    </strong>
                    <span
                      className={
                        account.isActive
                          ? 'account-active'
                          : 'account-inactive'
                      }
                    >
                      {account.isActive ? 'Ativa' : 'Inativa'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>

      <footer className="footer">
        Agente Financeiro · Controle suas finanças com inteligência.
      </footer>
    </section>
  )
}

export default App

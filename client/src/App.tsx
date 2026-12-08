
import { useEffect, useState, type FormEvent } from 'react'
import './App.css'
import './Auth.css'
import './Accounts.css'
import DashboardPage from './DashboardPage'
import TransactionsPage from './TransactionsPage'
import GoalsPage from './GoalsPage'
import InvestmentsPage from './InvestmentsPage'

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
  isProtected?: boolean
  createdAt: string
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
                  item.label === 'Movimentações' ||
                  item.label === 'Metas' ||
                  item.label === 'Investimentos'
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
                  : activePage === 'Metas'
                    ? 'Metas financeiras'
                    : activePage === 'Investimentos'
                      ? 'Carteira de investimentos'
                      : 'Controle financeiro'}
            </span>
          </div>
        </header>

        {activePage === 'Dashboard' ? (
          <DashboardPage
            userName={user.name}
            refreshKey={refreshKey}
            onNavigate={setActivePage}
          />
        ) : activePage === 'Contas' ? (
          <AccountsPage onAccountCreated={handleAccountCreated} />
        ) : activePage === 'Metas' ? (
          <GoalsPage
            onGoalChanged={handleAccountCreated}
            onNavigateToTransactions={() => setActivePage('Movimentações')}
          />
        ) : activePage === 'Investimentos' ? (
          <InvestmentsPage onInvestmentChanged={handleAccountCreated} />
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
  const [reloadKey, setReloadKey] = useState(0)
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [savingRenameId, setSavingRenameId] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [type, setType] = useState<Account['type']>('CHECKING')
  const [openingBalance, setOpeningBalance] = useState('0')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true

    async function fetchAccounts() {
      try {
        setLoadingAccounts(true)

        const response = await fetch('/api/accounts', {
          credentials: 'include',
        })

        const data = (await response.json()) as AccountsResponse

        if (!response.ok || !data.success) {
          throw new Error(data.message || 'Não foi possível carregar as contas.')
        }

        if (active) {
          setAccounts(data.accounts)
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar as contas.',
          )
        }
      } finally {
        if (active) {
          setLoadingAccounts(false)
        }
      }
    }

    void fetchAccounts()

    return () => {
      active = false
    }
  }, [reloadKey])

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

      setReloadKey((current) => current + 1)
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

  async function handleDeleteAccount(accountId: string) {
    setDeletingId(accountId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/accounts/${accountId}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as {
        success: boolean
        message?: string
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível excluir a conta.')
      }

      setConfirmDeleteId(null)
      setSuccess(data.message || 'Conta excluída com sucesso!')
      setReloadKey((current) => current + 1)
      onAccountCreated()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao excluir a conta.',
      )
    } finally {
      setDeletingId(null)
    }
  }

  async function handleToggleAccountStatus(account: Account) {
    setTogglingId(account.id)
    setError('')
    setSuccess('')

    const nextIsActive = !account.isActive

    try {
      const response = await fetch(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          isActive: nextIsActive,
        }),
      })

      const data = (await response.json()) as {
        success: boolean
        message?: string
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível alterar o status da conta.',
        )
      }

      setConfirmDeleteId(null)
      setRenamingId(null)
      setSuccess(
        nextIsActive
          ? 'Conta ativada com sucesso!'
          : 'Conta desativada com sucesso!',
      )
      setReloadKey((current) => current + 1)
      onAccountCreated()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao alterar o status da conta.',
      )
    } finally {
      setTogglingId(null)
    }
  }

  function handleStartRename(account: Account) {
    setConfirmDeleteId(null)
    setError('')
    setSuccess('')
    setRenamingId(account.id)
    setRenameValue(account.name)
  }

  function handleCancelRename() {
    setRenamingId(null)
    setRenameValue('')
  }

  async function handleSaveRename(
    event: FormEvent<HTMLFormElement>,
    account: Account,
  ) {
    event.preventDefault()

    const trimmed = renameValue.trim()
    if (trimmed.length < 2) {
      setError('O nome da conta deve ter pelo menos 2 caracteres.')
      return
    }

    if (trimmed === account.name) {
      handleCancelRename()
      return
    }

    setSavingRenameId(account.id)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/accounts/${account.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          name: trimmed,
        }),
      })

      const data = (await response.json()) as {
        success: boolean
        message?: string
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível renomear a conta.')
      }

      setRenamingId(null)
      setRenameValue('')
      setSuccess('Conta renomeada com sucesso!')
      setReloadKey((current) => current + 1)
      onAccountCreated()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao renomear a conta.',
      )
    } finally {
      setSavingRenameId(null)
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
                    {renamingId === account.id && !account.isProtected ? (
                      <form
                        className="account-rename-form"
                        onSubmit={(event) =>
                          void handleSaveRename(event, account)
                        }
                      >
                        <input
                          type="text"
                          className="account-rename-input"
                          value={renameValue}
                          onChange={(event) =>
                            setRenameValue(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              handleCancelRename()
                            }
                          }}
                          minLength={2}
                          maxLength={60}
                          required
                          autoFocus
                          disabled={savingRenameId === account.id}
                          aria-label="Novo nome da conta"
                        />
                        <div className="account-rename-actions">
                          <button
                            type="submit"
                            className="account-action-btn activate"
                            disabled={savingRenameId === account.id}
                          >
                            {savingRenameId === account.id
                              ? 'Salvando...'
                              : 'Salvar'}
                          </button>
                          <button
                            type="button"
                            className="account-action-btn"
                            onClick={handleCancelRename}
                            disabled={savingRenameId === account.id}
                          >
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <strong>{account.name}</strong>
                        <span>{accountTypeLabels[account.type]}</span>
                      </>
                    )}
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

                    <div className="account-list-actions">
                      {account.isProtected ? (
                        <span
                          className="account-protected-badge"
                          title="Gerenciada automaticamente pelos seus investimentos"
                        >
                          Conta automática
                        </span>
                      ) : (
                        <>
                          {confirmDeleteId !== account.id &&
                            renamingId !== account.id && (
                              <button
                                type="button"
                                className="account-action-btn rename"
                                onClick={() => handleStartRename(account)}
                                disabled={
                                  togglingId === account.id ||
                                  deletingId === account.id ||
                                  savingRenameId === account.id
                                }
                                title="Renomear conta"
                              >
                                Renomear
                              </button>
                            )}

                          {confirmDeleteId !== account.id && (
                            <button
                              type="button"
                              className={`account-action-btn ${
                                account.isActive ? 'deactivate' : 'activate'
                              }`}
                              onClick={() =>
                                void handleToggleAccountStatus(account)
                              }
                              disabled={
                                togglingId === account.id ||
                                deletingId === account.id ||
                                savingRenameId === account.id
                              }
                              title={
                                account.isActive
                                  ? 'Deixar conta inativa'
                                  : 'Reativar conta'
                              }
                            >
                              {togglingId === account.id
                                ? 'Salvando...'
                                : account.isActive
                                  ? 'Desativar'
                                  : 'Ativar'}
                            </button>
                          )}

                          {confirmDeleteId === account.id ? (
                            <>
                              <button
                                type="button"
                                className="account-action-btn confirm-delete"
                                onClick={() =>
                                  void handleDeleteAccount(account.id)
                                }
                                disabled={deletingId === account.id}
                              >
                                {deletingId === account.id
                                  ? 'Excluindo...'
                                  : 'Confirmar'}
                              </button>
                              <button
                                type="button"
                                className="account-action-btn"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={deletingId === account.id}
                              >
                                Não
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="account-action-btn delete"
                              onClick={() => setConfirmDeleteId(account.id)}
                              title="Excluir conta"
                            >
                              Excluir
                            </button>
                          )}
                        </>
                      )}
                    </div>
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

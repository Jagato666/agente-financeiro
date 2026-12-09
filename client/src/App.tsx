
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
  savedAccounts?: AuthUser[]
}

const MAX_SAVED_ACCOUNTS = 4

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
  { icon: '◇', label: 'Metas' },
  { icon: '↗', label: 'Investimentos' },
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
  const [savedAccounts, setSavedAccounts] = useState<AuthUser[]>([])
  const [checkingSession, setCheckingSession] = useState(true)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [showAuthForm, setShowAuthForm] = useState(false)
  const [switchingUserId, setSwitchingUserId] = useState<string | null>(null)
  const [removingUserId, setRemovingUserId] = useState<string | null>(null)
  const [deletingAccount, setDeletingAccount] = useState(false)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Verifica se já existe uma sessão ativa e carrega os logins salvos
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch('/api/auth/me', {
          credentials: 'include',
        })

        const data = (await response.json()) as AuthResponse

        if (Array.isArray(data.savedAccounts)) {
          setSavedAccounts(data.savedAccounts)
        }

        if (response.status === 401) {
          setUser(null)
          return
        }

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
      if (Array.isArray(data.savedAccounts)) {
        setSavedAccounts(data.savedAccounts)
      }
      setName('')
      setEmail('')
      setPassword('')
      setShowAuthForm(false)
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

  // Alternar para um login salvo sem precisar digitar senha novamente
  async function handleSwitchAccount(targetUserId: string) {
    setSwitchingUserId(targetUserId)
    setError('')

    try {
      const response = await fetch('/api/auth/switch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ userId: targetUserId }),
      })

      const data = (await response.json()) as AuthResponse

      if (!response.ok || !data.user) {
        throw new Error(data.message || 'Não foi possível alternar a conta.')
      }

      setUser(data.user)
      if (Array.isArray(data.savedAccounts)) {
        setSavedAccounts(data.savedAccounts)
      }
      setShowAuthForm(false)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao alternar entre contas.',
      )
    } finally {
      setSwitchingUserId(null)
    }
  }

  // Remover um login salvo na tela de logins
  async function handleRemoveSavedAccount(targetUserId: string) {
    setRemovingUserId(targetUserId)
    setError('')

    try {
      const response = await fetch(`/api/auth/saved-accounts/${targetUserId}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as AuthResponse

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível remover o login.')
      }

      const nextSaved = Array.isArray(data.savedAccounts)
        ? data.savedAccounts
        : savedAccounts.filter((item) => item.id !== targetUserId)
      setSavedAccounts(nextSaved)
      if (nextSaved.length === 0) {
        setShowAuthForm(false)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao remover login salvo.',
      )
    } finally {
      setRemovingUserId(null)
    }
  }

  // Excluir conta de usuário permanentemente junto com todas as informações
  async function handleDeleteUserAccount() {
    setDeletingAccount(true)
    setError('')

    try {
      const response = await fetch('/api/auth/account', {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as AuthResponse

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível excluir a conta.',
        )
      }

      if (Array.isArray(data.savedAccounts)) {
        setSavedAccounts(data.savedAccounts)
      } else if (user) {
        setSavedAccounts((current) =>
          current.filter((item) => item.id !== user.id),
        )
      }

      setUser(null)
      setPassword('')
      setMode('login')
      setShowAuthForm(false)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao excluir a conta.',
      )
      throw err
    } finally {
      setDeletingAccount(false)
    }
  }

  // Encerrar sessão atual (mantém logins salvos e muda para tela de logins)
  async function handleLogout(openForm = false) {
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      })

      const data = (await response.json()) as AuthResponse

      if (!response.ok) {
        throw new Error(data.message || 'Não foi possível encerrar a sessão.')
      }

      if (Array.isArray(data.savedAccounts)) {
        setSavedAccounts(data.savedAccounts)
      }
      setUser(null)
      setPassword('')
      setError('')
      setMode('login')
      setShowAuthForm(openForm)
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
    const hasSavedAccounts = savedAccounts.length > 0
    const reachedLimit = savedAccounts.length >= MAX_SAVED_ACCOUNTS
    const shouldShowForm = !hasSavedAccounts || showAuthForm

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
              {hasSavedAccounts && !showAuthForm
                ? 'CONTAS SALVAS'
                : mode === 'login'
                  ? 'BEM-VINDO DE VOLTA'
                  : 'CRIE SUA CONTA'}
            </p>

            <h1>
              {hasSavedAccounts && !showAuthForm
                ? 'Escolha um login para entrar.'
                : mode === 'login'
                  ? 'Entre na sua conta.'
                  : 'Comece sua jornada financeira.'}
            </h1>

            <p>
              {hasSavedAccounts && !showAuthForm
                ? 'Clique em um usuário salvo para entrar sem digitar a senha ou gerencie seus logins.'
                : mode === 'login'
                  ? 'Acesse seu espaço para acompanhar suas finanças.'
                  : 'Cadastre-se para organizar seu dinheiro em um só lugar.'}
            </p>
          </div>

          {hasSavedAccounts && (
            <div className="saved-logins-section">
              <div className="saved-logins-header">
                <span>Logins salvos</span>
                <strong>
                  {savedAccounts.length}/{MAX_SAVED_ACCOUNTS}
                </strong>
              </div>

              <div className="saved-logins-list">
                {savedAccounts.map((saved) => {
                  const isSwitching = switchingUserId === saved.id
                  const isRemoving = removingUserId === saved.id
                  const busy = Boolean(switchingUserId || removingUserId)

                  return (
                    <div className="saved-login-item" key={saved.id}>
                      <button
                        type="button"
                        className="saved-login-enter"
                        onClick={() => void handleSwitchAccount(saved.id)}
                        disabled={busy}
                        title={`Entrar como ${saved.name}`}
                      >
                        <div className="user-avatar">
                          {saved.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="saved-login-info">
                          <strong>{saved.name}</strong>
                          <span>{saved.email}</span>
                        </div>
                        <span className="saved-login-action-tag">
                          {isSwitching ? 'Entrando...' : 'Entrar'}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="saved-login-delete"
                        onClick={() => void handleRemoveSavedAccount(saved.id)}
                        disabled={busy}
                        title={`Deletar login salvo de ${saved.name}`}
                        aria-label={`Deletar login de ${saved.name}`}
                      >
                        {isRemoving ? '...' : '✕'}
                      </button>
                    </div>
                  )
                })}
              </div>

              {!shouldShowForm &&
                (reachedLimit ? (
                  <p className="saved-logins-limit-note">
                    Limite de {MAX_SAVED_ACCOUNTS} logins salvos atingido.
                    Delete um login acima para adicionar outra conta.
                  </p>
                ) : (
                  <button
                    type="button"
                    className="saved-login-add-btn"
                    onClick={() => {
                      setShowAuthForm(true)
                      setError('')
                    }}
                  >
                    + Entrar ou criar outra conta
                  </button>
                ))}
            </div>
          )}

          {shouldShowForm && (
            <>
              {hasSavedAccounts && (
                <div className="auth-divider">
                  <span>Adicionar outra conta</span>
                  <button
                    type="button"
                    className="auth-hide-form-btn"
                    onClick={() => {
                      setShowAuthForm(false)
                      setError('')
                    }}
                  >
                    Fechar
                  </button>
                </div>
              )}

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
                  className={
                    mode === 'register' ? 'auth-tab active' : 'auth-tab'
                  }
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
            </>
          )}

          {!shouldShowForm && error && (
            <div className="auth-error" style={{ marginTop: 14 }}>
              {error}
            </div>
          )}

          <p className="auth-footer">
            Seus dados financeiros são privados e protegidos.
          </p>
        </section>
      </main>
    )
  }

  return (
    <Dashboard
      key={user.id}
      user={user}
      savedAccounts={savedAccounts}
      switchingUserId={switchingUserId}
      deletingAccount={deletingAccount}
      onSwitchAccount={handleSwitchAccount}
      onLogout={handleLogout}
      onDeleteAccount={handleDeleteUserAccount}
    />
  )
}

function Dashboard({
  user,
  savedAccounts,
  switchingUserId,
  deletingAccount,
  onSwitchAccount,
  onLogout,
  onDeleteAccount,
}: {
  user: AuthUser
  savedAccounts: AuthUser[]
  switchingUserId: string | null
  deletingAccount: boolean
  onSwitchAccount: (userId: string) => Promise<void>
  onLogout: (openForm?: boolean) => Promise<void>
  onDeleteAccount: () => Promise<void>
}) {
  const [activePage, setActivePage] = useState('Dashboard')
  const [refreshKey, setRefreshKey] = useState(0)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const otherSavedAccounts = savedAccounts.filter(
    (account) => account.id !== user.id,
  )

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
          <div className="sidebar-user-row">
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
              onClick={() => void onLogout(false)}
              title="Sair para tela de logins"
            >
              ↪
            </button>
          </div>

          {otherSavedAccounts.length > 0 && (
            <div className="sidebar-switcher">
              <button
                type="button"
                className="switch-account-toggle"
                onClick={() => setSwitcherOpen((open) => !open)}
                aria-expanded={switcherOpen}
              >
                <span>⇄ Alternar conta</span>
                <span className="switch-account-caret">
                  {switcherOpen ? '▴' : '▾'}
                </span>
              </button>

              {switcherOpen && (
                <div className="switch-account-list">
                  {otherSavedAccounts.map((saved) => (
                    <button
                      key={saved.id}
                      type="button"
                      className="switch-account-option"
                      onClick={() => void onSwitchAccount(saved.id)}
                      disabled={Boolean(switchingUserId)}
                    >
                      <div className="user-avatar small">
                        {saved.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="switch-account-option-info">
                        <strong>{saved.name}</strong>
                        <span>
                          {switchingUserId === saved.id
                            ? 'Alternando...'
                            : saved.email}
                        </span>
                      </div>
                    </button>
                  ))}

                  {savedAccounts.length < MAX_SAVED_ACCOUNTS && (
                    <button
                      type="button"
                      className="switch-account-add"
                      onClick={() => void onLogout(true)}
                      disabled={Boolean(switchingUserId)}
                    >
                      + Adicionar outra conta
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="delete-user-account-btn"
            onClick={() => {
              setDeleteError('')
              setConfirmDeleteOpen(true)
            }}
            disabled={Boolean(switchingUserId) || deletingAccount}
          >
            Excluir conta
          </button>
        </div>
      </aside>

      {confirmDeleteOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
          onClick={() => {
            if (!deletingAccount) setConfirmDeleteOpen(false)
          }}
        >
          <div
            className="delete-account-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="delete-account-modal-title">
              Excluir conta permanentemente?
            </h2>
            <p>
              Você está prestes a apagar a conta{' '}
              <strong>{user.name}</strong> ({user.email}).
            </p>
            <p className="delete-account-warning">
              Todas as informações vinculadas serão excluídas para sempre:
              contas bancárias, movimentações, despesas fixas, metas,
              investimentos, categorias e comprovantes. Esta ação não pode ser
              desfeita.
            </p>

            {deleteError && <div className="auth-error">{deleteError}</div>}

            <div className="delete-account-modal-actions">
              <button
                type="button"
                className="modal-cancel-btn"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deletingAccount}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="modal-confirm-delete-btn"
                onClick={async () => {
                  setDeleteError('')
                  try {
                    await onDeleteAccount()
                  } catch (err) {
                    setDeleteError(
                      err instanceof Error
                        ? err.message
                        : 'Não foi possível excluir a conta.',
                    )
                  }
                }}
                disabled={deletingAccount}
              >
                {deletingAccount
                  ? 'Excluindo tudo...'
                  : 'Sim, excluir conta e dados'}
              </button>
            </div>
          </div>
        </div>
      )}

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

import { useEffect, useState } from 'react'
import './Dashboard.css'

type DashboardAccount = {
  id: string
  name: string
  type: 'CHECKING' | 'SAVINGS' | 'CASH' | 'INVESTMENT'
  isActive: boolean
  balance: string
  createdAt: string
}

type DashboardPayload = {
  availableBalance: string
  activeAccountsCount: number
  monthlyIncome: string
  monthlyIncomeCount: number
  pendingMonthlyIncome: string
  monthlyExpense: string
  monthlyExpenseCount: number
  pendingMonthlyExpense: string
  monthlyResult: string
  monthlyResultStatus: 'SURPLUS' | 'DEFICIT' | 'NEUTRAL'
  savingsRate: number | null
  accounts: DashboardAccount[]
}

type DashboardResponse = {
  success: boolean
  message?: string
  dashboard?: DashboardPayload
}

const accountTypeLabels: Record<DashboardAccount['type'], string> = {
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

export default function DashboardPage({
  userName,
  refreshKey,
  onNavigate,
}: {
  userName: string
  refreshKey: number
  onNavigate: (page: string) => void
}) {
  const [data, setData] = useState<DashboardPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function fetchDashboard() {
      try {
        setLoading(true)
        setError('')

        const response = await fetch('/api/dashboard', {
          credentials: 'include',
        })

        const result = (await response.json()) as DashboardResponse

        if (!response.ok || !result.success || !result.dashboard) {
          throw new Error(
            result.message || 'Não foi possível carregar os dados do dashboard.',
          )
        }

        if (active) {
          setData(result.dashboard)
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar os dados financeiros.',
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void fetchDashboard()

    return () => {
      active = false
    }
  }, [refreshKey])

  const availableBalanceNumber = Number(data?.availableBalance ?? 0)
  const availableBalanceDisplay = loading
    ? 'Carregando...'
    : error
      ? '—'
      : formatCurrency(availableBalanceNumber)

  const activeAccountsCount = data?.activeAccountsCount ?? 0
  const accountsDescription = loading
    ? 'Calculando saldo disponível...'
    : activeAccountsCount === 0
      ? 'Nenhuma conta ativa cadastrada'
      : activeAccountsCount === 1
        ? 'Disponível em 1 conta ativa'
        : `Disponível em ${activeAccountsCount} contas ativas`

  const monthlyIncomeNumber = Number(data?.monthlyIncome ?? 0)
  const pendingIncomeNumber = Number(data?.pendingMonthlyIncome ?? 0)
  const monthlyIncomeCount = data?.monthlyIncomeCount ?? 0

  const monthlyIncomeDisplay = loading
    ? 'Carregando...'
    : error
      ? '—'
      : formatCurrency(monthlyIncomeNumber)

  const monthlyIncomeDescription = loading
    ? 'Calculando receitas do mês...'
    : pendingIncomeNumber > 0
      ? `A receber no mês: ${formatCurrency(pendingIncomeNumber)}`
      : monthlyIncomeCount === 0
        ? 'Nenhum recebimento neste mês'
        : monthlyIncomeCount === 1
          ? '1 recebimento confirmado no mês'
          : `${monthlyIncomeCount} recebimentos confirmados no mês`

  const monthlyExpenseNumber = Number(data?.monthlyExpense ?? 0)
  const pendingExpenseNumber = Number(data?.pendingMonthlyExpense ?? 0)
  const monthlyExpenseCount = data?.monthlyExpenseCount ?? 0

  const monthlyExpenseDisplay = loading
    ? 'Carregando...'
    : error
      ? '—'
      : formatCurrency(monthlyExpenseNumber)

  const monthlyExpenseDescription = loading
    ? 'Calculando despesas do mês...'
    : pendingExpenseNumber > 0
      ? `A pagar no mês: ${formatCurrency(pendingExpenseNumber)}`
      : monthlyExpenseCount === 0
        ? 'Nenhuma despesa paga neste mês'
        : monthlyExpenseCount === 1
          ? '1 despesa paga no mês'
          : `${monthlyExpenseCount} despesas pagas no mês`

  const monthlyResultNumber = Number(data?.monthlyResult ?? 0)
  const monthlyResultStatus = data?.monthlyResultStatus ?? 'NEUTRAL'
  const savingsRate = data?.savingsRate ?? null

  const monthlyResultDisplay = loading
    ? 'Carregando...'
    : error
      ? '—'
      : `${monthlyResultNumber > 0 ? '+' : ''}${formatCurrency(monthlyResultNumber)}`

  const monthlyResultDescription = loading
    ? 'Calculando resultado mensal...'
    : monthlyResultStatus === 'SURPLUS'
      ? savingsRate !== null
        ? `Superávit no mês (${savingsRate}% poupado)`
        : 'Superávit financeiro no mês'
      : monthlyResultStatus === 'DEFICIT'
        ? 'Déficit no mês (despesas superaram receitas)'
        : 'Equilíbrio entre receitas e despesas'

  const monthlyResultIconClass =
    monthlyResultStatus === 'SURPLUS'
      ? 'green'
      : monthlyResultStatus === 'DEFICIT'
        ? 'red'
        : 'blue'

  const monthlyResultIcon =
    monthlyResultStatus === 'SURPLUS'
      ? '▲'
      : monthlyResultStatus === 'DEFICIT'
        ? '▼'
        : '='

  return (
    <section className="dashboard">
      <div className="welcome-section">
        <div>
          <p className="greeting">VISÃO GERAL</p>
          <h1>Olá, {userName.split(' ')[0]}!</h1>
          <p className="welcome-description">
            Acompanhe suas finanças e tenha mais controle sobre seu dinheiro.
          </p>
        </div>

        <div className="date-display">
          <span>HOJE</span>
          <strong>{new Date().toLocaleDateString('pt-BR')}</strong>
        </div>
      </div>

      {error && <div className="auth-error">{error}</div>}

      <section className="summary-grid">
        <article className="summary-card">
          <div className="card-heading">
            <span>Saldo total disponível</span>
            <span className="card-icon purple">R$</span>
          </div>

          <strong
            className={`summary-value ${
              !loading && !error && availableBalanceNumber < 0 ? 'negative' : ''
            }`}
          >
            {availableBalanceDisplay}
          </strong>
          <span className="card-description">{accountsDescription}</span>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span>Total de receitas do mês</span>
            <span className="card-icon green">↗</span>
          </div>

          <strong className="summary-value positive">
            {monthlyIncomeDisplay}
          </strong>
          <span className="card-description">{monthlyIncomeDescription}</span>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span>Total de despesas do mês</span>
            <span className="card-icon red">↘</span>
          </div>

          <strong
            className={`summary-value ${
              !loading && !error && monthlyExpenseNumber > 0 ? 'negative' : ''
            }`}
          >
            {monthlyExpenseDisplay}
          </strong>
          <span className="card-description">{monthlyExpenseDescription}</span>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span>Resultado financeiro mensal</span>
            <span className={`card-icon ${monthlyResultIconClass}`}>
              {monthlyResultIcon}
            </span>
          </div>

          <strong
            className={`summary-value ${
              !loading && !error
                ? monthlyResultStatus === 'SURPLUS'
                  ? 'positive'
                  : monthlyResultStatus === 'DEFICIT'
                    ? 'negative'
                    : ''
                : ''
            }`}
          >
            {monthlyResultDisplay}
          </strong>
          <span className="card-description">{monthlyResultDescription}</span>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel transactions-panel">
          <div className="panel-header">
            <div>
              <h2>Últimas movimentações</h2>
              <p>Suas últimas receitas e despesas</p>
            </div>

            <a
              href="#movimentacoes"
              onClick={(event) => {
                event.preventDefault()
                onNavigate('Movimentações')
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
              <p>Resumo das suas contas ativas</p>
            </div>

            <a
              href="#contas"
              onClick={(event) => {
                event.preventDefault()
                onNavigate('Contas')
              }}
            >
              Ver todas
            </a>
          </div>

          {loading ? (
            <div className="simple-empty">Carregando contas...</div>
          ) : !data || data.accounts.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">▣</div>
              <strong>Nenhuma conta cadastrada</strong>
              <span>Cadastre uma conta para acompanhar seus saldos.</span>
            </div>
          ) : (
            <div className="dashboard-account-list">
              {data.accounts.slice(0, 4).map((account) => (
                <div className="dashboard-account-item" key={account.id}>
                  <div>
                    <strong>{account.name}</strong>
                    <span>{accountTypeLabels[account.type]}</span>
                  </div>

                  <strong>{formatCurrency(Number(account.balance))}</strong>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      <footer className="footer">
        Agente Financeiro · Controle suas finanças com inteligência.
      </footer>
    </section>
  )
}

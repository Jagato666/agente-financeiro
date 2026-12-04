import { useEffect, useMemo, useState, type FormEvent } from 'react'
import './Transactions.css'

type Account = {
  id: string
  name: string
  isActive: boolean
}

type Category = {
  id: string
  name: string
  type: 'INCOME' | 'EXPENSE'
  color: string | null
  isActive?: boolean
}

type Transaction = {
  id: string
  description: string
  amount: string | number
  type: 'INCOME' | 'EXPENSE'
  status: 'PENDING' | 'PAID' | 'CANCELLED'
  dueDate: string | null
  paidAt: string | null
  createdAt: string
  account: {
    id: string
    name: string
    type: string
  }
  category: {
    id: string
    name: string
    color: string | null
  } | null
}

type ApiResponse<T> = {
  success: boolean
  message?: string
} & T

const currency = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)

function formatDate(value: string | null) {
  if (!value) return '—'

  return new Date(value).toLocaleDateString('pt-BR', {
    timeZone: 'UTC',
  })
}

export default function TransactionsPage({
  onTransactionCreated,
}: {
  onTransactionCreated: () => void
}) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE')
  const [status, setStatus] = useState<'PENDING' | 'PAID'>('PENDING')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [dueDate, setDueDate] = useState('')

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  async function loadData() {
    try {
      setLoading(true)
      setError('')

      const [accountsResponse, categoriesResponse, transactionsResponse] =
        await Promise.all([
          fetch('/api/accounts', { credentials: 'include' }),
          fetch('/api/categories', { credentials: 'include' }),
          fetch('/api/transactions', { credentials: 'include' }),
        ])

      const accountsData = (await accountsResponse.json()) as ApiResponse<{
        accounts: Account[]
      }>
      const categoriesData = (await categoriesResponse.json()) as ApiResponse<{
        categories: Category[]
      }>
      const transactionsData =
        (await transactionsResponse.json()) as ApiResponse<{
          transactions: Transaction[]
        }>

      if (!accountsResponse.ok || !accountsData.success) {
        throw new Error(accountsData.message || 'Erro ao carregar contas.')
      }

      if (!categoriesResponse.ok || !categoriesData.success) {
        throw new Error(categoriesData.message || 'Erro ao carregar categorias.')
      }

      if (!transactionsResponse.ok || !transactionsData.success) {
        throw new Error(
          transactionsData.message || 'Erro ao carregar movimentações.',
        )
      }

      const activeAccounts = accountsData.accounts.filter(
        (account) => account.isActive,
      )

      setAccounts(activeAccounts)
      setCategories(categoriesData.categories)
      setTransactions(transactionsData.transactions)

      setAccountId((current) =>
        activeAccounts.some((account) => account.id === current)
          ? current
          : activeAccounts[0]?.id || '',
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const availableCategories = categories.filter(
    (category) => category.type === type && category.isActive !== false,
  )

  const filteredTransactions = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return transactions.filter((transaction) => {
      const matchesSearch =
        !normalizedSearch ||
        transaction.description.toLowerCase().includes(normalizedSearch) ||
        transaction.account?.name.toLowerCase().includes(normalizedSearch) ||
        transaction.category?.name.toLowerCase().includes(normalizedSearch)

      const matchesType =
        typeFilter === 'ALL' || transaction.type === typeFilter

      const matchesStatus =
        statusFilter === 'ALL' || transaction.status === statusFilter

      return matchesSearch && matchesType && matchesStatus
    })
  }, [transactions, search, typeFilter, statusFilter])

  async function handleCreateTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/transactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          description,
          amount: Number(amount),
          type,
          status,
          accountId,
          categoryId: categoryId || null,
          dueDate: dueDate || null,
        }),
      })

      const data = (await response.json()) as ApiResponse<{
        transaction?: Transaction
      }>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível cadastrar a movimentação.',
        )
      }

      setDescription('')
      setAmount('')
      setType('EXPENSE')
      setStatus('PENDING')
      setCategoryId('')
      setDueDate('')

      setSuccess(data.message || 'Movimentação cadastrada com sucesso!')

      await loadData()
      onTransactionCreated()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao cadastrar movimentação.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="dashboard transactions-page">
      <div className="welcome-section">
        <div>
          <p className="greeting">CONTROLE FINANCEIRO</p>
          <h1>Movimentações</h1>
          <p className="welcome-description">
            Registre e acompanhe suas receitas e despesas.
          </p>
        </div>
      </div>

      <div className="transactions-layout">
        <article className="panel transaction-form-panel">
          <div className="panel-header">
            <div>
              <h2>Nova movimentação</h2>
              <p>Preencha os dados abaixo</p>
            </div>
            <span className="card-icon purple">+</span>
          </div>

          {accounts.length === 0 && !loading ? (
            <div className="transaction-notice">
              Você precisa cadastrar uma conta antes de registrar
              movimentações. Acesse a tela Contas para começar.
            </div>
          ) : (
            <form className="transaction-form" onSubmit={handleCreateTransaction}>
              <label>
                Descrição
                <input
                  type="text"
                  placeholder="Ex.: Salário, mercado, aluguel..."
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  minLength={2}
                  maxLength={120}
                  required
                />
              </label>

              <div className="transaction-form-row">
                <label>
                  Tipo
                  <select
                    value={type}
                    onChange={(event) => {
                      setType(event.target.value as 'INCOME' | 'EXPENSE')
                      setCategoryId('')
                    }}
                  >
                    <option value="EXPENSE">Despesa</option>
                    <option value="INCOME">Receita</option>
                  </select>
                </label>

                <label>
                  Valor (R$)
                  <input
                    type="number"
                    min="0.01"
                    max="999999999999.99"
                    step="0.01"
                    placeholder="0,00"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    required
                  />
                </label>
              </div>

              <label>
                Conta
                <select
                  value={accountId}
                  onChange={(event) => setAccountId(event.target.value)}
                  required
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Categoria
                <select
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  <option value="">Sem categoria</option>
                  {availableCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="transaction-form-row">
                <label>
                  Situação
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as 'PENDING' | 'PAID')
                    }
                  >
                    <option value="PENDING">Pendente</option>
                    <option value="PAID">Paga / Recebida</option>
                  </select>
                </label>

                <label>
                  Vencimento
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                  />
                </label>
              </div>

              {error && <div className="auth-error">{error}</div>}
              {success && <div className="account-success">{success}</div>}

              <button
                type="submit"
                className="account-submit"
                disabled={saving || !accountId}
              >
                {saving ? 'Salvando...' : 'Cadastrar movimentação'}
              </button>
            </form>
          )}
        </article>

        <article className="panel transaction-list-panel">
          <div className="panel-header">
            <div>
              <h2>Histórico de movimentações</h2>
              <p>
                {filteredTransactions.length}{' '}
                {filteredTransactions.length === 1 ? 'registro' : 'registros'}
              </p>
            </div>
          </div>

          <div className="transaction-filters">
            <input
              type="search"
              placeholder="Buscar descrição, conta ou categoria..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <div className="transaction-filter-row">
              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
              >
                <option value="ALL">Todas</option>
                <option value="INCOME">Receitas</option>
                <option value="EXPENSE">Despesas</option>
              </select>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="ALL">Todas as situações</option>
                <option value="PENDING">Pendentes</option>
                <option value="PAID">Pagas / Recebidas</option>
                <option value="CANCELLED">Canceladas</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="simple-empty">Carregando movimentações...</div>
          ) : error && transactions.length === 0 ? (
            <div className="auth-error">{error}</div>
          ) : filteredTransactions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">⇄</div>
              <strong>Nenhuma movimentação encontrada</strong>
              <span>
                Cadastre uma movimentação ou altere os filtros da busca.
              </span>
            </div>
          ) : (
            <div className="transaction-list">
              {filteredTransactions.map((transaction) => (
                <div className="transaction-item" key={transaction.id}>
                  <div
                    className={`transaction-type-icon ${
                      transaction.type === 'INCOME' ? 'income' : 'expense'
                    }`}
                  >
                    {transaction.type === 'INCOME' ? '↗' : '↘'}
                  </div>

                  <div className="transaction-item-info">
                    <strong>{transaction.description}</strong>
                    <span>
                      {transaction.account?.name || 'Conta'} ·{' '}
                      {transaction.category?.name || 'Sem categoria'}
                    </span>
                    <small>
                      {transaction.dueDate
                        ? `Vencimento: ${formatDate(transaction.dueDate)}`
                        : `Criada em: ${formatDate(transaction.createdAt)}`}
                    </small>
                  </div>

                  <div className="transaction-item-value">
                    <strong
                      className={
                        transaction.type === 'INCOME' ? 'income-text' : 'expense-text'
                      }
                    >
                      {transaction.type === 'INCOME' ? '+' : '−'}
                      {currency(Number(transaction.amount))}
                    </strong>
                    <span className={`transaction-status ${transaction.status.toLowerCase()}`}>
                      {transaction.status === 'PAID'
                        ? 'Paga / Recebida'
                        : transaction.status === 'PENDING'
                          ? 'Pendente'
                          : 'Cancelada'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>
    </section>
  )
}

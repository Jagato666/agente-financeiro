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

function toInputDate(value: string | null) {
  if (!value) return ''
  return value.slice(0, 10)
}

function getTodayInputDate() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function TransactionsPage({
  onTransactionCreated,
}: {
  onTransactionCreated: () => void
}) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])

  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [payingId, setPayingId] = useState<string | null>(null)
  const [inlinePayDate, setInlinePayDate] = useState('')
  const [confirmingPayId, setConfirmingPayId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE')
  const [status, setStatus] = useState<'PENDING' | 'PAID'>('PENDING')
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [paidAt, setPaidAt] = useState('')

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  useEffect(() => {
    let active = true

    async function fetchAll() {
      try {
        setLoading(true)

        const [accountsResponse, categoriesResponse, transactionsResponse] =
          await Promise.all([
            fetch('/api/accounts', { credentials: 'include' }),
            fetch('/api/categories', { credentials: 'include' }),
            fetch('/api/transactions', { credentials: 'include' }),
          ])

        const accountsData = (await accountsResponse.json()) as ApiResponse<{
          accounts: Account[]
        }>
        const categoriesData =
          (await categoriesResponse.json()) as ApiResponse<{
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
          throw new Error(
            categoriesData.message || 'Erro ao carregar categorias.',
          )
        }

        if (!transactionsResponse.ok || !transactionsData.success) {
          throw new Error(
            transactionsData.message || 'Erro ao carregar movimentações.',
          )
        }

        if (!active) return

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
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os dados.',
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void fetchAll()

    return () => {
      active = false
    }
  }, [reloadKey])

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

  function resetForm() {
    setEditingId(null)
    setDescription('')
    setAmount('')
    setType('EXPENSE')
    setStatus('PENDING')
    setCategoryId('')
    setDueDate('')
    setPaidAt('')
    setAccountId((current) =>
      accounts.some((acc) => acc.id === current)
        ? current
        : accounts[0]?.id || '',
    )
  }

  function handleStartEdit(transaction: Transaction) {
    setEditingId(transaction.id)
    setDescription(transaction.description)
    setAmount(Number(transaction.amount).toFixed(2))
    setType(transaction.type)
    setStatus(transaction.status === 'PAID' ? 'PAID' : 'PENDING')
    setAccountId(transaction.account.id)
    setCategoryId(transaction.category?.id || '')
    setDueDate(toInputDate(transaction.dueDate))
    setPaidAt(
      transaction.paidAt
        ? toInputDate(transaction.paidAt)
        : transaction.status === 'PAID'
          ? getTodayInputDate()
          : '',
    )
    setError('')
    setSuccess('')
    setConfirmDeleteId(null)
    setPayingId(null)
  }

  async function handleSubmitTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const endpoint = editingId
        ? `/api/transactions/${editingId}`
        : '/api/transactions'
      const method = editingId ? 'PATCH' : 'POST'

      const response = await fetch(endpoint, {
        method,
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
          paidAt: status === 'PAID' ? paidAt || getTodayInputDate() : null,
        }),
      })

      const data = (await response.json()) as ApiResponse<{
        transaction?: Transaction
      }>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            (editingId
              ? 'Não foi possível atualizar a movimentação.'
              : 'Não foi possível cadastrar a movimentação.'),
        )
      }

      resetForm()
      setSuccess(
        data.message ||
          (editingId
            ? 'Movimentação atualizada com sucesso!'
            : 'Movimentação cadastrada com sucesso!'),
      )

      setReloadKey((current) => current + 1)
      onTransactionCreated()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar movimentação.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteTransaction(transactionId: string) {
    setDeletingId(transactionId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/transactions/${transactionId}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as ApiResponse<object>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível excluir a movimentação.',
        )
      }

      if (editingId === transactionId) {
        resetForm()
      }

      setConfirmDeleteId(null)
      setSuccess(data.message || 'Movimentação excluída com sucesso!')
      setReloadKey((current) => current + 1)
      onTransactionCreated()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao excluir movimentação.',
      )
    } finally {
      setDeletingId(null)
    }
  }

  async function handleConfirmPayment(transactionId: string) {
    setConfirmingPayId(transactionId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/transactions/${transactionId}/pay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          paidAt: inlinePayDate || getTodayInputDate(),
        }),
      })

      const data = (await response.json()) as ApiResponse<{
        transaction?: Transaction
      }>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível confirmar o pagamento.',
        )
      }

      setPayingId(null)
      setSuccess(data.message || 'Movimentação paga com sucesso!')
      setReloadKey((current) => current + 1)
      onTransactionCreated()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao confirmar pagamento.',
      )
    } finally {
      setConfirmingPayId(null)
    }
  }

  return (
    <section className="dashboard transactions-page">
      <div className="welcome-section">
        <div>
          <p className="greeting">CONTROLE FINANCEIRO</p>
          <h1>Movimentações</h1>
          <p className="welcome-description">
            Registre, edite e acompanhe suas receitas e despesas.
          </p>
        </div>
      </div>

      <div className="transactions-layout">
        <article className="panel transaction-form-panel">
          <div className="panel-header">
            <div>
              <h2>{editingId ? 'Editar movimentação' : 'Nova movimentação'}</h2>
              <p>
                {editingId
                  ? 'Altere os campos desejados e salve'
                  : 'Preencha os dados abaixo'}
              </p>
            </div>
            <span className="card-icon purple">{editingId ? '✎' : '+'}</span>
          </div>

          {accounts.length === 0 && !loading ? (
            <div className="transaction-notice">
              Você precisa cadastrar uma conta antes de registrar
              movimentações. Acesse a tela Contas para começar.
            </div>
          ) : (
            <form
              className="transaction-form"
              onSubmit={handleSubmitTransaction}
            >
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
                    onChange={(event) => {
                      const nextStatus = event.target.value as
                        | 'PENDING'
                        | 'PAID'
                      setStatus(nextStatus)
                      if (nextStatus === 'PAID' && !paidAt) {
                        setPaidAt(getTodayInputDate())
                      }
                    }}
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

              {status === 'PAID' && (
                <label>
                  Data de pagamento / recebimento
                  <input
                    type="date"
                    value={paidAt}
                    onChange={(event) => setPaidAt(event.target.value)}
                    required
                  />
                </label>
              )}

              {error && <div className="auth-error">{error}</div>}
              {success && <div className="account-success">{success}</div>}

              <div className="transaction-form-actions">
                <button
                  type="submit"
                  className="account-submit"
                  disabled={saving || !accountId}
                >
                  {saving
                    ? 'Salvando...'
                    : editingId
                      ? 'Salvar alterações'
                      : 'Cadastrar movimentação'}
                </button>

                {editingId && (
                  <button
                    type="button"
                    className="transaction-cancel-edit"
                    onClick={() => {
                      resetForm()
                      setError('')
                    }}
                    disabled={saving}
                  >
                    Cancelar
                  </button>
                )}
              </div>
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
                <div
                  className={`transaction-item ${
                    editingId === transaction.id ? 'editing' : ''
                  }`}
                  key={transaction.id}
                >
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
                      {transaction.status === 'PAID' && transaction.paidAt
                        ? `${transaction.type === 'INCOME' ? 'Recebida' : 'Paga'} em: ${formatDate(transaction.paidAt)}`
                        : transaction.dueDate
                          ? `Vencimento: ${formatDate(transaction.dueDate)}`
                          : `Criada em: ${formatDate(transaction.createdAt)}`}
                    </small>
                  </div>

                  <div className="transaction-item-value">
                    <strong
                      className={
                        transaction.type === 'INCOME'
                          ? 'income-text'
                          : 'expense-text'
                      }
                    >
                      {transaction.type === 'INCOME' ? '+' : '−'}
                      {currency(Number(transaction.amount))}
                    </strong>
                    <span
                      className={`transaction-status ${transaction.status.toLowerCase()}`}
                    >
                      {transaction.status === 'PAID'
                        ? 'Paga / Recebida'
                        : transaction.status === 'PENDING'
                          ? 'Pendente'
                          : 'Cancelada'}
                    </span>

                    <div className="transaction-actions">
                      {transaction.status === 'PENDING' &&
                        payingId !== transaction.id && (
                          <button
                            type="button"
                            className="tx-action-btn pay"
                            onClick={() => {
                              setPayingId(transaction.id)
                              setInlinePayDate(getTodayInputDate())
                              setConfirmDeleteId(null)
                            }}
                            title="Definir data de pagamento e confirmar"
                          >
                            {transaction.type === 'INCOME'
                              ? 'Receber'
                              : 'Pagar'}
                          </button>
                        )}

                      {transaction.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          className="tx-action-btn"
                          onClick={() => handleStartEdit(transaction)}
                          title="Editar movimentação"
                        >
                          Editar
                        </button>
                      )}

                      {confirmDeleteId === transaction.id ? (
                        <>
                          <button
                            type="button"
                            className="tx-action-btn confirm-delete"
                            onClick={() =>
                              void handleDeleteTransaction(transaction.id)
                            }
                            disabled={deletingId === transaction.id}
                          >
                            {deletingId === transaction.id
                              ? 'Excluindo...'
                              : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            className="tx-action-btn"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === transaction.id}
                          >
                            Não
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="tx-action-btn delete"
                          onClick={() => setConfirmDeleteId(transaction.id)}
                          title="Excluir movimentação"
                        >
                          Excluir
                        </button>
                      )}
                    </div>

                    {payingId === transaction.id && (
                      <div className="inline-pay-box">
                        <input
                          type="date"
                          value={inlinePayDate}
                          onChange={(event) =>
                            setInlinePayDate(event.target.value)
                          }
                          aria-label="Data de pagamento"
                        />
                        <button
                          type="button"
                          className="tx-action-btn pay"
                          onClick={() =>
                            void handleConfirmPayment(transaction.id)
                          }
                          disabled={confirmingPayId === transaction.id}
                        >
                          {confirmingPayId === transaction.id
                            ? 'Salvando...'
                            : 'Confirmar'}
                        </button>
                        <button
                          type="button"
                          className="tx-action-btn"
                          onClick={() => setPayingId(null)}
                          disabled={confirmingPayId === transaction.id}
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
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

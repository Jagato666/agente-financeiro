import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import './Transactions.css'

type Account = {
  id: string
  name: string
  isActive: boolean
  isProtected?: boolean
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
  recurringExpenseId?: string | null
  goal?: {
    id: string
    name: string
  } | null
  receiptName?: string | null
  receiptMime?: string | null
  account: {
    id: string
    name: string
    type: string
    isProtected?: boolean
  }
  category: {
    id: string
    name: string
    color: string | null
  } | null
}

type RecurringExpense = {
  id: string
  description: string
  amount: string | number
  frequency: 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  dayOfMonth: number
  nextDueDate: string
  account: {
    id: string
    name: string
  }
  category: {
    id: string
    name: string
    color: string | null
  } | null
}

const frequencyLabels: Record<RecurringExpense['frequency'], string> = {
  WEEKLY: 'Semanal',
  MONTHLY: 'Mensal',
  YEARLY: 'Anual',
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

function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function getTodayInputDate() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const ALLOWED_RECEIPT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]
const MAX_RECEIPT_SIZE = 5 * 1024 * 1024

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Não foi possível ler o arquivo selecionado.'))
      }
    }
    reader.onerror = () =>
      reject(new Error('Erro ao ler o arquivo selecionado.'))
    reader.readAsDataURL(file)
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
  const [recurringExpenses, setRecurringExpenses] = useState<
    RecurringExpense[]
  >([])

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
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [uploadingReceiptId, setUploadingReceiptId] = useState<string | null>(
    null,
  )

  const [search, setSearch] = useState('')
  const [accountFilterId, setAccountFilterId] = useState('ALL')
  const [accountFilterQuery, setAccountFilterQuery] = useState('')
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false)
  const accountDropdownRef = useRef<HTMLDivElement | null>(null)
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [startDateFilter, setStartDateFilter] = useState('')
  const [endDateFilter, setEndDateFilter] = useState('')
  const [periodPreset, setPeriodPreset] = useState<
    'ALL' | 'THIS_MONTH' | 'LAST_MONTH' | 'CUSTOM'
  >('ALL')

  const [recDescription, setRecDescription] = useState('')
  const [recAmount, setRecAmount] = useState('')
  const [recFrequency, setRecFrequency] =
    useState<RecurringExpense['frequency']>('MONTHLY')
  const [recNextDueDate, setRecNextDueDate] = useState(getTodayInputDate)
  const [recAccountId, setRecAccountId] = useState('')
  const [recCategoryId, setRecCategoryId] = useState('')
  const [savingRecurring, setSavingRecurring] = useState(false)
  const [deletingRecurringId, setDeletingRecurringId] = useState<string | null>(
    null,
  )
  const [confirmDeleteRecurringId, setConfirmDeleteRecurringId] = useState<
    string | null
  >(null)
  const [recurringError, setRecurringError] = useState('')
  const [recurringSuccess, setRecurringSuccess] = useState('')

  useEffect(() => {
    let active = true

    async function fetchAll() {
      try {
        setLoading(true)

        const [
          accountsResponse,
          categoriesResponse,
          transactionsResponse,
          recurringResponse,
        ] = await Promise.all([
          fetch('/api/accounts', { credentials: 'include' }),
          fetch('/api/categories', { credentials: 'include' }),
          fetch('/api/transactions', { credentials: 'include' }),
          fetch('/api/recurring-expenses', { credentials: 'include' }),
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
        const recurringData = (await recurringResponse.json()) as ApiResponse<{
          recurringExpenses: RecurringExpense[]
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

        if (!recurringResponse.ok || !recurringData.success) {
          throw new Error(
            recurringData.message || 'Erro ao carregar despesas recorrentes.',
          )
        }

        if (!active) return

        const activeAccounts = accountsData.accounts.filter(
          (account) => account.isActive,
        )
        const selectableAccounts = activeAccounts.filter(
          (account) => !account.isProtected,
        )

        setAccounts(activeAccounts)
        setCategories(categoriesData.categories)
        setTransactions(transactionsData.transactions)
        setRecurringExpenses(recurringData.recurringExpenses)

        setAccountId((current) =>
          selectableAccounts.some((account) => account.id === current)
            ? current
            : selectableAccounts[0]?.id || '',
        )
        setRecAccountId((current) =>
          selectableAccounts.some((account) => account.id === current)
            ? current
            : selectableAccounts[0]?.id || '',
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

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        accountDropdownRef.current &&
        !accountDropdownRef.current.contains(event.target as Node)
      ) {
        setAccountDropdownOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const allFilterableAccounts = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>()
    for (const acc of accounts) {
      map.set(acc.id, { id: acc.id, name: acc.name })
    }
    for (const tx of transactions) {
      if (tx.account && !map.has(tx.account.id)) {
        map.set(tx.account.id, { id: tx.account.id, name: tx.account.name })
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'pt-BR'),
    )
  }, [accounts, transactions])

  const suggestedAccounts = useMemo(() => {
    const query = normalizeSearchText(accountFilterQuery.trim())
    if (!query) {
      return allFilterableAccounts
    }

    const isSubsequence = (needle: string, haystack: string) => {
      let i = 0
      for (let j = 0; j < haystack.length && i < needle.length; j++) {
        if (haystack[j] === needle[i]) i++
      }
      return i === needle.length
    }

    const scored = allFilterableAccounts
      .map((acc) => {
        const normName = normalizeSearchText(acc.name)
        let score = 99

        if (normName === query) {
          score = 0
        } else if (normName.startsWith(query)) {
          score = 1
        } else if (
          normName.split(/\s+/).some((word) => word.startsWith(query))
        ) {
          score = 2
        } else if (normName.includes(query)) {
          score = 3
        } else if (isSubsequence(query, normName)) {
          score = 4
        }

        return { acc, score }
      })
      .filter((item) => item.score < 99)
      .sort(
        (a, b) =>
          a.score - b.score || a.acc.name.localeCompare(b.acc.name, 'pt-BR'),
      )

    return scored.map((item) => item.acc)
  }, [allFilterableAccounts, accountFilterQuery])

  const writableAccounts = useMemo(
    () => accounts.filter((account) => !account.isProtected),
    [accounts],
  )

  const availableCategories = categories.filter(
    (category) => category.type === type && category.isActive !== false,
  )

  const expenseCategories = categories.filter(
    (category) => category.type === 'EXPENSE' && category.isActive !== false,
  )

  const filteredTransactions = useMemo(() => {
    const normalizedSearch = normalizeSearchText(search.trim())
    const hasAccountTextQuery =
      accountFilterId === 'ALL' && accountFilterQuery.trim() !== ''
    const matchingAccountIds = hasAccountTextQuery
      ? new Set(suggestedAccounts.map((a) => a.id))
      : null

    return transactions.filter((transaction) => {
      const matchesSearch =
        !normalizedSearch ||
        normalizeSearchText(transaction.description).includes(normalizedSearch)

      const matchesAccount =
        accountFilterId !== 'ALL'
          ? transaction.account.id === accountFilterId
          : matchingAccountIds
            ? matchingAccountIds.has(transaction.account.id)
            : true

      const matchesType =
        typeFilter === 'ALL' || transaction.type === typeFilter

      const matchesStatus =
        statusFilter === 'ALL' || transaction.status === statusFilter

      const matchesCategory =
        categoryFilter === 'ALL' ||
        (categoryFilter === 'NONE'
          ? !transaction.category
          : transaction.category?.id === categoryFilter)

      const refDateKey = (
        transaction.paidAt ||
        transaction.dueDate ||
        transaction.createdAt
      ).slice(0, 10)

      const matchesStartDate = !startDateFilter || refDateKey >= startDateFilter
      const matchesEndDate = !endDateFilter || refDateKey <= endDateFilter

      return (
        matchesSearch &&
        matchesAccount &&
        matchesType &&
        matchesStatus &&
        matchesCategory &&
        matchesStartDate &&
        matchesEndDate
      )
    })
  }, [
    transactions,
    search,
    accountFilterId,
    accountFilterQuery,
    suggestedAccounts,
    typeFilter,
    statusFilter,
    categoryFilter,
    startDateFilter,
    endDateFilter,
  ])

  const hasActiveFilters =
    search.trim() !== '' ||
    accountFilterId !== 'ALL' ||
    accountFilterQuery.trim() !== '' ||
    typeFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    startDateFilter !== '' ||
    endDateFilter !== ''

  const filteredSummary = useMemo(() => {
    let income = 0
    let expense = 0

    for (const tx of filteredTransactions) {
      if (tx.status === 'CANCELLED') continue
      const val = Number(tx.amount || 0)
      if (tx.type === 'INCOME') income += val
      else expense += val
    }

    return { income, expense, balance: income - expense }
  }, [filteredTransactions])

  function applyPeriodPreset(preset: 'ALL' | 'THIS_MONTH' | 'LAST_MONTH') {
    setPeriodPreset(preset)
    const now = new Date()

    const toIsoDate = (date: Date) => {
      const y = date.getFullYear()
      const m = String(date.getMonth() + 1).padStart(2, '0')
      const d = String(date.getDate()).padStart(2, '0')
      return `${y}-${m}-${d}`
    }

    if (preset === 'ALL') {
      setStartDateFilter('')
      setEndDateFilter('')
      return
    }

    if (preset === 'THIS_MONTH') {
      setStartDateFilter(toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)))
      setEndDateFilter(
        toIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
      )
      return
    }

    setStartDateFilter(
      toIsoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    )
    setEndDateFilter(toIsoDate(new Date(now.getFullYear(), now.getMonth(), 0)))
  }

  function handleClearAllFilters() {
    setSearch('')
    setAccountFilterId('ALL')
    setAccountFilterQuery('')
    setAccountDropdownOpen(false)
    setTypeFilter('ALL')
    setStatusFilter('ALL')
    setCategoryFilter('ALL')
    setStartDateFilter('')
    setEndDateFilter('')
    setPeriodPreset('ALL')
  }

  function resetForm() {
    setEditingId(null)
    setDescription('')
    setAmount('')
    setType('EXPENSE')
    setStatus('PENDING')
    setCategoryId('')
    setDueDate('')
    setPaidAt('')
    setReceiptFile(null)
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

      const targetTransactionId = editingId ?? data.transaction?.id

      if (receiptFile && targetTransactionId) {
        await uploadReceiptForTransaction(targetTransactionId, receiptFile)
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

  async function uploadReceiptForTransaction(
    transactionId: string,
    file: File,
  ) {
    if (!ALLOWED_RECEIPT_TYPES.includes(file.type)) {
      throw new Error(
        'Formato inválido. Envie PNG, JPG, WEBP ou PDF (máx. 5 MB).',
      )
    }

    if (file.size > MAX_RECEIPT_SIZE) {
      throw new Error('O comprovante deve ter no máximo 5 MB.')
    }

    const dataBase64 = await readFileAsDataUrl(file)

    const response = await fetch(`/api/transactions/${transactionId}/receipt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type,
        dataBase64,
      }),
    })

    const data = (await response.json()) as ApiResponse<{
      transaction?: Transaction
    }>

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Não foi possível anexar o comprovante.')
    }
  }

  async function handleQuickAttachReceipt(transactionId: string, file: File) {
    setUploadingReceiptId(transactionId)
    setError('')
    setSuccess('')

    try {
      await uploadReceiptForTransaction(transactionId, file)
      setSuccess('Comprovante anexado com sucesso!')
      setReloadKey((current) => current + 1)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao anexar comprovante.',
      )
    } finally {
      setUploadingReceiptId(null)
    }
  }

  async function handleRemoveReceipt(transactionId: string) {
    setUploadingReceiptId(transactionId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        `/api/transactions/${transactionId}/receipt`,
        {
          method: 'DELETE',
          credentials: 'include',
        },
      )

      const data = (await response.json()) as ApiResponse<object>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível remover o comprovante.',
        )
      }

      setSuccess(data.message || 'Comprovante removido com sucesso!')
      setReloadKey((current) => current + 1)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao remover comprovante.',
      )
    } finally {
      setUploadingReceiptId(null)
    }
  }

  async function handleCreateRecurringExpense(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    setSavingRecurring(true)
    setRecurringError('')
    setRecurringSuccess('')

    try {
      const response = await fetch('/api/recurring-expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          description: recDescription,
          amount: Number(recAmount),
          frequency: recFrequency,
          nextDueDate: recNextDueDate,
          accountId: recAccountId,
          categoryId: recCategoryId || null,
        }),
      })

      const data = (await response.json()) as ApiResponse<{
        recurringExpense?: RecurringExpense
      }>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível cadastrar a despesa recorrente.',
        )
      }

      setRecDescription('')
      setRecAmount('')
      setRecFrequency('MONTHLY')
      setRecNextDueDate(getTodayInputDate())
      setRecCategoryId('')
      setRecurringSuccess(
        data.message || 'Despesa recorrente cadastrada com sucesso!',
      )

      setReloadKey((current) => current + 1)
      onTransactionCreated()
    } catch (err) {
      setRecurringError(
        err instanceof Error
          ? err.message
          : 'Erro ao cadastrar despesa recorrente.',
      )
    } finally {
      setSavingRecurring(false)
    }
  }

  async function handleDeleteRecurringExpense(recurringId: string) {
    setDeletingRecurringId(recurringId)
    setRecurringError('')
    setRecurringSuccess('')

    try {
      const response = await fetch(`/api/recurring-expenses/${recurringId}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as ApiResponse<object>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível excluir a despesa recorrente.',
        )
      }

      setConfirmDeleteRecurringId(null)
      setRecurringSuccess(
        data.message || 'Despesa recorrente excluída com sucesso!',
      )
      setReloadKey((current) => current + 1)
      onTransactionCreated()
    } catch (err) {
      setRecurringError(
        err instanceof Error
          ? err.message
          : 'Erro ao excluir despesa recorrente.',
      )
    } finally {
      setDeletingRecurringId(null)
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

          {writableAccounts.length === 0 && !loading ? (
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
                  {writableAccounts.map((account) => (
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

              <label>
                Comprovante (opcional — PNG, JPG, WEBP ou PDF, máx. 5 MB)
                <input
                  type="file"
                  className="receipt-file-input"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(event) => {
                    const selected = event.target.files?.[0] ?? null
                    setReceiptFile(selected)
                  }}
                />
              </label>

              {receiptFile && (
                <span className="receipt-selected-note">
                  📎 Selecionado: {receiptFile.name}
                </span>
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
            <div className="search-input-group">
              <input
                type="search"
                placeholder="Pesquisar por descrição (ex.: salário, mercado, aluguel)..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Pesquisar por descrição"
              />
              {search.trim() !== '' && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearch('')}
                >
                  Limpar
                </button>
              )}
            </div>

            <div className="transaction-filter-row-4">
              <div className="account-combobox" ref={accountDropdownRef}>
                <div className="account-combobox-input-wrap">
                  <input
                    type="text"
                    className="account-combobox-input"
                    placeholder="Todas as contas (digite...)"
                    value={accountFilterQuery}
                    onFocus={() => setAccountDropdownOpen(true)}
                    onChange={(event) => {
                      const val = event.target.value
                      setAccountFilterQuery(val)
                      setAccountFilterId('ALL')
                      setAccountDropdownOpen(true)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        setAccountDropdownOpen(false)
                      } else if (
                        event.key === 'Enter' &&
                        accountDropdownOpen &&
                        suggestedAccounts.length > 0
                      ) {
                        event.preventDefault()
                        const best = suggestedAccounts[0]
                        setAccountFilterId(best.id)
                        setAccountFilterQuery(best.name)
                        setAccountDropdownOpen(false)
                      }
                    }}
                    aria-label="Filtrar por conta"
                    aria-expanded={accountDropdownOpen}
                    role="combobox"
                    aria-autocomplete="list"
                  />
                  {(accountFilterId !== 'ALL' ||
                    accountFilterQuery.trim() !== '') && (
                    <button
                      type="button"
                      className="account-combobox-clear"
                      onClick={() => {
                        setAccountFilterId('ALL')
                        setAccountFilterQuery('')
                        setAccountDropdownOpen(false)
                      }}
                      title="Limpar filtro de conta"
                      aria-label="Limpar filtro de conta"
                    >
                      ×
                    </button>
                  )}
                  <button
                    type="button"
                    className="account-combobox-toggle"
                    onClick={() => setAccountDropdownOpen((open) => !open)}
                    tabIndex={-1}
                    aria-label="Abrir lista de contas"
                  >
                    {accountDropdownOpen ? '▴' : '▾'}
                  </button>
                </div>

                {accountDropdownOpen && (
                  <div className="account-combobox-menu" role="listbox">
                    <button
                      type="button"
                      role="option"
                      aria-selected={accountFilterId === 'ALL' && !accountFilterQuery}
                      className={`account-combobox-option ${
                        accountFilterId === 'ALL' && !accountFilterQuery
                          ? 'selected'
                          : ''
                      }`}
                      onClick={() => {
                        setAccountFilterId('ALL')
                        setAccountFilterQuery('')
                        setAccountDropdownOpen(false)
                      }}
                    >
                      Todas as contas
                    </button>

                    {suggestedAccounts.length === 0 ? (
                      <div className="account-combobox-empty">
                        Nenhuma conta encontrada
                      </div>
                    ) : (
                      suggestedAccounts.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          role="option"
                          aria-selected={accountFilterId === acc.id}
                          className={`account-combobox-option ${
                            accountFilterId === acc.id ? 'selected' : ''
                          }`}
                          onClick={() => {
                            setAccountFilterId(acc.id)
                            setAccountFilterQuery(acc.name)
                            setAccountDropdownOpen(false)
                          }}
                        >
                          {acc.name}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                aria-label="Filtrar por categoria"
              >
                <option value="ALL">Todas as categorias</option>
                <option value="NONE">Sem categoria</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filtrar por status"
              >
                <option value="ALL">Todos os status</option>
                <option value="PENDING">Pendentes</option>
                <option value="PAID">Pagas / Recebidas</option>
                <option value="CANCELLED">Canceladas</option>
              </select>

              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                aria-label="Filtrar por tipo"
              >
                <option value="ALL">Todos os tipos</option>
                <option value="INCOME">Receitas</option>
                <option value="EXPENSE">Despesas</option>
              </select>
            </div>

            <div className="period-presets">
              <button
                type="button"
                className={`period-preset-btn ${periodPreset === 'ALL' ? 'active' : ''}`}
                onClick={() => applyPeriodPreset('ALL')}
              >
                Todo período
              </button>
              <button
                type="button"
                className={`period-preset-btn ${periodPreset === 'THIS_MONTH' ? 'active' : ''}`}
                onClick={() => applyPeriodPreset('THIS_MONTH')}
              >
                Este mês
              </button>
              <button
                type="button"
                className={`period-preset-btn ${periodPreset === 'LAST_MONTH' ? 'active' : ''}`}
                onClick={() => applyPeriodPreset('LAST_MONTH')}
              >
                Mês passado
              </button>
            </div>

            <div className="transaction-filter-row">
              <label className="period-date-field">
                De
                <input
                  type="date"
                  value={startDateFilter}
                  onChange={(event) => {
                    setStartDateFilter(event.target.value)
                    setPeriodPreset('CUSTOM')
                  }}
                />
              </label>

              <label className="period-date-field">
                Até
                <input
                  type="date"
                  value={endDateFilter}
                  onChange={(event) => {
                    setEndDateFilter(event.target.value)
                    setPeriodPreset('CUSTOM')
                  }}
                />
              </label>
            </div>

            {(hasActiveFilters || filteredTransactions.length > 0) && (
              <div className="filtered-summary-bar">
                <div className="filtered-summary-metrics">
                  <span>
                    Receitas:{' '}
                    <strong className="income-text">
                      {currency(filteredSummary.income)}
                    </strong>
                  </span>
                  <span>
                    Despesas:{' '}
                    <strong className="expense-text">
                      {currency(filteredSummary.expense)}
                    </strong>
                  </span>
                  <span>
                    Saldo:{' '}
                    <strong>{currency(filteredSummary.balance)}</strong>
                  </span>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    className="tx-action-btn"
                    onClick={handleClearAllFilters}
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            )}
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
                    <strong>
                      {transaction.description}
                      {transaction.recurringExpenseId && (
                        <span className="recurring-badge">↻ Recorrente</span>
                      )}
                      {transaction.goal && (
                        <span className="goal-link-badge">
                          ◇ Meta: {transaction.goal.name}
                        </span>
                      )}
                    </strong>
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

                    {transaction.receiptName && (
                      <div className="receipt-chip-row">
                        <a
                          href={`/api/transactions/${transaction.id}/receipt`}
                          target="_blank"
                          rel="noreferrer"
                          className="receipt-link"
                          title={transaction.receiptName}
                        >
                          📎 {transaction.receiptName}
                        </a>
                        <button
                          type="button"
                          className="tx-action-btn delete"
                          onClick={() =>
                            void handleRemoveReceipt(transaction.id)
                          }
                          disabled={uploadingReceiptId === transaction.id}
                          title="Remover comprovante"
                        >
                          ✕
                        </button>
                      </div>
                    )}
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
                      {!transaction.receiptName && (
                        <label
                          className="tx-attach-label"
                          title="Anexar comprovante"
                        >
                          {uploadingReceiptId === transaction.id
                            ? 'Enviando...'
                            : '📎 Anexar'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,application/pdf"
                            disabled={uploadingReceiptId === transaction.id}
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              if (file) {
                                void handleQuickAttachReceipt(
                                  transaction.id,
                                  file,
                                )
                              }
                              event.target.value = ''
                            }}
                          />
                        </label>
                      )}

                      {transaction.account.isProtected ? (
                        <span
                          className="account-protected-badge"
                          title="Gerenciado automaticamente pela aba Investimentos"
                        >
                          Via Investimentos
                        </span>
                      ) : (
                        <>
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
                        </>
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

      <article className="panel recurring-panel">
        <div className="panel-header">
          <div>
            <h2>Despesas recorrentes</h2>
            <p>
              Cadastre gastos fixos (aluguel, assinaturas, internet) para gerar
              lançamentos automaticamente
            </p>
          </div>
          <span className="card-icon purple">↻</span>
        </div>

        {writableAccounts.length === 0 && !loading ? (
          <div className="transaction-notice" style={{ marginTop: 14 }}>
            Cadastre uma conta na tela Contas para registrar despesas
            recorrentes.
          </div>
        ) : (
          <div className="recurring-grid">
            <form
              className="transaction-form"
              onSubmit={handleCreateRecurringExpense}
            >
              <label>
                Descrição da despesa recorrente
                <input
                  type="text"
                  placeholder="Ex.: Aluguel, Netflix, Internet..."
                  value={recDescription}
                  onChange={(event) => setRecDescription(event.target.value)}
                  minLength={2}
                  maxLength={120}
                  required
                />
              </label>

              <div className="transaction-form-row">
                <label>
                  Valor (R$)
                  <input
                    type="number"
                    min="0.01"
                    max="999999999999.99"
                    step="0.01"
                    placeholder="0,00"
                    value={recAmount}
                    onChange={(event) => setRecAmount(event.target.value)}
                    required
                  />
                </label>

                <label>
                  Frequência
                  <select
                    value={recFrequency}
                    onChange={(event) =>
                      setRecFrequency(
                        event.target.value as RecurringExpense['frequency'],
                      )
                    }
                  >
                    <option value="MONTHLY">Mensal</option>
                    <option value="WEEKLY">Semanal</option>
                    <option value="YEARLY">Anual</option>
                  </select>
                </label>
              </div>

              <div className="transaction-form-row">
                <label>
                  Conta
                  <select
                    value={recAccountId}
                    onChange={(event) => setRecAccountId(event.target.value)}
                    required
                  >
                    {writableAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Primeiro vencimento
                  <input
                    type="date"
                    value={recNextDueDate}
                    onChange={(event) => setRecNextDueDate(event.target.value)}
                    required
                  />
                </label>
              </div>

              <label>
                Categoria
                <select
                  value={recCategoryId}
                  onChange={(event) => setRecCategoryId(event.target.value)}
                >
                  <option value="">Sem categoria</option>
                  {expenseCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              {recurringError && (
                <div className="auth-error">{recurringError}</div>
              )}
              {recurringSuccess && (
                <div className="account-success">{recurringSuccess}</div>
              )}

              <button
                type="submit"
                className="account-submit"
                disabled={savingRecurring || !recAccountId}
              >
                {savingRecurring
                  ? 'Salvando...'
                  : 'Cadastrar despesa recorrente'}
              </button>
            </form>

            <div>
              {loading ? (
                <div className="simple-empty">
                  Carregando despesas recorrentes...
                </div>
              ) : recurringExpenses.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">↻</div>
                  <strong>Nenhuma despesa recorrente</strong>
                  <span>
                    Adicione suas contas fixas ao lado para não esquecer nenhum
                    vencimento.
                  </span>
                </div>
              ) : (
                <div className="recurring-list">
                  {recurringExpenses.map((rec) => (
                    <div className="recurring-item" key={rec.id}>
                      <div className="recurring-item-info">
                        <strong>
                          {rec.description}
                          <span className="recurring-badge">
                            {frequencyLabels[rec.frequency]}
                          </span>
                        </strong>
                        <span>
                          {rec.account.name} ·{' '}
                          {rec.category?.name || 'Sem categoria'}
                        </span>
                        <small>
                          Próximo ciclo: {formatDate(rec.nextDueDate)}
                        </small>
                      </div>

                      <div className="recurring-item-right">
                        <strong className="expense-text">
                          −{currency(Number(rec.amount))}
                        </strong>

                        <div className="transaction-actions">
                          {confirmDeleteRecurringId === rec.id ? (
                            <>
                              <button
                                type="button"
                                className="tx-action-btn confirm-delete"
                                onClick={() =>
                                  void handleDeleteRecurringExpense(rec.id)
                                }
                                disabled={deletingRecurringId === rec.id}
                              >
                                {deletingRecurringId === rec.id
                                  ? 'Excluindo...'
                                  : 'Confirmar'}
                              </button>
                              <button
                                type="button"
                                className="tx-action-btn"
                                onClick={() =>
                                  setConfirmDeleteRecurringId(null)
                                }
                                disabled={deletingRecurringId === rec.id}
                              >
                                Não
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="tx-action-btn delete"
                              onClick={() =>
                                setConfirmDeleteRecurringId(rec.id)
                              }
                            >
                              Excluir
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </article>
    </section>
  )
}

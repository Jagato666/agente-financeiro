import { useEffect, useState, type FormEvent } from 'react'
import './Goals.css'

type Account = {
  id: string
  name: string
  type: string
  balance: string | number
  isActive: boolean
  isProtected?: boolean
}

type GoalStatementItem = {
  id: string
  description: string
  amount: string
  type: 'INCOME' | 'EXPENSE'
  direction: 'DEPOSIT' | 'WITHDRAWAL'
  status: 'PENDING' | 'PAID' | 'CANCELLED'
  paidAt: string | null
  dueDate: string | null
  createdAt: string
  account: {
    id: string
    name: string
  }
}

type GoalItem = {
  id: string
  name: string
  description: string | null
  targetAmount: string
  currentAmount: string
  remainingAmount: string
  percentage: number
  monthlyContribution: string
  deadline: string | null
  isOverdue: boolean
  isCompleted: boolean
  statement: GoalStatementItem[]
}

type ApiResponse<T> = {
  success: boolean
  message?: string
} & T

function formatCurrency(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

function formatDateUtc(value: string | null) {
  if (!value) return 'Sem prazo'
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
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export default function GoalsPage({
  onGoalChanged,
  onNavigateToTransactions,
}: {
  onGoalChanged: () => void
  onNavigateToTransactions: () => void
}) {
  const [goals, setGoals] = useState<GoalItem[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [reloadKey, setReloadKey] = useState(0)

  const [loading, setLoading] = useState(true)
  const [savingGoal, setSavingGoal] = useState(false)
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [targetAmount, setTargetAmount] = useState('')
  const [deadline, setDeadline] = useState('')
  const [description, setDescription] = useState('')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Painel de aporte/resgate aberto por meta
  const [activeMovement, setActiveMovement] = useState<{
    goalId: string
    mode: 'contribute' | 'withdraw'
  } | null>(null)
  const [movementAccountId, setMovementAccountId] = useState('')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementDate, setMovementDate] = useState(getTodayInputDate)
  const [movementDescription, setMovementDescription] = useState('')
  const [submittingMovement, setSubmittingMovement] = useState(false)
  const [movementError, setMovementError] = useState('')

  // Extratos abertos (por ID da meta)
  const [expandedStatementIds, setExpandedStatementIds] = useState<string[]>([])

  // Confirmação de exclusão
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function fetchData() {
      try {
        setLoading(true)

        const [goalsRes, accountsRes] = await Promise.all([
          fetch('/api/goals', { credentials: 'include' }),
          fetch('/api/accounts', { credentials: 'include' }),
        ])

        const goalsData = (await goalsRes.json()) as ApiResponse<{
          goals: GoalItem[]
        }>
        const accountsData = (await accountsRes.json()) as ApiResponse<{
          accounts: Account[]
        }>

        if (!goalsRes.ok || !goalsData.success) {
          throw new Error(goalsData.message || 'Erro ao carregar metas.')
        }

        if (!accountsRes.ok || !accountsData.success) {
          throw new Error(accountsData.message || 'Erro ao carregar contas.')
        }

        if (!active) return

        const activeAccounts = accountsData.accounts.filter(
          (acc) => acc.isActive && !acc.isProtected,
        )

        setGoals(goalsData.goals)
        setAccounts(activeAccounts)
        setMovementAccountId((current) =>
          activeAccounts.some((acc) => acc.id === current)
            ? current
            : activeAccounts[0]?.id || '',
        )
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar dados das metas.',
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void fetchData()

    return () => {
      active = false
    }
  }, [reloadKey])

  function resetGoalForm() {
    setEditingGoalId(null)
    setName('')
    setTargetAmount('')
    setDeadline('')
    setDescription('')
  }

  function handleStartEditGoal(goal: GoalItem) {
    setEditingGoalId(goal.id)
    setName(goal.name)
    setTargetAmount(Number(goal.targetAmount).toFixed(2))
    setDeadline(toInputDate(goal.deadline))
    setDescription(goal.description || '')
    setError('')
    setSuccess('')
  }

  async function handleSubmitGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSavingGoal(true)
    setError('')
    setSuccess('')

    try {
      const endpoint = editingGoalId
        ? `/api/goals/${editingGoalId}`
        : '/api/goals'
      const method = editingGoalId ? 'PATCH' : 'POST'

      const response = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          name,
          targetAmount: Number(targetAmount),
          deadline: deadline || null,
          description: description.trim() || null,
        }),
      })

      const data = (await response.json()) as ApiResponse<{ goal?: GoalItem }>

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível salvar a meta.')
      }

      resetGoalForm()
      setSuccess(
        data.message ||
          (editingGoalId
            ? 'Meta atualizada com sucesso!'
            : 'Meta criada com sucesso!'),
      )
      setReloadKey((c) => c + 1)
      onGoalChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar meta.')
    } finally {
      setSavingGoal(false)
    }
  }

  function openMovementPanel(goal: GoalItem, mode: 'contribute' | 'withdraw') {
    if (
      activeMovement?.goalId === goal.id &&
      activeMovement.mode === mode
    ) {
      setActiveMovement(null)
      return
    }

    setActiveMovement({ goalId: goal.id, mode })
    setMovementAmount('')
    setMovementDate(getTodayInputDate())
    setMovementDescription('')
    setMovementError('')
    setConfirmDeleteId(null)
    setMovementAccountId((current) =>
      accounts.some((acc) => acc.id === current)
        ? current
        : accounts[0]?.id || '',
    )
  }

  async function handleSubmitMovement(
    event: FormEvent<HTMLFormElement>,
    goal: GoalItem,
    mode: 'contribute' | 'withdraw',
  ) {
    event.preventDefault()

    setSubmittingMovement(true)
    setMovementError('')
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/goals/${goal.id}/${mode}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          accountId: movementAccountId,
          amount: Number(movementAmount),
          date: movementDate || getTodayInputDate(),
          description: movementDescription.trim() || null,
        }),
      })

      const data = (await response.json()) as ApiResponse<{ goal?: GoalItem }>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            (mode === 'contribute'
              ? 'Não foi possível adicionar valor à meta.'
              : 'Não foi possível retornar valor para a conta.'),
        )
      }

      setActiveMovement(null)
      setMovementAmount('')
      setMovementDescription('')
      setSuccess(
        data.message ||
          (mode === 'contribute'
            ? 'Valor adicionado à meta com sucesso!'
            : 'Valor retornado para a conta com sucesso!'),
      )
      setExpandedStatementIds((prev) =>
        prev.includes(goal.id) ? prev : [...prev, goal.id],
      )
      setReloadKey((c) => c + 1)
      onGoalChanged()
    } catch (err) {
      setMovementError(
        err instanceof Error
          ? err.message
          : 'Erro ao registrar movimentação da meta.',
      )
    } finally {
      setSubmittingMovement(false)
    }
  }

  async function handleDeleteGoal(goalId: string) {
    setDeletingId(goalId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/goals/${goalId}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as ApiResponse<object>

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível excluir a meta.')
      }

      if (editingGoalId === goalId) {
        resetGoalForm()
      }
      if (activeMovement?.goalId === goalId) {
        setActiveMovement(null)
      }

      setConfirmDeleteId(null)
      setSuccess(data.message || 'Meta excluída com sucesso!')
      setReloadKey((c) => c + 1)
      onGoalChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir meta.')
    } finally {
      setDeletingId(null)
    }
  }

  function toggleStatement(goalId: string) {
    setExpandedStatementIds((prev) =>
      prev.includes(goalId)
        ? prev.filter((id) => id !== goalId)
        : [...prev, goalId],
    )
  }

  const totalSaved = goals.reduce((sum, g) => sum + Number(g.currentAmount), 0)
  const totalRemaining = goals.reduce(
    (sum, g) => sum + Number(g.remainingAmount),
    0,
  )
  const completedCount = goals.filter((g) => g.isCompleted).length

  return (
    <section className="dashboard goals-page">
      <div className="welcome-section">
        <div>
          <p className="greeting">METAS FINANCEIRAS</p>
          <h1>Minhas metas</h1>
          <p className="welcome-description">
            Defina objetivos, aporte valores das suas contas, resgate quando
            precisar e acompanhe o extrato de cada meta.
          </p>
        </div>
      </div>

      <section className="goals-summary-grid">
        <article className="summary-card">
          <div className="card-heading">
            <span>Total guardado em metas</span>
            <span className="card-icon green">◇</span>
          </div>
          <strong className="summary-value positive">
            {loading ? 'Carregando...' : formatCurrency(totalSaved)}
          </strong>
          <span className="card-description">
            Soma acumulada em todas as metas
          </span>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span>Quanto falta atingir</span>
            <span className="card-icon purple">◎</span>
          </div>
          <strong className="summary-value">
            {loading ? 'Carregando...' : formatCurrency(totalRemaining)}
          </strong>
          <span className="card-description">
            Valor restante para concluir todas as metas
          </span>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span>Progresso geral</span>
            <span className="card-icon blue">✓</span>
          </div>
          <strong className="summary-value">
            {loading ? 'Carregando...' : `${completedCount} / ${goals.length}`}
          </strong>
          <span className="card-description">
            {completedCount === 1 ? 'Meta concluída' : 'Metas concluídas'}
          </span>
        </article>
      </section>

      <div className="goals-layout">
        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>{editingGoalId ? 'Editar meta' : 'Nova meta'}</h2>
              <p>
                {editingGoalId
                  ? 'Atualize os dados da sua meta'
                  : 'Informe o nome e o valor que deseja alcançar'}
              </p>
            </div>
            <span className="card-icon purple">
              {editingGoalId ? '✎' : '+'}
            </span>
          </div>

          <form className="goal-form" onSubmit={handleSubmitGoal}>
            <label>
              Nome da meta
              <input
                type="text"
                placeholder="Ex.: Reserva de emergência, Viagem, Carro..."
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={100}
                required
              />
            </label>

            <div className="goal-form-row">
              <label>
                Valor da meta (R$)
                <input
                  type="number"
                  min="0.01"
                  max="999999999999.99"
                  step="0.01"
                  placeholder="0,00"
                  value={targetAmount}
                  onChange={(event) => setTargetAmount(event.target.value)}
                  required
                />
              </label>

              <label>
                Prazo (opcional)
                <input
                  type="date"
                  value={deadline}
                  onChange={(event) => setDeadline(event.target.value)}
                />
              </label>
            </div>

            <label>
              Descrição (opcional)
              <textarea
                placeholder="Anote detalhes sobre este objetivo..."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
              />
            </label>

            {error && <div className="auth-error">{error}</div>}
            {success && <div className="account-success">{success}</div>}

            <div className="transaction-form-actions">
              <button
                type="submit"
                className="account-submit"
                disabled={savingGoal}
              >
                {savingGoal
                  ? 'Salvando...'
                  : editingGoalId
                    ? 'Salvar alterações'
                    : 'Criar meta'}
              </button>

              {editingGoalId && (
                <button
                  type="button"
                  className="transaction-cancel-edit"
                  onClick={() => {
                    resetGoalForm()
                    setError('')
                  }}
                  disabled={savingGoal}
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </article>

        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Metas cadastradas</h2>
              <p>
                {goals.length}{' '}
                {goals.length === 1 ? 'meta registrada' : 'metas registradas'}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="simple-empty">Carregando metas...</div>
          ) : goals.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">◇</div>
              <strong>Nenhuma meta cadastrada ainda</strong>
              <span>
                Crie sua primeira meta ao lado para começar a guardar dinheiro
                direto das suas contas.
              </span>
            </div>
          ) : (
            <div className="goals-list">
              {goals.map((goal) => {
                const isStatementOpen = expandedStatementIds.includes(goal.id)
                const isContributing =
                  activeMovement?.goalId === goal.id &&
                  activeMovement.mode === 'contribute'
                const isWithdrawing =
                  activeMovement?.goalId === goal.id &&
                  activeMovement.mode === 'withdraw'
                const savedVal = Number(goal.currentAmount)
                const remainingVal = Number(goal.remainingAmount)
                const targetVal = Number(goal.targetAmount)

                return (
                  <div
                    key={goal.id}
                    className={`goal-card ${goal.isCompleted ? 'completed' : ''} ${
                      editingGoalId === goal.id ? 'editing' : ''
                    }`}
                  >
                    <div className="goal-card-header">
                      <div className="goal-card-title">
                        <strong>{goal.name}</strong>
                        {goal.description && <p>{goal.description}</p>}
                      </div>

                      <span
                        className={`goal-status-badge ${
                          goal.isCompleted
                            ? 'completed'
                            : goal.isOverdue
                              ? 'overdue'
                              : 'active'
                        }`}
                      >
                        {goal.isCompleted
                          ? 'Concluída'
                          : goal.isOverdue
                            ? 'Prazo vencido'
                            : 'Em andamento'}
                      </span>
                    </div>

                    <div className="goal-progress-block">
                      <div className="goal-progress-top">
                        <span>Progresso da meta</span>
                        <strong>
                          {goal.percentage.toFixed(1).replace('.', ',')}%
                        </strong>
                      </div>
                      <div className="goal-progress-track">
                        <div
                          className={`goal-progress-fill ${
                            goal.isCompleted ? 'completed' : ''
                          }`}
                          style={{ width: `${goal.percentage}%` }}
                        />
                      </div>
                    </div>

                    <div className="goal-metrics-row">
                      <div className="goal-metric-box">
                        <span>Guardado</span>
                        <strong className="saved">
                          {formatCurrency(savedVal)}
                        </strong>
                      </div>
                      <div className="goal-metric-box">
                        <span>Faltam</span>
                        <strong className={remainingVal > 0 ? 'remaining' : 'saved'}>
                          {remainingVal > 0
                            ? formatCurrency(remainingVal)
                            : 'R$ 0,00'}
                        </strong>
                      </div>
                      <div className="goal-metric-box">
                        <span>Objetivo</span>
                        <strong>{formatCurrency(targetVal)}</strong>
                      </div>
                    </div>

                    <div className="goal-meta-line">
                      <span>
                        Prazo: <strong>{formatDateUtc(goal.deadline)}</strong>
                      </span>
                      {goal.deadline &&
                        !goal.isCompleted &&
                        !goal.isOverdue &&
                        Number(goal.monthlyContribution) > 0 && (
                          <span>
                            Sugestão mensal:{' '}
                            <strong>
                              {formatCurrency(Number(goal.monthlyContribution))}
                            </strong>
                          </span>
                        )}
                    </div>

                    <div className="goal-card-actions">
                      <button
                        type="button"
                        className="goal-btn contribute"
                        onClick={() => openMovementPanel(goal, 'contribute')}
                        disabled={accounts.length === 0}
                        title={
                          accounts.length === 0
                            ? 'Cadastre uma conta ativa para aportar valores'
                            : 'Adicionar valor de uma conta para esta meta'
                        }
                      >
                        + Aportar
                      </button>

                      <button
                        type="button"
                        className="goal-btn withdraw"
                        onClick={() => openMovementPanel(goal, 'withdraw')}
                        disabled={savedVal <= 0 || accounts.length === 0}
                        title={
                          savedVal <= 0
                            ? 'Nenhum saldo guardado nesta meta para resgatar'
                            : 'Retornar valor guardado para uma conta'
                        }
                      >
                        ↩ Resgatar
                      </button>

                      <button
                        type="button"
                        className={`goal-btn statement ${
                          isStatementOpen ? 'active' : ''
                        }`}
                        onClick={() => toggleStatement(goal.id)}
                      >
                        {isStatementOpen
                          ? `Ocultar extrato (${goal.statement.length})`
                          : `Ver extrato (${goal.statement.length})`}
                      </button>

                      <button
                        type="button"
                        className="goal-btn"
                        onClick={() => handleStartEditGoal(goal)}
                      >
                        Editar
                      </button>

                      {confirmDeleteId === goal.id ? (
                        <>
                          <button
                            type="button"
                            className="goal-btn confirm-delete"
                            onClick={() => void handleDeleteGoal(goal.id)}
                            disabled={deletingId === goal.id}
                          >
                            {deletingId === goal.id
                              ? 'Excluindo...'
                              : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            className="goal-btn"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === goal.id}
                          >
                            Não
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="goal-btn delete"
                          onClick={() => setConfirmDeleteId(goal.id)}
                        >
                          Excluir
                        </button>
                      )}
                    </div>

                    {(isContributing || isWithdrawing) && (
                      <div className="goal-movement-box">
                        <div className="goal-movement-header">
                          <strong>
                            {isContributing
                              ? `Adicionar valor na meta "${goal.name}"`
                              : `Retornar valor de "${goal.name}" para uma conta`}
                          </strong>

                          {isContributing && remainingVal > 0 && (
                            <button
                              type="button"
                              className="goal-quick-fill"
                              onClick={() =>
                                setMovementAmount(remainingVal.toFixed(2))
                              }
                            >
                              Completar meta ({formatCurrency(remainingVal)})
                            </button>
                          )}

                          {isWithdrawing && savedVal > 0 && (
                            <button
                              type="button"
                              className="goal-quick-fill"
                              onClick={() =>
                                setMovementAmount(savedVal.toFixed(2))
                              }
                            >
                              Resgatar tudo ({formatCurrency(savedVal)})
                            </button>
                          )}
                        </div>

                        <form
                          className="goal-movement-form"
                          onSubmit={(event) =>
                            void handleSubmitMovement(
                              event,
                              goal,
                              isContributing ? 'contribute' : 'withdraw',
                            )
                          }
                        >
                          <div className="goal-form-row">
                            <label>
                              {isContributing
                                ? 'Retirar de qual conta?'
                                : 'Retornar para qual conta?'}
                              <select
                                value={movementAccountId}
                                onChange={(event) =>
                                  setMovementAccountId(event.target.value)
                                }
                                required
                              >
                                {accounts.map((acc) => (
                                  <option key={acc.id} value={acc.id}>
                                    {acc.name} ({formatCurrency(Number(acc.balance))})
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label>
                              Valor (R$)
                              <input
                                type="number"
                                min="0.01"
                                max={isWithdrawing ? savedVal : 999999999999.99}
                                step="0.01"
                                placeholder="0,00"
                                value={movementAmount}
                                onChange={(event) =>
                                  setMovementAmount(event.target.value)
                                }
                                required
                              />
                            </label>
                          </div>

                          <div className="goal-form-row">
                            <label>
                              Data
                              <input
                                type="date"
                                value={movementDate}
                                onChange={(event) =>
                                  setMovementDate(event.target.value)
                                }
                                required
                              />
                            </label>

                            <label>
                              Descrição (opcional)
                              <input
                                type="text"
                                placeholder={
                                  isContributing
                                    ? `Aporte na meta: ${goal.name}`
                                    : `Resgate da meta: ${goal.name}`
                                }
                                value={movementDescription}
                                onChange={(event) =>
                                  setMovementDescription(event.target.value)
                                }
                                maxLength={120}
                              />
                            </label>
                          </div>

                          {movementError && (
                            <div className="auth-error">{movementError}</div>
                          )}

                          <div className="transaction-form-actions">
                            <button
                              type="submit"
                              className="account-submit"
                              disabled={submittingMovement || !movementAccountId}
                            >
                              {submittingMovement
                                ? 'Registrando...'
                                : isContributing
                                  ? 'Confirmar aporte'
                                  : 'Confirmar retorno'}
                            </button>
                            <button
                              type="button"
                              className="transaction-cancel-edit"
                              onClick={() => setActiveMovement(null)}
                              disabled={submittingMovement}
                            >
                              Cancelar
                            </button>
                          </div>
                        </form>
                      </div>
                    )}

                    {isStatementOpen && (
                      <div className="goal-statement-box">
                        <div className="goal-statement-header">
                          <strong>
                            Extrato da meta ({goal.statement.length}{' '}
                            {goal.statement.length === 1
                              ? 'movimentação'
                              : 'movimentações'}
                            )
                          </strong>

                          {goal.statement.length > 0 && (
                            <button
                              type="button"
                              className="goal-statement-link"
                              onClick={onNavigateToTransactions}
                            >
                              Editar em Movimentações →
                            </button>
                          )}
                        </div>

                        {goal.statement.length === 0 ? (
                          <div className="simple-empty">
                            Nenhuma movimentação registrada nesta meta ainda.
                          </div>
                        ) : (
                          <div className="goal-statement-list">
                            {goal.statement.map((item) => {
                              const isDeposit = item.direction === 'DEPOSIT'
                              return (
                                <div
                                  className="goal-statement-item"
                                  key={item.id}
                                >
                                  <div className="goal-statement-left">
                                    <div
                                      className={`goal-statement-icon ${
                                        isDeposit ? 'deposit' : 'withdrawal'
                                      }`}
                                    >
                                      {isDeposit ? '↗' : '↩'}
                                    </div>
                                    <div className="goal-statement-info">
                                      <strong>{item.description}</strong>
                                      <span>
                                        {isDeposit
                                          ? `Saiu de: ${item.account.name}`
                                          : `Retornou para: ${item.account.name}`}{' '}
                                        ·{' '}
                                        {formatDateUtc(
                                          item.paidAt ?? item.createdAt,
                                        )}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="goal-statement-right">
                                    <strong
                                      className={
                                        isDeposit
                                          ? 'income-text'
                                          : 'expense-text'
                                      }
                                    >
                                      {isDeposit ? '+' : '−'}
                                      {formatCurrency(Number(item.amount))}
                                    </strong>
                                    <span>
                                      {item.status === 'PAID'
                                        ? isDeposit
                                          ? 'Aporte'
                                          : 'Resgate'
                                        : item.status === 'PENDING'
                                          ? 'Pendente'
                                          : 'Cancelada'}
                                    </span>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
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

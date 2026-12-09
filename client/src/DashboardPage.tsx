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

type PreviousMonthComparison = {
  currentMonthLabel: string
  previousMonthLabel: string
  previousIncome: string
  previousExpense: string
  previousResult: string
  incomeDiff: string
  expenseDiff: string
  resultDiff: string
  incomeChangePercent: number | null
  expenseChangePercent: number | null
  resultChangePercent: number | null
}

type IncomeVsExpensePoint = {
  month: number
  year: number
  label: string
  fullLabel: string
  income: string
  expense: string
  result: string
}

type CategoryExpenseItem = {
  categoryId: string | null
  name: string
  color: string
  amount: string
  percentage: number
}

type UpcomingBillItem = {
  id: string
  description: string
  amount: string
  dueDate: string | null
  createdAt: string
  daysUntilDue: number | null
  dueStatus: 'OVERDUE' | 'DUE_TODAY' | 'DUE_SOON' | 'UPCOMING' | 'NO_DUE_DATE'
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

type RecentTransactionItem = {
  id: string
  description: string
  amount: string
  type: 'INCOME' | 'EXPENSE'
  status: 'PENDING' | 'PAID' | 'CANCELLED'
  dueDate: string | null
  paidAt: string | null
  createdAt: string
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

type PatrimonyPoint = {
  month: number
  year: number
  label: string
  fullLabel: string
  accountsBalance: string
  investedBalance: string
  totalPatrimony: string
}

type PatrimonyEvolution = {
  currentPatrimony: string
  accountsBalance: string
  investedBalance: string
  periodChangeAmount: string
  periodChangePercent: number | null
  series: PatrimonyPoint[]
}

type DashboardInvestmentChartPoint = {
  month: number
  year: number
  label: string
  fullLabel: string
  invested: string
  yieldAmount: string
  totalValue: string
}

type DashboardInvestmentsOverview = {
  totalInvested: string
  totalYield: string
  totalCurrentValue: string
  yieldPercentage: number
  assetsCount: number
  chartSeries: DashboardInvestmentChartPoint[]
}

type DashboardPayload = {
  periodMonths?: 6 | 12 | 36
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
  previousMonthComparison: PreviousMonthComparison
  incomeVsExpenseChart: IncomeVsExpensePoint[]
  expensesByCategory: CategoryExpenseItem[]
  upcomingBills: UpcomingBillItem[]
  upcomingBillsCount: number
  upcomingBillsTotalAmount: string
  recentTransactions: RecentTransactionItem[]
  patrimonyEvolution: PatrimonyEvolution
  investmentsOverview?: DashboardInvestmentsOverview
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

function formatSignedCurrency(value: number) {
  if (value > 0) return `+${formatCurrency(value)}`
  return formatCurrency(value)
}

function formatCompactCurrency(value: number) {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''

  if (abs >= 1_000_000_000) {
    return `${sign}R$ ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} bi`
  }
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(1).replace('.', ',')} mi`
  }
  if (abs >= 1_000) {
    const val = abs / 1_000
    const formatted =
      val >= 100 ? Math.round(val).toString() : val.toFixed(1).replace('.', ',')
    return `${sign}R$ ${formatted.replace(',0', '')} mil`
  }
  return `${sign}R$ ${Math.round(abs)}`
}

function computeNiceScale(minVal: number, maxVal: number, steps = 4) {
  const safeMin = Math.min(0, minVal)
  const safeMax = Math.max(0, maxVal)

  if (safeMin === 0 && safeMax === 0) {
    return {
      min: 0,
      max: 100,
      ticks: [100, 75, 50, 25, 0],
    }
  }

  const rawRange = safeMax - safeMin
  const roughStep = rawRange / steps
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)))
  const residual = roughStep / magnitude

  const niceResidual =
    residual <= 1
      ? 1
      : residual <= 2
        ? 2
        : residual <= 2.5
          ? 2.5
          : residual <= 5
            ? 5
            : 10

  const step = niceResidual * magnitude
  const niceMin = safeMin < 0 ? Math.floor(safeMin / step) * step : 0
  const niceMax = Math.max(step * steps, Math.ceil(safeMax / step) * step)

  const ticks: number[] = []
  const actualStep = (niceMax - niceMin) / steps
  for (let i = steps; i >= 0; i--) {
    ticks.push(niceMin + actualStep * i)
  }

  return { min: niceMin, max: niceMax, ticks }
}

function formatDateUtc(value: string | null) {
  if (!value) return 'Sem vencimento'
  return new Date(value).toLocaleDateString('pt-BR', {
    timeZone: 'UTC',
  })
}

function formatLocalDate(value: string) {
  return new Date(value).toLocaleDateString('pt-BR')
}

function getDueBadgeInfo(bill: UpcomingBillItem): {
  label: string
  tone: 'overdue' | 'today' | 'soon' | 'upcoming'
  icon: string
} {
  if (bill.dueStatus === 'OVERDUE') {
    const days = Math.abs(bill.daysUntilDue ?? 1)
    return {
      label: days === 1 ? 'Venceu ontem' : `Vencida há ${days} dias`,
      tone: 'overdue',
      icon: '!',
    }
  }
  if (bill.dueStatus === 'DUE_TODAY') {
    return { label: 'Vence hoje', tone: 'today', icon: '◷' }
  }
  if (bill.dueStatus === 'DUE_SOON') {
    return {
      label:
        bill.daysUntilDue === 1
          ? 'Vence amanhã'
          : `Vence em ${bill.daysUntilDue} dias`,
      tone: 'soon',
      icon: '◷',
    }
  }
  if (bill.dueDate) {
    return {
      label: formatDateUtc(bill.dueDate),
      tone: 'upcoming',
      icon: '◷',
    }
  }
  return { label: 'Sem vencimento', tone: 'upcoming', icon: '◷' }
}

function formatVariationBadge(
  percent: number | null,
  diff: number,
  invertFavorable = false,
): { text: string; tone: 'favorable' | 'unfavorable' | 'neutral' } {
  if (diff === 0) {
    return { text: 'Estável (0%)', tone: 'neutral' }
  }

  const isPositive = diff > 0
  const tone = invertFavorable
    ? isPositive
      ? 'unfavorable'
      : 'favorable'
    : isPositive
      ? 'favorable'
      : 'unfavorable'

  if (percent === null) {
    return {
      text: isPositive ? 'Novo no mês' : 'Reduziu',
      tone,
    }
  }

  const sign = percent > 0 ? '+' : ''
  return {
    text: `${sign}${percent.toFixed(1).replace('.', ',')}%`,
    tone,
  }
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
  const [periodMonths, setPeriodMonths] = useState<6 | 12 | 36>(6)
  const [selectedBarIndex, setSelectedBarIndex] = useState<number | null>(null)
  const [selectedPatrimonyIndex, setSelectedPatrimonyIndex] = useState<
    number | null
  >(null)
  const [selectedInvestmentIndex, setSelectedInvestmentIndex] = useState<
    number | null
  >(null)

  function handleChangePeriod(nextMonths: 6 | 12 | 36) {
    setPeriodMonths(nextMonths)
    setSelectedBarIndex(null)
    setSelectedPatrimonyIndex(null)
    setSelectedInvestmentIndex(null)
  }

  const periodLabel =
    periodMonths === 6
      ? 'últimos 6 meses'
      : periodMonths === 12
        ? 'últimos 12 meses'
        : 'últimos 3 anos'

  const periodShortTag =
    periodMonths === 6 ? '6m' : periodMonths === 12 ? '12m' : '3a'

  useEffect(() => {
    let active = true

    async function fetchDashboard() {
      try {
        setLoading(true)
        setError('')

        const response = await fetch(`/api/dashboard?months=${periodMonths}`, {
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
  }, [refreshKey, periodMonths])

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

  const comparison = data?.previousMonthComparison
  const incomeBadge = comparison
    ? formatVariationBadge(
        comparison.incomeChangePercent,
        Number(comparison.incomeDiff),
      )
    : null
  const expenseBadge = comparison
    ? formatVariationBadge(
        comparison.expenseChangePercent,
        Number(comparison.expenseDiff),
        true,
      )
    : null
  const resultBadge = comparison
    ? formatVariationBadge(
        comparison.resultChangePercent,
        Number(comparison.resultDiff),
      )
    : null

  const chartSeries = data?.incomeVsExpenseChart ?? []
  const maxChartValue = chartSeries.reduce((max, item) => {
    return Math.max(max, Number(item.income), Number(item.expense))
  }, 0)
  const hasChartData = maxChartValue > 0
  const barScale = computeNiceScale(0, maxChartValue, 4)
  const activeBarPoint =
    chartSeries[selectedBarIndex ?? chartSeries.length - 1] ?? null

  const expensesByCategory = data?.expensesByCategory ?? []
  const upcomingBills = data?.upcomingBills ?? []
  const upcomingBillsCount = data?.upcomingBillsCount ?? 0
  const upcomingBillsTotal = Number(data?.upcomingBillsTotalAmount ?? 0)
  const recentTransactions = data?.recentTransactions ?? []

  const patrimony = data?.patrimonyEvolution
  const patrimonySeries = patrimony?.series ?? []
  const patrimonyValues = patrimonySeries.map((p) => Number(p.totalPatrimony))
  const rawMinPatrimony =
    patrimonyValues.length > 0 ? Math.min(0, ...patrimonyValues) : 0
  const rawMaxPatrimony =
    patrimonyValues.length > 0 ? Math.max(0, ...patrimonyValues) : 0
  const patrimonyScale = computeNiceScale(rawMinPatrimony, rawMaxPatrimony, 4)
  const minPatrimony = patrimonyScale.min
  const maxPatrimony = patrimonyScale.max
  const patrimonyRange = maxPatrimony - minPatrimony
  const hasAnyPatrimonyActivity =
    patrimonySeries.some(
      (p) =>
        Number(p.totalPatrimony) !== 0 ||
        Number(p.accountsBalance) !== 0 ||
        Number(p.investedBalance) !== 0,
    ) || activeAccountsCount > 0

  const svgWidth = 600
  const svgHeight = 240
  const padTop = 16
  const padBottom = 16

  const patrimonyCoords = patrimonySeries.map((point, index) => {
    const xPercent =
      patrimonySeries.length > 0
        ? ((index + 0.5) / patrimonySeries.length) * 100
        : 50
    const x = (xPercent / 100) * svgWidth
    const val = Number(point.totalPatrimony)
    const y =
      patrimonyRange === 0
        ? svgHeight / 2
        : padTop +
          (1 - (val - minPatrimony) / patrimonyRange) *
            (svgHeight - padTop - padBottom)
    const yPercent = (y / svgHeight) * 100

    return { ...point, x, y, xPercent, yPercent, val }
  })

  const patrimonyLinePath =
    patrimonyCoords.length > 1
      ? patrimonyCoords
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
          .join(' ')
      : ''

  const patrimonyAreaPath =
    patrimonyCoords.length > 1
      ? `${patrimonyLinePath} L ${patrimonyCoords[patrimonyCoords.length - 1].x} ${svgHeight - 4} L ${patrimonyCoords[0].x} ${svgHeight - 4} Z`
      : ''

  const activePatrimonyIdx =
    selectedPatrimonyIndex ?? Math.max(0, patrimonyCoords.length - 1)
  const activePatrimonyPoint = patrimonyCoords[activePatrimonyIdx] ?? null
  const patrimonyBadge = patrimony
    ? formatVariationBadge(
        patrimony.periodChangePercent,
        Number(patrimony.periodChangeAmount),
      )
    : null

  const investments = data?.investmentsOverview
  const invTotalInvested = Number(investments?.totalInvested ?? 0)
  const invTotalYield = Number(investments?.totalYield ?? 0)
  const invTotalCurrentValue = Number(investments?.totalCurrentValue ?? 0)
  const invYieldPercent = investments?.yieldPercentage ?? 0
  const invSeries = investments?.chartSeries ?? []
  const invCompositionTotal = Math.max(
    invTotalInvested + Math.max(invTotalYield, 0),
    0,
  )
  const invInvestedBarPct =
    invCompositionTotal > 0 ? (invTotalInvested / invCompositionTotal) * 100 : 0
  const invYieldBarPct =
    invCompositionTotal > 0
      ? (Math.max(invTotalYield, 0) / invCompositionTotal) * 100
      : 0

  const hasInvestmentChartActivity =
    invTotalInvested > 0 ||
    invTotalYield !== 0 ||
    invSeries.some(
      (p) => Number(p.totalValue) !== 0 || Number(p.invested) !== 0,
    )

  const allInvNumbers = invSeries.flatMap((p) => [
    Number(p.invested),
    Number(p.totalValue),
  ])
  const rawInvMinVal =
    allInvNumbers.length > 0 ? Math.min(0, ...allInvNumbers) : 0
  const rawInvMaxVal =
    allInvNumbers.length > 0 ? Math.max(0, ...allInvNumbers) : 0
  const invScale = computeNiceScale(rawInvMinVal, rawInvMaxVal, 4)
  const invMinVal = invScale.min
  const invMaxVal = invScale.max
  const invRange = invMaxVal - invMinVal

  const investmentCoords = invSeries.map((pt, index) => {
    const xPercent =
      invSeries.length > 0 ? ((index + 0.5) / invSeries.length) * 100 : 50
    const x = (xPercent / 100) * svgWidth
    const totalNum = Number(pt.totalValue)
    const investedNum = Number(pt.invested)
    const yieldNum = Number(pt.yieldAmount)

    const calcY = (val: number) =>
      invRange === 0
        ? svgHeight / 2
        : padTop +
          (1 - (val - invMinVal) / invRange) * (svgHeight - padTop - padBottom)

    const yTotal = calcY(totalNum)
    const yInvested = calcY(investedNum)

    return {
      ...pt,
      x,
      xPercent,
      yTotal,
      yTotalPercent: (yTotal / svgHeight) * 100,
      yInvested,
      totalNum,
      investedNum,
      yieldNum,
    }
  })

  const invTotalLinePath =
    investmentCoords.length > 1
      ? investmentCoords
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.yTotal}`)
          .join(' ')
      : ''

  const invInvestedLinePath =
    investmentCoords.length > 1
      ? investmentCoords
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.yInvested}`)
          .join(' ')
      : ''

  const invTotalAreaPath =
    investmentCoords.length > 1
      ? `${invTotalLinePath} L ${investmentCoords[investmentCoords.length - 1].x} ${svgHeight - 4} L ${investmentCoords[0].x} ${svgHeight - 4} Z`
      : ''

  const activeInvestmentIdx =
    selectedInvestmentIndex ?? Math.max(0, investmentCoords.length - 1)
  const activeInvestmentPoint = investmentCoords[activeInvestmentIdx] ?? null
  const donutRadius = 54
  const donutCircumference = 2 * Math.PI * donutRadius
  const donutSegments = expensesByCategory.reduce<{
    offset: number
    items: Array<CategoryExpenseItem & { dashLength: number; dashOffset: number }>
  }>(
    (acc, item) => {
      const fraction =
        monthlyExpenseNumber > 0
          ? Number(item.amount) / monthlyExpenseNumber
          : 0
      const dashLength = fraction * donutCircumference
      const dashOffset = -acc.offset

      return {
        offset: acc.offset + dashLength,
        items: [...acc.items, { ...item, dashLength, dashOffset }],
      }
    },
    { offset: 0, items: [] },
  ).items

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

      <article className="panel comparison-panel">
        <div className="panel-header">
          <div>
            <h2>Comparativo com o mês anterior</h2>
            <p>
              {comparison
                ? `${comparison.currentMonthLabel} comparado a ${comparison.previousMonthLabel}`
                : 'Evolução mensal de receitas, despesas e resultado'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="simple-empty">Carregando comparativo mensal...</div>
        ) : !comparison ? (
          <div className="simple-empty">
            Não foi possível exibir o comparativo mensal.
          </div>
        ) : (
          <div className="comparison-grid">
            <div className="comparison-item">
              <div className="comparison-item-top">
                <span className="comparison-label">Receitas</span>
                {incomeBadge && (
                  <span className={`comparison-badge ${incomeBadge.tone}`}>
                    {incomeBadge.text}
                  </span>
                )}
              </div>

              <div className="comparison-values">
                <strong>{formatCurrency(monthlyIncomeNumber)}</strong>
                <span>
                  {comparison.previousMonthLabel}:{' '}
                  {formatCurrency(Number(comparison.previousIncome))}
                </span>
              </div>

              <span className="comparison-diff">
                Diferença: {formatSignedCurrency(Number(comparison.incomeDiff))}
              </span>
            </div>

            <div className="comparison-item">
              <div className="comparison-item-top">
                <span className="comparison-label">Despesas</span>
                {expenseBadge && (
                  <span className={`comparison-badge ${expenseBadge.tone}`}>
                    {expenseBadge.text}
                  </span>
                )}
              </div>

              <div className="comparison-values">
                <strong>{formatCurrency(monthlyExpenseNumber)}</strong>
                <span>
                  {comparison.previousMonthLabel}:{' '}
                  {formatCurrency(Number(comparison.previousExpense))}
                </span>
              </div>

              <span className="comparison-diff">
                Diferença: {formatSignedCurrency(Number(comparison.expenseDiff))}
              </span>
            </div>

            <div className="comparison-item">
              <div className="comparison-item-top">
                <span className="comparison-label">Resultado mensal</span>
                {resultBadge && (
                  <span className={`comparison-badge ${resultBadge.tone}`}>
                    {resultBadge.text}
                  </span>
                )}
              </div>

              <div className="comparison-values">
                <strong>{formatSignedCurrency(monthlyResultNumber)}</strong>
                <span>
                  {comparison.previousMonthLabel}:{' '}
                  {formatSignedCurrency(Number(comparison.previousResult))}
                </span>
              </div>

              <span className="comparison-diff">
                Diferença: {formatSignedCurrency(Number(comparison.resultDiff))}
              </span>
            </div>
          </div>
        )}
      </article>

      <article className="panel patrimony-panel">
        <div className="panel-header">
          <div>
            <h2>Evolução patrimonial</h2>
            <p>
              Trajetória do seu patrimônio (contas ativas + investimentos) nos{' '}
              {periodLabel} (meses com movimentações)
            </p>
          </div>

          <div className="patrimony-summary-right">
            <div className="chart-header-controls">
              <select
                className="chart-period-select"
                value={periodMonths}
                onChange={(event) =>
                  handleChangePeriod(Number(event.target.value) as 6 | 12 | 36)
                }
                aria-label="Período da evolução patrimonial"
              >
                <option value={6}>Últimos 6 meses</option>
                <option value={12}>Últimos 12 meses</option>
                <option value={36}>Últimos 3 anos</option>
              </select>

              {patrimony && !loading && (
                <strong className="patrimony-total-value">
                  {formatCurrency(Number(patrimony.currentPatrimony))}
                </strong>
              )}
            </div>

            {patrimony && !loading && (
              <div className="patrimony-pills">
                <span>
                  Contas: {formatCurrency(Number(patrimony.accountsBalance))}
                </span>
                <span>·</span>
                <span>
                  Investimentos:{' '}
                  {formatCurrency(Number(patrimony.investedBalance))}
                </span>
                {patrimonyBadge && (
                  <span className={`comparison-badge ${patrimonyBadge.tone}`}>
                    {patrimonyBadge.text} ({periodShortTag})
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="simple-empty">
            Carregando evolução patrimonial...
          </div>
        ) : !hasAnyPatrimonyActivity ? (
          <div className="empty-state">
            <div className="empty-icon">↗</div>
            <strong>Sem patrimônio registrado ainda</strong>
            <span>
              Cadastre contas ou investimentos para acompanhar a evolução do seu
              patrimônio mês a mês.
            </span>
          </div>
        ) : (
          <div className="patrimony-chart-wrapper">
            <div className="chart-with-yaxis">
              <div className="chart-yaxis">
                {patrimonyScale.ticks.map((tick, idx) => (
                  <span key={idx}>{formatCompactCurrency(tick)}</span>
                ))}
              </div>

              <div className="chart-scroll-x">
                <div
                  style={{
                    minWidth:
                      patrimonyCoords.length > 10
                        ? `${patrimonyCoords.length * 64}px`
                        : undefined,
                  }}
                >
                  <div className="patrimony-chart-stage">
                    <svg
                      className="patrimony-svg"
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      preserveAspectRatio="none"
                    >
                      <defs>
                        <linearGradient
                          id="patrimonyAreaGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#7569e8" stopOpacity="0.38" />
                          <stop offset="100%" stopColor="#7569e8" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                        const yLine =
                          padTop + ratio * (svgHeight - padTop - padBottom)
                        return (
                          <line
                            key={ratio}
                            x1={0}
                            y1={yLine}
                            x2={svgWidth}
                            y2={yLine}
                            stroke={
                              ratio === 1
                                ? 'rgba(255,255,255,0.10)'
                                : 'rgba(255,255,255,0.05)'
                            }
                            strokeDasharray={ratio === 1 ? undefined : '4 4'}
                            vectorEffect="non-scaling-stroke"
                          />
                        )
                      })}

                      {patrimonyAreaPath && (
                        <path d={patrimonyAreaPath} fill="url(#patrimonyAreaGrad)" />
                      )}

                      {patrimonyLinePath && (
                        <path
                          d={patrimonyLinePath}
                          fill="none"
                          stroke="#a69cff"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                    </svg>

                    {patrimonyCoords.map((pt, index) => {
                      const isSelected = index === activePatrimonyIdx

                      return (
                        <button
                          key={`${pt.year}-${pt.month}`}
                          type="button"
                          className={`patrimony-dot ${isSelected ? 'selected' : ''}`}
                          style={{
                            left: `${pt.xPercent}%`,
                            top: `${pt.yPercent}%`,
                          }}
                          onMouseEnter={() => setSelectedPatrimonyIndex(index)}
                          onClick={() => setSelectedPatrimonyIndex(index)}
                          title={`${pt.fullLabel}: ${formatCurrency(pt.val)}`}
                          aria-label={`${pt.fullLabel}: ${formatCurrency(pt.val)}`}
                        />
                      )
                    })}
                  </div>

                  <div
                    className="patrimony-axis-labels"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, patrimonyCoords.length)}, minmax(0, 1fr))`,
                    }}
                  >
                    {patrimonyCoords.map((pt, index) => (
                      <span
                        key={`${pt.year}-${pt.month}`}
                        className={index === activePatrimonyIdx ? 'selected' : ''}
                        onMouseEnter={() => setSelectedPatrimonyIndex(index)}
                        onClick={() => setSelectedPatrimonyIndex(index)}
                      >
                        {pt.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {activePatrimonyPoint && (
              <div className="bar-chart-detail">
                <strong>{activePatrimonyPoint.fullLabel}</strong>
                <div className="bar-chart-metrics">
                  <span>
                    Patrimônio total:{' '}
                    <strong>
                      {formatCurrency(
                        Number(activePatrimonyPoint.totalPatrimony),
                      )}
                    </strong>
                  </span>
                  <span>
                    Contas:{' '}
                    <strong>
                      {formatCurrency(
                        Number(activePatrimonyPoint.accountsBalance),
                      )}
                    </strong>
                  </span>
                  <span>
                    Investimentos:{' '}
                    <strong>
                      {formatCurrency(
                        Number(activePatrimonyPoint.investedBalance),
                      )}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </article>

      <article className="panel dashboard-investment-panel">
        <div className="panel-header">
          <div>
            <h2>Gráfico de investimentos</h2>
            <p>
              Quanto foi investido, quanto rendeu e o total acumulado nos{' '}
              {periodLabel} (meses com movimentações)
            </p>
          </div>

          <div className="dashboard-investment-header-actions">
            <select
              className="chart-period-select"
              value={periodMonths}
              onChange={(event) =>
                handleChangePeriod(Number(event.target.value) as 6 | 12 | 36)
              }
              aria-label="Período do gráfico de investimentos"
            >
              <option value={6}>Últimos 6 meses</option>
              <option value={12}>Últimos 12 meses</option>
              <option value={36}>Últimos 3 anos</option>
            </select>

            <div className="chart-legend">
              <span className="legend-item">
                <span className="dashboard-inv-legend-dot yield" />
                Total (com rendimento)
              </span>
              <span className="legend-item">
                <span className="dashboard-inv-legend-dot invested" />
                Investido
              </span>
            </div>

            <button
              type="button"
              className="dashboard-inv-ver-mais-btn"
              onClick={() => onNavigate('Investimentos')}
            >
              Ver mais
            </button>
          </div>
        </div>

        {loading ? (
          <div className="simple-empty">
            Carregando gráfico de investimentos...
          </div>
        ) : !hasInvestmentChartActivity ? (
          <div className="empty-state">
            <div className="empty-icon">↗</div>
            <strong>Nenhum investimento com valor aplicado ainda</strong>
            <span>
              Acesse a aba Investimentos para registrar aportes e acompanhar
              seus rendimentos por aqui.
            </span>
          </div>
        ) : (
          <>
            <div className="dashboard-inv-composition-bar">
              <div
                className="dashboard-inv-composition-invested"
                style={{ width: `${invInvestedBarPct}%` }}
                title={`Investido: ${formatCurrency(invTotalInvested)}`}
              />
              <div
                className="dashboard-inv-composition-yield"
                style={{ width: `${invYieldBarPct}%` }}
                title={`Rendimento: ${formatSignedCurrency(invTotalYield)}`}
              />
            </div>

            <div className="dashboard-inv-composition-labels">
              <span>
                Investido: <strong>{formatCurrency(invTotalInvested)}</strong>
              </span>
              <span>
                Rendeu:{' '}
                <strong
                  className={invTotalYield >= 0 ? 'income-text' : 'expense-text'}
                >
                  {formatSignedCurrency(invTotalYield)} (
                  {invYieldPercent > 0 ? '+' : ''}
                  {invYieldPercent.toFixed(2).replace('.', ',')}%)
                </strong>
              </span>
              <span>
                Total: <strong>{formatCurrency(invTotalCurrentValue)}</strong>
              </span>
            </div>

            <div className="patrimony-chart-wrapper">
              <div className="chart-with-yaxis">
                <div className="chart-yaxis">
                  {invScale.ticks.map((tick, idx) => (
                    <span key={idx}>{formatCompactCurrency(tick)}</span>
                  ))}
                </div>

                <div className="chart-scroll-x">
                  <div
                    style={{
                      minWidth:
                        investmentCoords.length > 10
                          ? `${investmentCoords.length * 64}px`
                          : undefined,
                    }}
                  >
                    <div className="patrimony-chart-stage">
                      <svg
                        className="patrimony-svg"
                        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                        preserveAspectRatio="none"
                      >
                        <defs>
                          <linearGradient
                            id="dashInvTotalGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#55d6a0"
                              stopOpacity="0.30"
                            />
                            <stop
                              offset="100%"
                              stopColor="#55d6a0"
                              stopOpacity="0.0"
                            />
                          </linearGradient>
                        </defs>

                        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                          const yLine =
                            padTop + ratio * (svgHeight - padTop - padBottom)
                          return (
                            <line
                              key={ratio}
                              x1={0}
                              y1={yLine}
                              x2={svgWidth}
                              y2={yLine}
                              stroke={
                                ratio === 1
                                  ? 'rgba(255,255,255,0.10)'
                                  : 'rgba(255,255,255,0.05)'
                              }
                              strokeDasharray={ratio === 1 ? undefined : '4 4'}
                              vectorEffect="non-scaling-stroke"
                            />
                          )
                        })}

                        {invTotalAreaPath && (
                          <path
                            d={invTotalAreaPath}
                            fill="url(#dashInvTotalGrad)"
                          />
                        )}

                        {invInvestedLinePath && (
                          <path
                            d={invInvestedLinePath}
                            fill="none"
                            stroke="#8e84f6"
                            strokeWidth="2"
                            strokeDasharray="5 4"
                            vectorEffect="non-scaling-stroke"
                          />
                        )}

                        {invTotalLinePath && (
                          <path
                            d={invTotalLinePath}
                            fill="none"
                            stroke="#55d6a0"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                          />
                        )}
                      </svg>

                      {investmentCoords.map((pt, index) => {
                        const isSelected = index === activeInvestmentIdx

                        return (
                          <button
                            key={`${pt.year}-${pt.month}`}
                            type="button"
                            className={`patrimony-dot dashboard-inv-dot-total ${
                              isSelected ? 'selected' : ''
                            }`}
                            style={{
                              left: `${pt.xPercent}%`,
                              top: `${pt.yTotalPercent}%`,
                            }}
                            onMouseEnter={() => setSelectedInvestmentIndex(index)}
                            onClick={() => setSelectedInvestmentIndex(index)}
                            title={`${pt.fullLabel} — Total: ${formatCurrency(pt.totalNum)} | Investido: ${formatCurrency(pt.investedNum)} | Rendeu: ${formatSignedCurrency(pt.yieldNum)}`}
                            aria-label={`${pt.fullLabel}: ${formatCurrency(pt.totalNum)}`}
                          />
                        )
                      })}
                    </div>

                    <div
                      className="patrimony-axis-labels"
                      style={{
                        gridTemplateColumns: `repeat(${Math.max(1, investmentCoords.length)}, minmax(0, 1fr))`,
                      }}
                    >
                      {investmentCoords.map((pt, index) => (
                        <span
                          key={`${pt.year}-${pt.month}`}
                          className={
                            index === activeInvestmentIdx ? 'selected' : ''
                          }
                          onMouseEnter={() => setSelectedInvestmentIndex(index)}
                          onClick={() => setSelectedInvestmentIndex(index)}
                        >
                          {pt.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {activeInvestmentPoint && (
                <div className="bar-chart-detail">
                  <strong>{activeInvestmentPoint.fullLabel}</strong>
                  <div className="bar-chart-metrics">
                    <span>
                      Investido:{' '}
                      <strong>
                        {formatCurrency(activeInvestmentPoint.investedNum)}
                      </strong>
                    </span>
                    <span>
                      Rendeu:{' '}
                      <strong
                        className={
                          activeInvestmentPoint.yieldNum >= 0
                            ? 'income-text'
                            : 'expense-text'
                        }
                      >
                        {formatSignedCurrency(activeInvestmentPoint.yieldNum)}
                      </strong>
                    </span>
                    <span>
                      Total:{' '}
                      <strong>
                        {formatCurrency(activeInvestmentPoint.totalNum)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </article>

      <section className="charts-grid">
        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Receitas x Despesas</h2>
              <p>Histórico comparativo dos {periodLabel} (meses com movimentações)</p>
            </div>

            <div className="chart-header-controls">
              <select
                className="chart-period-select"
                value={periodMonths}
                onChange={(event) =>
                  handleChangePeriod(Number(event.target.value) as 6 | 12 | 36)
                }
                aria-label="Período de receitas x despesas"
              >
                <option value={6}>Últimos 6 meses</option>
                <option value={12}>Últimos 12 meses</option>
                <option value={36}>Últimos 3 anos</option>
              </select>

              <div className="chart-legend">
                <span className="legend-item">
                  <span className="legend-dot income" />
                  Receitas
                </span>
                <span className="legend-item">
                  <span className="legend-dot expense" />
                  Despesas
                </span>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="simple-empty">Carregando gráfico...</div>
          ) : !hasChartData ? (
            <div className="empty-state">
              <div className="empty-icon">▥</div>
              <strong>Sem dados suficientes no período</strong>
              <span>
                Registre receitas ou despesas pagas para visualizar o gráfico
                comparativo mensal.
              </span>
            </div>
          ) : (
            <div className="bar-chart-wrapper">
              <div className="chart-with-yaxis">
                <div className="chart-yaxis bar-yaxis">
                  {barScale.ticks.map((tick, idx) => (
                    <span key={idx}>{formatCompactCurrency(tick)}</span>
                  ))}
                </div>

                <div className="chart-scroll-x">
                  <div
                    className="bar-chart-bars"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, chartSeries.length)}, minmax(0, 1fr))`,
                      minWidth:
                        chartSeries.length > 10
                          ? `${chartSeries.length * 64}px`
                          : undefined,
                    }}
                  >
                    {chartSeries.map((point, index) => {
                      const incomeVal = Number(point.income)
                      const expenseVal = Number(point.expense)
                      const incomeHeight =
                        barScale.max > 0 && incomeVal > 0
                          ? Math.min(100, (incomeVal / barScale.max) * 100)
                          : 0
                      const expenseHeight =
                        barScale.max > 0 && expenseVal > 0
                          ? Math.min(100, (expenseVal / barScale.max) * 100)
                          : 0
                      const isSelected =
                        (selectedBarIndex ?? chartSeries.length - 1) === index

                      return (
                        <div
                          key={`${point.year}-${point.month}`}
                          className={`bar-chart-column ${isSelected ? 'selected' : ''}`}
                          onMouseEnter={() => setSelectedBarIndex(index)}
                          onClick={() => setSelectedBarIndex(index)}
                          title={`${point.fullLabel} — Receitas: ${formatCurrency(incomeVal)} | Despesas: ${formatCurrency(expenseVal)}`}
                        >
                          <div className="bar-pair">
                            <div
                              className={`bar income ${incomeVal === 0 ? 'zero' : ''}`}
                              style={{ height: `${incomeHeight}%` }}
                            />
                            <div
                              className={`bar expense ${expenseVal === 0 ? 'zero' : ''}`}
                              style={{ height: `${expenseHeight}%` }}
                            />
                          </div>
                          <span className="bar-month-label">{point.label}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              {activeBarPoint && (
                <div className="bar-chart-detail">
                  <strong>{activeBarPoint.fullLabel}</strong>
                  <div className="bar-chart-metrics">
                    <span>
                      Receitas:{' '}
                      <strong className="income-text">
                        {formatCurrency(Number(activeBarPoint.income))}
                      </strong>
                    </span>
                    <span>
                      Despesas:{' '}
                      <strong className="expense-text">
                        {formatCurrency(Number(activeBarPoint.expense))}
                      </strong>
                    </span>
                    <span>
                      Saldo:{' '}
                      <strong>
                        {formatSignedCurrency(Number(activeBarPoint.result))}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </article>

        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Despesas por categoria</h2>
              <p>Distribuição dos gastos pagos neste mês</p>
            </div>
          </div>

          {loading ? (
            <div className="simple-empty">Carregando categorias...</div>
          ) : expensesByCategory.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">◎</div>
              <strong>Nenhuma despesa no mês</strong>
              <span>
                As despesas pagas no mês atual serão agrupadas por categoria
                aqui.
              </span>
            </div>
          ) : (
            <div className="category-chart-content">
              <div className="donut-container">
                <svg className="donut-svg" viewBox="0 0 140 140">
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="transparent"
                    stroke="#262733"
                    strokeWidth="16"
                  />
                  {donutSegments.map((segment) => (
                    <circle
                      key={segment.categoryId ?? 'uncategorized'}
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="transparent"
                      stroke={segment.color}
                      strokeWidth="16"
                      strokeDasharray={`${segment.dashLength} ${donutCircumference}`}
                      strokeDashoffset={segment.dashOffset}
                    >
                      <title>
                        {`${segment.name}: ${formatCurrency(Number(segment.amount))} (${segment.percentage.toFixed(1).replace('.', ',')}%)`}
                      </title>
                    </circle>
                  ))}
                </svg>

                <div className="donut-center">
                  <span>Total</span>
                  <strong>{formatCurrency(monthlyExpenseNumber)}</strong>
                </div>
              </div>

              <div className="category-breakdown-list">
                {expensesByCategory.map((item) => (
                  <div
                    className="category-breakdown-item"
                    key={item.categoryId ?? 'uncategorized'}
                  >
                    <div className="category-breakdown-left">
                      <span
                        className="category-color-dot"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="category-breakdown-name">
                        {item.name}
                      </span>
                    </div>

                    <div className="category-breakdown-right">
                      <span className="category-breakdown-percent">
                        {item.percentage.toFixed(1).replace('.', ',')}%
                      </span>
                      <strong className="category-breakdown-amount">
                        {formatCurrency(Number(item.amount))}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>
      </section>

      <section className="content-grid">
        <article className="panel transactions-panel">
          <div className="panel-header">
            <div>
              <h2>Últimas movimentações</h2>
              <p>Suas últimas receitas e despesas registradas</p>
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

          {loading ? (
            <div className="simple-empty">Carregando movimentações...</div>
          ) : recentTransactions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">⇄</div>
              <strong>Nenhuma movimentação por enquanto</strong>
              <span>
                Quando você registrar movimentações, elas aparecerão aqui.
              </span>
            </div>
          ) : (
            <div className="recent-transactions-list">
              {recentTransactions.map((tx) => {
                const statusLabel =
                  tx.status === 'PAID'
                    ? tx.type === 'INCOME'
                      ? 'Recebida'
                      : 'Paga'
                    : tx.status === 'PENDING'
                      ? 'Pendente'
                      : 'Cancelada'

                return (
                  <div className="recent-transaction-item" key={tx.id}>
                    <div
                      className={`recent-tx-icon ${
                        tx.type === 'INCOME' ? 'income' : 'expense'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '↗' : '↘'}
                    </div>

                    <div className="recent-tx-info">
                      <strong>{tx.description}</strong>
                      <span>
                        {tx.account.name} ·{' '}
                        {tx.category?.name || 'Sem categoria'}
                      </span>
                      <small>
                        {tx.paidAt
                          ? `Efetivada em ${formatLocalDate(tx.paidAt)}`
                          : tx.dueDate
                            ? `Vencimento: ${formatDateUtc(tx.dueDate)}`
                            : `Criada em ${formatLocalDate(tx.createdAt)}`}
                      </small>
                    </div>

                    <div className="recent-tx-right">
                      <strong
                        className={
                          tx.type === 'INCOME' ? 'income-text' : 'expense-text'
                        }
                      >
                        {tx.type === 'INCOME' ? '+' : '−'}
                        {formatCurrency(Number(tx.amount))}
                      </strong>
                      <span
                        className={`recent-tx-status ${tx.status.toLowerCase()}`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </article>

        <article className="panel upcoming-bills-panel">
          <div className="panel-header">
            <div>
              <h2>Próximas contas a vencer</h2>
              <p>
                {upcomingBillsCount === 0
                  ? 'Nenhuma despesa pendente'
                  : `${upcomingBillsCount} ${upcomingBillsCount === 1 ? 'conta pendente' : 'contas pendentes'} (${formatCurrency(upcomingBillsTotal)})`}
              </p>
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

          {loading ? (
            <div className="simple-empty">Carregando contas a vencer...</div>
          ) : upcomingBills.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">◷</div>
              <strong>Tudo em dia!</strong>
              <span>
                Você não possui despesas pendentes ou contas próximas do
                vencimento.
              </span>
            </div>
          ) : (
            <div className="upcoming-bills-list">
              {upcomingBills.map((bill) => {
                const badge = getDueBadgeInfo(bill)

                return (
                  <div className="upcoming-bill-item" key={bill.id}>
                    <div className={`bill-icon ${badge.tone}`}>
                      {badge.icon}
                    </div>

                    <div className="bill-info">
                      <strong>{bill.description}</strong>
                      <span>
                        {bill.account.name} ·{' '}
                        {bill.category?.name || 'Sem categoria'}
                      </span>
                    </div>

                    <div className="bill-right">
                      <strong className="expense-text">
                        {formatCurrency(Number(bill.amount))}
                      </strong>
                      <span className={`due-badge ${badge.tone}`}>
                        {badge.label}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </article>
      </section>

      <article className="panel accounts-panel-full">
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
          <div className="dashboard-accounts-grid">
            {data.accounts.map((account) => (
              <div className="dashboard-account-card" key={account.id}>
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

      <footer className="footer">
        Agente Financeiro · Controle suas finanças com inteligência.
      </footer>
    </section>
  )
}

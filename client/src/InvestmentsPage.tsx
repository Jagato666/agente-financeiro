import { useEffect, useState, type FormEvent } from 'react'
import './Investments.css'

type Account = {
  id: string
  name: string
  type: string
  balance: string | number
  isActive: boolean
  isProtected?: boolean
}

type AssetType =
  | 'FIXED_INCOME'
  | 'STOCK'
  | 'REIT'
  | 'CRYPTO'
  | 'ETF'
  | 'FUND'
  | 'OTHER'

type InvestmentAssetItem = {
  id: string
  name: string
  ticker: string | null
  type: AssetType
  description: string | null
  investedAmount: string
  dividends: string
  realizedProfit: string
  totalYield: string
  currentValue: string
  yieldPercentage: number
  operationsCount: number
}

type InvestmentChartPoint = {
  month: number
  year: number
  label: string
  fullLabel: string
  invested: string
  yieldAmount: string
  totalValue: string
}

type InvestmentsSummary = {
  totalInvested: string
  totalYield: string
  totalCurrentValue: string
  yieldPercentage: number
  assetsCount: number
  chartSeries: InvestmentChartPoint[]
}

type ApiResponse<T> = {
  success: boolean
  message?: string
} & T

const assetTypeLabels: Record<AssetType, string> = {
  FIXED_INCOME: 'Renda fixa',
  STOCK: 'Ações',
  REIT: 'Fundos Imobiliários',
  CRYPTO: 'Criptomoedas',
  ETF: 'ETF',
  FUND: 'Fundos',
  OTHER: 'Outros',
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
    return { min: 0, max: 100, ticks: [100, 75, 50, 25, 0] }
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
  const actualStep = (niceMax - niceMin) / steps

  const ticks: number[] = []
  for (let i = steps; i >= 0; i--) {
    ticks.push(niceMin + actualStep * i)
  }
  return { min: niceMin, max: niceMax, ticks }
}

function getTodayInputDate() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export default function InvestmentsPage({
  onInvestmentChanged,
}: {
  onInvestmentChanged: () => void
}) {
  const [assets, setAssets] = useState<InvestmentAssetItem[]>([])
  const [summary, setSummary] = useState<InvestmentsSummary | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [reloadKey, setReloadKey] = useState(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Gráfico e "Ver mais" (sem gráfico)
  const [showYieldDetails, setShowYieldDetails] = useState(false)
  const [selectedChartIndex, setSelectedChartIndex] = useState<number | null>(
    null,
  )

  // Formulário de novo investimento
  const [name, setName] = useState('')
  const [type, setType] = useState<AssetType>('FIXED_INCOME')
  const [ticker, setTicker] = useState('')
  const [initialAmount, setInitialAmount] = useState('')
  const [initialSource, setInitialSource] = useState<'free' | 'account'>('free')
  const [initialAccountId, setInitialAccountId] = useState('')
  const [initialDate, setInitialDate] = useState(getTodayInputDate)
  const [description, setDescription] = useState('')
  const [savingAsset, setSavingAsset] = useState(false)

  // Painel de ação inline por investimento (investir / rendimento / resgatar)
  const [activeAction, setActiveAction] = useState<{
    assetId: string
    mode: 'invest' | 'yield' | 'redeem'
  } | null>(null)
  const [actionAmount, setActionAmount] = useState('')
  const [actionSource, setActionSource] = useState<'free' | 'account'>('free')
  const [actionAccountId, setActionAccountId] = useState('')
  const [actionDate, setActionDate] = useState(getTodayInputDate)
  const [actionDescription, setActionDescription] = useState('')
  const [submittingAction, setSubmittingAction] = useState(false)
  const [actionError, setActionError] = useState('')

  // Confirmação de exclusão e reset de rendimento
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmResetYieldId, setConfirmResetYieldId] = useState<string | null>(
    null,
  )
  const [resettingYieldId, setResettingYieldId] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function fetchAll() {
      try {
        setLoading(true)

        const [invRes, accRes] = await Promise.all([
          fetch('/api/investments', { credentials: 'include' }),
          fetch('/api/accounts', { credentials: 'include' }),
        ])

        const invData = (await invRes.json()) as ApiResponse<{
          assets: InvestmentAssetItem[]
          summary?: InvestmentsSummary
        }>
        const accData = (await accRes.json()) as ApiResponse<{
          accounts: Account[]
        }>

        if (!invRes.ok || !invData.success) {
          throw new Error(invData.message || 'Erro ao carregar investimentos.')
        }

        if (!accRes.ok || !accData.success) {
          throw new Error(accData.message || 'Erro ao carregar contas.')
        }

        if (!active) return

        const activeAccounts = accData.accounts.filter(
          (a) => a.isActive && !a.isProtected,
        )
        setAssets(invData.assets)
        setSummary(invData.summary ?? null)
        setAccounts(activeAccounts)

        setInitialAccountId((cur) =>
          activeAccounts.some((a) => a.id === cur)
            ? cur
            : activeAccounts[0]?.id || '',
        )
        setActionAccountId((cur) =>
          activeAccounts.some((a) => a.id === cur)
            ? cur
            : activeAccounts[0]?.id || '',
        )
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar investimentos.',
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

  async function handleCreateAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSavingAsset(true)
    setError('')
    setSuccess('')

    try {
      const numericInitial = initialAmount ? Number(initialAmount) : 0
      const useAccount =
        numericInitial > 0 && initialSource === 'account' && initialAccountId

      const response = await fetch('/api/investments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          name,
          type,
          ticker: ticker.trim() || null,
          description: description.trim() || null,
          initialAmount: numericInitial,
          accountId: useAccount ? initialAccountId : null,
          operatedAt: initialDate || getTodayInputDate(),
        }),
      })

      const data = (await response.json()) as ApiResponse<{
        asset?: InvestmentAssetItem
      }>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível cadastrar o investimento.',
        )
      }

      setName('')
      setTicker('')
      setInitialAmount('')
      setInitialSource('free')
      setInitialDate(getTodayInputDate())
      setDescription('')
      setSuccess(data.message || 'Investimento cadastrado com sucesso!')
      setReloadKey((c) => c + 1)
      onInvestmentChanged()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao cadastrar investimento.',
      )
    } finally {
      setSavingAsset(false)
    }
  }

  function openActionPanel(
    assetId: string,
    mode: 'invest' | 'yield' | 'redeem',
  ) {
    if (activeAction?.assetId === assetId && activeAction.mode === mode) {
      setActiveAction(null)
      return
    }

    setActiveAction({ assetId, mode })
    setActionAmount('')
    setActionSource('free')
    setActionDate(getTodayInputDate())
    setActionDescription('')
    setActionError('')
    setConfirmDeleteId(null)
    setConfirmResetYieldId(null)
    setActionAccountId((cur) =>
      accounts.some((a) => a.id === cur) ? cur : accounts[0]?.id || '',
    )
  }

  async function handleSubmitAction(
    event: FormEvent<HTMLFormElement>,
    assetId: string,
    mode: 'invest' | 'yield' | 'redeem',
  ) {
    event.preventDefault()

    setSubmittingAction(true)
    setActionError('')
    setError('')
    setSuccess('')

    try {
      const payload =
        mode === 'yield'
          ? {
              amount: Number(actionAmount),
              operatedAt: actionDate || getTodayInputDate(),
              description: actionDescription.trim() || null,
            }
          : {
              amount: Number(actionAmount),
              accountId:
                actionSource === 'account' && actionAccountId
                  ? actionAccountId
                  : null,
              operatedAt: actionDate || getTodayInputDate(),
              description: actionDescription.trim() || null,
            }

      const response = await fetch(`/api/investments/${assetId}/${mode}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      })

      const data = (await response.json()) as ApiResponse<object>

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Não foi possível registrar a operação.')
      }

      setActiveAction(null)
      setActionAmount('')
      setActionDescription('')
      setSuccess(data.message || 'Operação registrada com sucesso!')
      setReloadKey((c) => c + 1)
      onInvestmentChanged()
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao registrar operação.',
      )
    } finally {
      setSubmittingAction(false)
    }
  }

  async function handleDeleteAsset(assetId: string) {
    setDeletingId(assetId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/investments/${assetId}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as ApiResponse<object>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível excluir o investimento.',
        )
      }

      setConfirmDeleteId(null)
      if (activeAction?.assetId === assetId) {
        setActiveAction(null)
      }
      setSuccess('Investimento excluído com sucesso!')
      setReloadKey((c) => c + 1)
      onInvestmentChanged()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao excluir investimento.',
      )
    } finally {
      setDeletingId(null)
    }
  }

  async function handleResetYield(assetId: string) {
    setResettingYieldId(assetId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`/api/investments/${assetId}/yield`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json()) as ApiResponse<object>

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Não foi possível resetar o rendimento.',
        )
      }

      setConfirmResetYieldId(null)
      setSuccess(data.message || 'Rendimento resetado com sucesso!')
      setReloadKey((c) => c + 1)
      onInvestmentChanged()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao resetar rendimento.',
      )
    } finally {
      setResettingYieldId(null)
    }
  }

  const totalInvested = Number(summary?.totalInvested ?? 0)
  const totalYield = Number(summary?.totalYield ?? 0)
  const totalCurrentValue = Number(summary?.totalCurrentValue ?? 0)
  const totalYieldPercent = summary?.yieldPercentage ?? 0

  const compositionTotal = Math.max(totalInvested + Math.max(totalYield, 0), 0)
  const investedBarPct =
    compositionTotal > 0 ? (totalInvested / compositionTotal) * 100 : 0
  const yieldBarPct =
    compositionTotal > 0 ? (Math.max(totalYield, 0) / compositionTotal) * 100 : 0

  const chartSeries = summary?.chartSeries ?? []
  const hasChartActivity =
    totalInvested > 0 ||
    totalYield !== 0 ||
    chartSeries.some(
      (p) => Number(p.totalValue) !== 0 || Number(p.invested) !== 0,
    )

  const svgWidth = 600
  const svgHeight = 240
  const padTop = 16
  const padBottom = 16

  const allSeriesNumbers = chartSeries.flatMap((p) => [
    Number(p.invested),
    Number(p.totalValue),
  ])
  const rawMinVal =
    allSeriesNumbers.length > 0 ? Math.min(0, ...allSeriesNumbers) : 0
  const rawMaxVal =
    allSeriesNumbers.length > 0 ? Math.max(0, ...allSeriesNumbers) : 0
  const invScale = computeNiceScale(rawMinVal, rawMaxVal, 4)
  const minVal = invScale.min
  const maxVal = invScale.max
  const range = maxVal - minVal

  const chartCoords = chartSeries.map((pt, index) => {
    const xPercent =
      chartSeries.length > 0
        ? ((index + 0.5) / chartSeries.length) * 100
        : 50
    const x = (xPercent / 100) * svgWidth

    const totalNum = Number(pt.totalValue)
    const investedNum = Number(pt.invested)
    const yieldNum = Number(pt.yieldAmount)

    const calcY = (val: number) =>
      range === 0
        ? svgHeight / 2
        : padTop +
          (1 - (val - minVal) / range) * (svgHeight - padTop - padBottom)

    const yTotal = calcY(totalNum)
    const yInvested = calcY(investedNum)

    return {
      ...pt,
      x,
      xPercent,
      yTotal,
      yTotalPercent: (yTotal / svgHeight) * 100,
      yInvested,
      yInvestedPercent: (yInvested / svgHeight) * 100,
      totalNum,
      investedNum,
      yieldNum,
    }
  })

  const totalLinePath =
    chartCoords.length > 1
      ? chartCoords
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.yTotal}`)
          .join(' ')
      : ''

  const investedLinePath =
    chartCoords.length > 1
      ? chartCoords
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.yInvested}`)
          .join(' ')
      : ''

  const totalAreaPath =
    chartCoords.length > 1
      ? `${totalLinePath} L ${chartCoords[chartCoords.length - 1].x} ${svgHeight - 4} L ${chartCoords[0].x} ${svgHeight - 4} Z`
      : ''

  const activePointIdx =
    selectedChartIndex ?? Math.max(0, chartCoords.length - 1)
  const activePoint = chartCoords[activePointIdx] ?? null

  return (
    <section className="dashboard investments-page">
      <div className="welcome-section">
        <div>
          <p className="greeting">CARTEIRA DE INVESTIMENTOS</p>
          <h1>Investimentos</h1>
          <p className="welcome-description">
            Acompanhe o total investido, quanto rendeu e gerencie seus aportes
            com valor livre ou direto das suas contas.
          </p>
        </div>
      </div>

      <section className="investments-summary-grid">
        <article className="summary-card">
          <div className="card-heading">
            <span>Investimento total</span>
            <span className="card-icon blue">↗</span>
          </div>
          <strong className="summary-value">
            {loading ? 'Carregando...' : formatCurrency(totalCurrentValue)}
          </strong>
          <span className="card-description">
            Valor investido somado aos rendimentos
          </span>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span>Quanto foi investido</span>
            <span className="card-icon purple">R$</span>
          </div>
          <strong className="summary-value">
            {loading ? 'Carregando...' : formatCurrency(totalInvested)}
          </strong>
          <span className="card-description">
            Capital líquido aplicado em {assets.length}{' '}
            {assets.length === 1 ? 'investimento' : 'investimentos'}
          </span>
        </article>

        <article className="summary-card">
          <div className="card-heading">
            <span>Quanto rendeu</span>
            <span className="card-icon green">▲</span>
          </div>
          <strong
            className={`summary-value ${
              !loading
                ? totalYield > 0
                  ? 'positive'
                  : totalYield < 0
                    ? 'negative'
                    : ''
                : ''
            }`}
          >
            {loading ? 'Carregando...' : formatSignedCurrency(totalYield)}
          </strong>
          <span className="card-description">
            Rentabilidade acumulada:{' '}
            {totalYieldPercent > 0 ? '+' : ''}
            {totalYieldPercent.toFixed(2).replace('.', ',')}%
          </span>
        </article>
      </section>

      <article className="panel investment-chart-panel">
        <div className="panel-header">
          <div>
            <h2>Gráfico do investimento total</h2>
            <p>
              Comparação entre quanto foi investido, quanto rendeu e o valor
              total acumulado
            </p>
          </div>

          <div className="investment-chart-header-actions">
            <div className="investment-chart-legend">
              <span className="legend-item">
                <span className="inv-legend-dot yield" />
                Total (com rendimento)
              </span>
              <span className="legend-item">
                <span className="inv-legend-dot invested" />
                Investido
              </span>
            </div>

            {assets.length > 0 && (
              <button
                type="button"
                className="investment-ver-mais-btn"
                onClick={() => setShowYieldDetails((current) => !current)}
              >
                {showYieldDetails ? 'Ver menos' : 'Ver mais'}
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="simple-empty">Carregando gráfico...</div>
        ) : !hasChartActivity ? (
          <div className="empty-state">
            <div className="empty-icon">↗</div>
            <strong>Nenhum investimento com valor aplicado ainda</strong>
            <span>
              Cadastre um investimento abaixo ou faça um aporte para visualizar
              o gráfico de investimento total e rendimentos.
            </span>
          </div>
        ) : (
          <>
            <div className="investment-composition-bar">
              <div
                className="investment-composition-invested"
                style={{ width: `${investedBarPct}%` }}
                title={`Investido: ${formatCurrency(totalInvested)}`}
              />
              <div
                className="investment-composition-yield"
                style={{ width: `${yieldBarPct}%` }}
                title={`Rendimento: ${formatSignedCurrency(totalYield)}`}
              />
            </div>

            <div className="investment-composition-labels">
              <span>
                Investido: <strong>{formatCurrency(totalInvested)}</strong>
              </span>
              <span>
                Rendeu:{' '}
                <strong className={totalYield >= 0 ? 'income-text' : 'expense-text'}>
                  {formatSignedCurrency(totalYield)} (
                  {totalYieldPercent > 0 ? '+' : ''}
                  {totalYieldPercent.toFixed(2).replace('.', ',')}%)
                </strong>
              </span>
              <span>
                Total: <strong>{formatCurrency(totalCurrentValue)}</strong>
              </span>
            </div>

            <div className="patrimony-chart-wrapper">
              <div className="chart-with-yaxis">
                <div className="chart-yaxis">
                  {invScale.ticks.map((tick, idx) => (
                    <span key={idx}>{formatCompactCurrency(tick)}</span>
                  ))}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="patrimony-chart-stage">
                    <svg
                      className="patrimony-svg"
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      preserveAspectRatio="none"
                    >
                      <defs>
                        <linearGradient
                          id="invTotalGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#55d6a0" stopOpacity="0.30" />
                          <stop offset="100%" stopColor="#55d6a0" stopOpacity="0.0" />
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

                      {totalAreaPath && (
                        <path d={totalAreaPath} fill="url(#invTotalGrad)" />
                      )}

                      {investedLinePath && (
                        <path
                          d={investedLinePath}
                          fill="none"
                          stroke="#8e84f6"
                          strokeWidth="2"
                          strokeDasharray="5 4"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}

                      {totalLinePath && (
                        <path
                          d={totalLinePath}
                          fill="none"
                          stroke="#55d6a0"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                    </svg>

                    {chartCoords.map((pt, index) => {
                      const isSelected = index === activePointIdx

                      return (
                        <button
                          key={`${pt.year}-${pt.month}`}
                          type="button"
                          className={`patrimony-dot investment-dot-total ${
                            isSelected ? 'selected' : ''
                          }`}
                          style={{
                            left: `${pt.xPercent}%`,
                            top: `${pt.yTotalPercent}%`,
                          }}
                          onMouseEnter={() => setSelectedChartIndex(index)}
                          onClick={() => setSelectedChartIndex(index)}
                          title={`${pt.fullLabel} — Total: ${formatCurrency(pt.totalNum)} | Investido: ${formatCurrency(pt.investedNum)} | Rendeu: ${formatSignedCurrency(pt.yieldNum)}`}
                          aria-label={`${pt.fullLabel}: ${formatCurrency(pt.totalNum)}`}
                        />
                      )
                    })}
                  </div>

                  <div
                    className="patrimony-axis-labels"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, chartCoords.length)}, minmax(0, 1fr))`,
                    }}
                  >
                    {chartCoords.map((pt, index) => (
                      <span
                        key={`${pt.year}-${pt.month}`}
                        className={index === activePointIdx ? 'selected' : ''}
                        onMouseEnter={() => setSelectedChartIndex(index)}
                        onClick={() => setSelectedChartIndex(index)}
                      >
                        {pt.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {activePoint && (
                <div className="bar-chart-detail">
                  <strong>{activePoint.fullLabel}</strong>
                  <div className="bar-chart-metrics">
                    <span>
                      Investido:{' '}
                      <strong>{formatCurrency(activePoint.investedNum)}</strong>
                    </span>
                    <span>
                      Rendeu:{' '}
                      <strong
                        className={
                          activePoint.yieldNum >= 0
                            ? 'income-text'
                            : 'expense-text'
                        }
                      >
                        {formatSignedCurrency(activePoint.yieldNum)}
                      </strong>
                    </span>
                    <span>
                      Total:{' '}
                      <strong>{formatCurrency(activePoint.totalNum)}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {showYieldDetails && assets.length > 0 && (
          <div className="investment-yield-table-box">
            <h3 className="investment-yield-table-title">
              Rendimento individual por investimento
            </h3>

            <table className="investment-yield-table">
              <thead>
                <tr>
                  <th>Investimento</th>
                  <th className="num">Investido</th>
                  <th className="num">Quanto rendeu</th>
                  <th className="num">Rentabilidade</th>
                  <th className="num">Total atual</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((asset) => {
                  const yieldVal = Number(asset.totalYield)
                  return (
                    <tr key={asset.id}>
                      <td>
                        <span className="investment-yield-asset-name">
                          {asset.name}
                          {asset.ticker ? ` (${asset.ticker})` : ''}
                        </span>
                        <span className="investment-yield-asset-type">
                          {assetTypeLabels[asset.type]}
                        </span>
                      </td>
                      <td className="num">
                        {formatCurrency(Number(asset.investedAmount))}
                      </td>
                      <td
                        className={`num ${
                          yieldVal > 0
                            ? 'income-text'
                            : yieldVal < 0
                              ? 'expense-text'
                              : ''
                        }`}
                      >
                        <strong>{formatSignedCurrency(yieldVal)}</strong>
                      </td>
                      <td
                        className={`num ${
                          asset.yieldPercentage > 0
                            ? 'income-text'
                            : asset.yieldPercentage < 0
                              ? 'expense-text'
                              : ''
                        }`}
                      >
                        {asset.yieldPercentage > 0 ? '+' : ''}
                        {asset.yieldPercentage.toFixed(2).replace('.', ',')}%
                      </td>
                      <td className="num">
                        <strong>
                          {formatCurrency(Number(asset.currentValue))}
                        </strong>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </article>

      <div className="investments-layout">
        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Novo investimento</h2>
              <p>Adicione um ativo com valor livre ou retirando de uma conta</p>
            </div>
            <span className="card-icon purple">+</span>
          </div>

          <form className="investment-form" onSubmit={handleCreateAsset}>
            <label>
              Nome do investimento
              <input
                type="text"
                placeholder="Ex.: Tesouro Selic, CDB Nubank, PETR4..."
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={100}
                required
              />
            </label>

            <div className="goal-form-row">
              <label>
                Tipo
                <select
                  value={type}
                  onChange={(event) => setType(event.target.value as AssetType)}
                >
                  <option value="FIXED_INCOME">Renda fixa</option>
                  <option value="STOCK">Ações</option>
                  <option value="REIT">Fundos Imobiliários</option>
                  <option value="ETF">ETF</option>
                  <option value="FUND">Fundos</option>
                  <option value="CRYPTO">Criptomoedas</option>
                  <option value="OTHER">Outros</option>
                </select>
              </label>

              <label>
                Código / Ticker (opcional)
                <input
                  type="text"
                  placeholder="Ex.: PETR4, HGLG11"
                  value={ticker}
                  onChange={(event) => setTicker(event.target.value)}
                  maxLength={20}
                />
              </label>
            </div>

            <div className="goal-form-row">
              <label>
                Valor inicial (R$, opcional)
                <input
                  type="number"
                  min="0"
                  max="999999999999.99"
                  step="0.01"
                  placeholder="0,00"
                  value={initialAmount}
                  onChange={(event) => setInitialAmount(event.target.value)}
                />
              </label>

              <label>
                Data do aporte
                <input
                  type="date"
                  value={initialDate}
                  onChange={(event) => setInitialDate(event.target.value)}
                />
              </label>
            </div>

            {Number(initialAmount) > 0 && (
              <>
                <label>
                  De onde vem esse valor?
                  <div className="investment-source-toggle">
                    <button
                      type="button"
                      className={`source-toggle-btn ${
                        initialSource === 'free' ? 'active' : ''
                      }`}
                      onClick={() => setInitialSource('free')}
                    >
                      Valor livre (sem conta)
                    </button>
                    <button
                      type="button"
                      className={`source-toggle-btn ${
                        initialSource === 'account' ? 'active' : ''
                      }`}
                      onClick={() => setInitialSource('account')}
                      disabled={accounts.length === 0}
                    >
                      Retirar de uma conta
                    </button>
                  </div>
                </label>

                {initialSource === 'account' && accounts.length > 0 && (
                  <label>
                    Escolher conta
                    <select
                      value={initialAccountId}
                      onChange={(event) =>
                        setInitialAccountId(event.target.value)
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
                )}
              </>
            )}

            <label>
              Observação (opcional)
              <input
                type="text"
                placeholder="Ex.: 100% CDI, liquidez diária..."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
              />
            </label>

            {error && <div className="auth-error">{error}</div>}
            {success && <div className="account-success">{success}</div>}

            <button
              type="submit"
              className="account-submit"
              disabled={savingAsset}
            >
              {savingAsset ? 'Salvando...' : 'Cadastrar investimento'}
            </button>
          </form>
        </article>

        <article className="panel">
          <div className="panel-header">
            <div>
              <h2>Meus investimentos</h2>
              <p>
                {assets.length}{' '}
                {assets.length === 1
                  ? 'investimento ativo'
                  : 'investimentos ativos'}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="simple-empty">Carregando investimentos...</div>
          ) : assets.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">↗</div>
              <strong>Nenhum investimento cadastrado</strong>
              <span>
                Cadastre seu primeiro investimento ao lado para acompanhar
                aportes e rendimentos.
              </span>
            </div>
          ) : (
            <div className="investments-list">
              {assets.map((asset) => {
                const investedVal = Number(asset.investedAmount)
                const yieldVal = Number(asset.totalYield)
                const currentVal = Number(asset.currentValue)

                const isInvesting =
                  activeAction?.assetId === asset.id &&
                  activeAction.mode === 'invest'
                const isRecordingYield =
                  activeAction?.assetId === asset.id &&
                  activeAction.mode === 'yield'
                const isRedeeming =
                  activeAction?.assetId === asset.id &&
                  activeAction.mode === 'redeem'

                return (
                  <div className="investment-card" key={asset.id}>
                    <div className="investment-card-header">
                      <div className="investment-card-title">
                        <strong>
                          {asset.name}
                          {asset.ticker && (
                            <span className="investment-ticker-tag">
                              {asset.ticker}
                            </span>
                          )}
                        </strong>
                        {asset.description && <p>{asset.description}</p>}
                      </div>

                      <span className="investment-type-pill">
                        {assetTypeLabels[asset.type]}
                      </span>
                    </div>

                    <div className="goal-metrics-row">
                      <div className="goal-metric-box">
                        <span>Investido</span>
                        <strong>{formatCurrency(investedVal)}</strong>
                      </div>
                      <div className="goal-metric-box">
                        <span>Rendeu</span>
                        <strong
                          className={
                            yieldVal > 0
                              ? 'saved'
                              : yieldVal < 0
                                ? 'expense-text'
                                : ''
                          }
                        >
                          {formatSignedCurrency(yieldVal)} (
                          {asset.yieldPercentage > 0 ? '+' : ''}
                          {asset.yieldPercentage.toFixed(1).replace('.', ',')}%)
                        </strong>
                      </div>
                      <div className="goal-metric-box">
                        <span>Total atual</span>
                        <strong>{formatCurrency(currentVal)}</strong>
                      </div>
                    </div>

                    <div className="goal-card-actions">
                      <button
                        type="button"
                        className="goal-btn contribute"
                        onClick={() => openActionPanel(asset.id, 'invest')}
                      >
                        + Investir
                      </button>

                      <button
                        type="button"
                        className="goal-btn statement"
                        onClick={() => openActionPanel(asset.id, 'yield')}
                      >
                        + Rendimento
                      </button>

                      {Number(asset.dividends) > 0 &&
                        (confirmResetYieldId === asset.id ? (
                          <>
                            <button
                              type="button"
                              className="goal-btn confirm-delete"
                              onClick={() => void handleResetYield(asset.id)}
                              disabled={resettingYieldId === asset.id}
                            >
                              {resettingYieldId === asset.id
                                ? 'Resetando...'
                                : 'Confirmar reset'}
                            </button>
                            <button
                              type="button"
                              className="goal-btn"
                              onClick={() => setConfirmResetYieldId(null)}
                              disabled={resettingYieldId === asset.id}
                            >
                              Não
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="goal-btn delete"
                            onClick={() => {
                              setConfirmResetYieldId(asset.id)
                              setConfirmDeleteId(null)
                            }}
                            title="Zerar rendimentos lançados neste investimento"
                          >
                            Resetar rendimento
                          </button>
                        ))}

                      <button
                        type="button"
                        className="goal-btn withdraw"
                        onClick={() => openActionPanel(asset.id, 'redeem')}
                        disabled={investedVal <= 0}
                      >
                        ↩ Resgatar
                      </button>

                      {confirmDeleteId === asset.id ? (
                        <>
                          <button
                            type="button"
                            className="goal-btn confirm-delete"
                            onClick={() => void handleDeleteAsset(asset.id)}
                            disabled={deletingId === asset.id}
                          >
                            {deletingId === asset.id
                              ? 'Excluindo...'
                              : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            className="goal-btn"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === asset.id}
                          >
                            Não
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="goal-btn delete"
                          onClick={() => setConfirmDeleteId(asset.id)}
                        >
                          Excluir
                        </button>
                      )}
                    </div>

                    {(isInvesting || isRecordingYield || isRedeeming) && (
                      <div className="goal-movement-box">
                        <div className="goal-movement-header">
                          <strong>
                            {isInvesting
                              ? `Investir em "${asset.name}"`
                              : isRecordingYield
                                ? `Registrar rendimento de "${asset.name}"`
                                : `Resgatar de "${asset.name}"`}
                          </strong>

                          {isRedeeming && investedVal > 0 && (
                            <button
                              type="button"
                              className="goal-quick-fill"
                              onClick={() =>
                                setActionAmount(investedVal.toFixed(2))
                              }
                            >
                              Resgatar tudo ({formatCurrency(investedVal)})
                            </button>
                          )}
                        </div>

                        <form
                          className="goal-movement-form"
                          onSubmit={(event) =>
                            void handleSubmitAction(
                              event,
                              asset.id,
                              isInvesting
                                ? 'invest'
                                : isRecordingYield
                                  ? 'yield'
                                  : 'redeem',
                            )
                          }
                        >
                          {(isInvesting || isRedeeming) && (
                            <>
                              <label>
                                {isInvesting
                                  ? 'Origem do valor'
                                  : 'Destino do resgate'}
                                <div className="investment-source-toggle">
                                  <button
                                    type="button"
                                    className={`source-toggle-btn ${
                                      actionSource === 'free' ? 'active' : ''
                                    }`}
                                    onClick={() => setActionSource('free')}
                                  >
                                    Valor livre (sem conta)
                                  </button>
                                  <button
                                    type="button"
                                    className={`source-toggle-btn ${
                                      actionSource === 'account' ? 'active' : ''
                                    }`}
                                    onClick={() => setActionSource('account')}
                                    disabled={accounts.length === 0}
                                  >
                                    {isInvesting
                                      ? 'Retirar de uma conta'
                                      : 'Depositar em uma conta'}
                                  </button>
                                </div>
                              </label>

                              {actionSource === 'account' &&
                                accounts.length > 0 && (
                                  <label>
                                    Escolher conta
                                    <select
                                      value={actionAccountId}
                                      onChange={(event) =>
                                        setActionAccountId(event.target.value)
                                      }
                                      required
                                    >
                                      {accounts.map((acc) => (
                                        <option key={acc.id} value={acc.id}>
                                          {acc.name} (
                                          {formatCurrency(Number(acc.balance))})
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                )}
                            </>
                          )}

                          <div className="goal-form-row">
                            <label>
                              Valor (R$)
                              <input
                                type="number"
                                min="0.01"
                                max={isRedeeming ? investedVal : 999999999999.99}
                                step="0.01"
                                placeholder="0,00"
                                value={actionAmount}
                                onChange={(event) =>
                                  setActionAmount(event.target.value)
                                }
                                required
                              />
                            </label>

                            <label>
                              Data
                              <input
                                type="date"
                                value={actionDate}
                                onChange={(event) =>
                                  setActionDate(event.target.value)
                                }
                                required
                              />
                            </label>
                          </div>

                          <label>
                            Descrição (opcional)
                            <input
                              type="text"
                              placeholder={
                                isInvesting
                                  ? `Aporte em ${asset.name}`
                                  : isRecordingYield
                                    ? `Rendimento / dividendos de ${asset.name}`
                                    : `Resgate de ${asset.name}`
                              }
                              value={actionDescription}
                              onChange={(event) =>
                                setActionDescription(event.target.value)
                              }
                              maxLength={120}
                            />
                          </label>

                          {actionError && (
                            <div className="auth-error">{actionError}</div>
                          )}

                          <div className="transaction-form-actions">
                            <button
                              type="submit"
                              className="account-submit"
                              disabled={submittingAction}
                            >
                              {submittingAction
                                ? 'Salvando...'
                                : isInvesting
                                  ? 'Confirmar aporte'
                                  : isRecordingYield
                                    ? 'Registrar rendimento'
                                    : 'Confirmar resgate'}
                            </button>
                            <button
                              type="button"
                              className="transaction-cancel-edit"
                              onClick={() => setActiveAction(null)}
                              disabled={submittingAction}
                            >
                              Cancelar
                            </button>
                          </div>
                        </form>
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

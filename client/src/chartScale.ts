export function formatCompactCurrency(value: number): string {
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
  if (abs > 0 && abs < 10) {
    return `${sign}R$ ${abs.toFixed(2).replace('.', ',')}`
  }
  return `${sign}R$ ${Math.round(abs)}`
}

export type AdaptiveChartScale = {
  min: number
  max: number
  range: number
  ticks: number[]
  height: number
}

function buildTicks(min: number, max: number, steps = 4): number[] {
  const step = (max - min) / steps
  const ticks: number[] = []
  for (let i = steps; i >= 0; i--) {
    ticks.push(min + step * i)
  }
  return ticks
}

/**
 * Calcula escala Y adaptativa e altura elástica (150px a 380px) para gráficos de linha.
 * - Expande verticalmente quando há grande disparidade/amplitude entre os valores.
 * - Contrai quando os valores são iguais ou variam pouco.
 * - Aplica zoom no intervalo quando todos os valores são próximos entre si (evitando linha reta).
 */
export function computeAdaptiveLineChart(values: number[]): AdaptiveChartScale {
  if (values.length === 0) {
    return {
      min: 0,
      max: 100,
      range: 100,
      ticks: [100, 75, 50, 25, 0],
      height: 150,
    }
  }

  const actualMin = Math.min(...values)
  const actualMax = Math.max(...values)
  const spread = actualMax - actualMin

  if (spread === 0) {
    if (actualMax === 0) {
      return {
        min: 0,
        max: 100,
        range: 100,
        ticks: [100, 75, 50, 25, 0],
        height: 150,
      }
    }

    const min = actualMax > 0 ? 0 : actualMax * 2
    const max = actualMax > 0 ? actualMax * 2 : 0
    return {
      min,
      max,
      range: max - min,
      ticks: buildTicks(min, max),
      height: 150,
    }
  }

  const positiveValues = values.filter((v) => v > 0)
  const minPositive =
    positiveValues.length > 0 ? Math.min(...positiveValues) : 0

  // Mede a intensidade da diferença (tanto em magnitude absoluta quanto em razão entre menor/maior)
  const logSpreadFactor = Math.min(1, Math.log10(Math.max(1, spread)) / 6)
  const ratioFactor =
    minPositive > 0 && actualMax > minPositive
      ? Math.min(1, Math.log10(actualMax / minPositive) / 3.5)
      : actualMax > 0 && actualMin <= 0
        ? Math.min(1, Math.log10(Math.max(1, actualMax)) / 5)
        : 0

  const intensity = Math.min(1, Math.max(logSpreadFactor, ratioFactor))
  const height = Math.round(160 + intensity * 220) // 160px (pequena diferença) -> 380px (diferença gigante)

  // Domínio Y: se a variação for pequena em relação ao valor base, faz zoom no intervalo;
  // se a diferença for grande, ancora em 0 com margem enxuta de 8% (sem achatar!)
  let min: number
  let max: number

  if (actualMin > 0 && spread / actualMax < 0.45) {
    min = Math.max(0, actualMin - spread * 0.22)
    max = actualMax + spread * 0.22
  } else {
    min = actualMin < 0 ? actualMin - spread * 0.08 : 0
    max = actualMax > 0 ? actualMax + spread * 0.08 : 0
  }

  const range = Math.max(max - min, 1)
  return {
    min,
    max,
    range,
    ticks: buildTicks(min, max),
    height,
  }
}

/**
 * Calcula escala Y e altura elástica (170px a 380px) para gráficos de barras (Receitas x Despesas).
 * Quando há um valor baixo e um gigantesco lado a lado, o gráfico expande verticalmente
 * para deixar a diferença proporcional bem mais ilustrativa.
 */
export function computeAdaptiveBarChart(values: number[]): AdaptiveChartScale {
  const positive = values.filter((v) => v > 0)
  const maxVal = positive.length > 0 ? Math.max(...positive) : 0

  if (maxVal === 0) {
    return {
      min: 0,
      max: 100,
      range: 100,
      ticks: [100, 75, 50, 25, 0],
      height: 170,
    }
  }

  const minPositive = Math.min(...positive)
  const spread = maxVal - minPositive

  const ratioFactor =
    positive.length > 1 && maxVal > minPositive
      ? Math.min(1, Math.log10(maxVal / minPositive) / 3)
      : 0
  const magnitudeFactor = Math.min(1, Math.log10(Math.max(1, maxVal)) / 6)
  const spreadFactor =
    spread > 0 ? Math.min(1, Math.log10(Math.max(1, spread)) / 5.5) : 0

  const intensity = Math.min(
    1,
    Math.max(ratioFactor, magnitudeFactor * 0.85, spreadFactor * 0.9),
  )
  const height = Math.round(170 + intensity * 210) // 170px -> 380px
  const max = maxVal * 1.08

  return {
    min: 0,
    max,
    range: max,
    ticks: buildTicks(0, max),
    height,
  }
}

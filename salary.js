const SALARY_DEFAULTS = {
  annualSalary: 55000,
  commissionPay: 0,
  commissionFrequency: "monthly",
  employeePension: 2750,
  salarySacrificePercent: 4.5,
  privateMedicalBenefit: 0,
  taxRegion: "rUK",
  taxYear: "2025_26"
};

const STRING_FIELDS = new Set(["commissionFrequency", "taxRegion", "taxYear"]);

const TAX_CONFIGS = {
  "2025_26": {
    rUK: {
      label: "England, Wales and Northern Ireland",
      personalAllowance: 12570,
      allowanceTaperStart: 100000,
      bands: [
        { width: 37700, rate: 0.2 },
        { width: 74870, rate: 0.4 },
        { width: Infinity, rate: 0.45 }
      ]
    },
    scotland: {
      label: "Scotland",
      personalAllowance: 12570,
      allowanceTaperStart: 100000,
      bands: [
        { width: 2827, rate: 0.19 },
        { width: 12094, rate: 0.2 },
        { width: 16171, rate: 0.21 },
        { width: 31338, rate: 0.42 },
        { width: 50140, rate: 0.45 },
        { width: Infinity, rate: 0.48 }
      ]
    }
  },
  "2026_27": {
    rUK: {
      label: "England, Wales and Northern Ireland",
      personalAllowance: 12570,
      allowanceTaperStart: 100000,
      bands: [
        { width: 37700, rate: 0.2 },
        { width: 74870, rate: 0.4 },
        { width: Infinity, rate: 0.45 }
      ]
    },
    scotland: {
      label: "Scotland",
      personalAllowance: 12570,
      allowanceTaperStart: 100000,
      bands: [
        { width: 3967, rate: 0.19 },
        { width: 12989, rate: 0.2 },
        { width: 14136, rate: 0.21 },
        { width: 31338, rate: 0.42 },
        { width: 50140, rate: 0.45 },
        { width: Infinity, rate: 0.48 }
      ]
    }
  }
};

const NI_CONFIGS = {
  "2025_26": {
    primaryThreshold: 12570,
    upperEarningsLimit: 50270,
    mainRate: 0.08,
    upperRate: 0.02
  },
  "2026_27": {
    primaryThreshold: 12570,
    upperEarningsLimit: 50270,
    mainRate: 0.08,
    upperRate: 0.02
  }
};

const COLORS = {
  takeHome: "#0d6a73",
  tax: "#ce6d4f",
  ni: "#c69b3f",
  pension: "#6a4c93",
  axis: "#5d6574",
  grid: "rgba(63, 72, 87, 0.12)"
};

const form = document.getElementById("salary-form");
const resetButton = document.getElementById("salary-reset-button");
const metricsGrid = document.getElementById("salary-metrics-grid");
const sacrificeChart = document.getElementById("salary-sacrifice-chart");
const breakdownList = document.getElementById("salary-breakdown-list");
const tableBody = document.getElementById("salary-table-body");
const suggestionsGrid = document.getElementById("salary-suggestions");
const SALARY_COOKIE_NAME = "retirecalc_salary";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function roundCurrency(value) {
  return Math.round(value);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0
  }).format(roundCurrency(value));
}

function formatCompactCurrency(value) {
  const abs = Math.abs(value);
  if (abs >= 1000) {
    return `£${(value / 1000).toFixed(0)}k`;
  }
  return formatCurrency(value);
}

function formatPercent(value) {
  return `${value.toFixed(1)}%`;
}

function getCommissionMultiplier(frequency) {
  switch (frequency) {
    case "quarterly":
      return 4;
    case "annual":
      return 1;
    case "monthly":
    default:
      return 12;
  }
}

function formatFrequencyLabel(frequency) {
  switch (frequency) {
    case "quarterly":
      return "Quarterly";
    case "annual":
      return "Annual";
    case "monthly":
    default:
      return "Monthly";
  }
}

function setCookie(name, value) {
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${COOKIE_MAX_AGE}; path=/; SameSite=Lax`;
}

function getCookie(name) {
  const prefix = `${name}=`;
  const parts = document.cookie.split("; ").find((part) => part.startsWith(prefix));
  return parts ? decodeURIComponent(parts.slice(prefix.length)) : null;
}

function saveSalaryValues() {
  const values = Object.fromEntries(new FormData(form).entries());
  setCookie(SALARY_COOKIE_NAME, JSON.stringify(values));
}

function loadSalaryValues() {
  const saved = getCookie(SALARY_COOKIE_NAME);
  if (!saved) {
    return false;
  }

  try {
    const values = JSON.parse(saved);
    Object.entries(values).forEach(([key, value]) => {
      const element = form.elements.namedItem(key);
      if (element) {
        element.value = value;
      }
    });
    return true;
  } catch {
    return false;
  }
}

function getInputs() {
  const data = new FormData(form);
  const values = {};

  for (const [key, rawValue] of data.entries()) {
    values[key] = STRING_FIELDS.has(key) ? rawValue : Number(rawValue);
  }

  const annualSalary = Math.max(0, values.annualSalary || 0);
  const commissionFrequency = values.commissionFrequency || SALARY_DEFAULTS.commissionFrequency;
  const commissionPay = Math.max(0, values.commissionPay || 0);
  const annualCommission = commissionPay * getCommissionMultiplier(commissionFrequency);
  const salarySacrificePercent = clamp(values.salarySacrificePercent || 0, 0, 100);
  const salarySacrifice = annualSalary * (salarySacrificePercent / 100);
  const remainingSalary = Math.max(annualSalary - salarySacrifice, 0);
  const employeePension = clamp(values.employeePension || 0, 0, remainingSalary);
  const privateMedicalBenefit = Math.max(0, values.privateMedicalBenefit || 0);

  return {
    annualSalary,
    commissionPay,
    commissionFrequency,
    annualCommission,
    salarySacrificePercent,
    salarySacrifice,
    employeePension,
    privateMedicalBenefit,
    taxRegion: values.taxRegion || SALARY_DEFAULTS.taxRegion,
    taxYear: values.taxYear || SALARY_DEFAULTS.taxYear
  };
}

function calculateIncomeTax(taxableIncome, config) {
  const taperReduction = taxableIncome > config.allowanceTaperStart ? (taxableIncome - config.allowanceTaperStart) / 2 : 0;
  const personalAllowance = Math.max(config.personalAllowance - taperReduction, 0);
  let remaining = Math.max(taxableIncome - personalAllowance, 0);
  let tax = 0;

  for (const band of config.bands) {
    if (remaining <= 0) {
      break;
    }

    const bandAmount = Math.min(remaining, band.width);
    tax += bandAmount * band.rate;
    remaining -= bandAmount;
  }

  return {
    tax,
    personalAllowance
  };
}

function calculateEmployeeNI(niablePay, config) {
  if (niablePay <= config.primaryThreshold) {
    return 0;
  }

  const mainBandEarnings = Math.min(niablePay, config.upperEarningsLimit) - config.primaryThreshold;
  const upperBandEarnings = Math.max(niablePay - config.upperEarningsLimit, 0);

  return Math.max(mainBandEarnings, 0) * config.mainRate + upperBandEarnings * config.upperRate;
}

function calculateSalaryFromInputs(inputs) {
  const taxConfig = TAX_CONFIGS[inputs.taxYear]?.[inputs.taxRegion] || TAX_CONFIGS[SALARY_DEFAULTS.taxYear].rUK;
  const niConfig = NI_CONFIGS[inputs.taxYear] || NI_CONFIGS[SALARY_DEFAULTS.taxYear];

  const grossCashEarnings = inputs.annualSalary + inputs.annualCommission;
  const taxableCashPay = Math.max(grossCashEarnings - inputs.salarySacrifice - inputs.employeePension, 0);
  const taxablePay = taxableCashPay + inputs.privateMedicalBenefit;
  const niablePay = Math.max(grossCashEarnings - inputs.salarySacrifice, 0);
  const taxResult = calculateIncomeTax(taxablePay, taxConfig);
  const taxWithoutBenefit = calculateIncomeTax(taxableCashPay, taxConfig);
  const employeeNI = calculateEmployeeNI(niablePay, niConfig);
  const takeHomePay = Math.max(
    grossCashEarnings - inputs.salarySacrifice - inputs.employeePension - taxResult.tax - employeeNI,
    0
  );
  const totalPensionFunding = inputs.employeePension + inputs.salarySacrifice;

  return {
    inputs,
    taxConfig,
    niConfig,
    taxRegionLabel: taxConfig.label,
    personalAllowance: taxResult.personalAllowance,
    grossCashEarnings,
    taxableCashPay,
    taxablePay,
    niablePay,
    incomeTax: taxResult.tax,
    privateMedicalTaxDue: Math.max(taxResult.tax - taxWithoutBenefit.tax, 0),
    employeeNI,
    takeHomePay,
    totalPensionFunding,
    effectiveTaxRate: grossCashEarnings > 0 ? ((taxResult.tax + employeeNI) / grossCashEarnings) * 100 : 0
  };
}

function calculateSalary() {
  return calculateSalaryFromInputs(getInputs());
}

function buildMetricCards(result) {
  const metrics = [
    {
      title: "Take-home pay",
      value: formatCurrency(result.takeHomePay),
      detail: `${formatPercent(result.effectiveTaxRate)} of gross earnings lost to tax and NI`
    },
    {
      title: "Income tax",
      value: formatCurrency(result.incomeTax),
      detail: result.taxRegionLabel
    },
    {
      title: "Employee NI",
      value: formatCurrency(result.employeeNI),
      detail: "Category A estimate"
    },
    {
      title: "Pension funding",
      value: formatCurrency(result.totalPensionFunding),
      detail: `Employee pension plus ${formatPercent(result.inputs.salarySacrificePercent)} salary sacrifice`
    }
  ];

  metricsGrid.innerHTML = metrics
    .map(
      (metric) => `
        <article class="metric-card">
          <h3>${metric.title}</h3>
          <strong>${metric.value}</strong>
          <p>${metric.detail}</p>
        </article>
      `
    )
    .join("");
}

function getGrossTaxThresholds(taxConfig, taxRegion) {
  const labelsByRegion = {
    rUK: ["Higher-rate threshold", "Additional-rate threshold"],
    scotland: ["Basic-rate threshold", "Intermediate-rate threshold", "Higher-rate threshold", "Advanced-rate threshold", "Top-rate threshold"]
  };
  const thresholds = [];
  let cumulative = taxConfig.personalAllowance;

  taxConfig.bands
    .filter((band) => Number.isFinite(band.width))
    .forEach((band, index) => {
      cumulative += band.width;
      thresholds.push({
        label: labelsByRegion[taxRegion]?.[index] || `Tax threshold ${index + 1}`,
        income: cumulative
      });
    });

  return thresholds;
}

function buildSuggestions(result) {
  const suggestions = [];
  const marginalStep = 100;
  const lowerTaxablePay = Math.max(result.taxablePay - marginalStep, 0);
  const lowerNiablePay = Math.max(result.niablePay - marginalStep, 0);
  const taxSaved = result.incomeTax - calculateIncomeTax(lowerTaxablePay, result.taxConfig).tax;
  const niSaved = result.employeeNI - calculateEmployeeNI(lowerNiablePay, result.niConfig);
  const takeHomeReduction = marginalStep - taxSaved - niSaved;

  suggestions.push({
    title: "Marginal salary sacrifice effect",
    detail: `The next ${formatCurrency(marginalStep)} of salary sacrifice would likely reduce take-home pay by about ${formatCurrency(
      takeHomeReduction
    )} while adding ${formatCurrency(marginalStep)} to pension funding, because it avoids about ${formatCurrency(
      taxSaved
    )} of income tax and ${formatCurrency(niSaved)} of employee NI.`
  });

  if (result.taxablePay > result.taxConfig.allowanceTaperStart) {
    const excess = result.taxablePay - result.taxConfig.allowanceTaperStart;
    const restoredAllowance = Math.min(excess / 2, result.taxConfig.personalAllowance);
    suggestions.push({
      title: "Personal allowance taper",
      detail: `The personal allowance is reduced by £1 for every £2 earned over ${formatCurrency(
        result.taxConfig.allowanceTaperStart
      )}. Extra salary sacrifice of about ${formatCurrency(excess)} would bring taxable pay back to ${formatCurrency(
        result.taxConfig.allowanceTaperStart
      )} and restore about ${formatCurrency(restoredAllowance)} of personal allowance.`
    });
  } else {
    const thresholdsBelowCurrentPay = getGrossTaxThresholds(result.taxConfig, result.inputs.taxRegion).filter(
      (threshold) => result.taxablePay > threshold.income
    );
    const nearestThreshold = thresholdsBelowCurrentPay[thresholdsBelowCurrentPay.length - 1];

    if (nearestThreshold) {
      const amountToThreshold = result.taxablePay - nearestThreshold.income;
      suggestions.push({
        title: nearestThreshold.label,
        detail: `Additional salary sacrifice of about ${formatCurrency(amountToThreshold)} would bring taxable pay down to ${formatCurrency(
          nearestThreshold.income
        )}, taking the top slice of income out of that band.`
      });
    }
  }

  if (result.niablePay > result.niConfig.upperEarningsLimit) {
    suggestions.push({
      title: "National Insurance above the upper earnings limit",
      detail: `Because NI-able pay is above ${formatCurrency(
        result.niConfig.upperEarningsLimit
      )}, further salary sacrifice is currently saving employee NI at 2% rather than 8%. The main benefit at this point comes from income tax relief and pension funding.`
    });
  } else if (result.niablePay > result.niConfig.primaryThreshold) {
    suggestions.push({
      title: "National Insurance in the main band",
      detail: `Because NI-able pay is between ${formatCurrency(result.niConfig.primaryThreshold)} and ${formatCurrency(
        result.niConfig.upperEarningsLimit
      )}, salary sacrifice is currently reducing employee NI at the main 8% rate as well as reducing income tax.`
    });
  }

  suggestionsGrid.innerHTML = suggestions
    .slice(0, 3)
    .map(
      (suggestion) => `
        <article class="suggestion-card">
          <strong>${suggestion.title}</strong>
          <p>${suggestion.detail}</p>
        </article>
      `
    )
    .join("");
}

function buildBreakdownList(result) {
  const commissionLabel = formatFrequencyLabel(result.inputs.commissionFrequency);
  const rows = [
    { label: "Gross salary", value: result.inputs.annualSalary },
    { label: `Commission (${commissionLabel})`, value: result.inputs.annualCommission },
    { label: "Less salary sacrifice", value: -result.inputs.salarySacrifice },
    { label: "Less employee pension contribution", value: -result.inputs.employeePension },
    { label: "Taxable cash pay", value: result.taxableCashPay },
    { label: "Private medical taxable value", value: result.inputs.privateMedicalBenefit },
    { label: "Total taxable pay", value: result.taxablePay },
    { label: "Income tax", value: -result.incomeTax },
    { label: "Private medical tax due", value: -result.privateMedicalTaxDue },
    { label: "Employee National Insurance", value: -result.employeeNI },
    { label: "Net take-home pay", value: result.takeHomePay }
  ];

  breakdownList.innerHTML = rows
    .map(
      (row) => `
        <div class="breakdown-row">
          <span>${row.label}</span>
          <strong>${row.value < 0 ? `-${formatCurrency(Math.abs(row.value))}` : formatCurrency(row.value)}</strong>
        </div>
      `
    )
    .join("");
}

function buildMonthlyTable(result) {
  const commissionLabel = formatFrequencyLabel(result.inputs.commissionFrequency);
  const rows = [
    ["Gross salary", result.inputs.annualSalary],
    [`Commission (${commissionLabel})`, result.inputs.annualCommission],
    ["Salary sacrifice", result.inputs.salarySacrifice],
    ["Employee pension", result.inputs.employeePension],
    ["Private medical taxable value", result.inputs.privateMedicalBenefit],
    ["Taxable pay", result.taxablePay],
    ["Private medical tax due", result.privateMedicalTaxDue],
    ["Income tax", result.incomeTax],
    ["Employee NI", result.employeeNI],
    ["Take-home pay", result.takeHomePay]
  ];

  tableBody.innerHTML = rows
    .map(
      ([label, annual]) => `
        <tr>
          <td>${label}</td>
          <td>${formatCurrency(annual)}</td>
          <td>${formatCurrency(annual / 12)}</td>
        </tr>
      `
    )
    .join("");
}

function buildSacrificeSensitivityData(inputs) {
  const maxPercent = Math.max(20, Math.min(100, Math.ceil(inputs.salarySacrificePercent / 5) * 5 + 10));
  const step = maxPercent <= 20 ? 1 : maxPercent <= 40 ? 2 : 5;
  const points = [];

  for (let percent = 0; percent <= maxPercent; percent += step) {
    const result = calculateSalaryFromInputs({
      ...inputs,
      salarySacrificePercent: percent,
      salarySacrifice: inputs.annualSalary * (percent / 100)
    });

    points.push({
      percent,
      takeHomePay: result.takeHomePay,
      incomeTax: result.incomeTax,
      employeeNI: result.employeeNI,
      pensionFunding: result.totalPensionFunding
    });
  }

  if (points[points.length - 1]?.percent !== maxPercent) {
    const result = calculateSalaryFromInputs({
      ...inputs,
      salarySacrificePercent: maxPercent,
      salarySacrifice: inputs.annualSalary * (maxPercent / 100)
    });
    points.push({
      percent: maxPercent,
      takeHomePay: result.takeHomePay,
      incomeTax: result.incomeTax,
      employeeNI: result.employeeNI,
      pensionFunding: result.totalPensionFunding
    });
  }

  return points;
}

function buildStackedAreaPath(points, lowerKey, upperKey, xScale, yScale, lowerOverride = null, upperOverride = null) {
  const topPath = points
    .map((point, index) => {
      const x = xScale(point.percent);
      const y = yScale(upperOverride ? upperOverride(point) : point[upperKey]);
      return `${index === 0 ? "M" : "L"} ${x} ${y}`;
    })
    .join(" ");

  const bottomPath = [...points]
    .reverse()
    .map((point) => {
      const x = xScale(point.percent);
      const y = yScale(lowerOverride ? lowerOverride(point) : point[lowerKey]);
      return `L ${x} ${y}`;
    })
    .join(" ");

  return `${topPath} ${bottomPath} Z`;
}

function drawSacrificeImpactChart(result) {
  const points = buildSacrificeSensitivityData(result.inputs);
  const width = 900;
  const height = 340;
  const padding = { top: 20, right: 24, bottom: 54, left: 74 };
  const maxPercent = points[points.length - 1]?.percent || 20;
  const total = Math.max(result.grossCashEarnings, 1);
  const xScale = (value) => padding.left + (value / Math.max(maxPercent, 1)) * (width - padding.left - padding.right);
  const yScale = (value) => height - padding.bottom - (value / total) * (height - padding.top - padding.bottom);

  const enrichedPoints = points.map((point) => ({
    ...point,
    stackTakeHome: point.takeHomePay,
    stackTax: point.takeHomePay + point.incomeTax,
    stackNI: point.takeHomePay + point.incomeTax + point.employeeNI,
    stackPension: point.takeHomePay + point.incomeTax + point.employeeNI + point.pensionFunding
  }));

  const gridLines = [];
  for (let i = 0; i <= 5; i += 1) {
    const value = (total / 5) * i;
    const y = yScale(value);
    gridLines.push(
      `<line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="${COLORS.grid}" />` +
        `<text x="${padding.left - 12}" y="${y + 4}" text-anchor="end" fill="${COLORS.axis}" font-size="12">${formatCompactCurrency(value)}</text>`
    );
  }

  const xTicks = enrichedPoints
    .filter((point, index) => enrichedPoints.length <= 12 || index % 2 === 0 || point.percent === result.inputs.salarySacrificePercent)
    .map((point) => {
      const x = xScale(point.percent);
      return `
        <line x1="${x}" y1="${height - padding.bottom}" x2="${x}" y2="${padding.top}" stroke="${COLORS.grid}" />
        <text x="${x}" y="${height - 16}" text-anchor="middle" fill="${COLORS.axis}" font-size="12">${point.percent.toFixed(point.percent % 1 === 0 ? 0 : 1)}%</text>
      `;
    })
    .join("");

  const areaTakeHome = buildStackedAreaPath(enrichedPoints, "stackZero", "stackTakeHome", xScale, yScale, () => 0, (point) => point.stackTakeHome);
  const areaTax = buildStackedAreaPath(enrichedPoints, "stackTakeHome", "stackTax", xScale, yScale, (point) => point.stackTakeHome, (point) => point.stackTax);
  const areaNI = buildStackedAreaPath(enrichedPoints, "stackTax", "stackNI", xScale, yScale, (point) => point.stackTax, (point) => point.stackNI);
  const areaPension = buildStackedAreaPath(enrichedPoints, "stackNI", "stackPension", xScale, yScale, (point) => point.stackNI, (point) => point.stackPension);

  const selectedX = xScale(result.inputs.salarySacrificePercent);

  sacrificeChart.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Salary sacrifice sensitivity chart">
      <rect x="0" y="0" width="${width}" height="${height}" rx="24" fill="rgba(255,255,255,0.44)" />
      ${gridLines.join("")}
      ${xTicks}
      <path d="${areaTakeHome}" fill="rgba(13,106,115,0.78)" stroke="${COLORS.takeHome}" stroke-width="2" />
      <path d="${areaTax}" fill="rgba(206,109,79,0.72)" stroke="${COLORS.tax}" stroke-width="2" />
      <path d="${areaNI}" fill="rgba(198,155,63,0.76)" stroke="${COLORS.ni}" stroke-width="2" />
      <path d="${areaPension}" fill="rgba(106,76,147,0.68)" stroke="${COLORS.pension}" stroke-width="2" />
      <line x1="${selectedX}" y1="${padding.top}" x2="${selectedX}" y2="${height - padding.bottom}" stroke="rgba(31,36,48,0.32)" stroke-dasharray="6 6" />
      <text x="${selectedX + 8}" y="${padding.top + 14}" fill="${COLORS.axis}" font-size="12">Current ${formatPercent(result.inputs.salarySacrificePercent)}</text>
      <line x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${height - padding.bottom}" stroke="${COLORS.axis}" />
      <line x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${height - padding.bottom}" stroke="${COLORS.axis}" />
    </svg>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:${COLORS.takeHome}"></span>Take-home pay</span>
      <span class="legend-item"><span class="legend-swatch" style="background:${COLORS.tax}"></span>Income tax</span>
      <span class="legend-item"><span class="legend-swatch" style="background:${COLORS.ni}"></span>Employee NI</span>
      <span class="legend-item"><span class="legend-swatch" style="background:${COLORS.pension}"></span>Pension funding</span>
    </div>
  `;
}

function updateSalaryCalculator() {
  const result = calculateSalary();
  buildMetricCards(result);
  buildSuggestions(result);
  buildBreakdownList(result);
  buildMonthlyTable(result);
  drawSacrificeImpactChart(result);
  saveSalaryValues();
}

function resetDefaults() {
  Object.entries(SALARY_DEFAULTS).forEach(([key, value]) => {
    const element = form.elements.namedItem(key);
    if (element) {
      element.value = value;
    }
  });

  updateSalaryCalculator();
}

form.addEventListener("input", updateSalaryCalculator);
form.addEventListener("change", updateSalaryCalculator);
resetButton.addEventListener("click", resetDefaults);

if (loadSalaryValues()) {
  updateSalaryCalculator();
} else {
  resetDefaults();
}

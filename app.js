const DEFAULTS = {
  personOneDob: "1986-01-01",
  retirementAge: 67,
  partnerRetirementAge: 67,
  endAge: 95,
  statePensionAge: 67,
  currentPot: 180000,
  personTwoDob: "1988-01-01",
  partnerPot: 120000,
  personOneGender: "female",
  personTwoGender: "male",
  annualContribution: 12000,
  otherSavings: 25000,
  lumpSumPercent: 25,
  targetIncome: 36000,
  statePensionIncome: 11500,
  otherIncome: 0,
  preGrowth: 5.5,
  postGrowth: 4.5,
  fees: 0.6,
  householdMode: "single",
  taxRegion: "rUK",
  taxYear: "2025_26",
  taxThresholdMode: "frozen",
  longRunInflation: 2.0,
  longRunEarnings: 2.4
};

const STRING_FIELDS = new Set([
  "householdMode",
  "taxRegion",
  "taxYear",
  "taxThresholdMode",
  "personOneDob",
  "personTwoDob",
  "personOneGender",
  "personTwoGender"
]);

const SCENARIOS = [
  { key: "cautious", label: "Cautious", tone: "cautious", growthShift: -1.6, incomeShift: -0.06 },
  { key: "expected", label: "Expected", tone: "expected", growthShift: 0, incomeShift: 0 },
  { key: "optimistic", label: "Optimistic", tone: "optimistic", growthShift: 1.4, incomeShift: 0.03 }
];

const OBR_BASELINES = {
  "2025_26": {
    label: "2025/26",
    startYear: 2025,
    inflation: [3.4, 2.0, 1.9, 2.0, 2.0, 2.0],
    earnings: [4.6, 3.2, 2.2, 2.1, 2.3, 2.4],
    tripleLock: [4.8, 3.7, 2.5, 2.5, 2.5, 2.5]
  },
  "2026_27": {
    label: "2026/27",
    startYear: 2026,
    inflation: [2.0, 1.9, 2.0, 2.0, 2.0],
    earnings: [3.2, 2.2, 2.1, 2.3, 2.4],
    tripleLock: [3.7, 2.5, 2.5, 2.5, 2.5]
  }
};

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

const COLORS = {
  cautious: "#c69b3f",
  expected: "#0d6a73",
  optimistic: "#ce6d4f",
  taxedIncome: "#0d6a73",
  savingsIncome: "#ce6d4f",
  potentialIncome: "#6f4bb3",
  grid: "rgba(63, 72, 87, 0.12)",
  axis: "#5d6574",
  shortfall: "#9c4b33"
};

const form = document.getElementById("planner-form");
const resetButton = document.getElementById("reset-button");
const metricsGrid = document.getElementById("metrics-grid");
const scenarioGrid = document.getElementById("scenario-grid");
const obrGrid = document.getElementById("obr-grid");
const balanceChart = document.getElementById("balance-chart");
const timelineBody = document.getElementById("timeline-body");
const ageColumnHeading = document.getElementById("age-column-heading");
const householdModeField = form.elements.namedItem("householdMode");
const PLANNER_COOKIE_NAME = "retirecalc_planner";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function parseIsoDate(value) {
  if (typeof value !== "string") {
    return null;
  }
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function calculateAgeOnDate(dob, referenceDate) {
  let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    referenceDate.getUTCMonth() < dob.getUTCMonth() ||
    (referenceDate.getUTCMonth() === dob.getUTCMonth() && referenceDate.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) {
    age -= 1;
  }
  return age;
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
  if (abs >= 1000000) {
    return `£${(value / 1000000).toFixed(1)}m`;
  }
  if (abs >= 1000) {
    return `£${(value / 1000).toFixed(0)}k`;
  }
  return formatCurrency(value);
}

function formatPercent(value) {
  return `${value.toFixed(1)}%`;
}

function setCookie(name, value) {
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${COOKIE_MAX_AGE}; path=/; SameSite=Lax`;
}

function getCookie(name) {
  const prefix = `${name}=`;
  const parts = document.cookie.split("; ").find((part) => part.startsWith(prefix));
  return parts ? decodeURIComponent(parts.slice(prefix.length)) : null;
}

function savePlannerValues() {
  const values = Object.fromEntries(new FormData(form).entries());
  setCookie(PLANNER_COOKIE_NAME, JSON.stringify(values));
}

function loadPlannerValues() {
  const saved = getCookie(PLANNER_COOKIE_NAME);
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

function syncHouseholdModeUi(mode) {
  const isCouple = mode === "couple";
  form.classList.toggle("is-couple", isCouple);
  form.dataset.householdMode = mode;
  document.querySelectorAll(".couple-only").forEach((element) => {
    element.setAttribute("aria-hidden", String(!isCouple));
  });

  document.querySelectorAll("[data-single-label][data-couple-label]").forEach((element) => {
    element.textContent = mode === "couple" ? element.dataset.coupleLabel : element.dataset.singleLabel;
  });

  if (ageColumnHeading) {
    ageColumnHeading.textContent = mode === "couple" ? "Ages" : "Age";
  }
}

function getInputs() {
  const data = new FormData(form);
  const values = {};

  for (const [key, rawValue] of data.entries()) {
    values[key] = STRING_FIELDS.has(key) ? rawValue : Number(rawValue);
  }

  const householdMode = values.householdMode || DEFAULTS.householdMode;
  const referenceDate = new Date();
  const personOneDobValue = values.personOneDob || DEFAULTS.personOneDob;
  const personTwoDobValue = values.personTwoDob || DEFAULTS.personTwoDob;
  const personOneDob = parseIsoDate(personOneDobValue) || parseIsoDate(DEFAULTS.personOneDob);
  const personTwoDob = parseIsoDate(personTwoDobValue) || parseIsoDate(DEFAULTS.personTwoDob);
  const currentAge = clamp(calculateAgeOnDate(personOneDob, referenceDate), 18, 75);
  const partnerAge = clamp(calculateAgeOnDate(personTwoDob, referenceDate), 18, 75);
  const retirementAge = clamp(values.retirementAge || DEFAULTS.retirementAge, currentAge + 1, 80);
  const partnerRetirementAge = clamp(
    values.partnerRetirementAge || DEFAULTS.partnerRetirementAge,
    partnerAge + 1,
    80
  );
  const latestRetirementAge = householdMode === "couple" ? Math.max(retirementAge, partnerRetirementAge) : retirementAge;
  const endAge = clamp(values.endAge || DEFAULTS.endAge, latestRetirementAge + 1, 100);
  const statePensionAge = clamp(values.statePensionAge || DEFAULTS.statePensionAge, 60, 80);
  const people =
    householdMode === "couple"
      ? [
          {
            key: "personOne",
            label: "Person 1",
            age: currentAge,
            retirementAge,
            gender: values.personOneGender || DEFAULTS.personOneGender,
            currentPot: Math.max(0, values.currentPot || 0)
          },
          {
            key: "personTwo",
            label: "Person 2",
            age: partnerAge,
            retirementAge: partnerRetirementAge,
            gender: values.personTwoGender || DEFAULTS.personTwoGender,
            currentPot: Math.max(0, values.partnerPot || 0)
          }
        ]
      : [
          {
            key: "personOne",
            label: "Person 1",
            age: currentAge,
            retirementAge,
            gender: values.personOneGender || DEFAULTS.personOneGender,
            currentPot: Math.max(0, values.currentPot || 0)
          }
        ];
  const householdRetirementOffset = Math.max(...people.map((person) => Math.max(person.retirementAge - person.age, 0)));
  const finalProjectionOffset = Math.max(...people.map((person) => Math.max(endAge - person.age, 0)));

  return {
    ...values,
    currentAge,
    partnerAge,
    retirementAge,
    partnerRetirementAge,
    endAge,
    statePensionAge,
    currentPot: Math.max(0, values.currentPot || 0),
    partnerPot: Math.max(0, values.partnerPot || 0),
    annualContribution: Math.max(0, values.annualContribution || 0),
    otherSavings: Math.max(0, values.otherSavings || 0),
    lumpSumPercent: clamp(values.lumpSumPercent || 0, 0, 25),
    targetIncome: Math.max(0, values.targetIncome || 0),
    statePensionIncome: Math.max(0, values.statePensionIncome || 0),
    otherIncome: Math.max(0, values.otherIncome || 0),
    preGrowth: clamp(values.preGrowth || 0, 0, 12),
    postGrowth: clamp(values.postGrowth || 0, 0, 12),
    fees: clamp(values.fees || 0, 0, 5),
    householdMode,
    personOneDob: personOneDobValue,
    personTwoDob: personTwoDobValue,
    personOneGender: values.personOneGender || DEFAULTS.personOneGender,
    personTwoGender: values.personTwoGender || DEFAULTS.personTwoGender,
    taxRegion: values.taxRegion || DEFAULTS.taxRegion,
    taxYear: values.taxYear || DEFAULTS.taxYear,
    taxThresholdMode: values.taxThresholdMode || DEFAULTS.taxThresholdMode,
    longRunInflation: clamp(values.longRunInflation || DEFAULTS.longRunInflation, 0, 10),
    longRunEarnings: clamp(values.longRunEarnings || DEFAULTS.longRunEarnings, 0, 10),
    people,
    householdRetirementOffset,
    finalProjectionOffset
  };
}

function nominalNetRate(growthPercent, feePercent) {
  const gross = growthPercent / 100;
  const fee = feePercent / 100;
  return (1 + gross) * (1 - fee) - 1;
}

function getObrProfile(inputs) {
  return OBR_BASELINES[inputs.taxYear] || OBR_BASELINES[DEFAULTS.taxYear];
}

function getInflationRate(inputs, offset) {
  const profile = getObrProfile(inputs);
  const percentage = profile.inflation[offset] ?? inputs.longRunInflation;
  return percentage / 100;
}

function getEarningsRate(inputs, offset) {
  const profile = getObrProfile(inputs);
  const percentage = profile.earnings[offset] ?? inputs.longRunEarnings;
  return percentage / 100;
}

function getStatePensionUprating(inputs, offset) {
  const profile = getObrProfile(inputs);
  const fallback = Math.max(inputs.longRunInflation, inputs.longRunEarnings, 2.5);
  const percentage = profile.tripleLock[offset] ?? fallback;
  return percentage / 100;
}

function getTaxYearLabel(startYear, offset) {
  const year = startYear + offset;
  const nextShortYear = String((year + 1) % 100).padStart(2, "0");
  return `${year}/${nextShortYear}`;
}

function getScaledTaxConfig(inputs, priceIndexStart) {
  const baseConfig = TAX_CONFIGS[inputs.taxYear]?.[inputs.taxRegion] || TAX_CONFIGS[DEFAULTS.taxYear].rUK;
  const scale = inputs.taxThresholdMode === "cpi" ? priceIndexStart : 1;

  return {
    label: baseConfig.label,
    personalAllowance: baseConfig.personalAllowance * scale,
    allowanceTaperStart: baseConfig.allowanceTaperStart * scale,
    bands: baseConfig.bands.map((band) => ({
      width: Number.isFinite(band.width) ? band.width * scale : Infinity,
      rate: band.rate
    }))
  };
}

function calculateIncomeTax(totalIncome, taxConfig) {
  const taperThreshold = taxConfig.allowanceTaperStart;
  const personalAllowanceReduction = totalIncome > taperThreshold ? (totalIncome - taperThreshold) / 2 : 0;
  const personalAllowance = Math.max(taxConfig.personalAllowance - personalAllowanceReduction, 0);
  let taxableIncome = Math.max(totalIncome - personalAllowance, 0);
  let tax = 0;

  for (const band of taxConfig.bands) {
    if (taxableIncome <= 0) {
      break;
    }

    const taxableWithinBand = Math.min(taxableIncome, band.width);
    tax += taxableWithinBand * band.rate;
    taxableIncome -= taxableWithinBand;
  }

  return {
    tax,
    personalAllowance
  };
}

function getTaxUnitCount(inputs) {
  return inputs.householdMode === "couple" ? 2 : 1;
}

function getAgeLabel(inputs, offset) {
  const ages = inputs.people.map((person) => person.age + offset);
  return inputs.householdMode === "couple" ? ages.join(" / ") : String(ages[0]);
}

function getHouseholdRetirementYear(inputs) {
  return inputs.householdRetirementOffset;
}

function allocateAcrossBalances(amount, balances) {
  const total = balances.reduce((sum, balance) => sum + balance, 0);
  if (total <= 0 || amount <= 0) {
    return balances.map(() => 0);
  }
  return balances.map((balance) => amount * (balance / total));
}

function estimateTaxableNetIncome(pensionDrawdown, statePension, otherIncome, taxConfig, taxUnits = 1) {
  const grossTaxableIncome = pensionDrawdown + statePension + otherIncome;
  const incomePerTaxUnit = grossTaxableIncome / taxUnits;
  const taxResult = calculateIncomeTax(incomePerTaxUnit, taxConfig);
  return {
    grossTaxableIncome,
    tax: taxResult.tax * taxUnits,
    personalAllowance: taxResult.personalAllowance * taxUnits,
    netTaxableIncome: grossTaxableIncome - taxResult.tax * taxUnits
  };
}

function solveGrossPensionDrawdown(targetNetIncome, statePension, otherIncome, taxConfig, taxUnits = 1) {
  const baseline = estimateTaxableNetIncome(0, statePension, otherIncome, taxConfig, taxUnits);
  if (baseline.netTaxableIncome >= targetNetIncome) {
    return 0;
  }

  let low = 0;
  let high = Math.max(targetNetIncome + 10000, (targetNetIncome - baseline.netTaxableIncome) * 2 + 10000);
  let attempts = 0;

  while (
    estimateTaxableNetIncome(high, statePension, otherIncome, taxConfig, taxUnits).netTaxableIncome < targetNetIncome &&
    attempts < 24
  ) {
    high *= 2;
    attempts += 1;
  }

  for (let i = 0; i < 40; i += 1) {
    const midpoint = (low + high) / 2;
    const midpointNetIncome = estimateTaxableNetIncome(midpoint, statePension, otherIncome, taxConfig, taxUnits).netTaxableIncome;
    if (midpointNetIncome >= targetNetIncome) {
      high = midpoint;
    } else {
      low = midpoint;
    }
  }

  return high;
}

function getScenarioStatus(finalBalanceReal, totalShortfallReal) {
  if (totalShortfallReal > 0) {
    return { label: "Income gap", className: "risk" };
  }
  if (finalBalanceReal < 50000) {
    return { label: "Tight finish", className: "warn" };
  }
  return { label: "On track", className: "good" };
}

function projectScenario(inputs, scenario) {
  const years = [];
  const obrProfile = getObrProfile(inputs);
  const nominalPreRate = nominalNetRate(inputs.preGrowth + scenario.growthShift, inputs.fees);
  const nominalPostRate = nominalNetRate(inputs.postGrowth + scenario.growthShift, inputs.fees);
  const taxUnits = getTaxUnitCount(inputs);
  const householdRetirementOffset = getHouseholdRetirementYear(inputs);
  const statePensionPerTaxUnit = inputs.statePensionIncome / taxUnits;
  let pensionBalances = inputs.people.map((person) => person.currentPot);
  let savingsBalance = inputs.otherSavings;
  let taxFreeCashBalance = 0;
  let priceIndexStart = 1;
  let contributionIndex = 1;
  let statePensionIndex = 1;
  let retirementBalanceNominal = 0;
  let investedRetirementBalanceNominal = 0;
  let retirementPriceIndex = 1;
  let taxFreeCashAtRetirementNominal = 0;
  let requiredNetIncomeNominal = 0;
  let depletionAge = null;
  let totalShortfallReal = 0;
  let totalTaxPaidReal = 0;
  let avgNetIncomeRealAccumulator = 0;
  let retirementYears = 0;

  for (let offset = 0; offset <= inputs.finalProjectionOffset; offset += 1) {
    const personAges = inputs.people.map((person) => person.age + offset);
    const isHouseholdRetired = offset >= householdRetirementOffset;
    const inflationRate = getInflationRate(inputs, offset);
    const earningsRate = getEarningsRate(inputs, offset);
    const statePensionUprating = getStatePensionUprating(inputs, offset);
    const taxConfig = getScaledTaxConfig(inputs, priceIndexStart);
    const priceIndexEnd = priceIndexStart * (1 + inflationRate);

    const openingPensionBalances = [...pensionBalances];
    const openingPension = openingPensionBalances.reduce((sum, balance) => sum + balance, 0);
    const openingSavingsBalance = savingsBalance;
    const openingTaxFreeCashBalance = taxFreeCashBalance;
    const openingSavings = openingSavingsBalance + openingTaxFreeCashBalance;
    const openingBalance = openingPension + openingSavings;

    let contributions = 0;
    let grossPensionDrawdown = 0;
    let savingsWithdrawal = 0;
    let statePension = 0;
    let otherIncome = 0;
    let targetNetIncome = 0;
    let taxPaid = 0;
    let personalAllowance = 0;
    let netTaxableIncome = 0;
    let taxFreeCashWithdrawal = 0;
    let savingsWithdrawalFromSavings = 0;

    if (!isHouseholdRetired) {
      const activeContributorCount = personAges.filter((age, index) => age < inputs.people[index].retirementAge).length;
      const totalContribution = activeContributorCount > 0 ? inputs.annualContribution * contributionIndex : 0;
      const contributionSharePerActivePerson = activeContributorCount > 0 ? totalContribution / activeContributorCount : 0;
      let taxFreeCashTakenThisYear = 0;

      pensionBalances = openingPensionBalances.map((balance, index) => {
        const personAge = personAges[index];
        const isWorking = personAge < inputs.people[index].retirementAge;
        const growthRate = isWorking ? nominalPreRate : nominalPostRate;
        const personContribution = isWorking ? contributionSharePerActivePerson : 0;
        contributions += personContribution;
        let nextBalance = balance * (1 + growthRate) + personContribution;

        if (isWorking && personAge + 1 === inputs.people[index].retirementAge) {
          const personTaxFreeCash = nextBalance * (inputs.lumpSumPercent / 100);
          taxFreeCashTakenThisYear += personTaxFreeCash;
          nextBalance -= personTaxFreeCash;
        }

        return nextBalance;
      });
      savingsBalance = openingSavingsBalance * (1 + nominalPreRate);
      taxFreeCashBalance = openingTaxFreeCashBalance * (1 + nominalPreRate) + taxFreeCashTakenThisYear;

      if (offset + 1 === householdRetirementOffset) {
        const postLumpSumPension = pensionBalances.reduce((sum, balance) => sum + balance, 0);
        retirementBalanceNominal = postLumpSumPension + savingsBalance + taxFreeCashBalance;
        investedRetirementBalanceNominal = postLumpSumPension + savingsBalance;
        taxFreeCashAtRetirementNominal = taxFreeCashBalance;
        retirementPriceIndex = priceIndexEnd;
      }
    } else {
      if (requiredNetIncomeNominal === 0) {
        requiredNetIncomeNominal = inputs.targetIncome * priceIndexStart * (1 + scenario.incomeShift);
      }
      targetNetIncome = requiredNetIncomeNominal;
      statePension = personAges.reduce((sum, age) => {
        return sum + (age >= inputs.statePensionAge ? statePensionPerTaxUnit * statePensionIndex : 0);
      }, 0);
      otherIncome = inputs.otherIncome * priceIndexStart;

      const baselineTaxableIncome = estimateTaxableNetIncome(0, statePension, otherIncome, taxConfig, taxUnits);
      taxFreeCashWithdrawal = Math.min(
        Math.max(targetNetIncome - baselineTaxableIncome.netTaxableIncome, 0),
        openingTaxFreeCashBalance
      );
      savingsWithdrawalFromSavings = Math.min(
        Math.max(targetNetIncome - baselineTaxableIncome.netTaxableIncome - taxFreeCashWithdrawal, 0),
        openingSavingsBalance
      );
      savingsWithdrawal = taxFreeCashWithdrawal + savingsWithdrawalFromSavings;

      const requiredGrossPension = solveGrossPensionDrawdown(
        Math.max(targetNetIncome - savingsWithdrawal, 0),
        statePension,
        otherIncome,
        taxConfig,
        taxUnits
      );
      grossPensionDrawdown = Math.min(requiredGrossPension, openingPension);
      const pensionDrawdownByPerson = allocateAcrossBalances(grossPensionDrawdown, openingPensionBalances);

      const taxableIncome = estimateTaxableNetIncome(grossPensionDrawdown, statePension, otherIncome, taxConfig, taxUnits);
      taxPaid = taxableIncome.tax;
      personalAllowance = taxableIncome.personalAllowance;
      netTaxableIncome = taxableIncome.netTaxableIncome;

      const netIncome = netTaxableIncome + savingsWithdrawal;
      const shortfall = Math.max(targetNetIncome - netIncome, 0);

      totalShortfallReal += shortfall / priceIndexStart;
      totalTaxPaidReal += taxPaid / priceIndexStart;
      avgNetIncomeRealAccumulator += netIncome / priceIndexStart;
      retirementYears += 1;

      if (shortfall > 0 && depletionAge === null) {
        depletionAge = getAgeLabel(inputs, offset);
      }

      pensionBalances = openingPensionBalances.map((balance, index) =>
        Math.max(0, (balance - pensionDrawdownByPerson[index]) * (1 + nominalPostRate))
      );
      savingsBalance = Math.max(0, (openingSavingsBalance - savingsWithdrawalFromSavings) * (1 + nominalPostRate));
      taxFreeCashBalance = Math.max(0, (openingTaxFreeCashBalance - taxFreeCashWithdrawal) * (1 + nominalPostRate));
    }

    const closingPension = pensionBalances.reduce((sum, balance) => sum + balance, 0);
    const closingBalance = closingPension + savingsBalance + taxFreeCashBalance;
    const netIncome = netTaxableIncome + savingsWithdrawal;
    const grossIncome = grossPensionDrawdown + savingsWithdrawal + statePension + otherIncome;
    const postWithdrawalBalance =
      openingPension - grossPensionDrawdown + Math.max(0, openingSavings - savingsWithdrawal);

    years.push({
      offset,
      ageLabel: getAgeLabel(inputs, offset),
      taxYearLabel: getTaxYearLabel(obrProfile.startYear, offset),
      openingBalanceReal: openingBalance / priceIndexStart,
      openingPensionReal: openingPension / priceIndexStart,
      openingTaxFreeCashReal: openingTaxFreeCashBalance / priceIndexStart,
      openingSavingsReal: openingSavings / priceIndexStart,
      contributionsReal: contributions / priceIndexStart,
      contributionsNominal: contributions,
      grossPensionDrawdownReal: grossPensionDrawdown / priceIndexStart,
      grossPensionDrawdownNominal: grossPensionDrawdown,
      savingsWithdrawalReal: savingsWithdrawal / priceIndexStart,
      savingsWithdrawalNominal: savingsWithdrawal,
      taxFreeCashWithdrawalReal: taxFreeCashWithdrawal / priceIndexStart,
      totalDrawdownReal: (grossPensionDrawdown + savingsWithdrawal) / priceIndexStart,
      statePensionReal: statePension / priceIndexStart,
      statePensionNominal: statePension,
      otherIncomeReal: otherIncome / priceIndexStart,
      otherIncomeNominal: otherIncome,
      grossIncomeReal: grossIncome / priceIndexStart,
      targetNetIncomeReal: targetNetIncome / priceIndexStart,
      targetNetIncomeNominal: targetNetIncome,
      netIncomeNominal: netIncome,
      personalAllowanceNominal: personalAllowance,
      taxPaidReal: taxPaid / priceIndexStart,
      taxPaidNominal: taxPaid,
      netTaxableIncomeReal: netTaxableIncome / priceIndexStart,
      netIncomeReal: netIncome / priceIndexStart,
      postWithdrawalTaxFreeCashReal: Math.max(0, openingTaxFreeCashBalance - taxFreeCashWithdrawal) / priceIndexStart,
      postWithdrawalBalanceReal: postWithdrawalBalance / priceIndexStart,
      closingBalanceReal: closingBalance / priceIndexEnd
    });

    if (isHouseholdRetired && requiredNetIncomeNominal > 0) {
      requiredNetIncomeNominal *= 1 + inflationRate;
    }

    priceIndexStart = priceIndexEnd;
    contributionIndex *= 1 + earningsRate;
    statePensionIndex *= 1 + statePensionUprating;
  }

  const firstRetirementYear = years.find((year) => year.offset === householdRetirementOffset);
  const finalBalanceReal = years[years.length - 1]?.closingBalanceReal || 0;

  return {
    ...scenario,
    years,
    retirementBalanceReal: retirementBalanceNominal / retirementPriceIndex,
    investedRetirementBalanceReal: investedRetirementBalanceNominal / retirementPriceIndex,
    taxFreeCashReal: taxFreeCashAtRetirementNominal / retirementPriceIndex,
    finalBalanceReal,
    depletionAge,
    totalShortfallReal,
    totalTaxPaidReal,
    avgNetIncomeReal: retirementYears > 0 ? avgNetIncomeRealAccumulator / retirementYears : 0,
    firstWithdrawalRate:
      firstRetirementYear && firstRetirementYear.openingPensionReal > 0
        ? (firstRetirementYear.grossPensionDrawdownReal / firstRetirementYear.openingPensionReal) * 100
        : 0,
    status: getScenarioStatus(finalBalanceReal, totalShortfallReal)
  };
}

function buildMetricCards(expectedScenario, inputs) {
  const yearsToRetirement = inputs.householdRetirementOffset;
  const firstRetirementYear = expectedScenario.years.find((year) => year.offset === inputs.householdRetirementOffset);
  const subjectLabel = inputs.householdMode === "couple" ? "Household" : "Your";

  const metrics = [
    {
      title: `${subjectLabel} invested assets at retirement`,
      value: formatCurrency(expectedScenario.investedRetirementBalanceReal),
      detail:
        inputs.householdMode === "couple"
          ? `${yearsToRetirement} years until both partners reach retirement`
          : `${yearsToRetirement} years until retirement`
    },
    {
      title: "Tax-free cash",
      value: formatCurrency(expectedScenario.taxFreeCashReal),
      detail: `${inputs.lumpSumPercent}% of the pension fund`
    },
    {
      title: "First-year spendable income",
      value: formatCurrency(firstRetirementYear?.netIncomeReal || 0),
      detail: `Target: ${formatCurrency(firstRetirementYear?.targetNetIncomeReal || 0)}`
    },
    {
      title: inputs.householdMode === "couple" ? "First-year household tax" : "First-year income tax",
      value: formatCurrency(firstRetirementYear?.taxPaidReal || 0),
      detail: `${formatPercent(expectedScenario.firstWithdrawalRate)} pension withdrawal rate`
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

function buildScenarioCards(scenarios) {
  scenarioGrid.innerHTML = scenarios
    .map((scenario) => {
      const depletionText = scenario.depletionAge ? `Shortfall starts at age ${scenario.depletionAge}` : "Remains funded to plan end";
      return `
        <article class="scenario-card" data-tone="${scenario.tone}">
          <h3>${scenario.label}</h3>
          <strong>${formatCurrency(scenario.investedRetirementBalanceReal)}</strong>
          <p>${depletionText}</p>
          <p>Average spendable income: ${formatCurrency(scenario.avgNetIncomeReal)} a year</p>
          <p>Total income tax: ${formatCurrency(scenario.totalTaxPaidReal)}</p>
          <p>Total shortfall: ${scenario.totalShortfallReal > 0 ? formatCurrency(scenario.totalShortfallReal) : "None"}</p>
          <div class="pill ${scenario.status.className}">${scenario.status.label}</div>
        </article>
      `;
    })
    .join("");
}

function renderSeriesList(series, startYear) {
  return series
    .map((value, index) => `<div>${getTaxYearLabel(startYear, index)}: ${formatPercent(value)}</div>`)
    .join("");
}

function buildObrCards(inputs) {
  const profile = getObrProfile(inputs);
  const taxConfig = TAX_CONFIGS[inputs.taxYear]?.[inputs.taxRegion] || TAX_CONFIGS[DEFAULTS.taxYear].rUK;

  const cards = [
    {
      title: "CPI inflation",
      value: `Start ${profile.label}`,
      detail: renderSeriesList(profile.inflation.slice(0, 5), profile.startYear)
    },
    {
      title: "Average earnings growth",
      value: `Start ${profile.label}`,
      detail: renderSeriesList(profile.earnings.slice(0, 5), profile.startYear)
    },
    {
      title: "State pension uprating",
      value: "OBR triple-lock path",
      detail: renderSeriesList(profile.tripleLock.slice(0, 5), profile.startYear)
    },
    {
      title: "Income tax basis",
      value: taxConfig.label,
      detail: `
        <div>${inputs.taxThresholdMode === "frozen" ? "Bands frozen in cash terms" : "Bands uprated with CPI"}</div>
        <div>Personal allowance starts at ${formatCurrency(taxConfig.personalAllowance)}</div>
        <div>${inputs.householdMode === "couple" ? "Household tax estimated across two spouses" : "Single-person tax estimate"}</div>
      `
    }
  ];

  obrGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="obr-card">
          <h3>${card.title}</h3>
          <strong>${card.value}</strong>
          <div class="mini-list">${card.detail}</div>
        </article>
      `
    )
    .join("");
}

function getDisplayedBalanceReal(year, inputs) {
  return year.offset >= inputs.householdRetirementOffset ? year.postWithdrawalBalanceReal : year.openingBalanceReal;
}

function getDisplayedTimelinePensionBalanceReal(year, inputs) {
  return year.offset >= inputs.householdRetirementOffset
    ? Math.max(0, year.openingPensionReal - year.grossPensionDrawdownReal)
    : year.openingPensionReal;
}

function getDisplayedTimelineTaxFreeCashBalanceReal(year, inputs) {
  return year.offset >= inputs.householdRetirementOffset
    ? year.postWithdrawalTaxFreeCashReal
    : year.openingTaxFreeCashReal;
}

function buildTimeline(expectedScenario, inputs) {
  const startOffset = expectedScenario.years[0]?.offset || 0;
  const finalOffset = expectedScenario.years[expectedScenario.years.length - 1]?.offset;
  const retirementOffsets = new Set(inputs.people.map((person) => Math.max(person.retirementAge - person.age, 0)));

  timelineBody.innerHTML = expectedScenario.years
    .filter((year) => {
      if (year.offset <= startOffset + 2 || year.offset === finalOffset || retirementOffsets.has(year.offset)) {
        return true;
      }
      return (year.offset - startOffset) % 2 === 0;
    })
    .map(
      (year) => `
        <tr>
          <td>${year.ageLabel}</td>
          <td>${year.taxYearLabel}</td>
          <td>${formatCurrency(getDisplayedTimelinePensionBalanceReal(year, inputs))}</td>
          <td>${
            getDisplayedTimelineTaxFreeCashBalanceReal(year, inputs) > 0
              ? formatCurrency(getDisplayedTimelineTaxFreeCashBalanceReal(year, inputs))
              : "—"
          }</td>
          <td>${year.contributionsReal > 0 ? formatCurrency(year.contributionsReal) : "—"}</td>
          <td>${year.totalDrawdownReal > 0 ? formatCurrency(year.totalDrawdownReal) : "—"}</td>
          <td>${year.statePensionNominal > 0 ? formatCurrency(year.statePensionNominal) : "—"}</td>
          <td>${year.personalAllowanceNominal > 0 ? formatCurrency(year.personalAllowanceNominal) : "—"}</td>
          <td>${year.taxPaidReal > 0 ? formatCurrency(year.taxPaidReal) : "—"}</td>
          <td>${year.netIncomeNominal > 0 ? formatCurrency(year.netIncomeNominal) : "—"}</td>
          <td>${year.netIncomeNominal > 0 ? formatCurrency(year.netIncomeNominal / 12) : "—"}</td>
        </tr>
      `
    )
    .join("");
}


function drawLineChart(container, scenarios, inputs) {
  const width = 900;
  const height = 340;
  const padding = { top: 20, right: 74, bottom: 44, left: 74 };
  const allBalances = scenarios.flatMap((scenario) => scenario.years.map((year) => getDisplayedBalanceReal(year, inputs)));
  const expectedScenario = scenarios.find((scenario) => scenario.key === "expected") || scenarios[0];
  const allPotentialIncome = expectedScenario.years.map((year) => year.grossIncomeReal);
  const startingAssets = inputs.people.reduce((sum, person) => sum + person.currentPot, 0) + inputs.otherSavings;
  const maxBalance = Math.max(...allBalances, startingAssets, 1);
  const maxPotentialIncome = Math.max(...allPotentialIncome, inputs.targetIncome, 1);
  const offsetMin = 0;
  const offsetMax = inputs.finalProjectionOffset;

  const xScale = (offset) =>
    padding.left + ((offset - offsetMin) / Math.max(offsetMax - offsetMin, 1)) * (width - padding.left - padding.right);
  const balanceYScale = (value) =>
    height - padding.bottom - (value / maxBalance) * (height - padding.top - padding.bottom);
  const incomeYScale = (value) =>
    height - padding.bottom - (value / maxPotentialIncome) * (height - padding.top - padding.bottom);

  const gridLines = [];
  for (let i = 0; i <= 5; i += 1) {
    const value = (maxBalance / 5) * i;
    const y = balanceYScale(value);
    const incomeValue = (maxPotentialIncome / 5) * i;
    gridLines.push(
      `<line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="${COLORS.grid}" />` +
        `<text x="${padding.left - 12}" y="${y + 4}" text-anchor="end" fill="${COLORS.axis}" font-size="12">${formatCompactCurrency(value)}</text>` +
        `<text x="${width - 12}" y="${y + 4}" text-anchor="end" fill="${COLORS.potentialIncome}" font-size="12">${formatCompactCurrency(incomeValue)}</text>`
    );
  }

  const ageTicks = [];
  for (let offset = offsetMin; offset <= offsetMax; offset += 5) {
    const x = xScale(offset);
    const tickLabel = getAgeLabel(inputs, offset);
    ageTicks.push(
      `<line x1="${x}" y1="${height - padding.bottom}" x2="${x}" y2="${padding.top}" stroke="${COLORS.grid}" />` +
        `<text x="${x}" y="${height - 16}" text-anchor="middle" fill="${COLORS.axis}" font-size="12">${tickLabel}</text>`
    );
  }

  const paths = scenarios
    .map((scenario) => {
      const d = scenario.years
        .map((year, index) => {
          const chartBalance = getDisplayedBalanceReal(year, inputs);
          return `${index === 0 ? "M" : "L"} ${xScale(year.offset)} ${balanceYScale(chartBalance)}`;
        })
        .join(" ");
      return `<path d="${d}" fill="none" stroke="${COLORS[scenario.key]}" stroke-width="4" stroke-linecap="round" />`;
    })
    .join("");
  const incomePath = expectedScenario.years
    .map((year, index) => `${index === 0 ? "M" : "L"} ${xScale(year.offset)} ${incomeYScale(year.grossIncomeReal)}`)
    .join(" ");

  const retirementMarker = xScale(inputs.householdRetirementOffset);
  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Projected pension balance chart">
      <rect x="0" y="0" width="${width}" height="${height}" rx="24" fill="rgba(255,255,255,0.44)" />
      ${gridLines.join("")}
      ${ageTicks.join("")}
      <line x1="${retirementMarker}" y1="${padding.top}" x2="${retirementMarker}" y2="${height - padding.bottom}" stroke="rgba(31,36,48,0.28)" stroke-dasharray="6 6" />
      <text x="${retirementMarker + 8}" y="${padding.top + 12}" fill="${COLORS.axis}" font-size="12">${
        inputs.householdMode === "couple" ? "Shared retirement" : "Retirement"
      }</text>
      ${paths}
      <path d="${incomePath}" fill="none" stroke="${COLORS.potentialIncome}" stroke-width="3" stroke-linecap="round" stroke-dasharray="8 6" />
      <line x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${height - padding.bottom}" stroke="${COLORS.axis}" />
      <line x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${height - padding.bottom}" stroke="${COLORS.axis}" />
      <line x1="${width - padding.right}" y1="${padding.top}" x2="${width - padding.right}" y2="${height - padding.bottom}" stroke="${COLORS.potentialIncome}" />
    </svg>
    <div class="chart-legend">
      ${scenarios
        .map(
          (scenario) => `
            <span class="legend-item">
              <span class="legend-swatch" style="background:${COLORS[scenario.key]}"></span>
              ${scenario.label}
            </span>
          `
        )
        .join("")}
      <span class="legend-item">
        <span class="legend-swatch" style="background:${COLORS.potentialIncome}"></span>
        Expected potential income
      </span>
    </div>
  `;
}

function drawSpendableIncomeChart(container, expectedScenario, inputs) {
  const retirementYears = expectedScenario.years.filter((year) => year.offset >= inputs.householdRetirementOffset);
  const width = 900;
  const height = 340;
  const padding = { top: 20, right: 24, bottom: 44, left: 74 };
  const maxIncome = Math.max(
    ...retirementYears.map((year) => Math.max(year.netIncomeReal, year.targetNetIncomeReal)),
    inputs.targetIncome,
    1
  );
  const barGap = 10;
  const chartWidth = width - padding.left - padding.right;
  const barWidth = Math.max((chartWidth - barGap * (retirementYears.length - 1)) / retirementYears.length, 10);
  const yScale = (value) =>
    height - padding.bottom - (value / maxIncome) * (height - padding.top - padding.bottom);

  const gridLines = [];
  for (let i = 0; i <= 5; i += 1) {
    const value = (maxIncome / 5) * i;
    const y = yScale(value);
    gridLines.push(
      `<line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="${COLORS.grid}" />` +
        `<text x="${padding.left - 12}" y="${y + 4}" text-anchor="end" fill="${COLORS.axis}" font-size="12">${formatCompactCurrency(value)}</text>`
    );
  }

  const bars = retirementYears
    .map((year, index) => {
      const x = padding.left + index * (barWidth + barGap);
      const taxedIncomeHeight = yScale(0) - yScale(year.netTaxableIncomeReal);
      const savingsIncomeHeight = yScale(0) - yScale(year.savingsWithdrawalReal);
      let cursor = yScale(0);
      const segments = [];

      if (year.netTaxableIncomeReal > 0) {
        cursor -= taxedIncomeHeight;
        segments.push(`<rect x="${x}" y="${cursor}" width="${barWidth}" height="${taxedIncomeHeight}" fill="${COLORS.taxedIncome}" rx="10" />`);
      }
      if (year.savingsWithdrawalReal > 0) {
        cursor -= savingsIncomeHeight;
        segments.push(`<rect x="${x}" y="${cursor}" width="${barWidth}" height="${savingsIncomeHeight}" fill="${COLORS.savingsIncome}" rx="10" />`);
      }

      const targetY = yScale(year.targetNetIncomeReal);
      const tickLabel = retirementYears.length > 9 && index % 2 === 1 ? "" : year.ageLabel;

      return `
        ${segments.join("")}
        <line x1="${x}" y1="${targetY}" x2="${x + barWidth}" y2="${targetY}" stroke="rgba(31,36,48,0.38)" stroke-dasharray="4 4" />
        <text x="${x + barWidth / 2}" y="${height - 16}" text-anchor="middle" fill="${COLORS.axis}" font-size="12">${tickLabel}</text>
        ${
          year.netIncomeReal < year.targetNetIncomeReal
            ? `<circle cx="${x + barWidth / 2}" cy="${yScale(year.netIncomeReal) - 9}" r="5" fill="${COLORS.shortfall}" />`
            : ""
        }
      `;
    })
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Projected spendable retirement income chart">
      <rect x="0" y="0" width="${width}" height="${height}" rx="24" fill="rgba(255,255,255,0.44)" />
      ${gridLines.join("")}
      <line x1="${padding.left}" y1="${height - padding.bottom}" x2="${width - padding.right}" y2="${height - padding.bottom}" stroke="${COLORS.axis}" />
      <line x1="${padding.left}" y1="${padding.top}" x2="${padding.left}" y2="${height - padding.bottom}" stroke="${COLORS.axis}" />
      ${bars}
    </svg>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:${COLORS.taxedIncome}"></span>Spendable income after tax</span>
      <span class="legend-item"><span class="legend-swatch" style="background:${COLORS.savingsIncome}"></span>ISA or other tax-free savings</span>
      <span class="legend-item"><span class="legend-swatch" style="background:rgba(31,36,48,0.35)"></span>Target spendable income</span>
      <span class="legend-item"><span class="legend-swatch" style="background:${COLORS.shortfall}"></span>Shortfall marker</span>
    </div>
  `;
}

function updateApp() {
  const inputs = getInputs();
  syncHouseholdModeUi(inputs.householdMode);
  const scenarios = SCENARIOS.map((scenario) => projectScenario(inputs, scenario));
  const expectedScenario = scenarios.find((scenario) => scenario.key === "expected");

  buildMetricCards(expectedScenario, inputs);
  buildScenarioCards(scenarios);
  buildObrCards(inputs);
  buildTimeline(expectedScenario, inputs);
  drawLineChart(balanceChart, scenarios, inputs);
  savePlannerValues();
}

function resetDefaults() {
  Object.entries(DEFAULTS).forEach(([key, value]) => {
    const element = form.elements.namedItem(key);
    if (element) {
      element.value = value;
    }
  });

  updateApp();
}

form.addEventListener("input", updateApp);
form.addEventListener("change", updateApp);
resetButton.addEventListener("click", resetDefaults);

if (householdModeField) {
  const syncFromField = () => {
    syncHouseholdModeUi(householdModeField.value || DEFAULTS.householdMode);
  };

  householdModeField.addEventListener("input", syncFromField);
  householdModeField.addEventListener("change", syncFromField);
  syncFromField();
}

if (loadPlannerValues()) {
  updateApp();
} else {
  resetDefaults();
}

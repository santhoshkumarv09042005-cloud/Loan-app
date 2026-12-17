export function formatINR(amount) {
  const num = Number(amount || 0);
  return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

export function applyRounding(value, roundingRule = 'exact_paise') {
  const num = Number(value || 0);
  if (roundingRule === 'nearest_rupee') return Math.round(num);
  if (roundingRule === 'ceil_rupee') return Math.ceil(num);
  return +(num.toFixed(2));
}

function addInstallmentOffset(baseDate, index, frequency) {
  const due = new Date(baseDate);
  if (frequency === 'daily') {
    due.setUTCDate(due.getUTCDate() + index);
  } else if (frequency === 'weekly') {
    due.setUTCDate(due.getUTCDate() + index * 7);
  } else if (frequency === 'fortnightly') {
    due.setUTCDate(due.getUTCDate() + index * 14);
  } else {
    due.setUTCMonth(due.getUTCMonth() + index);
  }
  return due.toISOString().slice(0, 10);
}

function getPeriodicRate(rawRate, ratePeriod, frequency) {
  const annualRate = ratePeriod === 'monthly' ? rawRate * 12 : rawRate;
  if (frequency === 'daily') return annualRate / 365 / 100;
  if (frequency === 'weekly') return annualRate / 52 / 100;
  if (frequency === 'fortnightly') return annualRate / 26 / 100;
  return annualRate / 12 / 100;
}

export function calculateProcessingFee(principal, feeType = 'percent', feeValue = 0, roundingRule = 'exact_paise') {
  const P = Number(principal || 0);
  const val = Number(feeValue || 0);
  if (val <= 0) return 0;
  const raw = feeType === 'flat' ? val : (P * val) / 100;
  return applyRounding(raw, roundingRule);
}

export function calculateLoanSchedule({
  principal,
  interestRate,
  ratePeriod = 'annual',
  interestType,
  interestMethod,
  repaymentFrequency = 'monthly',
  tenureMonths,
  tenure,
  disbursementDate,
  processingFeeType = 'percent',
  processingFeeValue = 0,
  roundingRule = 'exact_paise',
}) {
  const P = Number(principal);
  const N = Number(tenure ?? tenureMonths);
  const rawRate = Number(interestRate || 0);
  const method = interestMethod || interestType || 'reducing';
  const frequency = ['daily', 'weekly', 'fortnightly', 'monthly'].includes(repaymentFrequency)
    ? repaymentFrequency
    : 'monthly';

  if (!P || P <= 0 || !N || N <= 0) {
    throw new Error('Principal and tenure must be positive numbers');
  }

  const periodicRate = getPeriodicRate(rawRate, ratePeriod, frequency);
  const processingFee = calculateProcessingFee(P, processingFeeType, processingFeeValue, roundingRule);
  const startDate = disbursementDate ? new Date(disbursementDate) : new Date();

  const schedule = [];
  let totalInterest = 0;
  let installmentAmount = 0;

  if (method === 'flat') {
    const perPeriodInterest = applyRounding(P * periodicRate, roundingRule);
    const perPeriodPrincipal = applyRounding(P / N, roundingRule);
    installmentAmount = applyRounding(perPeriodPrincipal + perPeriodInterest, roundingRule);

    let remainingP = P;
    for (let i = 1; i <= N; i++) {
      const dueDate = addInstallmentOffset(startDate, i, frequency);
      const pDue = i === N ? +(remainingP.toFixed(2)) : perPeriodPrincipal;
      const iDue = perPeriodInterest;
      const tDue = applyRounding(pDue + iDue, roundingRule);
      remainingP = Math.max(0, +(remainingP - pDue).toFixed(2));
      totalInterest = +(totalInterest + iDue).toFixed(2);

      schedule.push({
        installmentNumber: i,
        dueDate,
        principalDue: pDue,
        interestDue: iDue,
        totalDue: tDue,
        remainingPrincipal: remainingP,
        // Backward-compatible snake_case aliases
        installment_no: i,
        due_date: dueDate,
        principal_due: pDue,
        interest_due: iDue,
        total_due: tDue,
      });
    }
  } else {
    // Reducing balance
    if (periodicRate === 0) {
      installmentAmount = applyRounding(P / N, roundingRule);
    } else {
      const factor = Math.pow(1 + periodicRate, N);
      const rawEmi = (P * periodicRate * factor) / (factor - 1);
      installmentAmount = applyRounding(rawEmi, roundingRule);
    }

    let balance = P;
    for (let i = 1; i <= N; i++) {
      const dueDate = addInstallmentOffset(startDate, i, frequency);
      const iDue = applyRounding(balance * periodicRate, roundingRule);
      let pDue = i === N ? +(balance.toFixed(2)) : applyRounding(installmentAmount - iDue, roundingRule);
      if (pDue > balance) pDue = +(balance.toFixed(2));
      const tDue = applyRounding(pDue + iDue, roundingRule);
      balance = Math.max(0, +(balance - pDue).toFixed(2));
      totalInterest = +(totalInterest + iDue).toFixed(2);

      schedule.push({
        installmentNumber: i,
        dueDate,
        principalDue: pDue,
        interestDue: iDue,
        totalDue: tDue,
        remainingPrincipal: balance,
        // Backward-compatible snake_case aliases
        installment_no: i,
        due_date: dueDate,
        principal_due: pDue,
        interest_due: iDue,
        total_due: tDue,
      });
    }
  }

  const totalInterestRounded = +(totalInterest.toFixed(2));
  const totalPayable = +(P + totalInterestRounded + processingFee).toFixed(2);

  return {
    principal: P,
    totalInterest: totalInterestRounded,
    processingFee,
    totalPayable,
    installmentAmount,
    repaymentFrequency: frequency,
    interestMethod: method,
    roundingRule,
    // Backward-compatible aliases
    emi_amount: installmentAmount,
    total_interest: totalInterestRounded,
    total_payable: totalPayable,
    schedule,
  };
}

export function generateBilingualReminder({
  customerName,
  tamilName,
  loanNumber,
  principalDue,
  interestDue,
  totalDue,
  dueDate,
  tone = 'polite',
  language = 'bilingual',
}) {
  const pStr = formatINR(principalDue);
  const iStr = formatINR(interestDue);
  const tStr = formatINR(totalDue);
  const nameEn = customerName || 'Valued Customer';
  const nameTa = tamilName || customerName || 'வாடிக்கையாளர்';

  const enTemplates = {
    polite: `Dear ${nameEn}, gentle reminder from FinancePro: Your installment for Loan ${loanNumber} is due on ${dueDate}. Principal: ${pStr}, Interest: ${iStr}, Total Due: ${tStr}. Please pay via UPI or at our branch. Thank you!`,
    firm: `Hello ${nameEn}, your Loan ${loanNumber} payment of ${tStr} (Principal: ${pStr} + Interest: ${iStr}) due on ${dueDate} is currently overdue. Kindly clear it today to avoid late charges.`,
    final: `URGENT NOTICE - FinancePro: Dear ${nameEn}, Loan ${loanNumber} has an overdue balance of ${tStr} (Principal: ${pStr}, Interest: ${iStr}). Please settle immediately or contact our branch manager today.`,
    receipt: `Thank you ${nameEn}! FinancePro confirms receipt of ${tStr} toward Loan ${loanNumber} (Principal: ${pStr}, Interest: ${iStr}). We appreciate your timely payment.`,
  };

  const taTemplates = {
    polite: `வணக்கம் ${nameTa}, உங்கள் கடன் ${loanNumber}-க்கான தவணை (${dueDate}) செலுத்த வேண்டிய நினைவூட்டல். அசல்: ${pStr}, வட்டி: ${iStr}, மொத்த தொகை: ${tStr}. UPI அல்லது கிளையில் செலுத்தவும். நன்றி!`,
    firm: `வணக்கம் ${nameTa}, உங்கள் கடன் ${loanNumber}-க்கான தவணை ${tStr} (அசல்: ${pStr} + வட்டி: ${iStr}, தேதி: ${dueDate}) நிலுவையில் உள்ளது. தாமதக் கட்டணத்தைத் தவிர்க்க இன்றே செலுத்தவும்.`,
    final: `அவசர அறிவிப்பு - FinancePro: ${nameTa} அவர்களே, கடன் ${loanNumber}-இல் ${tStr} (அசல்: ${pStr}, வட்டி: ${iStr}) நிலுவையில் உள்ளது. தயவுசெய்து உடனே செலுத்தவும் அல்லது கிளை மேலாளரைத் தொடர்பு கொள்ளவும்.`,
    receipt: `நன்றி ${nameTa}! உங்கள் கடன் ${loanNumber}-க்கு ${tStr} (அசல்: ${pStr}, வட்டி: ${iStr}) வெற்றிகரமாக பெறப்பட்டது.`,
  };

  if (language === 'en') return enTemplates[tone] || enTemplates.polite;
  if (language === 'ta') return taTemplates[tone] || taTemplates.polite;
  return `${enTemplates[tone] || enTemplates.polite}\n\n${taTemplates[tone] || taTemplates.polite}`;
}

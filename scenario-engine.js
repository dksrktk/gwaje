const SCENARIOS = {
  inheritance: {
    id: "inheritance",
    title: "사후 상속 배분형",
    badge: "Post-mortem allocation",
    description: "사망 이후 자산을 법정 또는 지정 상속인에게 배분하는 시나리오입니다.",
    tone: "상속인 확정, 사망 확인, 배분 기준 고정이 핵심입니다.",
    requiredCredentials: ["KycCredential", "FamilyRelationCredential", "AssetOwnershipCredential"],
    tokenNature: "상속 조건부 권리 단위",
    stages: [
      "피상속인 및 상속인 후보 식별",
      "가족 관계와 자산 소유 확인",
      "사망 확인 오라클 대기 조건 설정",
      "상속인별 배분 비율 확정",
      "사망 확인 이후 권리 단위 자동 분배"
    ]
  },
  lifetimeGift: {
    id: "lifetimeGift",
    title: "생전 표준 증여형",
    badge: "Lifetime gift template",
    description: "사망 전 자산을 미리 증여하는 시나리오로, 날짜나 나이 같은 검증 가능한 조건을 기준으로 합니다.",
    tone: "증여 시점, 수증자, 표준 조건의 명확성이 핵심입니다.",
    requiredCredentials: ["KycCredential", "FamilyRelationCredential", "AssetOwnershipCredential"],
    tokenNature: "시점 조건부 증여 권리 단위",
    stages: [
      "증여자와 수증자 식별",
      "표준 증여 조건 선택",
      "조건 날짜 또는 나이 기준 확인",
      "증여 대상 권리 단위 산정",
      "조건 충족 시 수증자에게 권리 이전"
    ]
  },
  familySettlement: {
    id: "familySettlement",
    title: "가족 간 내부 정산형",
    badge: "Internal family settlement",
    description: "공동소유자나 가족 구성원 사이에서 권리 단위를 조정하고 정산하는 시나리오입니다.",
    tone: "현재 보유 비율, 조정 후 비율, 정산금의 균형이 핵심입니다.",
    requiredCredentials: ["KycCredential", "FamilyRelationCredential", "AssetOwnershipCredential"],
    tokenNature: "내부 정산용 가족 권리 단위",
    stages: [
      "공동소유자와 가족 구성원 식별",
      "현재 보유 지분 입력",
      "목표 지분과 정산금 산정",
      "가족 간 동의 상태 확인",
      "권리 단위 재배정 및 정산 기록 생성"
    ]
  },
  externalLiquidity: {
    id: "externalLiquidity",
    title: "일부 권리 외부 유동화 준비형",
    badge: "External liquidity prep",
    description: "자산의 일부 권리를 외부 투자자나 기관에 매각하여 현금을 확보하기 위해 준비하는 시나리오입니다.",
    tone: "매각 가능 지분, 외부 투자자 검토, 유동화 준비 상태가 핵심입니다.",
    requiredCredentials: ["KycCredential", "AssetOwnershipCredential"],
    tokenNature: "외부 유동화 후보 권리 단위",
    stages: [
      "유동화 대상 자산과 소유자 확인",
      "외부 매각 가능 권리 비율 산정",
      "투자자 제공용 권리 요약 생성",
      "제한 조건과 내부 보유분 분리",
      "외부 배정 가능 상태로 구조화"
    ]
  }
};

const QUESTIONS = [
  {
    id: "primaryGoal",
    label: "주요 목적",
    weight: 4,
    options: [
      { value: "afterDeath", label: "사망 이후 상속 배분", scores: { inheritance: 4 } },
      { value: "beforeDeath", label: "생전 증여", scores: { lifetimeGift: 4 } },
      { value: "rebalanceFamily", label: "가족/공동소유자 간 지분 조정", scores: { familySettlement: 4 } },
      { value: "cashOut", label: "일부 권리 매각으로 현금 확보", scores: { externalLiquidity: 4 } }
    ]
  },
  {
    id: "timing",
    label: "실행 기준",
    weight: 3,
    options: [
      { value: "deathOracle", label: "사망 확인 이후", scores: { inheritance: 3 } },
      { value: "dateOrAge", label: "날짜 또는 나이 도달", scores: { lifetimeGift: 3 } },
      { value: "agreement", label: "가족 간 합의 완료", scores: { familySettlement: 3 } },
      { value: "investorReady", label: "외부 투자자 검토 준비", scores: { externalLiquidity: 3 } }
    ]
  },
  {
    id: "participants",
    label: "관련 당사자",
    weight: 2,
    options: [
      { value: "heirs", label: "배우자/자녀 등 상속인", scores: { inheritance: 2, lifetimeGift: 1 } },
      { value: "donee", label: "특정 수증자", scores: { lifetimeGift: 2 } },
      { value: "coOwners", label: "공동소유자 또는 가족 구성원", scores: { familySettlement: 2 } },
      { value: "outsideInvestor", label: "외부 투자자/기관", scores: { externalLiquidity: 2 } }
    ]
  },
  {
    id: "assetState",
    label: "자산 상태",
    weight: 2,
    options: [
      { value: "singleOwner", label: "단독 소유 실물자산", scores: { inheritance: 1, lifetimeGift: 1, externalLiquidity: 1 } },
      { value: "sharedOwnership", label: "공동소유 또는 가족 보유", scores: { familySettlement: 2, inheritance: 1 } },
      { value: "dividableRights", label: "일부 권리 분리 가능", scores: { externalLiquidity: 2, familySettlement: 1 } },
      { value: "notSure", label: "아직 불명확", scores: { inheritance: 1, lifetimeGift: 1, familySettlement: 1, externalLiquidity: 1 } }
    ]
  },
  {
    id: "cashNeed",
    label: "현금화 필요",
    weight: 2,
    options: [
      { value: "none", label: "없음", scores: { inheritance: 1, lifetimeGift: 1 } },
      { value: "familySettlementCash", label: "가족 간 정산금 필요", scores: { familySettlement: 2 } },
      { value: "externalCash", label: "외부 매각으로 현금 확보 필요", scores: { externalLiquidity: 3 } },
      { value: "later", label: "추후 검토", scores: { inheritance: 1, externalLiquidity: 1 } }
    ]
  }
];

function createEmptyScores() {
  return Object.keys(SCENARIOS).reduce((acc, key) => {
    acc[key] = { score: 0, reasons: [] };
    return acc;
  }, {});
}

export function evaluateScenario(answers, details = {}) {
  const scores = createEmptyScores();

  QUESTIONS.forEach((question) => {
    const selected = question.options.find((option) => option.value === answers[question.id]);
    if (!selected) return;

    Object.entries(selected.scores).forEach(([scenarioId, score]) => {
      scores[scenarioId].score += score;
      scores[scenarioId].reasons.push(`${question.label}: ${selected.label}`);
    });
  });

  applyDetailSignals(scores, details);

  const ranked = Object.entries(scores)
    .map(([scenarioId, result]) => ({
      ...SCENARIOS[scenarioId],
      score: result.score,
      reasons: result.reasons
    }))
    .sort((a, b) => b.score - a.score);

  const winner = ranked[0];

  return {
    winner,
    ranked,
    confidence: calculateConfidence(ranked),
    generatedAt: new Date().toISOString(),
    scenarioPlan: buildScenarioPlan(winner, details)
  };
}

function applyDetailSignals(scores, details) {
  const text = [
    details.assetName,
    details.familyMemo,
    details.targetDate,
    details.liquidityAmount,
    details.desiredSplit
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const signals = [
    { pattern: /(사망|상속|유언|배우자|자녀)/, scenario: "inheritance", reason: "상속 관련 상세 입력 감지" },
    { pattern: /(증여|생전|만\s*\d+|생일|날짜)/, scenario: "lifetimeGift", reason: "생전 증여 조건 입력 감지" },
    { pattern: /(공동|정산|합의|지분 조정|가족 간)/, scenario: "familySettlement", reason: "가족 내부 정산 입력 감지" },
    { pattern: /(현금|매각|투자자|기관|유동화|외부)/, scenario: "externalLiquidity", reason: "외부 유동화 입력 감지" }
  ];

  signals.forEach((signal) => {
    if (signal.pattern.test(text)) {
      scores[signal.scenario].score += 2;
      scores[signal.scenario].reasons.push(signal.reason);
    }
  });
}

function calculateConfidence(ranked) {
  const top = ranked[0]?.score || 0;
  const second = ranked[1]?.score || 0;
  if (top === 0) return 0;
  const gap = Math.max(top - second, 0);
  return Math.min(96, Math.round(58 + gap * 8 + top * 2));
}

function buildScenarioPlan(scenario, details) {
  const assetName = details.assetName || "서울 소재 부동산";
  const desiredSplit = details.desiredSplit || "입력된 지분 조건";
  const targetDate = details.targetDate || "검증 가능한 조건 발생 시점";
  const liquidityAmount = details.liquidityAmount || "입력된 목표 금액";
  const transferPercent = details.transferPercent ? `${details.transferPercent}%` : "입력된 지분";
  const targetOwnerPercent = details.targetOwnerPercent ? `${details.targetOwnerPercent}%` : "목표 지분";

  const templates = {
    inheritance: [
      `${assetName}의 소유권과 상속 대상자를 확인합니다.`,
      "예상 상속세와 납부 재원 부족분을 산정합니다.",
      "사망 확인 오라클 이벤트를 실행 조건으로 확인합니다.",
      `${desiredSplit} 규칙으로 상속 배분안을 생성합니다.`
    ],
    lifetimeGift: [
      `${assetName} 중 증여 대상 ${transferPercent}의 가치를 산정합니다.`,
      `기준 조건을 ${targetDate}(으)로 확인합니다.`,
      "수증자와 가족 관계를 확인합니다.",
      "증여세와 원소유자 잔여 지분을 함께 계산합니다."
    ],
    familySettlement: [
      `${assetName}의 현재 공동 보유 구조를 확인합니다.`,
      `조정 후 목표 지분 ${targetOwnerPercent} 기준으로 차액을 계산합니다.`,
      "정산금을 산정하고 정산 후 보유 구조를 표시합니다.",
      "합의 완료 상태를 기준으로 권리 재배정안을 생성합니다."
    ],
    externalLiquidity: [
      `${assetName} 중 외부 제공 가능 지분을 분리합니다.`,
      `${liquidityAmount} 확보에 필요한 지분율을 계산합니다.`,
      "원소유자 잔여 지분과 투자자 제안 지분을 나눠 표시합니다.",
      "외부 투자자 검토용 권리 구조를 생성합니다."
    ]
  };

  return templates[scenario.id];
}

export function getQuestions() {
  return QUESTIONS;
}

export function getScenario(id) {
  return SCENARIOS[id];
}

export function getScenarios() {
  return Object.values(SCENARIOS);
}

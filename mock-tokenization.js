const TOTAL_SUPPLY = 10000;

export function createTokenization(scenario, details = {}) {
  const tokenId = createTokenId(scenario.id, details.assetName);

  return {
    tokenization: {
      token_id: tokenId,
      total_supply: TOTAL_SUPPLY,
      status: "PENDING",
      scenario_id: scenario.id,
      scenario_type: scenario.title,
      token_nature: scenario.tokenNature,
      created_at: new Date().toISOString()
    },
    rights: buildRights(scenario.id, details),
    logs: [`${tokenId} tokenization request created`]
  };
}

export async function runTokenizationFlow(state, onUpdate) {
  const steps = getFlowSteps(state.tokenization.scenario_id);

  for (const step of steps) {
    state.tokenization.status = step.status;
    state.logs.push(step.log);
    onUpdate?.(structuredCloneSafe(state));
    await wait(1800);
  }

  return state;
}

function getFlowSteps(scenarioId) {
  const commonFinal = "발행 완료: Tokenization 및 Rights 상태 확정";

  return {
    inheritance: [
      { status: "PENDING", log: "신청 접수: 사망 확인 오라클 조건 확인" },
      { status: "STRUCTURING", log: "구조화 진행: 입력된 배분 조건에 따라 전체 권리 분할" },
      { status: "ISSUED", log: commonFinal }
    ],
    lifetimeGift: [
      { status: "PENDING", log: "신청 접수: 증여 조건 날짜와 수증자 항목 확인" },
      { status: "STRUCTURING", log: "구조화 진행: 조건부 증여 수령권과 원소유자 보유분 분리" },
      { status: "ISSUED", log: commonFinal }
    ],
    familySettlement: [
      { status: "PENDING", log: "신청 접수: 가족 합의 상태와 공동소유 항목 확인" },
      { status: "STRUCTURING", log: "구조화 진행: 목표 지분과 정산금 기준으로 보유 구조 재배치" },
      { status: "ISSUED", log: commonFinal }
    ],
    externalLiquidity: [
      { status: "PENDING", log: "신청 접수: 외부 투자자 검토용 권리 패키지 생성" },
      { status: "STRUCTURING", log: "구조화 진행: 원소유자 보유분과 유동화 후보 권리 분리" },
      { status: "ISSUED", log: commonFinal }
    ]
  }[scenarioId];
}

function buildRights(scenarioId, details) {
  const names = parsePeople(details.familyMemo);
  const fallbackFamily = names.length ? names : ["배우자", "자녀 A", "자녀 B"];

  if (scenarioId === "inheritance") {
    const explicitSplit = buildInheritanceSplit(fallbackFamily, details.desiredSplit);
    if (explicitSplit.length) return explicitSplit;

    const units = Math.floor(TOTAL_SUPPLY / fallbackFamily.length);
    return fallbackFamily.map((holder, index) => ({
      holder,
      relationship: index === 0 ? "상속인" : "상속인",
      units: index === fallbackFamily.length - 1 ? TOTAL_SUPPLY - units * index : units,
      rights_type: "INHERITANCE_CLAIM"
    }));
  }

  if (scenarioId === "lifetimeGift") {
    const giftUnits = percentToUnits(details.transferPercent || 40);
    return [
      { holder: fallbackFamily[0] || "수증자", relationship: "수증자", units: giftUnits, rights_type: "GIFT_RECEIVABLE" },
      { holder: "증여자", relationship: "원소유자", units: TOTAL_SUPPLY - giftUnits, rights_type: "RETAINED_OWNERSHIP" }
    ];
  }

  if (scenarioId === "familySettlement") {
    const ownerUnits = percentToUnits(details.targetOwnerPercent || 60);
    const coOwnerUnits = TOTAL_SUPPLY - ownerUnits;
    return [
      { holder: "김민수", relationship: "정산 후 보유자", units: ownerUnits, rights_type: "FAMILY_SETTLED_RIGHT" },
      { holder: fallbackFamily.find((holder) => holder === "형제") || "형제", relationship: "정산 후 보유자", units: coOwnerUnits, rights_type: "FAMILY_SETTLED_RIGHT" }
    ];
  }

  const liquidityUnits = percentToUnits(details.transferPercent || 30);
  return [
    { holder: "원소유자", relationship: "보유자", units: TOTAL_SUPPLY - liquidityUnits, rights_type: "RETAINED_OWNERSHIP" },
    { holder: "외부 투자자", relationship: "매각 후보", units: liquidityUnits, rights_type: "LIQUIDITY_CANDIDATE" }
  ];
}

function buildInheritanceSplit(holders, desiredSplit = "") {
  const text = String(desiredSplit || "");
  const spousePercent = getPercentAfterLabel(text, "배우자");
  const childPercent = getPercentAfterLabel(text, "자녀");

  if (!spousePercent && !childPercent) return [];

  const spouse = holders.find((holder) => holder === "배우자");
  const children = holders.filter((holder) => holder !== "배우자" && holder !== "자녀");
  const rows = [];

  if (spouse && spousePercent) {
    rows.push(createInheritanceRight(spouse, percentToUnits(spousePercent)));
  }

  if (children.length && childPercent) {
    const childUnits = percentToUnits(childPercent);
    children.forEach((child) => rows.push(createInheritanceRight(child, childUnits)));
  }

  const assigned = rows.reduce((sum, row) => sum + row.units, 0);
  if (!rows.length || assigned !== TOTAL_SUPPLY) return [];
  return rows;
}

function createInheritanceRight(holder, units) {
  return {
    holder,
    relationship: "상속인",
    units,
    rights_type: "INHERITANCE_CLAIM"
  };
}

function getPercentAfterLabel(text, label) {
  const match = text.match(new RegExp(`${label}\\s*(?:각\\s*)?(\\d+)%`));
  return match ? Number(match[1]) : 0;
}

function percentToUnits(percent) {
  return Math.round((TOTAL_SUPPLY * percent) / 100);
}

function parsePeople(value) {
  if (!value) return [];
  return value
    .split(/[,/\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
}

function createTokenId(scenarioId, assetName = "") {
  const prefix = {
    inheritance: "HERIT",
    lifetimeGift: "GIFT",
    familySettlement: "SETTLE",
    externalLiquidity: "LIQ"
  }[scenarioId];

  const asset = assetName.includes("서울") ? "SEOUL" : "ASSET";
  return `${prefix}-${asset}-${String(Math.floor(1 + Math.random() * 999)).padStart(3, "0")}`;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function structuredCloneSafe(value) {
  return JSON.parse(JSON.stringify(value));
}

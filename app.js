import { evaluateScenario } from "./scenario-engine.js?v=20260611-16";
import { createMockWallet, verifyPresentation } from "./mock-identity.js?v=20260611-16";
import { createTokenization, runTokenizationFlow } from "./mock-tokenization.js?v=20260611-16";

const form = document.querySelector("#scenario-form");
const naturalInput = document.querySelector("#natural-input");
const resultMount = document.querySelector("#scenario-result");
const consultingMount = document.querySelector("#consulting-panel");
const identityMount = document.querySelector("#identity-panel");
const tokenMount = document.querySelector("#token-panel");
const runButton = document.querySelector("#run-button");
const answerLayout = document.querySelector("#answer-layout");
const technicalFlow = document.querySelector(".technical-flow");

let latestRunId = 0;

const demoPrompts = {
  inheritance:
    "저는 김민수입니다. 서울 강남구 대치동 아파트 예상가액은 30억원이고 보유 현금은 1억원입니다. 제가 사망한 이후 배우자와 아들, 딸에게 배우자 50%, 자녀 각 25%로 상속하고 싶고 상속세 납부 재원이 부족할 것 같습니다.",
  gift:
    "저는 김민수입니다. 서울 송파구 잠실 오피스텔 예상가액은 12억원입니다. 이 중 지분 40%를 2027년 5월 1일에 딸에게 생전 증여하고 싶습니다.",
  settlement:
    "저는 김민수입니다. 형제와 공동소유 중인 경기도 판교 상가 예상가액은 20억원입니다. 현재 저 50%, 형제 50%인데 가족 간 합의로 저 60%, 형제 40%로 조정하고 정산금도 계산하고 싶습니다.",
  liquidity:
    "저는 김민수입니다. 성수동 상가 예상가액은 18억원입니다. 일부 권리 30%를 외부 투자자에게 매각해서 3억원 정도 현금을 확보하고 싶습니다."
};

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!naturalInput.value.trim()) {
    naturalInput.focus();
    return;
  }

  const runId = ++latestRunId;
  runButton.disabled = true;
  runButton.textContent = "…";
  answerLayout.hidden = false;
  resultMount.innerHTML = "";
  consultingMount.hidden = true;
  identityMount.hidden = false;
  tokenMount.hidden = true;
  technicalFlow.hidden = true;

  const parsed = parseNaturalScenario(naturalInput.value);
  const { answers, details } = parsed;

  const evaluation = evaluateScenario(answers, details);
  const wallet = createMockWallet(details.userName || "사용자");
  renderIdentityPending(wallet, evaluation.winner.requiredCredentials);
  focusPanel(identityMount);

  const verifiedCredentials = await verifyPresentation(
    evaluation.winner.requiredCredentials,
    wallet,
    (step) => {
      if (runId !== latestRunId) return;
      appendIdentityLog(step);
    }
  );

  if (runId !== latestRunId) return;
  renderIdentityVerified(wallet, verifiedCredentials);
  focusPanel(identityMount);
  await wait(700);

  await streamScenarioResult(evaluation, parsed, naturalInput.value, runId);
  if (runId !== latestRunId) return;

  renderConsultingPanel(evaluation.winner, details);
  consultingMount.hidden = false;
  focusPanel(consultingMount);
  await wait(900);

  technicalFlow.hidden = false;

  const tokenState = createTokenization(evaluation.winner, details);
  tokenMount.hidden = false;
  renderTokenState(tokenState);
  focusPanel(tokenMount);

  await runTokenizationFlow(tokenState, (state) => {
    if (runId !== latestRunId) return;
    renderTokenState(state);
    focusPanel(tokenMount);
  });

  if (runId === latestRunId) {
    runButton.disabled = false;
    runButton.textContent = "↑";
  }
});

function focusPanel(element) {
  element?.scrollIntoView({ block: "start", behavior: "smooth" });
}

naturalInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.querySelectorAll("[data-demo]").forEach((button) => {
  button.addEventListener("click", () => {
    const prompt = demoPrompts[button.dataset.demo];
    if (!prompt) return;
    naturalInput.value = prompt;
    naturalInput.focus();
  });
});

async function streamScenarioResult(evaluation, parsed, userPrompt, runId) {
  resultMount.innerHTML = `
    <div class="chat-result">
      <div class="message user-message">${escapeHtml(userPrompt)}</div>
      <div class="message assistant-message">
        <div class="thinking" id="thinking">분석 중</div>
        <div class="streaming-text" id="streaming-text"></div>
      </div>
    </div>
  `;

  await playThinkingSequence(runId);
  if (runId !== latestRunId) return;

  const thinking = document.querySelector("#thinking");
  const streamTarget = document.querySelector("#streaming-text");
  if (!streamTarget) return;
  if (thinking) thinking.remove();

  const response = buildAssistantResponse(evaluation, parsed);
  await streamText(streamTarget, response, runId);
}

async function playThinkingSequence(runId) {
  const thinking = document.querySelector("#thinking");
  const steps = ["입력 의도 분석 중", "세금과 현금 흐름 계산 중", "권리 구조화안 준비 중"];

  for (const step of steps) {
    if (runId !== latestRunId) return;
    if (thinking) thinking.textContent = step;
    await wait(900);
  }
}

function buildAssistantResponse(evaluation, parsed) {
  const { winner, confidence, scenarioPlan } = evaluation;
  const profile = getScenarioResponseProfile(winner.id);
  const reasons = winner.reasons.slice(0, 4).map((reason) => `- ${reason}`).join("\n");
  const steps = scenarioPlan.map((step, index) => `${index + 1}. ${step}`).join("\n");

  return [
    profile.opening,
    `입력 내용을 기준으로 보면 ${winner.title}이 가장 적합합니다.`,
    "",
    `${winner.description}`,
    `${winner.tone}`,
    "",
    `판단 신뢰도는 ${confidence}%입니다.`,
    "",
    "제가 읽어낸 핵심 정보는 다음과 같습니다.",
    `- 사용자: ${parsed.details.userName}`,
    `- 자산: ${parsed.details.assetName}`,
    `- 예상가액: ${formatWon(parsed.details.assetValue)}`,
    `- 보유 현금: ${formatWon(parsed.details.cashOnHand)}`,
    `- 관계자: ${parsed.details.familyMemo}`,
    `- 실행 조건: ${parsed.details.targetDate}`,
    "",
    "컨설팅 결과는 아래 요약 카드에서 수치로 정리했습니다.",
    "",
    "추천 근거:",
    reasons,
    "",
    "진행 흐름:",
    steps,
    "",
    profile.tokenPreview,
    "",
    "상담 전 인증은 완료되었고, 다음 단계에서 권리 구조화를 진행합니다."
  ].join("\n");
}

function buildConsultingSummary(scenarioId, details) {
  if (scenarioId !== "inheritance" || !details.assetValue) {
    return "컨설팅 요약:\n- 입력된 목적에 맞춰 권리 이전 방식과 필요한 인증 항목을 먼저 정리합니다.";
  }

  const plan = calculateInheritancePlan(details);
  return [
    "컨설팅 요약:",
    `- 입력 자산가액 ${formatWon(plan.assetValue)} 기준 예상 상속세는 약 ${formatWon(plan.estimatedTax)}입니다.`,
    `- 현재 보유 현금 ${formatWon(plan.cashOnHand)}을 반영하면 납부 재원은 약 ${formatWon(plan.cashShortfall)} 부족합니다.`,
    `- 전체 권리 중 약 ${plan.liquidityPercent}%를 유동화 후보로 분리하면 부족 재원을 맞출 수 있습니다.`,
    `- 급매로 전체 자산을 처분하는 대신 일부 권리만 구조화하면 약 ${formatWon(plan.avoidedDiscountLoss)}의 급매 할인 손실을 피하는 전략이 가능합니다.`
  ].join("\n");
}

function renderConsultingPanel(scenario, details) {
  if (!details.assetValue) {
    consultingMount.innerHTML = `
      <div class="consulting-head">
        <div class="consulting-title-row">
          <span class="eyebrow">Consulting Result</span>
          <span class="scenario-chip">${scenario.title}</span>
        </div>
        <h2>권리 이전 전략 요약</h2>
      </div>
      <p>입력된 목적에 맞춰 권리 이전 방식과 필요한 인증 항목을 정리했습니다.</p>
    `;
    return;
  }

  if (scenario.id === "lifetimeGift") {
    renderGiftConsultingPanel(scenario, details);
    return;
  }

  if (scenario.id === "familySettlement") {
    renderSettlementConsultingPanel(scenario, details);
    return;
  }

  if (scenario.id === "externalLiquidity") {
    renderLiquidityConsultingPanel(scenario, details);
    return;
  }

  const plan = calculateInheritancePlan(details);
  consultingMount.innerHTML = `
    <div class="consulting-head">
      <div class="consulting-title-row">
        <span class="eyebrow">Consulting Result</span>
        <span class="scenario-chip">${scenario.title}</span>
      </div>
      <h2>상속세 납부 재원 전략</h2>
      <p>${details.assetName}을 급매하지 않고 일부 권리 유동화로 납부 재원을 맞추는 안입니다.</p>
    </div>
    <div class="consulting-grid">
      ${consultingMetric("예상 상속세", formatWon(plan.estimatedTax), "상속재산가액에서 기본 공제 가정을 반영")}
      ${consultingMetric("부족 현금", formatWon(plan.cashShortfall), `${formatWon(plan.cashOnHand)} 보유 현금 반영 후`)}
      ${consultingMetric("필요 유동화", `${plan.liquidityPercent}%`, "납부 재원 확보에 필요한 최소 비율")}
      ${consultingMetric("급매 손실 회피", formatWon(plan.avoidedDiscountLoss), "10% 급매 할인 가정 기준")}
    </div>
    <div class="strategy-line">
      <b>추천:</b> 배우자 50%, 아들 25%, 딸 25% 상속 구조를 유지하면서 약 ${plan.liquidityPercent}% 권리를 유동화 후보로 분리합니다.
    </div>
  `;
}

function renderGiftConsultingPanel(scenario, details) {
  const plan = calculateGiftPlan(details);
  consultingMount.innerHTML = consultingPanelTemplate({
    scenarioTitle: scenario.title,
    title: "생전 증여 세금 전략",
    copy: `${details.assetName}의 일부 지분을 조건 날짜에 이전하는 안입니다.`,
    metrics: [
      consultingMetric("증여 대상 가치", formatWon(plan.giftValue), `${plan.giftPercent}% 지분 기준`),
      consultingMetric("예상 증여세", formatWon(plan.estimatedTax), "성년 자녀 공제 5천만원 가정"),
      consultingMetric("원소유자 잔여", `${100 - plan.giftPercent}%`, formatWon(plan.retainedValue)),
      consultingMetric("이전 시점", details.targetDate, "조건 충족 시 권리 이전")
    ],
    strategy: `추천: ${plan.giftPercent}%만 조건부 증여 권리로 분리하고, 나머지 ${100 - plan.giftPercent}%는 원소유자 보유 권리로 유지합니다.`
  });
}

function renderSettlementConsultingPanel(scenario, details) {
  const plan = calculateSettlementPlan(details);
  consultingMount.innerHTML = consultingPanelTemplate({
    scenarioTitle: scenario.title,
    title: "가족 간 지분 정산 전략",
    copy: `${details.assetName}의 현재 지분과 목표 지분 차이를 정산금으로 맞추는 안입니다.`,
    metrics: [
      consultingMetric("자산가액", formatWon(plan.assetValue), "입력 예상가액 기준"),
      consultingMetric("목표 지분 차이", `${plan.shiftPercent}%`, "50:50에서 60:40 조정"),
      consultingMetric("정산금", formatWon(plan.settlementAmount), "이전되는 지분 가치"),
      consultingMetric("권리 재배치", "60 / 40", "정산 후 보유 구조")
    ],
    strategy: `추천: ${formatWon(plan.settlementAmount)} 정산금을 기준으로 보유 구조를 저 60%, 형제 40%로 재배치합니다.`
  });
}

function renderLiquidityConsultingPanel(scenario, details) {
  const plan = calculateLiquidityPlan(details);
  consultingMount.innerHTML = consultingPanelTemplate({
    scenarioTitle: scenario.title,
    title: "외부 유동화 조달 전략",
    copy: `${details.assetName}의 일부 권리만 외부 투자자에게 제시해 필요한 현금을 확보하는 안입니다.`,
    metrics: [
      consultingMetric("필요 현금", formatWon(plan.targetCash), "입력 조달 목표"),
      consultingMetric("필요 지분", `${plan.requiredPercent}%`, "예상가액 대비 조달 비율"),
      consultingMetric("제안 지분", `${plan.offeredPercent}%`, "투자자에게 제시할 후보 지분"),
      consultingMetric("잔여 보유", `${100 - plan.offeredPercent}%`, "원소유자 보유 권리")
    ],
    strategy: `추천: ${plan.offeredPercent}%를 유동화 후보로 분리하면 목표 현금 ${formatWon(plan.targetCash)}를 확보하고도 ${100 - plan.offeredPercent}% 권리를 유지할 수 있습니다.`
  });
}

function consultingPanelTemplate({ scenarioTitle, title, copy, metrics, strategy }) {
  return `
    <div class="consulting-head">
      <div class="consulting-title-row">
        <span class="eyebrow">Consulting Result</span>
        <span class="scenario-chip">${scenarioTitle}</span>
      </div>
      <h2>${title}</h2>
      <p>${copy}</p>
    </div>
    <div class="consulting-grid">
      ${metrics.join("")}
    </div>
    <div class="strategy-line">
      <b>추천:</b> ${strategy.replace(/^추천:\s*/, "")}
    </div>
  `;
}

function consultingMetric(label, value, note) {
  return `
    <div class="consulting-metric">
      <span>${label}</span>
      <strong>${value}</strong>
      <em>${note}</em>
    </div>
  `;
}

function calculateInheritancePlan(details) {
  const assetValue = details.assetValue || 0;
  const cashOnHand = details.cashOnHand || 0;
  const assumedDeduction = 1100000000;
  const taxableBase = Math.max(assetValue - assumedDeduction, 0);
  const estimatedTax = calculateInheritanceTax(taxableBase);
  const cashShortfall = Math.max(estimatedTax - cashOnHand, 0);
  const liquidityPercent = assetValue ? Math.ceil((cashShortfall / assetValue) * 100) : 0;
  const avoidedDiscountLoss = Math.round(assetValue * 0.1);

  return {
    assetValue,
    cashOnHand,
    taxableBase,
    estimatedTax,
    cashShortfall,
    liquidityPercent,
    avoidedDiscountLoss
  };
}

function calculateInheritanceTax(taxableBase) {
  const brackets = [
    { limit: 100000000, rate: 0.1, deduction: 0 },
    { limit: 500000000, rate: 0.2, deduction: 10000000 },
    { limit: 1000000000, rate: 0.3, deduction: 60000000 },
    { limit: 3000000000, rate: 0.4, deduction: 160000000 },
    { limit: Infinity, rate: 0.5, deduction: 460000000 }
  ];
  const bracket = brackets.find((item) => taxableBase <= item.limit);
  return Math.max(Math.round(taxableBase * bracket.rate - bracket.deduction), 0);
}

function calculateGiftPlan(details) {
  const giftPercent = details.transferPercent || 40;
  const giftValue = Math.round((details.assetValue * giftPercent) / 100);
  const taxableBase = Math.max(giftValue - 50000000, 0);
  const estimatedTax = calculateInheritanceTax(taxableBase);
  return {
    giftPercent,
    giftValue,
    estimatedTax,
    retainedValue: details.assetValue - giftValue
  };
}

function calculateSettlementPlan(details) {
  const targetPercent = details.targetOwnerPercent || 60;
  const currentPercent = details.currentOwnerPercent || 50;
  const shiftPercent = Math.max(targetPercent - currentPercent, 0);
  return {
    assetValue: details.assetValue,
    shiftPercent,
    settlementAmount: Math.round((details.assetValue * shiftPercent) / 100)
  };
}

function calculateLiquidityPlan(details) {
  const targetCash = details.liquidityAmountValue || 0;
  const offeredPercent = details.transferPercent || 30;
  const requiredPercent = details.assetValue ? Math.ceil((targetCash / details.assetValue) * 100) : 0;
  return {
    targetCash,
    offeredPercent,
    requiredPercent
  };
}

function getScenarioResponseProfile(scenarioId) {
  return {
    inheritance: {
      opening: "사망 이후 가족에게 권리가 넘어가는 상황으로 읽었습니다.",
      tokenPreview: "권리 구조화 단계에서는 사망 확인 오라클이 충족된 뒤 전체 권리를 입력된 배분 조건에 맞춰 분할합니다."
    },
    lifetimeGift: {
      opening: "사망 전 특정 시점에 미리 넘기는 증여 요청으로 읽었습니다.",
      tokenPreview: "권리 구조화 단계에서는 날짜나 나이 조건이 충족되면 수증자에게 일부 권리가 이전되는 조건부 증여 구조로 구성합니다."
    },
    familySettlement: {
      opening: "가족 또는 공동소유자 사이의 지분 조정 문제로 읽었습니다.",
      tokenPreview: "권리 구조화 단계에서는 기존 보유 비율과 목표 비율을 비교하고, 정산금까지 반영해 보유 구조를 재배치합니다."
    },
    externalLiquidity: {
      opening: "자산 일부를 외부에 제공해 현금을 확보하려는 요청으로 읽었습니다.",
      tokenPreview: "토큰화 단계에서는 원소유자 보유분과 외부 투자자에게 제시할 유동화 후보 unit을 분리해 보여줍니다."
    }
  }[scenarioId];
}

async function streamText(target, text, runId) {
  let index = 0;
  target.classList.add("is-streaming");

  while (index < text.length) {
    if (runId !== latestRunId) return;
    const size = chooseChunkSize(text[index]);
    index = Math.min(index + size, text.length);
    target.textContent = text.slice(0, index);
    target.scrollIntoView({ block: "end", behavior: "smooth" });
    await wait(18 + Math.random() * 34);
  }

  target.classList.remove("is-streaming");
}

function chooseChunkSize(char) {
  if (char === "\n") return 1;
  return Math.floor(1 + Math.random() * 4);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderIdentityPending(wallet, requiredCredentials) {
  identityMount.innerHTML = `
    <div class="identity-summary">
      <span class="eyebrow">DID / VC / VP</span>
      <div class="identity-status checking">확인 중</div>
      <h2>상담 전 인증을 확인하고 있습니다</h2>
      <p>${requiredCredentials.map((name) => getCredentialLabel(name)).join(", ")} 항목을 확인합니다.</p>
    </div>
    <div class="check-list">
      ${requiredCredentials.map((name) => checkItem(getCredentialLabel(name), "대기")).join("")}
    </div>
    <div class="quiet-log" id="identity-log"></div>
  `;
}

function renderIdentityVerified(wallet, credentials) {
  identityMount.innerHTML = `
    <div class="identity-summary">
      <span class="eyebrow">DID / VC / VP</span>
      <div class="identity-status verified">완료</div>
      <h2>상담 전 인증이 완료되었습니다</h2>
      <p>제출된 VP에서 본인, 가족 관계, 자산 소유 항목을 확인했습니다.</p>
    </div>
    <div class="check-list">
      ${credentials.map((credential) => checkItem(getCredentialLabel(credential.name), "완료")).join("")}
    </div>
    <details class="developer-details">
      <summary>인증 상세</summary>
      <dl>
        <div><dt>DID</dt><dd>${wallet.did}</dd></div>
        ${credentials
          .map(
            (credential) => `
              <div>
                <dt>${credential.name}</dt>
                <dd>${credential.issuer} · ${credential.target}</dd>
              </div>
            `
          )
          .join("")}
      </dl>
    </details>
  `;
}

function appendIdentityLog(step) {
  const log = document.querySelector("#identity-log");
  if (!log) return;
  log.textContent = getFriendlyIdentityStep(step.status);
}

function checkItem(label, state) {
  return `
    <div class="check-item">
      <span>${state === "완료" ? "✓" : "·"}</span>
      <b>${label}</b>
      <em>${state}</em>
    </div>
  `;
}

function getCredentialLabel(name) {
  return {
    KycCredential: "본인 확인",
    FamilyRelationCredential: "가족 관계",
    AssetOwnershipCredential: "자산 소유"
  }[name] || name;
}

function getFriendlyIdentityStep(status) {
  return {
    SUBMITTED: "사용자 지갑 정보를 확인하는 중입니다.",
    CHECKING: "필수 인증 정보를 대조하는 중입니다.",
    VERIFIED: "인증 확인이 완료되었습니다."
  }[status] || "인증을 확인하는 중입니다.";
}

function renderTokenState(state) {
  const { tokenization, rights, logs } = state;
  const progress = getTokenProgress(tokenization.status);
  const isDone = tokenization.status === "ISSUED";
  const isStructuring = tokenization.status === "STRUCTURING";

  tokenMount.innerHTML = `
    <div class="token-hero ${isDone ? "complete" : "active"}">
      <div class="token-orbit" aria-hidden="true">
        <span></span>
        <span></span>
        <span></span>
      </div>
      <div>
        <span class="eyebrow">Tokenization / Rights</span>
        <h2>${isDone ? "권리 구조화 완료" : "권리 구조화 중"}</h2>
        <p>${getTokenStatusMessage(tokenization.status)}</p>
      </div>
    </div>
    <div class="progress-track" aria-label="권리 구조화 진행률">
      <i style="width: ${progress}%"></i>
    </div>
    <div class="pipeline">
      ${renderPipelineStep("PENDING", tokenization.status, "접수")}
      ${renderPipelineStep("STRUCTURING", tokenization.status, "분할 계산")}
      ${renderPipelineStep("ISSUED", tokenization.status, "구조화 완료")}
    </div>
    ${renderTokenBody(tokenization, rights, logs, isStructuring, isDone)}
  `;
}

function renderTokenBody(tokenization, rights, logs, isStructuring, isDone) {
  if (!isStructuring && !isDone) {
    return `
      <div class="token-stage-card">
        <b>신청 내용을 접수했습니다.</b>
        <p>${logs.at(-1)}</p>
      </div>
    `;
  }

  if (isStructuring) {
    return `
      <dl class="token-meta">
        <div><dt>시나리오</dt><dd>${tokenization.scenario_type}</dd></div>
        <div><dt>전체 권리</dt><dd class="calculating">계산 중</dd></div>
        <div><dt>배분안</dt><dd class="calculating">생성 중</dd></div>
      </dl>
      <h3>배분안 생성 중</h3>
      <div class="rights-loading">
        <span></span>
        <span></span>
        <span></span>
      </div>
      <div class="quiet-log">${logs.at(-1)}</div>
    `;
  }

  return `
    <dl class="token-meta">
      <div><dt>전체 권리</dt><dd>${tokenization.total_supply.toLocaleString()} 단위</dd></div>
      <div><dt>시나리오</dt><dd>${tokenization.scenario_type}</dd></div>
      <div><dt>권리 성격</dt><dd>${tokenization.token_nature}</dd></div>
    </dl>
    <h3>최종 배분안</h3>
    <div class="rights-table">
      <div class="rights-head"><span>대상</span><span>관계</span><span>단위</span><span>권리</span></div>
      ${rights
        .map(
          (right) => `
            <div class="rights-row">
              <span>${right.holder}</span>
              <span>${right.relationship}</span>
              <span>${right.units.toLocaleString()}</span>
              <span>${getRightTypeLabel(right.rights_type)}</span>
            </div>
          `
        )
        .join("")}
    </div>
    <details class="developer-details">
      <summary>구조화 상세</summary>
      <dl>
        <div><dt>token_id</dt><dd>${tokenization.token_id}</dd></div>
        <div><dt>status</dt><dd>${tokenization.status}</dd></div>
        <div><dt>logs</dt><dd>${logs.join(" / ")}</dd></div>
      </dl>
    </details>
  `;
}

function renderPipelineStep(step, current, label) {
  const order = ["PENDING", "STRUCTURING", "ISSUED"];
  const currentIndex = order.indexOf(current);
  const stepIndex = order.indexOf(step);
  const state = stepIndex < currentIndex ? "done" : stepIndex === currentIndex ? "current" : "waiting";

  return `
    <div class="pipeline-step ${state}">
      <span>${state === "done" ? "✓" : stepIndex + 1}</span>
      <b>${label}</b>
    </div>
  `;
}

function getTokenProgress(status) {
  return {
    PENDING: 24,
    STRUCTURING: 68,
    ISSUED: 100
  }[status] || 0;
}

function getTokenStatusLabel(status) {
  return {
    PENDING: "접수",
    STRUCTURING: "구조화 중",
    ISSUED: "완료"
  }[status] || status;
}

function getTokenStatusMessage(status) {
  return {
    PENDING: "입력 결과와 인증 확인 내용을 바탕으로 권리 구조화를 준비하고 있습니다.",
    STRUCTURING: "전체 권리 단위를 계산하고 대상자별 배분안을 생성하고 있습니다.",
    ISSUED: "Tokenization과 Rights 상태를 확정하고 권리 구조화를 완료했습니다."
  }[status] || "권리 구조화를 진행하고 있습니다.";
}

function getRightTypeLabel(type) {
  return {
    INHERITANCE_CLAIM: "상속 권리",
    GIFT_RECEIVABLE: "증여 수령권",
    RETAINED_OWNERSHIP: "보유 권리",
    FAMILY_SETTLED_RIGHT: "정산 후 권리",
    COMPENSATED_RIGHT: "정산 대상 권리",
    LIQUIDITY_CANDIDATE: "유동화 후보"
  }[type] || type;
}

function parseNaturalScenario(input) {
  const text = normalize(input);

  const answers = {
    primaryGoal: inferPrimaryGoal(text),
    timing: inferTiming(text),
    participants: inferParticipants(text),
    assetState: inferAssetState(text),
    cashNeed: inferCashNeed(text)
  };

  const details = {
    userName: extractUserName(input),
    assetName: extractAssetName(input),
    assetValue: extractMoneyAfter(input, ["예상가액", "시세", "가액", "가격"]),
    cashOnHand: extractMoneyAfter(input, ["보유 현금", "현금", "납부 재원"]),
    transferPercent: extractTransferPercent(input),
    currentOwnerPercent: extractLabeledPercent(input, ["현재 저", "현재 본인", "저"]),
    targetOwnerPercent: extractTargetOwnerPercent(input),
    liquidityAmountValue: extractMoneyAfter(input, ["현금 확보", "확보", "매각해서", "조달"]),
    familyMemo: extractFamilyMemo(input),
    targetDate: extractTargetDate(input, answers),
    liquidityAmount: extractLiquidityAmount(input, answers, extractMoneyAfter(input, ["현금 확보", "확보", "매각해서", "조달"])),
    desiredSplit: extractDesiredSplit(input)
  };

  return { answers, details };
}

function inferPrimaryGoal(text) {
  if (has(text, ["유동화", "외부 투자자", "기관", "매각", "현금 확보", "투자자"])) return "cashOut";
  if (has(text, ["공동소유", "공동 소유", "정산", "지분 조정", "다시 나누", "재배정"])) return "rebalanceFamily";
  if (has(text, ["증여", "생전", "미리 주", "수증자"])) return "beforeDeath";
  if (has(text, ["상속", "사망", "사후", "유언", "상속인"])) return "afterDeath";
  return "afterDeath";
}

function inferTiming(text) {
  if (has(text, ["사망", "사후", "오라클"])) return "deathOracle";
  if (/\d{4}년|\d{1,2}월|\d{1,2}일|만\s*\d+|나이|생일/.test(text) || has(text, ["날짜"])) return "dateOrAge";
  if (has(text, ["합의", "정산", "조정"])) return "agreement";
  if (has(text, ["투자자", "기관", "매각", "유동화"])) return "investorReady";
  return "deathOracle";
}

function inferParticipants(text) {
  if (has(text, ["투자자", "기관", "외부"])) return "outsideInvestor";
  if (has(text, ["공동소유", "공동 소유", "형제", "가족끼리", "부모님"])) return "coOwners";
  if (has(text, ["수증자", "증여", "자녀에게"])) return "donee";
  if (has(text, ["상속인", "배우자", "자녀", "가족"])) return "heirs";
  return "heirs";
}

function inferAssetState(text) {
  if (has(text, ["공동소유", "공동 소유", "공동으로", "가족 보유"])) return "sharedOwnership";
  if (has(text, ["일부 권리", "일부 지분", "분리", "30%", "유동화"])) return "dividableRights";
  if (has(text, ["모르", "불명확"])) return "notSure";
  return "singleOwner";
}

function inferCashNeed(text) {
  if (has(text, ["외부", "매각", "현금 확보", "투자자", "유동화"])) return "externalCash";
  if (has(text, ["정산금", "정산"])) return "familySettlementCash";
  if (has(text, ["추후", "나중"])) return "later";
  return "none";
}

function extractUserName(input) {
  const patterns = [
    /(?:저는|제 이름은|이름은)\s*([가-힣]{2,5})(?=\s*(?:입니다|이에요|예요|이고|,|\.|$))/,
    /([가-힣]{2,5})(?=\s*입니다)/
  ];
  return cleanKoreanLabel(matchFirst(input, patterns)) || "사용자";
}

function extractAssetName(input) {
  const assetWords = "(아파트|상가|토지|건물|주택|오피스텔|부동산|빌딩)";
  const direct = input.match(new RegExp(`([가-힣A-Za-z0-9\\s]{2,24}${assetWords})`));
  if (direct) return direct[1].trim();
  return "서울 소재 부동산";
}

function extractMoneyAfter(input, labels) {
  for (const label of labels) {
    const pattern = new RegExp(`${label}[^0-9]{0,12}(\\d+(?:\\.\\d+)?)\\s*(억|천만|만)?\\s*원?`);
    const match = input.match(pattern);
    if (match) return parseMoney(match[1], match[2]);
  }
  return 0;
}

function parseMoney(amount, unit = "") {
  const value = Number(amount);
  if (!Number.isFinite(value)) return 0;
  if (unit === "억") return Math.round(value * 100000000);
  if (unit === "천만") return Math.round(value * 10000000);
  if (unit === "만") return Math.round(value * 10000);
  return Math.round(value);
}

function formatWon(value) {
  if (!value) return "입력 없음";
  const eok = value / 100000000;
  if (eok >= 1) {
    return `${Number.isInteger(eok) ? eok : eok.toFixed(1)}억원`;
  }
  return `${Math.round(value / 10000).toLocaleString()}만원`;
}

function extractTransferPercent(input) {
  const patterns = [
    /지분\s*(\d+)%/,
    /일부 권리\s*(\d+)%/,
    /권리\s*(\d+)%/
  ];
  return Number(matchFirst(input, patterns)) || 0;
}

function extractLabeledPercent(input, labels) {
  for (const label of labels) {
    const match = input.match(new RegExp(`${label}\\s*(\\d+)%`));
    if (match) return Number(match[1]) || 0;
  }
  return 0;
}

function extractTargetOwnerPercent(input) {
  const adjustment = input.match(/조정[^.。]*?저\s*(\d+)%/);
  if (adjustment) return Number(adjustment[1]) || 0;
  const matches = [...input.matchAll(/저\s*(\d+)%/g)];
  return matches.length ? Number(matches[matches.length - 1][1]) || 0 : 0;
}

function extractFamilyMemo(input) {
  const people = [];
  [
    /배우자/g,
    /자녀\s+[A-Z0-9]+/g,
    /아들(?:\s*[A-Z0-9])?/g,
    /딸(?:\s*[A-Z0-9])?/g,
    /형제/g,
    /부모님/g,
    /가족/g,
    /수증자/g,
    /외부 투자자/g
  ].forEach((pattern) => {
    [...input.matchAll(pattern)].forEach((match) => people.push(cleanKoreanLabel(match[0])));
  });

  const unique = [...new Set(people)].filter(Boolean);
  return unique.length ? unique.join(", ") : "관계자 미상";
}

function cleanKoreanLabel(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(에게|한테|으로|로|와|과|은|는|이|가|을|를|도|만|의)$/g, "")
    .replace(/(입니다|이에요|예요|이고)$/g, "")
    .trim();
}

function extractTargetDate(input, answers) {
  const dateLike = input.match(/(\d{4}년\s*\d{1,2}월\s*\d{1,2}일|\d{4}년|\d{1,2}월\s*\d{1,2}일|만\s*\d+\s*세?)/);
  if (dateLike) return dateLike[1];
  if (answers.timing === "deathOracle") return "사망 확인 오라클 이벤트 이후";
  if (answers.timing === "agreement") return "가족 간 합의 완료 이후";
  if (answers.timing === "investorReady") return "외부 투자자 검토 준비 시점";
  return "검증 가능한 표준 조건 충족 시";
}

function extractLiquidityAmount(input, answers, liquidityAmountValue = 0) {
  if (liquidityAmountValue) return formatWon(liquidityAmountValue);
  const amount = input.match(/(\d+(?:억|만|천)?\s*원|\d+%)/);
  if (amount && answers.cashNeed !== "none") return amount[1];
  if (answers.cashNeed === "externalCash") return "외부 매각 필요 금액 미정";
  if (answers.cashNeed === "familySettlementCash") return "가족 간 정산금 미정";
  return "없음";
}

function extractDesiredSplit(input) {
  const percentParts = [...input.matchAll(/([가-힣A-Za-z0-9\s]+?\s*\d+%)/g)].map((match) => match[1].trim());
  if (percentParts.length) return percentParts.join(", ");
  if (/균등|똑같이|동일/.test(input)) return "균등 배분";
  return "입력 조건 기준 산정";
}

function normalize(input) {
  return String(input || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function has(text, keywords) {
  return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
}

function matchFirst(input, patterns) {
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) return match[1].trim();
  }
  return "";
}

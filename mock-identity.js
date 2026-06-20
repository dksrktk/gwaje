const CREDENTIALS = {
  KycCredential: {
    target: "본인 확인",
    issuer: "외부 신뢰 기관",
    note: "DID 지갑 소유주와 사용자 일치 여부 확인"
  },
  FamilyRelationCredential: {
    target: "가족 관계",
    issuer: "정부/법원",
    note: "상속인 및 수증자의 법적 적격성 확인"
  },
  AssetOwnershipCredential: {
    target: "자산 소유",
    issuer: "등기소/신탁사",
    note: "유동화 대상 실물자산의 소유권 및 권리 확인"
  }
};

export function createMockWallet(userName = "사용자") {
  return {
    did: `did:heritage:${slugify(userName)}-${Math.floor(1000 + Math.random() * 9000)}`,
    holder: userName,
    credentials: Object.entries(CREDENTIALS).map(([name, config]) => ({
      name,
      ...config,
      issuedAt: new Date().toISOString(),
      status: "READY"
    }))
  };
}

export async function verifyPresentation(requiredCredentials, wallet, onStep) {
  const steps = [
    { status: "SUBMITTED", message: `${wallet.did} 지갑에서 VP 제출` },
    { status: "CHECKING", message: "자격증명 발급 주체 확인" },
    { status: "CHECKING", message: "제출자와 DID 소유자 일치 여부 확인" },
    { status: "VERIFIED", message: "필수 인증 항목 확인 완료" }
  ];

  for (const step of steps) {
    onStep?.(step);
    await wait(750);
  }

  return requiredCredentials.map((name) => ({
    ...CREDENTIALS[name],
    name,
    status: "VERIFIED"
  }));
}

export function listCredentialDefinitions() {
  return CREDENTIALS;
}

function slugify(value) {
  return String(value || "user")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "-")
    .replace(/^-|-$/g, "");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

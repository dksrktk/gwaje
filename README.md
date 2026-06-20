# AI-guided Scenario Engine

자산 승계 상황을 자연어로 입력하면 상속, 생전 증여, 가족 간 정산, 외부 유동화 중 적합한 시나리오를 판단하고 DID/VC 인증 흐름과 권리 구조화 과정을 보여주는 정적 웹 프로토타입입니다.

## 실행 방법

```bash
python3 -m http.server 4173
```

브라우저에서 아래 주소를 엽니다.

```text
http://localhost:4173/
```

## 주요 파일

- `index.html`: 화면 구조
- `styles.css`: 화면 스타일
- `app.js`: 입력 처리와 UI 흐름
- `scenario-engine.js`: 시나리오 점수화
- `mock-identity.js`: DID/VC/VP 인증 모의
- `mock-tokenization.js`: 권리 단위 구조화 모의
- `standalone.html`: 단일 파일 실행본


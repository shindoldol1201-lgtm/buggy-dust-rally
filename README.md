# 버기 흙먼지 랠리

브라우저에서 바로 하는 3D 오프로드 버기 레이싱입니다. 코스 6개, 버기 4종, AI 난이도 4단계, 최대 6명 실시간 멀티플레이를 지원합니다.

```bash
npm install && npm start      # http://localhost:3000
```

| 파일 | 내용 |
|---|---|
| `server/server.js` | 게임 파일 제공, 멀티플레이 방 중계 (`/ws`) |
| `game.js`, `net.js` | 입력, 경주 진행, 화면, 멀티플레이 |
| `buggy.js` | 차량 물리, AI 운전 |
| `world.js` | 코스, 지형, 레이싱 라인 |
| `fx.js` | 그래픽 효과 |
| `blender/` | 버기와 소품 모델링 스크립트 (`pip install bpy`), `*-model.js`를 생성 |

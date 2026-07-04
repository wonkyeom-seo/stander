# Standrer

학교 축제와 공연을 위한 음악 기반 대형 편집기입니다. 최대 60명의 위치를
장면별로 배치하고, 음악 타임라인과 함께 이동을 재생할 수 있습니다.

## 주요 기능

- 번호·이름 기반 인원 관리, 장면별 등장·퇴장
- 정규화 SVG 좌표와 반응형 무대, 확대·축소, 다중 선택, 정렬·간격 맞춤
- 장면 마커와 도착 전 이동 시간 기반 직선 보간
- MP3/WAV/M4A/AAC 업로드, 비파괴 분할·자르기·공백·겹침·페이드
- Web Audio 재생, 750ms 서버 자동 저장, 오프라인 임시 초안
- 100단계 실행취소·다시실행, 자동 버전 스냅샷과 복원
- ID·비밀번호 로그인, 프로젝트 소유권 검사, 리비전 충돌 감지

## 로컬 실행

Node.js 20.9 이상이 필요합니다.

```bash
cp .env.example .env.local
npm install
npm run dev
```

기본 `STORAGE_MODE=local`에서는 `data/` 아래의 JSON과 오디오 파일을
사용하므로 PostgreSQL 없이 전체 기능을 확인할 수 있습니다.

## 프로덕션 저장소

1. `scripts/schema.sql`을 PostgreSQL에 적용합니다.
2. `.env.example`의 `DATABASE_URL`, `SESSION_SECRET`, S3 호환 비공개 버킷
   설정을 채웁니다.
3. `STORAGE_MODE=postgres`로 설정합니다.

프로덕션 모드에서는 PostgreSQL에 사용자·프로젝트·버전 문서를 저장하고,
오디오는 10분 만료 업로드 URL과 15분 만료 다운로드 URL을 통해 S3 호환
비공개 버킷에서 전달합니다.

## 검증

```bash
npm run typecheck
npm test
npm run build
npm audit --omit=dev
```

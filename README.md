# YoutubeCommentGrabber

유튜브 영상 댓글을 수집해 이벤트 참여 여부를 판정하고 CSV로 저장합니다.

- **키워드**: 쉼표 구분, 하나라도 포함되면 O
- **퀴즈**: 한 줄(`-q` 하나)에 한 문제, 쉼표는 허용 정답 (예: `체리 스위치, 2번`). 모든 문제를 맞혀야 O
- 띄어쓰기·대소문자 무시 (`체리스위치` = `체리 스위치`)
- **구독 여부**: YouTube Data API 키가 있을 때만. 구독 목록을 비공개로 둔 사람은 `비공개`로 표시

댓글 수집 자체는 API 키가 필요 없습니다.

## 사용

GUI: `YoutubeCommentGrabber.exe` 실행 (또는 `python grabber.py`)

CLI:
```
pip install -r requirements.txt
python grabber.py "https://youtu.be/영상ID" -k "이벤트참여,응모" -q "체리 스위치, 2번" --key API키 -o out.csv
```

CSV 열: `index, 작성일, 유저명, 코멘트` + 사용한 옵션만 `키워드 / 퀴즈 / 구독`

## 참고

- 작성일은 유튜브가 상대 시각("3일 전")만 제공해 근사값입니다.
- 대댓글은 기본 제외 (`--replies` 또는 GUI 체크박스로 포함).

## exe 빌드

```
pip install pyinstaller
pyinstaller --onefile --windowed --name YoutubeCommentGrabber grabber.py
```

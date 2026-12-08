"""유튜브 댓글 이벤트 검사기 -> CSV

인자 없이 실행하면 GUI. CLI:
  python grabber.py <영상URL> [-k "키워드1,키워드2"] [-q "체리 스위치, 2번" -q "B"] [--key API키] [-o out.csv]

댓글 수집은 API 키 없이 동작. API 키(또는 환경변수 YT_API_KEY)를 주면 구독 여부도 확인.
"""
import argparse
import csv
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime

API = 'https://www.googleapis.com/youtube/v3/'


def norm(s):  # 공백/대소문자 무시: "체리 스위치" == "체리스위치"
    return re.sub(r'\s+', '', s).lower()


def split_list(s):
    return [x for x in map(norm, s.split(',')) if x]


def match_keywords(text, keywords):
    """쉼표 구분, 하나라도 포함되면 True. 키워드 없으면 None(검사 안 함)."""
    ks = split_list(keywords or '')
    if not ks:
        return None
    t = norm(text)
    return any(k in t for k in ks)


def match_quiz(text, questions):
    """questions: 문제별 문자열 목록. 문자열 안의 쉼표는 허용 정답. 모든 문제를 맞혀야 True."""
    qs = [a for a in map(split_list, questions or []) if a]
    if not qs:
        return None
    t = norm(text)
    return all(any(a in t for a in alts) for alts in qs)


def video_id(url):
    s = url.strip()
    if re.fullmatch(r'[\w-]{11}', s):
        return s
    m = re.search(r'(?:v=|youtu\.be/|shorts/|live/|embed/)([\w-]{11})', s)
    return m and m.group(1)


def ox(v):
    return '' if v is None else 'O' if v else 'X'


def safe(v):  # 엑셀 수식 주입 방지
    s = '' if v is None else str(v)
    return "'" + s if s[:1] in ('=', '+', '-', '@', '\t', '\r') else s


class ApiError(Exception):
    pass


def api(path, key, **params):
    url = API + path + '?' + urllib.parse.urlencode({**params, 'key': key})
    try:
        with urllib.request.urlopen(url, timeout=15) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        err = json.load(e).get('error', {})
        raise ApiError((err.get('errors') or [{}])[0].get('reason', ''), err.get('message', str(e)))


def sub_status(author, channel, key):
    """구독 목록을 공개한 사람만 확인 가능. 실패해도 수집한 댓글은 버리지 않도록 예외 대신 상태 문자열."""
    try:
        return '구독' if api('subscriptions', key, part='id', channelId=author, forChannelId=channel)['items'] else '미구독'
    except ApiError as e:
        return {'subscriptionForbidden': '비공개', 'quotaExceeded': '할당량초과'}.get(e.args[0], '확인불가')
    except OSError:
        return '확인불가'


def run(url, keywords='', quiz=(), key=None, replies=False, out=None, limit=None, log=print):
    """수집 -> 판정 -> CSV 저장. 사용자 입력 오류는 ValueError. 반환: 저장 경로."""
    vid = video_id(url)
    if not vid:
        raise ValueError('영상 링크를 인식하지 못했습니다')

    owner = None
    if key:  # 키 오류는 댓글 수집 전에 알 수 있게 먼저 호출
        try:
            items = api('videos', key, part='snippet', id=vid)['items']
        except ApiError as e:
            raise ValueError(f'API 오류: {e.args[1]}')
        if not items:
            raise ValueError('영상을 찾을 수 없습니다')
        owner = items[0]['snippet']['channelId']

    from youtube_comment_downloader import SORT_BY_RECENT, YoutubeCommentDownloader
    log('댓글 수집 중...')
    comments = []
    for c in YoutubeCommentDownloader().get_comments_from_url(f'https://www.youtube.com/watch?v={vid}', sort_by=SORT_BY_RECENT):
        if replies or not c['reply']:
            comments.append(c)
            if len(comments) % 100 == 0:
                log(f'댓글 수집 중... {len(comments)}개')
            if limit and len(comments) >= limit:
                break
    comments.reverse()  # 오래된 순: 먼저 단 댓글이 1번째

    subs = {}
    if owner:
        authors = sorted({c['channel'] for c in comments} - {owner})
        log(f'구독 확인 중... {len(authors)}명')
        with ThreadPoolExecutor(8) as ex:
            subs = dict(zip(authors, ex.map(lambda ch: sub_status(ch, owner, key), authors)))

    # 열: index/작성일/유저명/코멘트 + 쓴 옵션만(키워드/퀴즈/구독)
    head = ['index', '작성일', '유저명', '코멘트']
    use_kw, use_quiz = bool(split_list(keywords)), any(map(split_list, quiz))
    head += ['키워드'] * use_kw + ['퀴즈'] * use_quiz + ['구독'] * bool(owner)
    rows = []
    for i, c in enumerate(comments, 1):
        t = c.get('time_parsed')  # 유튜브는 "3일 전" 같은 상대시각만 줘서 근사값
        r = [i, datetime.fromtimestamp(t).strftime('%Y-%m-%d %H:%M') if t else c['time'], c['author'], safe(c['text'])]
        r += [ox(match_keywords(c['text'], keywords))] * use_kw + [ox(match_quiz(c['text'], quiz))] * use_quiz
        r += ['채널주인' if c['channel'] == owner else subs.get(c['channel'], '')] * bool(owner)
        rows.append(r)

    out = out or f'comments_{vid}_{date.today()}.csv'
    with open(out, 'w', newline='', encoding='utf-8-sig') as f:  # BOM: 엑셀 한글 깨짐 방지
        csv.writer(f).writerows([head] + rows)

    cnt = Counter(subs.values())
    col = lambda name: sum(r[head.index(name)] == 'O' for r in rows)
    log(f'완료: 댓글 {len(rows)}개'
        + (f" · 구독 {cnt['구독']} 미구독 {cnt['미구독']} 비공개 {cnt['비공개']}" if owner else ' · 구독 확인 안 함(API 키 없음)')
        + (f" · 키워드 O {col('키워드')}" if use_kw else '')
        + (f" · 퀴즈 O {col('퀴즈')}" if use_quiz else '')
        + (f"\n경고: API 할당량 초과로 {cnt['할당량초과']}명 구독 미확인" if cnt['할당량초과'] else ''))
    return out


def main(argv=None):
    p = argparse.ArgumentParser(description='유튜브 댓글 이벤트 검사기 -> CSV (인자 없이 실행하면 GUI)')
    p.add_argument('url', help='영상 링크 또는 영상 ID')
    p.add_argument('-k', '--keywords', default='', help='쉼표 구분, 하나라도 포함되면 O')
    p.add_argument('-q', '--quiz', action='append', default=[],
                   help='문제 하나당 -q 한 번. 쉼표는 허용 정답. 예: -q "체리 스위치, 2번"')
    p.add_argument('--key', default=os.environ.get('YT_API_KEY'), help='YouTube Data API 키. 있으면 구독 여부 확인')
    p.add_argument('--replies', action='store_true', help='대댓글도 포함')
    p.add_argument('--limit', type=int, help='최근 댓글 N개만 (테스트용)')
    p.add_argument('-o', '--out', help='출력 CSV 경로')
    a = p.parse_args(argv)
    try:
        out = run(a.url, a.keywords, a.quiz, a.key, a.replies, a.out, a.limit, log=lambda m: print(m, file=sys.stderr))
    except ValueError as e:
        sys.exit(str(e))
    print(f'저장: {out}')


def gui():
    import queue
    import threading
    import tkinter as tk
    from tkinter import filedialog, messagebox, ttk

    root = tk.Tk()
    root.title('유튜브 댓글 이벤트 검사기')
    frm = ttk.Frame(root, padding=12)
    frm.pack(fill='both', expand=True)
    frm.columnconfigure(1, weight=1)

    def row(r, label, w):
        ttk.Label(frm, text=label).grid(row=r, column=0, sticky='nw', pady=4, padx=(0, 8))
        w.grid(row=r, column=1, sticky='ew', pady=4)
        return w

    url = row(0, '영상 링크', ttk.Entry(frm, width=60))
    kw = row(1, '키워드\n(쉼표 구분, 하나라도)', ttk.Entry(frm))
    quiz = row(2, '퀴즈 정답\n(한 줄에 한 문제,\n쉼표는 허용 정답)', tk.Text(frm, height=4, font='TkDefaultFont'))
    key = row(3, 'API 키\n(구독 확인용, 선택)', ttk.Entry(frm, show='*'))
    key.insert(0, os.environ.get('YT_API_KEY', ''))
    rep = tk.BooleanVar()
    ttk.Checkbutton(frm, text='대댓글 포함', variable=rep).grid(row=4, column=1, sticky='w')
    btn = ttk.Button(frm, text='수집 시작')
    btn.grid(row=5, column=1, sticky='e', pady=8)
    status = tk.StringVar(value='영상 링크를 넣고 [수집 시작]을 누르세요.')
    ttk.Label(frm, textvariable=status, wraplength=520).grid(row=6, column=0, columnspan=2, sticky='w')
    q = queue.Queue()  # 작업 스레드 -> UI 스레드 (tkinter는 메인 스레드에서만 만짐)

    def start():
        vid = video_id(url.get())
        if not vid:
            return messagebox.showerror('오류', '영상 링크를 인식하지 못했습니다.')
        out = filedialog.asksaveasfilename(defaultextension='.csv', filetypes=[('CSV', '*.csv')],
                                           initialfile=f'comments_{vid}_{date.today()}.csv')
        if not out:
            return
        args = dict(url=url.get(), keywords=kw.get(), quiz=quiz.get('1.0', 'end').splitlines(),
                    key=key.get().strip() or None, replies=rep.get(), out=out, log=lambda m: q.put(('log', m)))
        btn.state(['disabled'])

        def work():
            try:
                q.put(('done', run(**args)))
            except Exception as e:
                q.put(('err', str(e) or type(e).__name__))

        threading.Thread(target=work, daemon=True).start()

    def poll():
        while not q.empty():
            kind, m = q.get()
            if kind == 'log':
                status.set(m)
                continue
            btn.state(['!disabled'])
            if kind == 'err':
                status.set('오류: ' + m)
                messagebox.showerror('오류', m)
            else:
                messagebox.showinfo('완료', f'{status.get()}\n\n저장: {m}')
        root.after(100, poll)

    btn.configure(command=start)
    poll()
    root.mainloop()


if __name__ == '__main__':
    main() if len(sys.argv) > 1 else gui()

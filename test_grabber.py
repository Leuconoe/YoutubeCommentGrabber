from grabber import match_keywords, match_quiz, safe, video_id

assert match_keywords('정답은 체리스위치!', '체리 스위치, 적축') is True
assert match_keywords('적축이요', '체리 스위치') is False
assert match_keywords('아무거나', '') is None
assert match_quiz('2번 입니다', ['체리 스위치, 2번']) is True
assert match_quiz('체리 스위치 / B', ['체리 스위치, 2번', 'B']) is True
assert match_quiz('체리 스위치', ['체리 스위치, 2번', 'B']) is False
assert match_quiz('x', [' ']) is None
assert video_id('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1') == 'dQw4w9WgXcQ'
assert video_id('https://youtu.be/dQw4w9WgXcQ') == 'dQw4w9WgXcQ'
assert video_id('https://youtube.com/shorts/dQw4w9WgXcQ') == 'dQw4w9WgXcQ'
assert not video_id('nope')
assert safe('=HYPERLINK(1)') == "'=HYPERLINK(1)"
assert safe(3) == '3'
print('ok')

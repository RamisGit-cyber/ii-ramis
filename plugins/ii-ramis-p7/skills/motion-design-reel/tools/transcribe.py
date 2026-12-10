#!/usr/bin/env python3
"""Шаг 2. Речь -> words.json: [{"w": "слово", "s": начало_с, "e": конец_с}, ...] — каждое слово со своим временем.
Запуск:  python transcribe.py <папка проекта> [--lang ru] [--backend auto|faster|cpp] [--model small]
  faster — пакет faster-whisper (pip install faster-whisper), модель скачается сама при первом запуске;
  cpp    — программа whisper-cli (whisper.cpp), модель .bin указывается в --model или в переменной WHISPER_MODEL;
  auto   — faster, если установлен, иначе cpp.
Читает voice16.wav. Результат нужно вычитать глазами: слова с ошибками распознавания правятся в plan.json (поле text), не в words.json."""
import argparse, json, os, re, shutil, subprocess, sys, tempfile

ap = argparse.ArgumentParser()
ap.add_argument('project'); ap.add_argument('--lang', default='ru'); ap.add_argument('--backend', default='auto'); ap.add_argument('--model', default=os.environ.get('WHISPER_MODEL', 'small'))
a = ap.parse_args()
P = os.path.abspath(a.project); wav = os.path.join(P, 'voice16.wav')
if not os.path.exists(wav): sys.exit('Нет voice16.wav — сначала шаг extract.py')

def have_faster():
    try:
        import faster_whisper  # noqa: F401
        return True
    except ImportError:
        return False

def run_faster():
    from faster_whisper import WhisperModel
    m = WhisperModel(a.model, device='cpu', compute_type='int8')
    import wave, numpy as np                                        # читаем wav сами: так не зависим от версии пакета av
    with wave.open(wav, 'rb') as wf: audio = np.frombuffer(wf.readframes(wf.getnframes()), np.int16).astype(np.float32) / 32768.0
    segs, _ = m.transcribe(audio, language=None if a.lang == 'auto' else a.lang, word_timestamps=True, vad_filter=False)
    out = []
    for s in segs:
        for w in (s.words or []):
            t = w.word.strip()
            if t: out.append({'w': t.lower(), 's': round(w.start, 2), 'e': round(w.end, 2)})
    return out

def run_cpp():
    exe = shutil.which('whisper-cli') or shutil.which('whisper-cpp')
    if not exe: sys.exit('Не нашёл ни faster-whisper, ни whisper-cli. Проще всего: pip install faster-whisper')
    model = a.model if os.path.exists(a.model) else None
    if not model: sys.exit('Для whisper-cli укажите файл модели: --model путь/к/ggml-small.bin (или переменная WHISPER_MODEL)')
    tmp = tempfile.mkdtemp(); base = os.path.join(tmp, 'out')
    cmd = [exe, '-m', model, '-f', wav, '-l', a.lang, '-ojf', '-of', base]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    data = json.load(open(base + '.json', encoding='utf-8')); words = []
    for seg in data['transcription']:
        for tk in seg['tokens']:
            txt = tk['text']
            if txt.startswith('[_') or not txt.strip(): continue            # служебные метки
            s, e = tk['offsets']['from'] / 1000, tk['offsets']['to'] / 1000
            if txt.startswith(' ') or not words:
                words.append({'w': txt.strip().lower(), 's': round(s, 2), 'e': round(e, 2)})
            elif re.fullmatch(r'[^\w]+', txt.strip()):                       # знак препинания — приклеиваем к предыдущему слову, время не трогаем
                words[-1]['w'] += txt.strip()
            else:                                                            # продолжение слова
                words[-1]['w'] += txt.strip().lower(); words[-1]['e'] = round(e, 2)
    shutil.rmtree(tmp, ignore_errors=True)
    return words

backend = a.backend
if backend == 'auto': backend = 'faster' if have_faster() else 'cpp'
words = run_faster() if backend == 'faster' else run_cpp()
for w in words: w['w'] = re.sub(r'[.,!?;:«»"()]+$', '', w['w']).strip() or w['w']      # конечная пунктуация в субтитрах не нужна
json.dump(words, open(os.path.join(P, 'words.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print(f'слов: {len(words)} ({backend}) -> {P}/words.json')
print(' '.join(w['w'] for w in words)[:600])

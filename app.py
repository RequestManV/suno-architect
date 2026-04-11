from flask import Flask, request, jsonify, render_template
import os, json, re, time, traceback
import yt_dlp
import google.generativeai as genai

app = Flask(__name__)
os.makedirs('temp', exist_ok=True)

GEMINI_MODEL = 'gemini-2.0-flash'


def _to_int(v, default=0):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return default


def _to_bool(v, default=False):
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return bool(v)
    s = str(v).strip().lower()
    if s in ("true", "1", "yes", "y", "on"):
        return True
    if s in ("false", "0", "no", "n", "off", ""):
        return False
    return default


def normalize_analysis_types(analysis):
    if not isinstance(analysis, dict):
        return analysis

    analysis["has_rap"] = _to_bool(analysis.get("has_rap"), False)
    analysis["has_spoken_word"] = _to_bool(analysis.get("has_spoken_word"), False)
    analysis["vocal_count"] = max(0, _to_int(analysis.get("vocal_count"), 1))

    vm = analysis.get("vocal_members")
    if isinstance(vm, dict):
        normalized_vm = {
            "male_vocal": max(0, _to_int(vm.get("male_vocal"), 0)),
            "female_vocal": max(0, _to_int(vm.get("female_vocal"), 0)),
            "male_rap": max(0, _to_int(vm.get("male_rap"), 0)),
            "female_rap": max(0, _to_int(vm.get("female_rap"), 0)),
            "is_group": _to_bool(vm.get("is_group"), False),
            "group_size": max(0, _to_int(vm.get("group_size"), 0)),
            "has_harmonies": _to_bool(vm.get("has_harmonies"), False),
            "has_ad_libs": _to_bool(vm.get("has_ad_libs"), False),
            "has_spoken_word": _to_bool(vm.get("has_spoken_word"), False),
        }
        analysis["vocal_members"] = normalized_vm

    return analysis

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/analyze', methods=['POST'])
def analyze():
    print("\n========== /analyze START ==========")
    try:
        data = request.get_json(force=True)
        print(f" Request data keys: {list(data.keys()) if data else 'NONE'}")

        youtube_url = (data or {}).get('youtube_url', '')
        gemini_api_key = (data or {}).get('gemini_api_key', '')

        if not youtube_url:
            print("[ERR] No YouTube URL")
            return jsonify({'error': '유튜브 URL을 입력해주세요'}), 400
        if not gemini_api_key:
            print("[ERR] No API key")
            return jsonify({'error': 'Gemini API 키를 입력해주세요. 설정(⚙)에서 입력하세요.'}), 400

        print(f" URL: {youtube_url}")
        print(f" API Key: {gemini_api_key[:8]}...")

        # Get video info
        print(" Getting video info...")
        try:
            with yt_dlp.YoutubeDL({'quiet': True, 'skip_download': True}) as ydl:
                info = ydl.extract_info(youtube_url, download=False)
                video_title = info.get('title', 'Unknown')
                duration = info.get('duration', 0)
            print(f" Title: {video_title}, Duration: {duration}s")
        except Exception as e:
            print(f"[ERR] yt-dlp info failed: {e}")
            return jsonify({'error': f'영상 정보 조회 실패: {str(e)}'}), 400

        if duration > 600:
            m, s = duration // 60, duration % 60
            return jsonify({'error': f'10분 이하만 분석 가능합니다 (현재: {m}분 {s}초)'}), 400

        # Download audio
        timestamp = int(time.time())
        out_template = os.path.join('temp', f'audio_{timestamp}.%(ext)s')
        mp3_path = os.path.join('temp', f'audio_{timestamp}.mp3')

        print(f" Downloading audio to {mp3_path}...")
        try:
            ydl_opts = {
                'format': 'bestaudio/best',
                'outtmpl': out_template,
                'postprocessors': [{
                    'key': 'FFmpegExtractAudio',
                    'preferredcodec': 'mp3',
                    'preferredquality': '128',
                }],
                'quiet': True,
            }
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                ydl.download([youtube_url])
        except Exception as e:
            print(f"[ERR] Download failed: {e}")
            return jsonify({'error': f'오디오 다운로드 실패: {str(e)}'}), 400

        # Find downloaded file
        audio_path = None
        for ext in ['mp3', 'm4a', 'webm', 'opus', 'ogg']:
            p = os.path.join('temp', f'audio_{timestamp}.{ext}')
            if os.path.exists(p):
                audio_path = p
                break

        if not audio_path:
            print("[ERR] Audio file not found after download")
            return jsonify({'error': '오디오 파일 생성 실패. FFmpeg가 설치되었는지 확인하세요.'}), 500

        print(f" Audio file found: {audio_path} ({os.path.getsize(audio_path)} bytes)")

        # Upload to Gemini
        print(" Uploading to Gemini...")
        try:
            genai.configure(api_key=gemini_api_key)
            uploaded = genai.upload_file(path=audio_path, mime_type='audio/mpeg')
            print(f" Uploaded: {uploaded.name}")
        except Exception as e:
            print(f"[ERR] Gemini upload failed: {e}")
            if os.path.exists(audio_path):
                os.remove(audio_path)
            return jsonify({'error': f'Gemini 업로드 실패: {str(e)}'}), 400

        # Analyze
        print(" Sending to Gemini for analysis...")
        try:
            model = genai.GenerativeModel(GEMINI_MODEL)
            prompt = f"""
YouTube title: "{video_title}"
Analyze this audio carefully. Return ONLY valid JSON, no markdown.

instruments: List EVERY instrument and sound element you can hear.
Be extremely detailed and specific. Do NOT summarize.

LISTEN FOR THESE CATEGORIES and list everything you hear:

[RHYTHM SECTION]
- Kick drum, snare, hi-hat (open/closed), ride cymbal, crash cymbal
- Live drums vs programmed/electronic drums
- Percussion: congas, bongos, tambourine, shaker, cowbell, claps, finger snaps

[BASS]
- Bass guitar (electric/acoustic/upright)
- Synth bass, 808 bass, sub bass

[HARMONY/CHORDS]
- Electric guitar, acoustic guitar, classical guitar
- Piano, electric piano, Rhodes, Wurlitzer
- Organ (Hammond, church)
- Synthesizer (lead, pad, arp)
- Strings (violin, viola, cello, orchestral strings section)

[MELODY/LEAD]
- Lead guitar, guitar solo
- Synth lead, synth melody
- Horn/brass: trumpet, trombone, saxophone, flugelhorn
- Woodwinds: flute, clarinet, oboe

[TEXTURE/FX]
- String pads, synth pads
- Choir, vocal harmonies, backing vocals
- Handclaps, body percussion
- Record scratch, vinyl crackle
- Sound effects if prominent

[PRODUCTION ELEMENTS]
- If there are clearly audible samples, note them
- Vocoder, talk box, auto-tune as instrument
- Brass section (if multiple brass together)

Example for BTS Dynamite (correct detailed answer):
['kick drum', 'snare', 'hi-hat', 'claps', 'finger snaps',
 'electric bass', 'synth bass', 'electric guitar',
 'acoustic guitar', 'piano', 'synthesizer pad', 'synth lead',
 'brass section', 'trumpet', 'saxophone',
 'orchestral strings', 'tambourine',
 'backing vocals', 'handclaps']

Example for IU Friday (correct detailed answer):
['acoustic guitar', 'electric guitar', 'upright bass',
 'drum kit', 'brushed snare', 'hi-hat', 'tambourine',
 'finger snaps', 'piano', 'brass section', 'trumpet',
 'saxophone', 'orchestral strings', 'choir', 'backing vocals']

MINIMUM 8 instruments. List everything you can identify.
Do NOT group into vague categories like 'synths' - be specific.
Return each instrument as a separate array item (do not combine multiple instruments in one string).

genre: Single most dominant genre (e.g. 'K-Pop')

subgenre: More specific subgenre (e.g. 'Dance-Pop', 'Funk-Pop',
  'City Pop', 'Neo Soul', 'Trap Soul', 'Bedroom Pop')

genre_tags: VERY IMPORTANT - list ALL applicable genre/style descriptors.
  Minimum 4 tags, maximum 8 tags.
  Include: main genre, sub-genres, era style, mood-based genre,
  production style, dance style if applicable.

  Examples for BTS Dynamite:
  ['K-Pop', 'Dance-Pop', 'Funk', 'Disco-Pop', 'Retro Pop', '70s influenced', 'EDM elements']

  Examples for IU Friday:
  ['K-Pop', 'Acoustic Pop', 'Jazz-Pop', 'Retro', 'Shuffle Groove', 'Singer-Songwriter']

  Examples for Weeknd Blinding Lights:
  ['Pop', 'Synthwave', '80s Retro', 'New Wave', 'Electropop', 'Dark Pop']

  DO NOT just write ['Pop', 'Pop'] - be specific and diverse.
era: Approximate era/decade feel (e.g. '2010s', '80s retro', 'modern', 'timeless')

vocal_gender: 'female' / 'male' / 'mixed' / 'none'

vocal_count: Total number of DISTINCT vocal performers you can hear.
  Listen carefully - count individual voices, not just lead vocals.
  For group songs, try to identify how many members are singing/rapping.

vocal_members: Detailed breakdown object:
  {{
    'male_vocal': number of male singers (melodic lines),
    'female_vocal': number of female singers (melodic lines),
    'male_rap': number of male rappers,
    'female_rap': number of female rappers,
    'is_group': true/false (is this a group performance?),
    'group_size': estimated total members if group (0 if solo),
    'has_harmonies': true/false,
    'has_ad_libs': true/false,
    'has_spoken_word': true/false
  }}

song_structure: List the ACTUAL section order of this song as you hear it.
Use these standard names:
Intro, Verse 1, Verse 2, Pre-Chorus, Pre-Chorus 2,
Chorus, Post-Chorus, Bridge, Interlude, Breakdown,
Hook, Drop, Build-Up, Outro, Coda, Tag, Refrain

List them IN ORDER as they appear in the song.
Example for BTS Dynamite:
['Intro', 'Verse 1', 'Pre-Chorus', 'Chorus', 'Post-Chorus',
 'Verse 2', 'Pre-Chorus 2', 'Chorus', 'Post-Chorus',
 'Bridge', 'Chorus', 'Outro']

Be accurate - listen to the actual structure, don't guess.

  Example for BTS (7 members, 4 vocal + 3 rap line):
  {{
    'male_vocal': 4,
    'female_vocal': 0,
    'male_rap': 3,
    'female_rap': 0,
    'is_group': true,
    'group_size': 7,
    'has_harmonies': true,
    'has_ad_libs': true,
    'has_spoken_word': false
  }}

  Example for IU (solo female):
  {{
    'male_vocal': 0,
    'female_vocal': 1,
    'male_rap': 0,
    'female_rap': 0,
    'is_group': false,
    'group_size': 0,
    'has_harmonies': false,
    'has_ad_libs': true,
    'has_spoken_word': false
  }}

{{
  "title": "{video_title}",
  "artist": "artist or Unknown",
  "bpm": 128,
  "key": "C major",
  "genre": "genre",
  "subgenre": "subgenre",
  "genre_tags": ["tag1", "tag2", "tag3"],
  "era": "2010s",
  "mood": ["mood1", "mood2"],
  "energy": "medium-high",
  "instruments": ["instrument1", "instrument2", "instrument3", "instrument4", "instrument5"],
  "vocal_gender": "female",
  "vocal_style": "vocal description",
  "has_rap": false,
  "has_spoken_word": false,
  "vocal_count": 1,
  "vocal_members": {
    "male_vocal": 4,
    "female_vocal": 0,
    "male_rap": 3,
    "female_rap": 0,
    "is_group": true,
    "group_size": 7,
    "has_harmonies": true,
    "has_ad_libs": true,
    "has_spoken_word": false
  },
  "song_structure": [
    "Intro",
    "Verse 1",
    "Pre-Chorus",
    "Chorus",
    "Post-Chorus",
    "Verse 2",
    "Pre-Chorus 2",
    "Chorus",
    "Post-Chorus",
    "Bridge",
    "Chorus",
    "Outro"
  ],
  "time_signature": "4/4",
  "production_style": "production description",
  "language": "Korean",
  "similar_artists": [],
  "lyrics_theme": ""
}}
"""
            response = model.generate_content([uploaded, prompt])
            print(f" Response: {response.text[:300]}")
        except Exception as e:
            print(f"[ERR] Gemini analysis failed: {e}")
            if os.path.exists(audio_path): os.remove(audio_path)
            return jsonify({'error': f'AI 분석 실패: {str(e)}'}), 400

        # Parse JSON
        print(" Parsing JSON...")
        try:
            text = response.text.strip()
            text = re.sub(r'^```json\s*', '', text)
            text = re.sub(r'^```\s*', '', text)
            text = re.sub(r'\s*```$', '', text)
            analysis = json.loads(text.strip())
            analysis = normalize_analysis_types(analysis)
            analysis['video_title'] = video_title
            print(f" Parsed OK: {list(analysis.keys())}")
        except Exception as e:
            print(f"[ERR] JSON parse failed: {e}")
            print(f"Raw response: {response.text}")
            if os.path.exists(audio_path): os.remove(audio_path)
            return jsonify({'error': f'분석 결과 파싱 실패: {str(e)}'}), 500

        # Cleanup
        try:
            if os.path.exists(audio_path): os.remove(audio_path)
            uploaded.delete()
            print(" Cleanup done")
        except Exception as e:
            print(f"[WARN] Cleanup: {e}")

        print("========== /analyze SUCCESS ==========\n")
        return jsonify({'analysis': analysis})

    except Exception as e:
        print(f"[FATAL] Unexpected error: {e}")
        traceback.print_exc()
        return jsonify({'error': f'서버 오류: {str(e)}'}), 500


@app.route('/generate', methods=['POST'])
def generate():
    print("\n========== /generate START ==========")
    try:
        data = request.get_json(force=True)
        analysis = data.get('analysis', {})
        concept = data.get('concept', '')
        gemini_api_key = data.get('gemini_api_key', '')
        language = data.get('language', 'Korean')
        secondary_lang = data.get('secondary_language', 'None')
        male_vocal = int(data.get('male_vocal', 0))
        female_vocal = int(data.get('female_vocal', 0))
        male_rap = int(data.get('male_rap', 0))
        female_rap = int(data.get('female_rap', 0))
        group_total = int(data.get('group_total', 0))
        time_sig = data.get('time_signature', '4/4')
        production_style = data.get('production_style', '')
        song_structure = data.get('song_structure', [])
        bpm_override = data.get('bpm_override')
        notes = data.get('notes', '')
        instruments_override = data.get('instruments', [])
        main_genre = data.get('main_genre', [])
        sub_genre = data.get('sub_genre', [])
        vocal_timbre = data.get('vocal_timbre', 'auto')

        if not gemini_api_key:
            return jsonify({'error': 'Gemini API 키를 입력해주세요'}), 400

        # Lock values from analysis
        bpm = bpm_override or analysis.get('bpm', 120)
        key = analysis.get('key', 'C major')
        genre = ', '.join(main_genre) if main_genre else analysis.get('genre', '')
        if sub_genre:
            genre += ', ' + ', '.join(sub_genre)
        
        instruments = instruments_override if instruments_override else analysis.get('instruments', [])
        instruments_str = ', '.join(instruments) if isinstance(instruments, list) else instruments
        
        mood = analysis.get('mood', [])
        mood_str = ', '.join(mood) if isinstance(mood, list) else mood

        # Vocal config
        vocal_parts = []
        if female_vocal > 0: vocal_parts.append(f"female vocal x{female_vocal}")
        if male_vocal > 0: vocal_parts.append(f"male vocal x{male_vocal}")
        if female_rap > 0: vocal_parts.append(f"female rap x{female_rap}")
        if male_rap > 0: vocal_parts.append(f"male rap x{male_rap}")
        vocal_config = ', '.join(vocal_parts) if vocal_parts else analysis.get('vocal_style', '')
        if group_total > 1:
            vocal_config += f" (총 {group_total}인 그룹)"
        elif group_total == 1:
            vocal_config += " (솔로)"

        # Weirdness
        genre_lower = genre.lower()
        if any(x in genre_lower for x in ['experimental', 'avant', 'noise']):
            weirdness = 80
        elif any(x in genre_lower for x in ['jazz', 'psychedelic', 'fusion']):
            weirdness = 55
        elif any(x in genre_lower for x in ['edm', 'electronic', 'house']):
            weirdness = 45
        elif any(x in genre_lower for x in ['ballad', 'classical', 'acoustic']):
            weirdness = 15
        else:
            weirdness = 30

        # Style of Music (Python built, NOT Gemini)
        style_of_music = (
            f"{genre}, "
            f"{mood_str}, "
            f"{instruments_str}, "
            f"{vocal_config}, "
            f"{time_sig} time signature, "
            f"BPM {bpm}, "
            f"Key {key}"
        )

        # Gemini: lyrics + vocal direction only
        genai.configure(api_key=gemini_api_key)
        model = genai.GenerativeModel(GEMINI_MODEL)

        rhythm_hint = 'fast, dense lyrics' if int(bpm) > 120 else 'medium flow' if int(bpm) > 90 else 'slow, spacious'
        reference_text = (
            f"Genre={genre} | Mood={mood_str} | BPM={bpm} ({rhythm_hint}) | "
            f"Key={key} | Vocal={vocal_config} | Language={language}"
            f"{f' + {secondary_lang} mix' if secondary_lang != 'None' else ''}"
        )
        genre_theme_text = (
            f"{genre} / {mood_str} / {concept if concept else 'Auto theme'} / "
            f"Energy {analysis.get('energy', '')}"
        )
        structure_str = " → ".join(song_structure) if isinstance(song_structure, list) and song_structure else "Verse 1 → Verse 2 → Chorus → Bridge → Outro"

        lyric_prompt = f"""
너는 Suno AI에 넣을 노래 가사를 만들어 주는 작사가이자 보컬 디렉터야.

참고 정보:
{reference_text}

참고 정보는 스타일/분위기 참고용으로만 사용해. 제목/가사/고유명사는 직접 복사하지 마.

장르/분위기/주제:
{genre_theme_text}

출력 형식:
- 섹션 헤더를 사용해:
  [Verse 1], [Verse 2], [Chorus], [Bridge], [Outro]
- 각 섹션마다 2~4줄 가사를 작성해.
- JSON, 코드블록, 리스트, 설명, 메모는 절대 출력하지 마.
- 오직 섹션 헤더 + 가사 줄만 출력해.

보컬 디렉션 태그 규칙:
- 보컬 디렉션 태그는 무조건이 아니라, 필요할 때만 쓰는 옵션이야.
- 태그는 분위기 전환, 훅/샤우트 포인트, 특정 단어 강조, 속삭임 구간에서만 사용해.
- 태그는 소괄호로 쓰고, 짧은 영어 표현(2~4 단어)으로 작성해.
  예: (short, strong shout), (soft, low, cute), (powerful belting, high energy), (whispery, soft)
- 예시는 참고용이고, 곡 분위기에 맞는 새로운 태그를 자유롭게 만들어 사용해도 돼.
- 태그 위치는 문장 중간, 단어 사이에 넣어.
- 섹션 헤더 줄에는 태그를 넣지 마.
- 한 줄당 태그는 0~1개만 사용해.

섹션 헤더 옆 톤 디렉션(옵션):
- 필요하면 [Verse 1] (smooth and rhythmic male vocal)처럼 헤더 옆에 짧은 톤 설명을 쓸 수 있어.
- 필수는 아니야.

SONG STRUCTURE (가능하면 이 순서를 우선 반영):
{structure_str}

NOTES:
{notes if notes else 'None'}

설명이나 예시는 쓰지 말고, Suno Lyrics 칸에 그대로 붙여 넣을 수 있는 가사만 결과로 출력해.

Return ONLY JSON:
{{
  "title": "song title",
  "lyrics": "full lyrics here",
  "vocal_direction": "Korean detailed vocal direction per section"
}}
"""
        if production_style:
            lyric_prompt += f"\nProduction style reference: {production_style}"
        response = model.generate_content(lyric_prompt)
        print(f"[generate] Response: {response.text[:200]}")

        text = response.text.strip()
        text = re.sub(r'^```json\s*', '', text)
        text = re.sub(r'^```\s*', '', text)
        text = re.sub(r'\s*```$', '', text)
        result = json.loads(text.strip())

        # Exclude field
        exclude_map = {
            'ballad': 'heavy metal, distorted guitar, fast tempo, aggressive',
            'edm': 'acoustic guitar, slow tempo, classical',
            'rock': 'soft pop, electronic beats only',
            'classical': 'electric guitar, drums, hip-hop beats',
        }
        exclude = ''
        for k, v in exclude_map.items():
            if k in genre_lower:
                exclude = v
                break

        final = {
            'title': result.get('title', ''),
            'style_of_music': style_of_music,
            'lyrics': result.get('lyrics', ''),
            'vocal_direction': result.get('vocal_direction', ''),
            'vocal_gender': analysis.get('vocal_gender', ''),
            'lyrics_mode': 'Instrumental' if language == 'Instrumental' else 'Custom',
            'weirdness': weirdness,
            'style_influence': 50,
            'exclude': exclude,
            'bpm': bpm,
            'key': key
        }

        print("========== /generate SUCCESS ==========\n")
        return jsonify(final)

    except Exception as e:
        print(f"[FATAL] generate error: {e}")
        traceback.print_exc()
        return jsonify({'error': f'생성 오류: {str(e)}'}), 500


if __name__ == '__main__':
    print("✅ Suno Architect 실행 중 → http://localhost:5000")
    app.run(debug=True, port=5000)

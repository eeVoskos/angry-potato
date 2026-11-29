"""Build the original, phase-matched stage arrangements (macOS, clang++, ffmpeg).

Each line of melody is one bar in scale degrees: 0 is the tonic, '-' holds
the previous note, '.' is a rest. Both mixes share the same phrases and clock.
"""
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
import math
import subprocess


ROOT = Path(__file__).resolve().parents[1]
RATE = 44100
MODES = {
    "major": [0, 2, 4, 5, 7, 9, 11], "minor": [0, 2, 3, 5, 7, 8, 10],
    "dorian": [0, 2, 3, 5, 7, 9, 10], "mix": [0, 2, 4, 5, 7, 9, 10],
    "harmonic": [0, 2, 3, 5, 7, 8, 11],
}


@dataclass(frozen=True)
class Tune:
    bpm: int
    tonic: int
    mode: str
    groove: str
    # GM programs: melody, answering voice, accompaniment, bass
    instruments: tuple
    chords: tuple
    phrases: str


TUNES = {
    "garden": Tune(124, 67, "major", "skip", (71, 45, 24, 32), (0, 3, 4, 0, 5, 1, 4, 0),
        "0 2 4 - . 4 5 4 | 3 - 5 3 1 - . 3 | 4 6 8 - 7 6 4 . | 2 - 1 2 0 - - . | "
        "5 . 7 9 - 7 5 . | 8 - 5 3 1 . 3 5 | 6 4 . 8 6 - 4 1 | 2 1 0 . 4 2 0 -"),
    "pantry": Tune(108, 65, "mix", "swing", (21, 11, 0, 32), (0, 5, 1, 4, 3, 1, 4, 0),
        ". 2 4 6 - 4 2 . | 5 - . 2 0 2 5 . | 1 3 . 5 6 - 5 3 | 4 - 1 . 6 4 - . | "
        "7 - 5 . 3 5 7 8 | 8 . 5 3 - 1 . 3 | 6 8 6 4 . 1 4 . | 2 - 4 2 0 - . ."),
    "cellar": Tune(114, 62, "harmonic", "waltz", (70, 10, 45, 43), (0, 4, 5, 4, 3, 1, 4, 0),
        "0 - 2 1 0 - | -1 1 4 - 1 . | 5 - 4 2 0 2 | 1 - -1 - 4 . | "
        "3 5 7 - 5 3 | 1 . 3 5 3 - | 6 - 8 6 4 1 | 2 1 0 - - ."),
    "meadow": Tune(138, 69, "major", "jig", (73, 46, 25, 32), (0, 3, 1, 4, 5, 3, 4, 0),
        "4 2 0 2 4 7 | 5 - 3 5 7 5 | 1 3 5 8 5 3 | 4 6 4 1 - . | "
        "9 7 5 7 - 9 | 10 7 5 3 5 7 | 8 6 4 6 8 6 | 7 4 2 0 - -"),
    "forest": Tune(102, 62, "dorian", "grove", (12, 68, 46, 33), (0, 3, 6, 0, 3, 5, 4, 0),
        "0 - . 4 2 - 1 . | 3 . 5 - 3 1 . 0 | -1 - 1 3 . 1 - . | 0 . 4 2 0 - - . | "
        "5 - . 7 8 5 . 3 | 9 7 . 5 - 7 5 . | 4 . 6 8 6 . 4 1 | 2 - 1 . 0 - - ."),
    "backyard": Tune(128, 64, "mix", "backbeat", (27, 66, 4, 33), (0, 0, 3, 4, 5, 3, 4, 0),
        "0 . 2 4 . 6 4 2 | . 4 5 4 2 - 0 . | 3 . 5 7 5 3 . 1 | 4 6 . 4 1 - . -1 | "
        "5 7 . 9 7 - 5 2 | 7 - . 5 3 . 5 3 | 8 6 4 . 6 4 1 . | 0 2 . 4 2 0 - ."),
    "greenhouse": Tune(115, 72, "major", "bossa", (11, 73, 24, 35), (0, 2, 3, 4, 1, 5, 4, 0),
        ". 4 - 2 1 . 0 2 | 2 - 6 . 4 2 - . | . 3 5 - 7 5 . 3 | 4 . 1 - -1 1 4 . | "
        "5 - 8 . 6 5 3 . | 7 . 5 2 - 0 2 5 | 6 - 4 . 1 4 . 6 | 7 4 - 2 0 - - ."),
    "volcano": Tune(143, 62, "minor", "forge", (29, 61, 30, 34), (0, 6, 5, 4, 3, 5, 6, 0),
        "0 0 . 4 3 2 . 0 | -1 - 1 . 3 1 - -1 | -2 -2 . 2 0 . 2 3 | 4 - 1 4 3 . 1 . | "
        "3 5 7 - 5 3 . 5 | 5 . 7 9 7 5 2 . | 6 6 3 . 1 3 6 . | 7 4 . 2 0 0 - ."),
    "castle": Tune(118, 67, "harmonic", "march", (60, 6, 48, 42), (0, 5, 3, 4, 0, 1, 4, 0),
        "0 - 0 4 7 - 6 4 | 5 - 2 . 0 2 5 . | 3 5 7 . 5 - 3 1 | 4 - - 6 8 6 4 . | "
        "7 . 4 2 4 7 9 - | 8 5 3 - 1 . 3 5 | 6 - 8 6 4 1 - -1 | 0 4 2 1 0 - - ."),
    "waterpark": Tune(136, 69, "mix", "surf", (26, 114, 27, 33), (0, 6, 3, 4, 5, 3, 4, 0),
        "4 4 4 5 4 2 0 . | 3 - 1 -1 1 3 6 . | 5 5 7 5 3 . 5 7 | 8 6 4 1 4 - . 6 | "
        "9 - 7 5 . 7 9 7 | 7 5 3 - 5 7 . 5 | 6 8 6 4 1 4 6 8 | 7 - 4 2 0 . 2 4"),
    "colosseum": Tune(132, 65, "dorian", "march", (57, 12, 61, 58), (0, 3, 4, 0, 6, 3, 4, 0),
        "0 - 4 4 2 . 0 2 | 3 . 5 7 - 5 3 . | 4 6 8 4 6 . 4 1 | 2 0 - . 4 2 0 . | "
        "6 . 3 1 3 6 8 . | 7 - 5 3 5 . 3 1 | 4 . 6 8 6 4 . 1 | 0 2 4 7 4 2 0 -"),
}

FORM = [0, 1, 2, 3, 0, 1, 2, 7, 4, 5, 6, 3, 4, 5, 6, 7, 0, 2, 4, 5, 1, 6, 3, 7]


@dataclass(frozen=True)
class Battle:
    mode: str
    lead: int       # GM instrument taking the theme in the fight
    ostinato: int   # GM instrument playing the repeated moving figure
    answering: int  # GM instrument punching out the chord accents
    accents: tuple  # eighth-note positions, in the stage's original meter
    backbeat: int   # GM drum note


BATTLES = {
    "garden":     Battle("dorian",   56, 45, 60, (0, 3, 6), 38),  # plucked strings and hunting horns
    "pantry":     Battle("harmonic", 21, 24, 57, (0, 3, 5), 40),  # swinging guitar and trombone
    "cellar":     Battle("harmonic", 41, 42, 60, (0, 4),    41),  # bowed cellos in three
    "meadow":     Battle("dorian",   40, 45, 56, (0, 3),    50),  # fiddle jig in two
    "forest":     Battle("minor",    68, 12, 60, (0, 3, 7), 43),  # racing marimba, floor toms
    "backyard":   Battle("minor",    29, 28, 62, (0, 2, 5), 40),  # palm-muted guitar and synth brass
    "greenhouse": Battle("minor",    59,  0, 56, (0, 3, 6), 65),  # syncopated piano and timbales
    "volcano":    Battle("harmonic", 30, 28, 61, (0, 1, 4), 38),  # distorted gallop
    "castle":     Battle("harmonic", 56, 48, 57, (0, 4, 6), 38),  # orchestral march
    "waterpark":  Battle("harmonic", 26, 27, 61, (0, 2, 6), 40),  # tremolo surf guitar
    "colosseum":  Battle("minor",    61, 45, 60, (0, 3, 4), 47),  # low strings and stadium brass
}


def battle_bar(battle, bar, steps, chord, pitch, swung, note):
    """Re-score the backing; leave space around the tune rather than doubling every part."""
    at = bar * steps
    # Keep the figure in a consistent low register as the progression climbs.
    bass = pitch(chord, -2)
    if bass > 48:
        bass -= 12
    root = bass + 12
    third = pitch(chord + 2) - pitch(chord)
    fifth = pitch(chord + 4) - pitch(chord)
    figure = (0, fifth, 12, fifth, third, fifth, 12, third)
    middle = 8 <= bar < 16
    cadence = bar % 4 == 3

    # A suspended string line opens into the third. The middle section
    # stretches the brass over a half-time pulse; the last eight bars drive again.
    note(5, root + 12 + (pitch(chord + 3) - pitch(chord)), at, steps * .48, 74)
    note(5, root + 12 + third, at + steps / 2, steps * .46, 78)
    for j, i in enumerate(battle.accents):
        pulse = at + swung(i)
        if not middle or j == 0:
            length = steps * .60 if middle else .79
            note(4, root + fifth, pulse, length, 96 if j == 0 else 82)
            note(4, root + 12, pulse, length, 90 if j == 0 else 78)
        note(3, bass if j != 1 else bass + fifth, pulse, .82, 101 - 3 * j)
        note(9, 36, pulse, .32, 104 - 4 * j)
    note(6, bass, at, 1.25, 98)
    if bar % 4 == 0:
        note(9, 49, at, .85, 86)

    for i in range(steps):
        pulse = at + swung(i)
        width = swung(i + 1) - swung(i)
        tone = root + figure[i]
        if not middle or i % 2 == 0:
            note(2, tone, pulse, width * .50, 88 if i in battle.accents else 74)
        if not middle and (i in battle.accents or bar >= 16 and i % 2):
            note(2, root + fifth, pulse + width * .54, width * .32, 72)
        note(9, 51 if middle else 42, pulse, .16, 62 if i % 2 == 0 else 45)
        if i in ([3] if steps == 6 else [4] if middle else [2, 6]):
            note(9, battle.backbeat, pulse, .32, 99)
        if cadence and i >= steps - 2:
            # Short paired descending tom strokes lead into the next downbeat.
            note(9, 48 - 3 * (i - steps + 2), pulse, .24, 85)
            note(9, 45 - 4 * (i - steps + 2), pulse + width / 2, .24, 94)


def score(tune, battle=None):
    phrases = [phrase.split() for phrase in tune.phrases.split("|")]
    steps = len(phrases[0])
    assert all(len(p) == steps for p in phrases)
    step_frames = RATE * 30 / tune.bpm
    loop_frames = round(len(FORM) * steps * step_frames)
    events = []

    def event(frame, status, key, value):
        events.append((frame, status, key, value))

    def note(ch, pitch, start, length, velocity):
        event(round(start * step_frames), 144 + ch, pitch, velocity)
        event(round((start + length) * step_frames), 128 + ch, pitch, 0)

    scale = MODES[battle.mode if battle else tune.mode]

    def pitch(degree, octave=0):
        return tune.tonic + 12 * (octave + degree // 7) + scale[degree % 7]

    def swung(step):
        return step + (.31 if tune.groove in ("swing", "skip") and step % 2 else 0)

    instruments = tune.instruments
    pan = (59, 86, 40, 64)
    volume = (106, 83, 70, 94)
    if battle:
        trail_lead, trail_answer, _, bass = instruments
        answer = trail_lead if battle.lead != trail_lead else trail_answer
        instruments = (battle.lead, answer, battle.ostinato, bass, battle.answering, 48, 47)
        pan = (59, 77, 35, 64, 84, 90, 52)
        volume = (112, 104, 89, 98, 89, 68, 93)
    for ch, program in enumerate(instruments):
        event(0, 192 + ch, program, 0)
        event(0, 176 + ch, 10, pan[ch])
        event(0, 176 + ch, 7, volume[ch])
        event(0, 176 + ch, 91, 27)
    event(0, 185, 7, 92)
    for bar, phrase_id in enumerate(FORM):
        at = bar * steps
        chord = tune.chords[phrase_id]
        phrase = phrases[phrase_id]
        for i, token in enumerate(phrase):
            if token in (".", "-"):
                continue
            duration = 1
            while i + duration < steps and phrase[i + duration] == "-":
                duration += 1
            start = at + swung(i)
            length = (swung(i + duration) - swung(i)) * (.89 if duration > 1 else .76)
            degree = int(token)
            answering = 8 <= bar < 16
            note(int(answering), pitch(degree), start, length, 89 if i == 0 else 81)

        if battle:
            battle_bar(battle, bar, steps, chord, pitch, swung, note)
            continue

        # Each groove has a different bass gait and chord placement as well
        # as different melody, meter, key and instrument pair.
        bass_steps, chops = {
            "skip": ([0, 4, 7], [2, 6]), "swing": ([0, 2, 4, 6], [1, 5]),
            "waltz": ([0, 4], [2, 4]), "jig": ([0, 3], [1, 4]),
            "grove": ([0, 3, 6], [2, 5]), "backbeat": ([0, 3, 4, 7], [1, 3, 6]),
            "bossa": ([0, 3, 4, 6], [0, 3, 5]), "forge": ([0, 1, 4, 5], [0, 4, 6]),
            "march": ([0, 4], [2, 5, 6]), "surf": ([0, 2, 3, 4, 6], [1, 3, 5, 7]),
        }[tune.groove]
        for j, i in enumerate(bass_steps):
            bass = chord + (0, 4, 2, 4, 6)[j]
            note(3, pitch(bass, -2), at + swung(i), 1.45 if i % 2 == 0 else .72, 84 - j * 2)
        for i in chops:
            for j, interval in enumerate([0, 2, 4]):
                note(2, pitch(chord + interval, -1), at + swung(i) + j * .035, .74, 59 + j * 2)
        if bar % 4 in (2, 3):
            for j, interval in enumerate([4, 2]):
                note(1 if bar < 8 or bar >= 16 else 0, pitch(chord + interval, -1),
                     at + steps - 2 + j, .74, 66)

        for i in range(steps):
            pulse = at + swung(i)
            if i % 2 == 0:
                shaker = 69 if tune.groove in ("jig", "bossa", "grove") else 42
                note(9, shaker, pulse, .22, 56)
            if i == 0 or (steps == 8 and i == 4):
                note(9, 36, pulse, .4, 78)
            if i in ([3] if steps == 6 else [2, 6]):
                note(9, 38 if tune.groove in ("forge", "surf", "backbeat") else 37, pulse, .42, 82)
    # Render twice and keep the second pass: note releases and room tails
    # from the last bar are already present at the first sample of the loop.
    repeat = [(f + loop_frames, st, k, v) for f, st, k, v in events if 128 <= st < 160]
    ordered = sorted(events + repeat, key=lambda e: (e[0], 128 <= e[1] < 160, e[1]))
    return loop_frames, "".join("%d %d %d %d\n" % e for e in ordered)


def main():
    import argparse
    import array
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--boss-only", action="store_true", help="leave the traversal recordings untouched")
    args = parser.parse_args()
    output = ROOT / "public/audio/music/stages"
    with TemporaryDirectory() as temp:
        work = Path(temp)
        renderer = work / "render"
        subprocess.run(["clang++", "-O2", "-std=c++17", str(ROOT / "scripts/render-score.cpp"),
                        "-framework", "AudioToolbox", "-framework", "AudioUnit", "-o", str(renderer)], check=True)
        for name, tune in TUNES.items():
            folder = output / name
            folder.mkdir(parents=True, exist_ok=True)
            for intense in ((True,) if args.boss_only else (False, True)):
                part = "boss" if intense else "trail"
                frames, events = score(tune, BATTLES[name] if intense else None)
                audio = subprocess.run([str(renderer), str(2 * frames)], input=events.encode(), stdout=subprocess.PIPE, check=True).stdout
                raw = audio[frames * 8:]
                assert len(raw) == frames * 8
                samples = array.array("f")
                samples.frombytes(raw)
                rms = math.sqrt(sum(x * x for x in samples) / len(samples))
                assert .003 < rms < 1, (name, part, rms)
                gain = (.15 if intense else .125) / rms
                dest = work / "loop.mp3"
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-",
                                "-af", f"volume={gain},alimiter=limit=0.92:level=0:latency=1", "-c:a", "libmp3lame", "-b:a", "128k",
                                "-metadata", f"title={name.title()} – {part.title()}", str(dest)], input=raw, check=True)
                (folder / f"{part}.mp3").write_bytes(dest.read_bytes())
                print(f"{name}/{part}: {frames / RATE:.1f}s", flush=True)


if __name__ == "__main__":
    main()

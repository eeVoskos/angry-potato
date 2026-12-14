"""Build the original stage arrangements or the Poolside opening film (macOS, clang++, ffmpeg).

Each line of melody is one bar in scale degrees: 0 is the tonic, '-' holds
the previous note, '.' is a rest. Both mixes share the same phrases and clock.
"""
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
import array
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
    # Follow the napkin from a diner piano to the last charcoal fanfare.
    "greasy-griddle-diner": Tune(128, 63, "mix", "swing", (0, 66, 26, 32), (0, 3, 0, 4, 5, 3, 4, 0),
        "0 . 2 1 4 . 6 5 | 3 5 . 7 - 5 3 . | 2 0 . 2 4 6 - . | 4 . 6 8 6 . 4 1 | "
        "5 - 7 8 . 9 7 . | 8 5 . 3 - 5 . 7 | 4 . 6 8 9 - 6 1 | 2 1 4 . 2 - 0 ."),
    "drive-thru-burger-pit": Tune(146, 64, "major", "surf", (28, 62, 27, 36), (0, 0, 5, 4, 3, 1, 4, 0),
        "0 0 . 2 4 - 2 . | 1 4 . 5 4 2 1 . | 5 7 5 . 2 5 7 . | 6 - 4 1 . 4 6 . | "
        "7 5 . 8 7 5 3 . | 8 6 4 - 1 . 4 6 | 4 6 8 6 . 4 2 1 | 0 . 2 1 4 2 0 -"),
    "bubbling-stew-cellar": Tune(106, 60, "dorian", "waltz", (70, 12, 45, 58), (0, 2, 5, 4, 3, 6, 4, 0),
        "0 . 2 1 4 - | 2 4 . 6 - 4 | 5 . 3 2 0 . | 1 - 4 . 6 . | "
        "7 - 5 3 . 5 | 6 8 . 6 3 . | 4 . 6 8 4 1 | 2 1 0 - - ."),
    "smokehouse-express": Tune(140, 67, "mix", "backbeat", (22, 105, 25, 33), (0, 3, 0, 4, 6, 3, 4, 0),
        "0 . 0 2 1 . 4 4 | 3 . 5 7 5 3 5 . | 4 2 0 . 2 0 . 4 | 6 4 . 6 8 - . 6 | "
        "6 8 9 . 8 6 3 . | 5 3 5 7 . 8 7 5 | 8 . 6 4 1 4 6 . | 0 2 1 4 - 2 0 ."),
    "freezer-loading-dock": Tune(116, 69, "minor", "grove", (10, 68, 11, 43), (0, 5, 3, 4, 6, 2, 4, 0),
        "0 - . 4 2 - 1 . | 5 . 7 5 3 . 0 . | 3 5 . 7 - 5 2 . | 1 - . 6 4 . 1 . | "
        "6 8 - . 6 3 . 6 | 9 . 6 4 2 - . 4 | 4 6 8 . 6 4 1 . | 0 . 2 1 4 - 0 -"),
    "charcoal-volcano-steakhouse": Tune(134, 64, "harmonic", "forge", (60, 48, 30, 34), (0, 5, 3, 4, 0, 6, 4, 0),
        "0 - 2 1 4 - . 0 | 5 . 3 5 7 . 5 3 | 3 0 . 3 5 7 - 5 | 4 - 6 8 6 . 4 1 | "
        "7 7 . 9 8 4 - 2 | 6 . 8 10 - 8 6 3 | 4 6 8 - 11 8 6 4 | 7 - 4 2 1 - 0 -"),
    # Clean surf guitar plays Mama's 0-2-1-4 call, leaving holes for the
    # bongos. Steel pans take the bridge over clipped guitar and slap bass.
    "poolside-bbq-ambush": Tune(126, 64, "mix", "cookout", (27, 114, 28, 36), (0, 6, 3, 0, 3, 1, 4, 0),
        "0 2 1 4 - . 6 5 | 6 . 3 1 - 3 . 5 | 7 5 3 . 5 7 8 . | 4 - 2 . 1 0 - . | "
        ". 3 5 4 7 - 5 . | 8 . 5 3 . 5 8 9 | 8 6 . 4 6 - 4 1 | 0 . 2 1 4 . 2 0"),
    # Mama's 0-2-1-4 rescue motif bounces in short brass bursts, answered
    # by the bass. Keep the longer held notes for the barrel-rolling bridge.
    "sausage-alley": Tune(138, 65, "dorian", "market", (57, 65, 17, 36), (0, 0, 3, 0, 5, 3, 4, 0),
        "0 2 1 4 - . . . | 0 2 1 4 . 6 4 . | 5 . 5 7 - 5 . . | 4 . 2 1 0 - . . | "
        "7 - . 6 5 - 3 . | 5 - . 3 2 - 0 . | 4 4 . 6 4 . 2 1 | 0 2 1 4 2 1 0 ."),
    # One short horn call (up, up, hold) over a pair of rowing strokes.
    # Leave a gap after it so the string answer has somewhere to land.
    "garden": Tune(119, 62, "dorian", "rowing", (60, 45, 46, 32), (0, 0, 3, 0, 5, 3, 4, 0),
        "0 . 2 . 4 - - . | 0 . 2 . 4 - 5 . | 3 . 5 . 7 - 5 . | 4 . 2 . 0 - - . | "
        "5 - 4 2 3 . 5 . | 7 - 5 3 2 . 0 . | 4 4 . 6 7 . 6 . | 4 . 2 . 0 - - ."),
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
    "greasy-griddle-diner": Battle("dorian", 66, 0, 57, (0, 3, 5, 7), 40),
    "drive-thru-burger-pit": Battle("minor", 29, 28, 62, (0, 2, 5, 6), 38),
    "bubbling-stew-cellar": Battle("harmonic", 43, 12, 58, (0, 2, 4), 41),
    "smokehouse-express": Battle("dorian", 56, 105, 61, (0, 3, 4, 6), 38),
    "freezer-loading-dock": Battle("harmonic", 68, 10, 48, (0, 3, 6), 43),
    "charcoal-volcano-steakhouse": Battle("harmonic", 61, 30, 60, (0, 1, 4, 7), 47),
    "poolside-bbq-ambush": Battle("dorian", 57, 28, 56, (0, 3, 4, 7), 38),  # Colonel's trombone, muted guitar and trumpet
    "sausage-alley": Battle("dorian", 61, 17, 57, (0, 3, 6, 7), 38),
    "garden":     Battle("dorian",   56, 45, 60, (0, 4, 5), 41),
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
        return step + (.31 if tune.groove in ("swing", "skip", "market") and step % 2 else 0)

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
            if tune.groove == "cookout" and bar % 4 in (1, 3):
                # Colonel's snare drag leads into the last backbeat.
                for tick, velocity in [(5.5, 52), (5.75, 67), (7.5, 83)]:
                    note(9, 38, at + tick, .15, velocity)
            if tune.groove == "rowing":
                for i in (0, 4, 5.5):
                    note(9, 45, at + i, .25, 91 if i == 0 else 72)
            continue

        if tune.groove == "rowing":
            for i in (0, 4):
                note(3, pitch(chord, -2), at + i, 1.25, 82)
                note(9, 41, at + i, .4, 91)
                note(9, 37, at + i + 2.5, .18, 59)
            for i, interval in [(1, 4), (3, 0), (6, 4), (7, 2)]:
                note(2, pitch(chord + interval, -1), at + i, .66, 73)
            continue

        if tune.groove == "market":
            for i, interval in [(0, 0), (2.5, 4), (4, 0), (5.5, 4), (6.5, 5), (7, 6)]:
                note(3, pitch(chord + interval, -2), at + i, .55, 85)
            for i in (1.25, 3.25, 5.25, 7.25):
                for interval in (0, 2, 6):
                    note(2, pitch(chord + interval, -1), at + i, .22, 64)
                note(9, 42, at + i, .22, 65)
            for i, drum in [(0, 36), (2, 38), (3.5, 36), (4.5, 36), (6, 38)]:
                note(9, drum, at + i, .32, 87)
            continue

        # Each groove has a different bass gait and chord placement as well
        # as different melody, meter, key and instrument pair.
        bass_steps, chops = {
            "skip": ([0, 4, 7], [2, 6]), "swing": ([0, 2, 4, 6], [1, 5]),
            "waltz": ([0, 4], [2, 4]), "jig": ([0, 3], [1, 4]),
            "grove": ([0, 3, 6], [2, 5]), "backbeat": ([0, 3, 4, 7], [1, 3, 6]),
            "bossa": ([0, 3, 4, 6], [0, 3, 5]), "forge": ([0, 1, 4, 5], [0, 4, 6]),
            "march": ([0, 4], [2, 5, 6]), "surf": ([0, 2, 3, 4, 6], [1, 3, 5, 7]),
            "cookout": ([0, 3, 4, 6, 7], [1, 3, 6]),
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
            if tune.groove == "cookout" and i in (1, 4, 7):
                note(9, 60 if i == 7 else 61, pulse, .25, 72 if i == 7 else 58)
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


def poolside_film():
    """One pass, timed to the pictures in seconds rather than the stage's bar clock."""
    events = []
    # GM program, pan, level: clarinet, pizzicato strings, cello, tremolo strings, timpani.
    for ch, (program, pan, level) in enumerate([(71, 69, 86), (45, 41, 95), (42, 57, 98),
                                                (44, 82, 74), (47, 64, 84)]):
        events.extend([(0, 192 + ch, program, 0), (0, 176 + ch, 10, pan),
                       (0, 176 + ch, 7, level), (0, 176 + ch, 91, 14)])

    def line(ch, notes):
        for start, key, length, velocity in notes:
            events.append((round(start * RATE), 144 + ch, key, velocity))
            events.append((round((start + length) * RATE), 128 + ch, key, 0))

    # Mama's E–G–F#–B call at the table; the cello slips a semitone above
    # its pedal, then drops away to Bb as Steak's shadow takes the frame.
    line(0, [(.06, 76, .25, 72), (.36, 79, .23, 63), (.64, 78, .20, 70), (.91, 71, .36, 65)])
    line(1, [(.04, 52, .28, 66), (.54, 59, .23, 65), (1.03, 64, .18, 55)])
    line(2, [(1.19, 40, .56, 86), (1.83, 41, .23, 77), (2.09, 34, .68, 89),
             (2.85, 41, .13, 83), (3.03, 40, .16, 91)])
    line(3, [(1.27, 59, 1.35, 57), (2.18, 65, .48, 61), (2.76, 64, .40, 82),
             (2.76, 70, .40, 67)])
    line(4, [(1.20, 40, .30, 71), (2.10, 34, .32, 77), (3.03, 40, .11, 74)])

    # Cut to room tone for Mama's cry. A scrap flutters down, answered by
    # pizzicato running feet. Leave the dominant hanging for the E stage tune.
    line(0, [(4.70, 83, .17, 67), (4.96, 81, .13, 62), (5.19, 78, .29, 66),
             (5.67, 76, .20, 71), (5.97, 79, .18, 73), (6.22, 78, .18, 76),
             (6.48, 83, .32, 78), (7.02, 78, .49, 71)])
    line(1, [(5.15, 52, .17, 76), (5.48, 59, .13, 70), (5.69, 55, .16, 77),
             (5.98, 59, .16, 73), (6.23, 54, .13, 77), (6.48, 59, .17, 79),
             (6.74, 66, .11, 66), (6.87, 68, .11, 70), (7.02, 71, .21, 83)])
    line(2, [(5.15, 40, .37, 74), (5.69, 43, .40, 73), (6.23, 42, .42, 77),
             (6.75, 47, .16, 71), (7.02, 35, .55, 85)])
    line(3, [(6.48, 64, .27, 63), (6.77, 66, .19, 68), (7.02, 69, .50, 73)])
    ordered = sorted(events, key=lambda e: (e[0], 128 <= e[1] < 160, e[1]))
    return 8 * RATE, "".join("%d %d %d %d\n" % e for e in ordered)


def render_mp3(renderer, work, path, frames, events, *, loop, target_rms, title):
    length = frames * (2 if loop else 1)
    audio = subprocess.run([str(renderer), str(length)], input=events.encode(), stdout=subprocess.PIPE, check=True).stdout
    assert len(audio) == length * 8
    raw = audio[-frames * 8:]  # The second pass carries the tails across a loop boundary.
    samples = array.array("f")
    samples.frombytes(raw)
    rms = math.sqrt(sum(x * x for x in samples) / len(samples))
    assert .003 < rms < 1, (path, rms)
    gain = target_rms / rms
    dest = work / "score.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-",
                    "-af", f"volume={gain},alimiter=limit=0.92:level=0:latency=1", "-c:a", "libmp3lame", "-b:a", "128k",
                    "-metadata", f"title={title}", str(dest)], input=raw, check=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(dest.read_bytes())
    print(f"{path.parent.name}/{path.stem}: {frames / RATE:.1f}s", flush=True)


def main():
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", choices=TUNES, help="render just this stage")
    parser.add_argument("--boss-only", action="store_true", help="leave the traversal recordings untouched")
    parser.add_argument("--film-only", action="store_true", help="render only the Poolside opening sting")
    args = parser.parse_args()
    if args.film_only and (args.stage or args.boss_only):
        parser.error("--film-only is a separate one-shot score")
    output = ROOT / "public/audio/music/stages"
    with TemporaryDirectory() as temp:
        work = Path(temp)
        renderer = work / "render"
        subprocess.run(["clang++", "-O2", "-std=c++17", str(ROOT / "scripts/render-score.cpp"),
                        "-framework", "AudioToolbox", "-framework", "AudioUnit", "-o", str(renderer)], check=True)
        if args.film_only:
            render_mp3(renderer, work, output / "poolside-bbq-ambush/intro.mp3", *poolside_film(),
                       loop=False, target_rms=.105, title="Poolside Kidnap")
            return
        for name, tune in TUNES.items():
            if args.stage and args.stage != name:
                continue
            folder = output / name
            for intense in ((True,) if args.boss_only else (False, True)):
                part = "boss" if intense else "trail"
                frames, events = score(tune, BATTLES[name] if intense else None)
                render_mp3(renderer, work, folder / f"{part}.mp3", frames, events, loop=True,
                           target_rms=.15 if intense else .125, title=f"{name.title()} – {part.title()}")


if __name__ == "__main__":
    main()

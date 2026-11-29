// Render a sorted stream of MIDI events through the macOS General MIDI bank.
// Called by compose-stages.py at asset-build time only.
#include <AudioToolbox/AudioToolbox.h>
#include <algorithm>
#include <array>
#include <cstdio>
#include <cstdlib>
#include <iostream>

static void check(OSStatus status, const char *operation) {
    if (status != noErr) {
        std::fprintf(stderr, "%s: Core Audio status %d\n", operation, int(status));
        std::exit(1);
    }
}

int main(int argc, char **argv) {
    if (argc != 2) return 2;
    const int length = std::stoi(argv[1]);
    constexpr int block = 512;
    AudioComponentDescription description{ kAudioUnitType_MusicDevice, kAudioUnitSubType_DLSSynth, kAudioUnitManufacturer_Apple, 0, 0 };
    AudioUnit synth;
    check(AudioComponentInstanceNew(AudioComponentFindNext(nullptr, &description), &synth), "open synth");
    AudioStreamBasicDescription format{44100, kAudioFormatLinearPCM,
        kAudioFormatFlagsNativeFloatPacked | kAudioFormatFlagIsNonInterleaved, 4, 1, 4, 2, 32, 0};
    check(AudioUnitSetProperty(synth, kAudioUnitProperty_StreamFormat, kAudioUnitScope_Output, 0, &format, sizeof(format)), "set format");
    UInt32 offline = 1;
    AudioUnitSetProperty(synth, kAudioUnitProperty_OfflineRender, kAudioUnitScope_Global, 0, &offline, sizeof(offline));
    check(AudioUnitInitialize(synth), "initialize synth");

    std::array<float, block> left{}, right{};
    std::array<float, block * 2> stereo{};
    struct { UInt32 count; AudioBuffer channels[2]; } buffers{2, {{1, 0, left.data()}, {1, 0, right.data()}}};
    int frame, status, key, velocity;
    bool pending = bool(std::cin >> frame >> status >> key >> velocity);
    for (int cursor = 0; cursor < length; cursor += block) {
        const int count = std::min(block, length - cursor);
        while (pending && frame < cursor + count) {
            check(MusicDeviceMIDIEvent(synth, status, key, velocity, frame - cursor), "schedule note");
            pending = bool(std::cin >> frame >> status >> key >> velocity);
        }
        for (auto &channel : buffers.channels) channel.mDataByteSize = count * sizeof(float);
        AudioTimeStamp clock{};
        clock.mFlags = kAudioTimeStampSampleTimeValid;
        clock.mSampleTime = cursor;
        AudioUnitRenderActionFlags flags = 0;
        check(AudioUnitRender(synth, &flags, &clock, 0, count, reinterpret_cast<AudioBufferList *>(&buffers)), "render");
        for (int i = 0; i < count; ++i) {
            stereo[2 * i] = left[i];
            stereo[2 * i + 1] = right[i];
        }
        if (std::fwrite(stereo.data(), 2 * sizeof(float), count, stdout) != static_cast<size_t>(count)) return 1;
    }
    AudioUnitUninitialize(synth);
    AudioComponentInstanceDispose(synth);
}

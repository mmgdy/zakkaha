# Egyptian companion speech

The male synthetic voice uses speaker 0 of [Oddadmix Tiny Voca Neural Egyptian](https://huggingface.co/oddadmix/tiny-voca-neural-egyptian-code-switching/tree/608ae27657690b44f18559a44f68b743e7c5604e). The weights, Arabic frontend and tokenization code are Apache 2.0. See LICENSE. The project credits tiny-voca by Muhammed Nazeem and the Vocos architecture. The Arabic-only deployment omits the English dictionary. The frontend subprocess environment and deadlines are restricted for this deployment.

The ONNX file is the upstream tiny-voca-neural-egyptian-fp32.onnx renamed to voice.onnx, SHA256 f3099dc042bfb9c66d0f61802c23e11c0f601102c618a751deb3dee4e8716a64. The generated example in public/mentor-voices/masri.mp3 uses this voice.

The separate eSpeak NG executable and data under native use the upstream Egyptian fork. See native/COPYING and accompanying notices. [Complete corresponding source including dictionary and build scripts](https://huggingface.co/oddadmix/tiny-voca-neural-egyptian-code-switching/resolve/608ae27657690b44f18559a44f68b743e7c5604e/espeak-ng-arz.tar.gz), SHA256 d6d1c6444acd0263b2aebcebf87fe516e3a8708fed012af8607ecb8044e9030f.

Build in a clean Debian Bookworm x86-64 container with gcc, g++, make, libc6-dev and cmake. From the unpacked fork run

    cmake -B build -DCMAKE_BUILD_TYPE=Release -DENABLE_TESTS=OFF -DUSE_ASYNC=OFF -DUSE_LIBSONIC=OFF -DUSE_LIBPCAUDIO=OFF -DUSE_SPEECHPLAYER=OFF -DUSE_MBROLA=OFF -DCMAKE_EXE_LINKER_FLAGS=-static
    cmake --build build --parallel 4
    strip build/src/espeak-ng

Copy build/src/espeak-ng with execute permission and the matching build/espeak-ng-data files under native. Keep the voice under lang/sem/arz. The text frontend passes the data root through ESPEAK_DATA_PATH.

The Python function requires the same signing key as the mentor backend. It handles one short-lived signed speech segment per call. It needs no external voice account. Use requirements.txt in a Python 3.12 Linux environment for local testing.

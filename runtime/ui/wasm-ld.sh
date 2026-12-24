#!/bin/sh
# clang/lld 20 drops Blood's own half-float helpers during ThinLTO, then needs them. Keep them.
exec /usr/bin/wasm-ld-20 "$@" --undefined=__truncsfhf2 --undefined=__extendhfsf2 --undefined=__truncdfhf2

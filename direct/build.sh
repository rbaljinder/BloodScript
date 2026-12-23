#!/bin/sh
# A `blood` that reads .bs files itself.
#
#   sh direct/build.sh BLOOD_CHECKOUT OUT_DIR
#
# Copies a checkout of Blood's source, adds BloodScript's front end to it as a package, applies `blood.patch`,
# and builds the compiler with the `blood` that is installed. Takes some five minutes and 1 GB.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
from=$(cd "$1" && pwd)
mkdir -p "$2"
out=$(cd "$2" && pwd)
src="$out/src"
if [ -e "$src" ]; then
  echo "$src is already there: name another folder" >&2
  exit 1
fi
mkdir "$src"
(cd "$from" && git archive HEAD) | tar -x -C "$src"
mkdir "$src/pkg/bs"
for name in lang write code value page page_blood react rules model route files fold; do
  cp "$here/compiler/$name.blood" "$src/pkg/bs/"
done
cp "$here/runtime/page.blood" "$src/pkg/bs/runtime_page.blood"
printf '%s\n' "/// BloodScript's front end: .page.bs, .rules.bs and the rest, as Blood." 'Package { name: "bs" }' > "$src/pkg/bs/package.blood"
cd "$src"
patch -p1 < "$here/direct/blood.patch"
"${BLOOD:-blood}" build --dev blood.drive.main -o "$out/blood"
# A compiler reads only a standard library sealed by itself.
"$out/blood" build --std-store "$out/std-store"
echo "built $out/blood"

set -eu
mkdir -p mobile/android/src/main/res/raw mobile/ios/App/Resources
for i in 1 2 3; do
  file="mobile/android/src/main/res/raw/a$i.mp3"
  curl --retry 3 --fail --location --silent --show-error "https://cdn.aladhan.com/audio/adhans/a$i.mp3" -o "$file"
  case "$i" in
  1) sum=68c460c82eb977d914738917069d714d3e94eecc648c38e038683b40c79e98ae;;
  2) sum=b0cb4f5d0f1b1e7f0c44112b168ba7c8274ef6a127f2955d335a869f93540c05;;
  3) sum=08d41c1844b56fb2f6b419fcff4b36e40e1f8c0c574ced368309bb46345a8c8a;;
  esac
  echo "$sum  $file" | shasum -a 256 -c -
  if [ "$(uname)" = Darwin ]; then
    ffmpeg -loglevel error -y -i "$file" -t 26 -af afade=t=out:st=24:d=2 -ar 22050 -ac 1 -c:a pcm_s16le "mobile/ios/App/Resources/a$i.caf"
  fi
done

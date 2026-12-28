set -eu
mkdir -p mobile/android/src/main/res/raw mobile/ios/App/Resources
for i in 1 2 3; do
  file="public/adhan/a$i.mp3"
  cp "$file" "mobile/android/src/main/res/raw/a$i.mp3"
  if [ "$(uname)" = Darwin ]; then
    cp "$file" "mobile/ios/App/Resources/a$i.mp3"
    ffmpeg -loglevel error -y -i "$file" -t 26 -af afade=t=out:st=24:d=2 -ar 22050 -ac 1 -c:a pcm_s16le "mobile/ios/App/Resources/a$i.caf"
  fi
done

if [ "$(uname)" = Darwin ]; then
  icons=mobile/ios/App/Assets.xcassets/AppIcon.appiconset
  mkdir -p "$icons"
  echo '{"info":{"author":"xcode","version":1}}' > mobile/ios/App/Assets.xcassets/Contents.json
  echo '{"images":[{"filename":"AppIcon.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$icons/Contents.json"
  ffmpeg -loglevel error -y -i public/icons/zakkaha-512.png -vf scale=1024:1024,format=rgb24 -frames:v 1 "$icons/AppIcon.png"
fi

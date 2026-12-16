#!/bin/sh
# Rewrites screenshots/ from the example app on a booted iOS simulator, 390 x 844 points like the
# other SDKs (iPhone 17e). Build the app first: cd example && npx expo run:ios --configuration Release
set -eu
cd "$(dirname "$0")"
app=co.nativia.passerelle.example
mkdir -p screenshots

# The symbol at rest, so every run draws the same frame. Put back at the end.
motion() { xcrun simctl spawn booted defaults write com.apple.Accessibility ReduceMotionEnabled -bool "$1"; }
motion true
trap 'motion false; xcrun simctl terminate booted $app >/dev/null 2>&1 || true' EXIT

# The first launch after an install is slow: not for a picture.
xcrun simctl launch --terminate-running-process booted "$app" >/dev/null
sleep 8

for scene in choose filled waiting unconfirmed paid failed error dark english-kenya; do
  xcrun simctl launch --terminate-running-process booted "$app" -scene "$scene" >/dev/null
  sleep 3
  xcrun simctl io booted screenshot "screenshots/$scene.png" 2>/dev/null
  sips --resampleWidth 780 "screenshots/$scene.png" >/dev/null
  echo "$scene"
done
